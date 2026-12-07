// Almas e Sacrifício (Necromante). Só o Necromante usa: nas outras classes `state.almas` não existe e nada daqui acontece.
// As Almas sobem quando um aliado morre ou é sacrificado (+1) e quando um inimigo morre (+2); cartas gastam Almas ("Almas X:")
// e sacrificam aliados em troca de efeitos. Os ganchos devolvem ações para a fila, como os dos status.
import type { Ctx } from "./context";
import { takeOncePerCombat } from "./modifiers";
import type { CardDef, CombatAlly, CombatState, Content, GameAction } from "./types";
import { evalCondition } from "./conditions";

/** Almas que um inimigo derrotado dá. */
export const ALMAS_POR_INIMIGO = 2;
/** Almas que um aliado morto ou sacrificado dá (sem contar a Coleta de Almas). */
export const ALMAS_POR_ALIADO = 1;
/** Campo do Necromante e o acréscimo do Senhor dos Mortos. */
export const LIMITE_DO_NECROMANTE = 5;
export const LIMITE_COM_SENHOR = 7;

export const temAlmas = (state: CombatState): boolean => state.almas !== undefined;
export const almasDe = (state: CombatState): number => state.almas ?? 0;

/** Muda as Almas em `delta` (nunca abaixo de 0) e anota o evento. Sem Almas na luta, não faz nada. */
export function mudarAlmas(ctx: Ctx, delta: number): void {
  const { state } = ctx;
  if (state.almas === undefined || delta === 0) return;
  const antes = state.almas;
  state.almas = Math.max(0, antes + delta);
  if (state.almas !== antes) ctx.events.push({ type: "souls", amount: state.almas - antes, total: state.almas });
}

/** Gasta `amount` Almas (ou todas). Sem Almas suficientes não gasta nada: a carta só faz o efeito base. */
export function gastarAlmas(ctx: Ctx, amount: number, all: boolean): void {
  const tem = almasDe(ctx.state);
  if (all) mudarAlmas(ctx, -tem);
  else if (tem >= amount) mudarAlmas(ctx, -amount);
}

/**
 * Um aliado do herói morreu (em combate ou sacrificado): +1 Alma, mais a Coleta de Almas. Sacrificar ainda dispara a Coroa
 * Ceifadora e o Primeiro Ritual. Devolve as ações desses ganchos.
 */
export function aoMorrerAliado(ctx: Ctx, sacrificado: boolean): GameAction[] {
  const { state } = ctx;
  if (state.almas === undefined) return [];
  mudarAlmas(ctx, ALMAS_POR_ALIADO + (state.player.statuses["soulCollector"] ?? 0));
  if (!sacrificado) return [];
  const out: GameAction[] = [];
  const coroa = state.player.statuses["reaperCrown"] ?? 0;
  if (coroa > 0) state.enemies.forEach((e, i) => { if (e.hp > 0) out.push({ type: "damage", source: "player", target: i, amount: 5 * coroa }); });
  const compra = takeOncePerCombat(state.modifiers, state.modsUsed, "firstSacrificeDraw");
  if (compra > 0) out.push({ type: "draw", amount: compra });
  return out;
}

/** Tira um aliado do campo como sacrifício. Devolve as ações dos ganchos. */
function sacrificarUm(ctx: Ctx, ally: CombatAlly): GameAction[] {
  const { state } = ctx;
  state.allies = state.allies.filter((x) => x.uid !== ally.uid);
  ctx.events.push({ type: "sacrifice", uid: ally.uid });
  ctx.events.push({ type: "allyDeath", uid: ally.uid, cause: "sacrifice" });
  return aoMorrerAliado(ctx, true);
}

/** Sacrifica o aliado `uid` (ou todos, com `all`). Devolve as ações dos ganchos "ao sacrificar". */
export function sacrificar(ctx: Ctx, uid: number | undefined, all: boolean): GameAction[] {
  const { state } = ctx;
  const alvos = all ? state.allies.filter((a) => a.hp > 0) : state.allies.filter((a) => a.uid === uid && a.hp > 0);
  return alvos.flatMap((a) => sacrificarUm(ctx, a));
}

/** Fim do turno do jogador: os aliados temporários perdem um turno e os que acabaram saem (sem dar Alma). */
export function passarTurnoDosTemporarios(ctx: Ctx): void {
  const { state } = ctx;
  for (const a of [...state.allies]) {
    if (a.turns === undefined) continue;
    a.turns -= 1;
    ctx.events.push({ type: "allyTurns", uid: a.uid, turns: a.turns });
    if (a.turns <= 0) {
      state.allies = state.allies.filter((x) => x.uid !== a.uid);
      ctx.events.push({ type: "allyDeath", uid: a.uid, cause: "expire" });
    }
  }
}

/** Imortalidade: ao chegar a 0 de vida (uma vez por combate), volta com 1 e sacrifica todos os aliados. Devolve se salvou o herói. */
export function imortalidade(ctx: Ctx): GameAction[] | null {
  const { state } = ctx;
  if ((state.player.statuses["immortality"] ?? 0) <= 0 || state.modsUsed.includes("immortality")) return null;
  state.modsUsed.push("immortality");
  state.player.hp = 1;
  ctx.events.push({ type: "heal", target: "player", amount: 1, hp: 1 });
  return sacrificar(ctx, undefined, true);
}

// ---------- Regras de jogada ----------

/** A carta exige sacrificar aliado (efeito `sacrifice` sem condição): sem aliado em campo, não pode ser jogada. */
export const exigeSacrificio = (def: CardDef): boolean => def.effects.some((e) => e.type === "sacrifice" && !e.if);

/** A carta pede ao jogador que escolha o aliado (sacrifica um só, e não todos). */
export const pedeEscolhaDeAliado = (def: CardDef): boolean => def.effects.some((e) => e.type === "sacrifice" && !e.all);

/** Vida que a carta cobra do herói (efeitos `loseHp` cujas condições valem agora). */
export function vidaCobradaPela(content: Content, state: CombatState, def: CardDef): number {
  let total = 0;
  for (const e of def.effects) {
    if (e.type !== "loseHp") continue;
    if (e.if && !evalCondition(content, state, e.if, "player")) continue;
    total += e.amount;
  }
  return total;
}

/** Sangue: o Necromante só joga a carta se sobrar pelo menos 1 de vida. */
export const vidaSuficiente = (content: Content, state: CombatState, def: CardDef): boolean =>
  state.almas === undefined || vidaCobradaPela(content, state, def) < state.player.hp;
