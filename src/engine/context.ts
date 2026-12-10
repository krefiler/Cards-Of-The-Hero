import { geloNaoCai } from "./maga";
import { STATUSES, keepsBlockAmong, type HookBase, type StatusDef } from "./statuses";
import type {
  CardInstance, CombatEvent, CombatState, Content, EntityRef, FonteDeDano, GameAction, Statuses,
} from "./types";

export const HAND_LIMIT = 10;
/** Espaços de inimigo na luta (os invocados entram até aqui). */
export const MAX_ENEMIES = 5;

export class EngineError extends Error {}

/** Tudo que uma resolução precisa: o estado (já clonado), os eventos e a fila de ações. */
export interface Ctx {
  content: Content;
  state: CombatState;
  events: CombatEvent[];
  queue: GameAction[];
  /** Alvos de cada status "por carta" já pagos pela carta em jogo (Marca): os outros golpes da mesma carta só recebem o bônus. */
  cardHits?: string[];
  /** Aliado que a carta em jogo sacrifica (escolhido pelo jogador ao jogar; sem ele, o único em campo). */
  sacrificeUid?: number;
}

export interface Entity {
  hp: number;
  block: number;
  statuses: Statuses;
}

export function cloneCtx(content: Content, state: CombatState): Ctx {
  const copia = JSON.parse(JSON.stringify(state)) as CombatState;
  copia.allies ??= []; // estados de antes do Sistema de Aliados não os têm
  return { content, state: copia, events: [], queue: [] };
}

/**
 * Coloca ações no início da fila, na ordem dada. Tudo que é gerado durante a
 * execução de uma ação (ganchos, desdobramentos) roda logo depois dela, antes
 * do que já estava esperando.
 */
export function enqueue(ctx: Ctx, actions: GameAction[]): void {
  if (actions.length > 0) ctx.queue.unshift(...actions);
}

export function entity(state: CombatState, ref: EntityRef): Entity {
  return ref === "player" ? state.player : state.enemies[ref]!;
}

export function isAlive(state: CombatState, ref: EntityRef): boolean {
  return entity(state, ref).hp > 0;
}

function aliveRefs(state: CombatState): EntityRef[] {
  const refs: EntityRef[] = ["player"];
  state.enemies.forEach((e, i) => { if (e.hp > 0) refs.push(i); });
  return refs;
}

// ---------- Ganchos: cada função devolve as ações que os status querem executar ----------

/** Marca com a origem o dano e a perda de vida (que não trazem uma) dentre as ações dadas. */
export function comFonte(actions: GameAction[], fonte: FonteDeDano): GameAction[] {
  return actions.map((a) => ((a.type === "damage" || a.type === "loseHp") && !a.fonte ? { ...a, fonte } : a));
}

function collect(
  ctx: Ctx, owners: EntityRef[], call: (def: StatusDef, base: HookBase) => GameAction[] | undefined,
): GameAction[] {
  const out: GameAction[] = [];
  for (const owner of owners) {
    if (!isAlive(ctx.state, owner)) continue;
    for (const [id, stacks] of Object.entries(entity(ctx.state, owner).statuses)) {
      const def = STATUSES[id];
      if (!def) continue;
      const result = call(def, { state: ctx.state, content: ctx.content, owner, stacks });
      if (result) out.push(...comFonte(result, { nome: def.name, tipo: "status", id }));
    }
  }
  return out;
}

export function turnStartHooks(ctx: Ctx, owner: EntityRef): GameAction[] {
  return collect(ctx, [owner], (d, h) => d.onTurnStart?.(h));
}

/** Ganchos de fim de turno, seguidos da queda de 1 nos status que decaem. */
export function turnEndHooks(ctx: Ctx, owner: EntityRef): GameAction[] {
  const actions = collect(ctx, [owner], (d, h) => d.onTurnEnd?.(h));
  for (const id of Object.keys(entity(ctx.state, owner).statuses)) {
    if (id === "chill" && owner !== "player" && geloNaoCai(ctx.state)) continue; // Inverno Longo (Maga)
    if (STATUSES[id]?.decaysAtTurnEnd) actions.push({ type: "applyStatus", target: owner, status: id, amount: -1 });
  }
  return actions;
}

