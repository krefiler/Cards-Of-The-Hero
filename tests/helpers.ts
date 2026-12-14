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
    { id: "weaken", name: "Weaken", type: "skill", rarity: "basic", cost: 1, target: "enemy", effects: [{ type: "applyStatus", status: "weak", amount: 2 }] },
    { id: "vuln", name: "Vuln", type: "skill", rarity: "basic", cost: 1, target: "enemy", effects: [{ type: "applyStatus", status: "vulnerable", amount: 2 }] },
    { id: "poison", name: "Poison", type: "skill", rarity: "basic", cost: 1, target: "enemy", effects: [{ type: "applyStatus", status: "poison", amount: 5 }] },
    { id: "flex", name: "Flex", type: "skill", rarity: "basic", cost: 1, target: "self", effects: [{ type: "applyStatus", status: "strength", amount: 3 }] },
    { id: "bash", name: "Bash", type: "attack", rarity: "basic", cost: 1, target: "enemy", effects: [{ type: "damage", amount: 6 }, { type: "applyStatus", status: "vulnerable", amount: 2 }] },
    { id: "rage", name: "Rage", type: "attack", rarity: "basic", cost: 1, target: "enemy", effects: [{ type: "damage", amount: 6 }, { type: "applyStatus", status: "strength", amount: 1, to: "self" }] },
    { id: "ex", name: "Ex", type: "skill", rarity: "basic", cost: 1, target: "self", effects: [{ type: "block", amount: 1 }], keywords: ["exhaust"] },
    { id: "eth", name: "Eth", type: "skill", rarity: "basic", cost: 1, target: "self", effects: [{ type: "block", amount: 1 }], keywords: ["ethereal"] },
    { id: "inn", name: "Inn", type: "skill", rarity: "basic", cost: 1, target: "self", effects: [{ type: "block", amount: 1 }], keywords: ["innate"] },
    { id: "ret", name: "Ret", type: "skill", rarity: "basic", cost: 1, target: "self", effects: [{ type: "block", amount: 1 }], keywords: ["retain"] },
    { id: "ethret", name: "EthRet", type: "skill", rarity: "basic", cost: 1, target: "self", effects: [{ type: "block", amount: 1 }], keywords: ["ethereal", "retain"] },
  ],
  enemies: [
    {
      id: "caster", name: "Caster", maxHp: 100,
      actions: [
        { id: "weakp", intent: "debuff", effects: [{ type: "applyStatus", status: "weak", amount: 2 }] },
        { id: "venomp", intent: "debuff", effects: [{ type: "applyStatus", status: "poison", amount: 3 }] },
        { id: "pump", intent: "buff", effects: [{ type: "applyStatus", status: "strength", amount: 2, to: "self" }] },
        { id: "hit7", intent: "attack", effects: [{ type: "damage", amount: 7 }] },
      ],
      behavior: { type: "cycle", order: ["weakp", "venomp", "pump", "hit7"] },
    },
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
  potions: [
    { id: "p-block", name: "P Block", rarity: "common", target: "self", effects: [{ type: "block", amount: 10 }] },
    { id: "p-str", name: "P Str", rarity: "rare", target: "self", effects: [{ type: "applyStatus", status: "strength", amount: 2, to: "self" }] },
  ],
  relics: [],
  reactions: [],
  run: {
    startingGold: 99, choices: 3,
    potionSlots: 3,
    potionChance: { normal: 0.4, elite: 0.4, boss: 0 },
    potionRarityWeights: { common: 65, uncommon: 25, rare: 10 },
    relicRarityWeights: {
      elite: { common: 50, uncommon: 35, rare: 15 },
      shop: { common: 55, uncommon: 33, rare: 12 },
    },
    shop: {
      cards: { common: 2, uncommon: 2, rare: 1 },
      cardPrice: { common: [45, 55], uncommon: [70, 85], rare: [140, 170] },
      relics: 2, relicPrice: { common: [140, 160], uncommon: [190, 220], rare: [260, 300] },
      potions: 2, potionPrice: [50, 75], removeBase: 75, removeStep: 25,
    },
    actHeal: 0.3,
    treasure: { goldChance: 0.6, gold: [40, 60], relicRarity: "common" },
    rarityWeights: {
      normal: { common: 60, uncommon: 37, rare: 3 },
      elite: { common: 50, uncommon: 40, rare: 10 },
      boss: { common: 0, uncommon: 60, rare: 40 },
    },
  },
  events: [
    { id: "ev-a", name: "A", text: "t", options: [
      { text: "x", description: "d", effects: [{ type: "gold", amount: 10 }] },
      { text: "y", description: "d", effects: [] },
    ] },
    { id: "ev-b", name: "B", text: "t", options: [
      { text: "x", description: "d", effects: [{ type: "gold", amount: 20 }] },
      { text: "y", description: "d", effects: [] },
    ] },
  ],
  acts: [{
    name: "Teste",
    gold: { normal: [10, 20], elite: [25, 35], boss: [95, 105] },
    eventRooms: { fromFloor: 2, min: 3, max: 4 }, eventPool: ["ev-a", "ev-b"], treasure: { fromFloor: 4, min: 0, max: 1 },
    floors: 12, minRooms: 2, maxRooms: 4, restFloor: 11, eliteFromFloor: 5, maxElites: 2,
    minRests: 2, restFloors: [3, 9], easyFloors: [1, 3], hardFloors: [4, 10],
    easy: ["one", "two", "rand", "caster"], hard: ["one", "two", "rand", "caster"],
    elites: ["one", "caster"], boss: "two", campfireHeal: 0.3, shops: { fromFloor: 3, min: 1, max: 2 },
  }],
  encounters: [
    { id: "one", enemies: ["dummy"] },
    { id: "two", enemies: ["dummy", "dummy"] },
    { id: "rand", enemies: ["rand"] },
    { id: "caster", enemies: ["caster"] },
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

export function withStatus(state: CombatState, ref: "player" | number, id: string, n: number): CombatState {
  const s = JSON.parse(JSON.stringify(state)) as CombatState;
  (ref === "player" ? s.player : s.enemies[ref]!).statuses[id] = n;
  return s;
}

/**
 * fillText de mentira para os testes de tela: o jogo desenha letras (Pixelify Sans) e dígitos (Silkscreen) em trechos
 * separados da mesma linha; aqui eles voltam a ser um texto só (a largura de mentira é 6 por caractere).
 */
const ultimoTrecho = new WeakMap<string[], { y: number; fim: number }>();
export function fillTextJuntando(texts: string[]): (s: string, x?: number, y?: number) => void {
  return (s, x = 0, y = 0) => {
    const ult = ultimoTrecho.get(texts);
    if (ult && ult.y === y && Math.abs(ult.fim - x) < 0.01 && texts.length > 0) texts[texts.length - 1] += s;
    else texts.push(s);
    ultimoTrecho.set(texts, { y, fim: x + s.length * 6 });
  };
}

/**
 * O conteúdo sem a dificuldade base (run.enemyScale): os inimigos com a vida e o dano escritos nos dados. Para os testes que conferem os números
 * de cada inimigo ou de cada nível de Ascensão, sem a escala que vale desde o A0.
 */
export function semDificuldadeBase(c: Content): Content {
  const { enemyScale: _base, ...run } = c.run;
  return { ...c, run };
}
