import { buildContent, createCombat, type CombatState, type Content, type RawContent } from "../src/engine";

/** Conteúdo mínimo e previsível, independente dos JSON do jogo. */
export const testRaw: RawContent = {
  cards: [
    { id: "hit", name: "Hit", type: "attack", rarity: "basic", cost: 1, target: "enemy", effects: [{ type: "damage", amount: 6 }] },
    { id: "def", name: "Def", type: "skill", rarity: "basic", cost: 1, target: "self", effects: [{ type: "block", amount: 5 }] },
    { id: "big", name: "Big", type: "attack", rarity: "basic", cost: 2, target: "enemy", effects: [{ type: "damage", amount: 10 }] },
    { id: "multi", name: "Multi", type: "attack", rarity: "basic", cost: 1, target: "enemy", effects: [{ type: "damage", amount: 4, hits: 3 }] },
    { id: "sweep", name: "Sweep", type: "attack", rarity: "basic", cost: 1, target: "allEnemies", effects: [{ type: "damage", amount: 5 }] },
    { id: "draw2", name: "Draw2", type: "skill", rarity: "basic", cost: 0, target: "self", effects: [{ type: "draw", amount: 2 }] },
    { id: "energy", name: "Energy", type: "skill", rarity: "basic", cost: 0, target: "self", effects: [{ type: "gainEnergy", amount: 2 }] },
    { id: "free", name: "Free", type: "attack", rarity: "basic", cost: 0, target: "enemy", effects: [{ type: "damage", amount: 1 }] },
  ],
  enemies: [
    {
      id: "dummy", name: "Dummy", maxHp: 30,
      actions: [
        { id: "hit7", intent: "attack", effects: [{ type: "damage", amount: 7 }] },
        { id: "wall", intent: "defend", effects: [{ type: "block", amount: 8 }] },
      ],
      behavior: { type: "cycle", order: ["hit7", "wall"] },
    },
    {
      id: "rand", name: "Rand", maxHp: 999,
      actions: [
        { id: "a", intent: "attack", effects: [{ type: "damage", amount: 1 }] },
        { id: "b", intent: "attack", effects: [{ type: "damage", amount: 1 }] },
      ],
      behavior: { type: "weighted", maxRepeat: 2, options: [{ action: "a", weight: 9 }, { action: "b", weight: 1 }] },
    },
  ],
  characters: [{
    id: "hero", name: "Hero", maxHp: 50, maxEnergy: 3, handSize: 5,
    starterDeck: ["hit", "hit", "hit", "hit", "hit", "def", "def", "def", "def", "big"],
  }],
  encounters: [
    { id: "one", enemies: ["dummy"] },
    { id: "two", enemies: ["dummy", "dummy"] },
    { id: "rand", enemies: ["rand"] },
  ],
};

export const testContent: Content = buildContent(testRaw);

export function start(encounter = "one", seed = 1, deck?: string[]) {
  return createCombat(testContent, { seed, character: "hero", encounter, deck });
}

/** Troca a mão por cartas específicas (o estado é JSON simples, então é só reescrever). */
export function withHand(state: CombatState, ids: string[], energy = state.player.energy): CombatState {
  const s = JSON.parse(JSON.stringify(state)) as CombatState;
  s.hand = ids.map((id, i) => ({ uid: 9000 + i, id }));
  s.player.energy = energy;
  return s;
}
