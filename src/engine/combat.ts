import { createRng, nextFloat, shuffle } from "./rng";
import type {
  Action, CardInstance, CombatEnemy, CombatEvent, CombatState, Content, Effect,
  EnemyActionDef, EntityRef, StepResult,
} from "./types";

export const HAND_LIMIT = 10;

export class EngineError extends Error {}

interface Ctx {
  content: Content;
  state: CombatState;
  events: CombatEvent[];
}

export interface CombatOptions {
  seed: number;
  character: string;
  encounter: string;
  /** Substitui o baralho inicial do personagem (útil em testes). */
  deck?: string[];
}

// ---------- API pública ----------

export function createCombat(content: Content, opts: CombatOptions): StepResult {
  const character = content.characters[opts.character];
  if (!character) throw new EngineError(`Personagem desconhecido: ${opts.character}`);
  const encounter = content.encounters[opts.encounter];
  if (!encounter) throw new EngineError(`Encontro desconhecido: ${opts.encounter}`);

  const state: CombatState = {
    phase: "player",
    turn: 0,
    rng: createRng(opts.seed),
    nextUid: 1,
    player: {
      hp: character.maxHp, maxHp: character.maxHp, block: 0,
      energy: 0, maxEnergy: character.maxEnergy, handSize: character.handSize,
    },
    drawPile: [], hand: [], discardPile: [], enemies: [],
  };
  const ctx: Ctx = { content, state, events: [{ type: "combatStart", seed: opts.seed }] };

  const deck: CardInstance[] = (opts.deck ?? character.starterDeck).map((id) => {
    if (!content.cards[id]) throw new EngineError(`Carta desconhecida: ${id}`);
    return { uid: state.nextUid++, id };
  });
  state.drawPile = shuffle(state.rng, deck);

  for (const enemyId of encounter.enemies) {
    const def = content.enemies[enemyId]!;
    const enemy: CombatEnemy = {
      uid: state.nextUid++, defId: def.id, name: def.name,
      hp: def.maxHp, maxHp: def.maxHp, block: 0, nextAction: "", history: [],
    };
    state.enemies.push(enemy);
  }
  state.enemies.forEach((_, i) => chooseNextAction(ctx, i));

  startPlayerTurn(ctx);
  return { state: ctx.state, events: ctx.events };
}

/** Joga a carta na posição `handIndex`. Não altera o estado recebido. */
export function playCard(
  content: Content, state: CombatState, handIndex: number, targetIndex?: number,
): StepResult {
  assertPlayerTurn(state);
  const card = state.hand[handIndex];
  if (!card) throw new EngineError(`Não há carta na posição ${handIndex} da mão`);
  const def = content.cards[card.id]!;
  if (def.cost > state.player.energy) {
    throw new EngineError(`Energia insuficiente para ${def.name} (custo ${def.cost}, tem ${state.player.energy})`);
  }
  if (def.target === "enemy") {
    const t = targetIndex === undefined ? undefined : state.enemies[targetIndex];
    if (!t) throw new EngineError(`${def.name} precisa de um alvo válido`);
    if (t.hp <= 0) throw new EngineError(`O alvo ${t.name} já está morto`);
  }

  const ctx = cloneCtx(content, state);
  const s = ctx.state;
  s.hand.splice(handIndex, 1);
  s.player.energy -= def.cost;
  const played: CardInstance = card;
  ctx.events.push(
    def.target === "enemy"
      ? { type: "cardPlayed", card: played, targetIndex }
      : { type: "cardPlayed", card: played },
  );
  if (def.cost > 0) ctx.events.push({ type: "energy", amount: -def.cost, total: s.player.energy });

  for (const effect of def.effects) {
    resolveCardEffect(ctx, effect, def.target, targetIndex);
    if (s.phase !== "player") break;
  }
  s.discardPile.push(played);
  checkEnd(ctx);
  return { state: s, events: ctx.events };
}

