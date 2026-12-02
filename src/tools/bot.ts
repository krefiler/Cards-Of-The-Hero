// Jogador robô simples. Serve para testar o motor e, depois, balancear o jogo.
import {
  applyAction, createCombat, getIntent, legalActions,
  type Action, type CombatEvent, type CombatOptions, type CombatState, type Content,
} from "../engine";

function cardValue(content: Content, state: CombatState, action: Action): number {
  if (action.type !== "playCard") return 0;
  const def = content.cards[state.hand[action.handIndex]!.id]!;
  const alive = state.enemies.filter((e) => e.hp > 0).length;
  const incoming = state.enemies
    .reduce((sum, e, i) => {
      if (e.hp <= 0) return sum;
      const intent = getIntent(content, state, i);
      return sum + intent.damage * intent.hits;
    }, 0);
  const needBlock = incoming > state.player.block;

  let score = 0;
  for (const e of def.effects) {
    if (e.type === "damage") score += e.amount * (e.hits ?? 1) * (def.target === "allEnemies" ? alive : 1);
    if (e.type === "block") score += e.amount * (needBlock ? 1.5 : 0.3);
    if (e.type === "draw") score += e.amount * 3;
    if (e.type === "gainEnergy") score += e.amount * 4;
    if (e.type === "applyStatus") score += e.amount * 3;
  }
  return score / (def.cost + 1);
}

export function chooseAction(content: Content, state: CombatState): Action {
  const actions = legalActions(content, state);
  let best: Action = { type: "endTurn" };
  let bestScore = 0;
  for (const a of actions) {
    if (a.type !== "playCard") continue;
    // Entre alvos, prefere o inimigo com menos vida (desempate pela ordem).
    const targetBonus = a.targetIndex === undefined ? 0 : 1 / (1 + state.enemies[a.targetIndex]!.hp);
    const score = cardValue(content, state, a) + targetBonus;
    if (score > bestScore) { best = a; bestScore = score; }
  }
  return best;
}

export interface BotResult {
  result: "won" | "lost";
  turns: number;
  hp: number;
  state: CombatState;
  events: CombatEvent[];
}

export function runBotCombat(content: Content, opts: CombatOptions, maxTurns = 100): BotResult {
  const first = createCombat(content, opts);
  let state = first.state;
  const events = [...first.events];
  let guard = 0;
  while (state.phase === "player") {
    if (state.turn > maxTurns || ++guard > maxTurns * 30) throw new Error("Combate não terminou");
    const step = applyAction(content, state, chooseAction(content, state));
    state = step.state;
    events.push(...step.events);
  }
  return { result: state.phase as "won" | "lost", turns: state.turn, hp: state.player.hp, state, events };
}