export function cardPlayedHooks(ctx: Ctx, card: CardInstance): GameAction[] {
  const def = ctx.content.cards[card.id]!;
  return collect(ctx, aliveRefs(ctx.state), (d, h) => d.onCardPlayed?.({ ...h, card, def }));
}

export function hpLostHooks(ctx: Ctx, target: EntityRef, amount: number): GameAction[] {
  if (amount <= 0) return [];
  return collect(ctx, [target], (d, h) => d.onHpLost?.({ ...h, amount }));
}

/** Ganchos dos status do herói quando o Combo muda de `antes` para `depois`. */
export function comboHooks(ctx: Ctx, antes: number, depois: number): GameAction[] {
  return collect(ctx, ["player"], (d, h) => d.onComboChange?.({ ...h, antes, depois }));
}

/** Ganchos dos status do herói quando ele Detona (Instabilidade chegou ao limite ou "Detone agora"). */
export function detonationHooks(ctx: Ctx): GameAction[] {
  return collect(ctx, ["player"], (d, h) => d.onDetonate?.(h));
}

/** Ganchos dos status do herói quando a Fase da Lua avança de `antes` para `depois`. */
export function phaseHooks(ctx: Ctx, antes: number, depois: number): GameAction[] {
  return collect(ctx, ["player"], (d, h) => d.onPhaseChange?.({ ...h, antes, depois }));
}

/** Se o jogador guarda a mão no fim do turno (ex.: Sombra da Floresta). */
export function keepsHand(state: CombatState): boolean {
  return Object.keys(state.player.statuses).some((id) => STATUSES[id]?.keepsHand);
}

/** Cartas com Reter na mão. */
export function retainedCount(ctx: Ctx): number {
  return ctx.state.hand.filter((c) => ctx.content.cards[c.id]?.keywords?.includes("retain")).length;
}

/** Se o bloqueio do dono sobrevive ao início do turno dele (ex.: Baluarte). */
export function keepsBlock(state: CombatState, ref: EntityRef): boolean {
  return keepsBlockAmong(entity(state, ref).statuses);
}

export function damageTakenHooks(
  ctx: Ctx, target: EntityRef, info: { source: EntityRef; amount: number; blocked: number; hpLost: number },
): GameAction[] {
  return collect(ctx, [target], (d, h) => d.onDamageTaken?.({ ...h, ...info }));
}

/** Gancho "ao aplicar status": o status acabou de ser aplicado em `target` (contador já somado). */
export function statusAppliedHooks(
  ctx: Ctx, target: EntityRef, status: string, amount: number, source: EntityRef | undefined,
): GameAction[] {
  const def = STATUSES[status];
  if (!def?.onApplied || !isAlive(ctx.state, target)) return [];
  const stacks = entity(ctx.state, target).statuses[status] ?? 0;
  if (stacks <= 0) return [];
  return def.onApplied({ state: ctx.state, content: ctx.content, owner: target, stacks, amount, source }) ?? [];
}

/** Quanto os status de quem aplica somam a um status que ele aplica (ex.: Aura Flamejante). */
export function appliedBonus(ctx: Ctx, source: EntityRef, status: string): number {
  if (!isAlive(ctx.state, source)) return 0;
  let bonus = 0;
  for (const [id, stacks] of Object.entries(entity(ctx.state, source).statuses)) {
    bonus += STATUSES[id]?.appliedBonus?.({ status, stacks }) ?? 0;
  }
  return bonus;
}

/** Multiplicador do dano das reações causadas por `source`. */
export function reactionMult(ctx: Ctx, source: EntityRef): number {
  if (!isAlive(ctx.state, source)) return 1;
  let mult = 1;
  for (const [id, stacks] of Object.entries(entity(ctx.state, source).statuses)) {
    mult *= STATUSES[id]?.reactionMult?.(stacks) ?? 1;
  }
  return mult;
}

/** Ganchos dos status de quem causou uma reação. */
export function reactionHooks(ctx: Ctx, source: EntityRef, reaction: string): GameAction[] {
  return collect(ctx, [source], (d, h) => d.onReaction?.({ ...h, reaction }));
}