/** Encerra o turno do jogador, executa os inimigos e abre o turno seguinte. */
export function endTurn(content: Content, state: CombatState): StepResult {
  assertPlayerTurn(state);
  const ctx = cloneCtx(content, state);
  const s = ctx.state;

  ctx.events.push({ type: "discardHand", count: s.hand.length });
  s.discardPile.push(...s.hand);
  s.hand = [];

  for (let i = 0; i < s.enemies.length; i++) {
    const enemy = s.enemies[i]!;
    if (enemy.hp <= 0) continue;
    runEnemyAction(ctx, i);
    if (s.phase !== "player") break;
  }
  if (s.phase !== "player") return { state: s, events: ctx.events };

  s.enemies.forEach((e, i) => { if (e.hp > 0) chooseNextAction(ctx, i); });
  startPlayerTurn(ctx);
  return { state: s, events: ctx.events };
}

export function applyAction(content: Content, state: CombatState, action: Action): StepResult {
  return action.type === "endTurn"
    ? endTurn(content, state)
    : playCard(content, state, action.handIndex, action.targetIndex);
}

/** Todas as ações válidas agora (cada carta × cada alvo possível, mais encerrar o turno). */
export function legalActions(content: Content, state: CombatState): Action[] {
  if (state.phase !== "player") return [];
  const actions: Action[] = [];
  state.hand.forEach((card, handIndex) => {
    const def = content.cards[card.id]!;
    if (def.cost > state.player.energy) return;
    if (def.target === "enemy") {
      state.enemies.forEach((e, targetIndex) => {
        if (e.hp > 0) actions.push({ type: "playCard", handIndex, targetIndex });
      });
    } else {
      actions.push({ type: "playCard", handIndex });
    }
  });
  actions.push({ type: "endTurn" });
  return actions;
}

export interface Intent {
  action: string;
  kind: "attack" | "defend";
  /** Dano por golpe e número de golpes (0 se não for ataque). */
  damage: number;
  hits: number;
  block: number;
}

/** O que o inimigo anunciou para o próximo turno dele. */
export function getIntent(content: Content, enemy: CombatEnemy): Intent {
  const action = findAction(content, enemy.defId, enemy.nextAction);
  let damage = 0, hits = 0, block = 0;
  for (const e of action.effects) {
    if (e.type === "damage") { damage += e.amount; hits = e.hits ?? 1; }
    if (e.type === "block") block += e.amount;
  }
  return { action: action.id, kind: action.intent, damage, hits, block };
}

// ---------- Internos ----------

function cloneCtx(content: Content, state: CombatState): Ctx {
  return { content, state: JSON.parse(JSON.stringify(state)) as CombatState, events: [] };
}

function assertPlayerTurn(state: CombatState): void {
  if (state.phase !== "player") throw new EngineError(`O combate já terminou (${state.phase})`);
}

function findAction(content: Content, enemyDefId: string, actionId: string): EnemyActionDef {
  const action = content.enemies[enemyDefId]!.actions.find((a) => a.id === actionId);
  if (!action) throw new EngineError(`Ação ${actionId} não existe em ${enemyDefId}`);
  return action;
}

function startPlayerTurn(ctx: Ctx): void {
  const { state } = ctx;
  state.turn += 1;
  state.player.block = 0;
  state.player.energy = state.player.maxEnergy;
  ctx.events.push({ type: "turnStart", turn: state.turn });
  drawCards(ctx, state.player.handSize);
}

function drawCards(ctx: Ctx, count: number): void {
  const { state } = ctx;
  for (let i = 0; i < count; i++) {
    if (state.drawPile.length === 0) {
      if (state.discardPile.length === 0) return;
      state.drawPile = shuffle(state.rng, state.discardPile);
      state.discardPile = [];
      ctx.events.push({ type: "shuffle" });
    }
    const card = state.drawPile.pop()!;
    if (state.hand.length >= HAND_LIMIT) {
      state.discardPile.push(card);
      ctx.events.push({ type: "handOverflow", card });
    } else {
      state.hand.push(card);
      ctx.events.push({ type: "draw", card });
    }
  }
}

function resolveCardEffect(
  ctx: Ctx, effect: Effect, target: "enemy" | "self" | "allEnemies", targetIndex?: number,
): void {
  const { state } = ctx;
  switch (effect.type) {
    case "damage": {
      const targets = target === "allEnemies"
        ? state.enemies.map((_, i) => i).filter((i) => state.enemies[i]!.hp > 0)
        : [targetIndex!];
      for (let h = 0; h < (effect.hits ?? 1); h++) {
        for (const i of targets) {
          if (state.enemies[i]!.hp > 0) dealDamage(ctx, i, effect.amount);
        }
      }
      break;
    }
    case "block":
      gainBlock(ctx, "player", effect.amount);
      break;
    case "draw":
      drawCards(ctx, effect.amount);
      break;
    case "gainEnergy":
      state.player.energy += effect.amount;
      ctx.events.push({ type: "energy", amount: effect.amount, total: state.player.energy });
      break;
  }
}

function entity(state: CombatState, ref: EntityRef): { hp: number; block: number } {
  return ref === "player" ? state.player : state.enemies[ref]!;
}

function gainBlock(ctx: Ctx, ref: EntityRef, amount: number): void {
  const e = entity(ctx.state, ref);
  e.block += amount;
  ctx.events.push({ type: "block", target: ref, amount, total: e.block });
}

/** O bloqueio absorve primeiro; só o que sobra reduz a vida. */
function dealDamage(ctx: Ctx, ref: EntityRef, amount: number): void {
  const e = entity(ctx.state, ref);
  const blocked = Math.min(e.block, amount);
  const hpLost = amount - blocked;
  e.block -= blocked;
  e.hp = Math.max(0, e.hp - hpLost);
  ctx.events.push({ type: "damage", target: ref, amount, blocked, hpLost, hp: e.hp });
  if (e.hp === 0) {
    ctx.events.push({ type: "death", target: ref });
    if (ref === "player") ctx.state.phase = "lost";
  }
}

function checkEnd(ctx: Ctx): void {
  const { state } = ctx;
  if (state.phase === "lost") {
    ctx.events.push({ type: "combatEnd", result: "lost" });
  } else if (state.enemies.every((e) => e.hp <= 0)) {
    state.phase = "won";
    ctx.events.push({ type: "combatEnd", result: "won" });
  }
}

function runEnemyAction(ctx: Ctx, index: number): void {
  const { state, content } = ctx;
  const enemy = state.enemies[index]!;
  const action = findAction(content, enemy.defId, enemy.nextAction);
  enemy.block = 0; // o bloqueio some no começo do turno do dono
  ctx.events.push({ type: "enemyAction", enemy: index, action: action.id });
  for (const effect of action.effects) {
    if (effect.type === "damage") {
      for (let h = 0; h < (effect.hits ?? 1); h++) {
        dealDamage(ctx, "player", effect.amount);
        if (state.phase === "lost") { checkEnd(ctx); return; }
      }
    } else if (effect.type === "block") {
      gainBlock(ctx, index, effect.amount);
    }
  }
  enemy.history.push(action.id);
}

function chooseNextAction(ctx: Ctx, index: number): void {
  const { state, content } = ctx;
  const enemy = state.enemies[index]!;
  const b = content.enemies[enemy.defId]!.behavior;

  if (b.type === "cycle") {
    enemy.nextAction = b.order[enemy.history.length % b.order.length]!;
  } else {
    const recent = enemy.history.slice(-b.maxRepeat);
    const blocked = (a: string) => recent.length === b.maxRepeat && recent.every((r) => r === a);
    const allowed = b.options.filter((o) => !blocked(o.action));
    const pool = allowed.length > 0 ? allowed : b.options;
    const total = pool.reduce((sum, o) => sum + o.weight, 0);
    let roll = nextFloat(state.rng) * total;
    let pick = pool[pool.length - 1]!;
    for (const o of pool) {
      if (roll < o.weight) { pick = o; break; }
      roll -= o.weight;
    }
    enemy.nextAction = pick.action;
  }
  ctx.events.push({ type: "intent", enemy: index, action: enemy.nextAction });
}
