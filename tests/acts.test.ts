// Maldições, escala por ato, invocação de inimigos, atos 2 e 3 e a passagem entre atos.
import { describe, expect, it } from "vitest";
import {
  MAX_ENEMIES, actScale, applyAction, buildContent, claimCard, combatOptions, createCombat, createRun, endTurn, enterRoom, finishCombat,
  generateMap, getIntent, legalActions, playCard, skipCard, spawnEnemy, type CombatState, type RunState,
} from "../src/engine";
import { content as real, rawContent } from "../src/data";
import { withHand } from "./helpers";
import { semDificuldadeBase } from "./helpers";

/** Os números dos inimigos como estão nos dados (sem a dificuldade base). */
const C = semDificuldadeBase(real);
const HP_GUERREIRO = C.characters["guerreiro"]!.maxHp;

const open = (encounter: string, act = 1, extra: { deck?: string[]; seed?: number } = {}) =>
  createCombat(C, { seed: extra.seed ?? 3, character: "guerreiro", encounter, act, deck: extra.deck });

const alive = (s: CombatState, id?: string) => s.enemies.filter((e) => e.hp > 0 && (!id || e.defId === id));
const names = (s: CombatState) => s.enemies.map((e) => e.defId);

/** Passa turnos sem jogar nenhuma carta; o herói fica quase imortal para o teste poder observar a luta. */
function pass(s: CombatState, turns: number): CombatState {
  let state = s;
  for (let i = 0; i < turns && state.phase === "player"; i++) {
    state = JSON.parse(JSON.stringify(state)) as CombatState;
    state.player.hp = state.player.maxHp = 9999;
    state = endTurn(C, state).state;
  }
  return state;
}

describe("maldições", () => {
  const curse = (id: string) => C.cards[id]!;

  it("são 3 cartas do tipo maldição, injogáveis, fora das recompensas e da loja", () => {
    const curses = Object.values(C.cards).filter((c) => c.type === "curse");
    expect(curses.map((c) => c.id).sort()).toEqual(["corrosao", "fardo", "pavor"]);
    for (const c of curses) expect(c.keywords).toContain("unplayable");
    expect(curse("fardo").effects).toEqual([]);
    expect(curse("corrosao").onTurnEndInHand).toEqual([{ type: "loseHp", amount: 1 }]);
    expect(curse("pavor").onDraw).toEqual([{ type: "applyStatus", status: "weak", amount: 1, to: "self" }]);
    for (let seed = 1; seed <= 40; seed++) {
      const run = createRun(C, { seed, character: "guerreiro" });
      const room = run.map.floors[0]![0]!;
      const pos = { floor: 1, index: 0 };
      const s = createCombat(C, { seed, character: "guerreiro", encounter: room.encounter! }).state;
      const won = finishCombat(C, { ...run, position: pos, path: [pos], phase: "combat" }, { ...s, phase: "won" });
      for (const id of won.reward!.cards) expect(C.cards[id]!.type).not.toBe("curse");
    }
  });

  it("Fardo só ocupa espaço na mão: não se joga e não faz nada", () => {
    let s = withHand(open("slime-verde").state, ["fardo", "golpe"], 3);
    expect(() => playCard(C, s, 0)).toThrow(/injogável/);
    expect(legalActions(C, s).filter((a) => a.type === "playCard")).toEqual([{ type: "playCard", handIndex: 1, targetIndex: 0 }]);
    const hp = s.player.hp;
    s.enemies[0]!.nextAction = "golpe"; // Slime: ataca 5
    s = endTurn(C, s).state;
    expect(s.player.hp).toBe(hp - 5); // o Fardo não custa vida: só o ataque do inimigo
    expect(s.discardPile.some((c) => c.id === "fardo") || s.hand.some((c) => c.id === "fardo")).toBe(true);
  });

  it("Corrosão: na mão ao fim do turno, perde 1 de vida (ignora bloqueio); descartada antes não", () => {
    let s = withHand(open("slime-verde").state, ["corrosao", "defesa"], 3);
    s.player.block = 50;
    s.enemies[0]!.nextAction = "golpe"; // o ataque é absorvido pelo bloqueio
    const r = endTurn(C, s);
    expect(r.events).toContainEqual({ type: "hpLoss", target: "player", amount: 1, hp: s.player.hp - 1, fonte: { nome: "Corrosão", tipo: "carta", id: "corrosao" } });
    expect(r.state.player.hp).toBe(s.player.hp - 1);
    const two = withHand(open("slime-verde").state, ["corrosao", "corrosao"], 3);
    two.player.block = 50;
    expect(endTurn(C, two).state.player.hp).toBe(two.player.hp - 2);
  });

  it("Pavor: ao ser comprada, recebe 1 de Fraco; parada na pilha não faz nada", () => {
    const base = open("slime-verde", 1, { deck: ["golpe", "golpe", "golpe", "golpe", "golpe", "golpe", "pavor"] }).state;
    // com 7 cartas e mão de 5, o Pavor pode ou não ter entrado na mão; confere as duas situações
    const inHand = base.hand.some((c) => c.id === "pavor");
    expect(base.player.statuses.weak ?? 0).toBe(inHand ? 1 : 0);
    const forced = open("slime-verde", 1, { deck: ["pavor", "pavor", "pavor", "pavor", "pavor", "pavor"] }).state;
    expect(forced.hand.filter((c) => c.id === "pavor")).toHaveLength(5);
    expect(forced.player.statuses.weak).toBe(5);
    expect(open("slime-verde", 1, { deck: ["golpe"] }).state.player.statuses.weak).toBeUndefined();
  });

  it("Pavor posto na pilha pela Bruxa só pesa quando é comprado", () => {
    const s = open("bruxa", 2).state;
    expect(s.player.statuses.weak).toBeUndefined();
    const withPavor = JSON.parse(JSON.stringify(s)) as CombatState;
    withPavor.enemies[0]!.nextAction = "pavor";
    withPavor.drawPile = [{ uid: 7001, id: "golpe" }, { uid: 7002, id: "golpe" }];
    withPavor.discardPile = [];
    const r = endTurn(C, withPavor);
    expect(r.events.filter((e) => e.type === "addCard")).toHaveLength(1);
    // a pilha tinha 3 cartas e a mão do turno seguinte compra todas: o Pavor entra e dá Fraco
    expect(r.state.hand.some((c) => c.id === "pavor")).toBe(true);
    expect(r.state.player.statuses.weak).toBe(1);
  });
});

describe("escala por ato", () => {
  it("a fórmula: vida × (1 + 0,25 × (ato − 1)) e dano × (1 + 0,15 × (ato − 1))", () => {
    expect(actScale(1)).toEqual({ hp: 1, dmg: 1 });
    expect(actScale(2).hp).toBe(1.25);
    expect(actScale(2).dmg).toBeCloseTo(1.15);
    expect(actScale(3).hp).toBe(1.5);
    expect(actScale(3).dmg).toBeCloseTo(1.3);
  });

  it("inimigo do próprio ato não escala; reaproveitado, sim (vida arredondada para baixo)", () => {
    expect(spawnEnemy(C.enemies["esqueleto"]!, 1, 1, 0)).toMatchObject({ maxHp: 20, dmgScale: 1 });
    expect(spawnEnemy(C.enemies["esqueleto"]!, 2, 1, 0)).toMatchObject({ maxHp: 25, hp: 25 });
    expect(spawnEnemy(C.enemies["esqueleto"]!, 2, 1, 0).dmgScale).toBeCloseTo(1.15);
    expect(spawnEnemy(C.enemies["esqueleto"]!, 3, 1, 0)).toMatchObject({ maxHp: 30 });
    expect(spawnEnemy(C.enemies["goblin"]!, 3, 1, 0).maxHp).toBe(21);
    expect(spawnEnemy(C.enemies["slime-verde"]!, 2, 1, 0).maxHp).toBe(15);
    // nativo do ato 2 em um combate do ato 2: sem escala; no ato 3: com escala
    expect(spawnEnemy(C.enemies["zumbi"]!, 2, 1, 0)).toMatchObject({ maxHp: 36, dmgScale: 1 });
    expect(spawnEnemy(C.enemies["zumbi"]!, 3, 1, 0).maxHp).toBe(54);
    expect(spawnEnemy(C.enemies["dragao-do-cume"]!, 3, 1, 0)).toMatchObject({ maxHp: 300, dmgScale: 1 });
  });

  it("no combate: a vida muda no ato 3 para os reaproveitados e o dano dos ataques também", () => {
    const a1 = open("goblin", 1).state;
    const a3 = open("goblin", 3).state;
    expect(a1.enemies[0]!.maxHp).toBe(14);
    expect(a3.enemies[0]!.maxHp).toBe(21);
    // Ataque 6 do Goblin: 6 no ato 1, floor(6 × 1,3) = 7 no ato 3 (a intenção mostra o valor já escalado)
    a1.enemies[0]!.nextAction = "golpe";
    a3.enemies[0]!.nextAction = "golpe";
    expect(getIntent(C, a1, 0).damage).toBe(6);
    expect(getIntent(C, a3, 0).damage).toBe(7);
    const hit = (s: CombatState) => {
      const t = JSON.parse(JSON.stringify(s)) as CombatState;
      t.player.block = 0;
      return t.player.hp - endTurn(C, t).state.player.hp;
    };
    expect(hit(a1)).toBe(6);
    expect(hit(a3)).toBe(7);
  });

  it("o bloqueio dos inimigos não é escalado, só vida e dano", () => {
    const s = open("goblin", 3).state;
    const guard = C.enemies["goblin"]!.actions.find((a) => a.intent === "defend")!;
    s.enemies[0]!.nextAction = guard.id;
    const amount = (guard.effects[0] as { amount: number }).amount;
    expect(endTurn(C, JSON.parse(JSON.stringify(s)) as CombatState).state.enemies[0]!.block).toBe(amount); // 5, não 6
  });

  it("golpes múltiplos escalam por golpe (Rajada do Rei Ogro: 8 × 3 → 10 × 3 no ato 3)", () => {
    const s = open("rei-ogro", 3).state;
    s.enemies[0]!.nextAction = "rajada";
    expect(getIntent(C, s, 0)).toMatchObject({ damage: 10, hits: 3 });
  });

  it("o ato do combate vem da run", () => {
    const run = createRun(C, { seed: 1, character: "guerreiro" });
    const pos = { floor: 1, index: 0 };
    const inCombat = (act: number) => ({ ...run, act, position: pos, path: [pos], phase: "combat" as const });
    expect(combatOptions(C, inCombat(1)).act).toBe(1);
    expect(combatOptions(C, inCombat(3)).act).toBe(3);
    expect(createCombat(C, combatOptions(C, inCombat(3))).state.act).toBe(3);
  });
});

describe("invocação de inimigos", () => {
  it("Necromante invoca 1 Esqueleto no 1º turno, e nunca passa de 2 vivos", () => {
    let s = open("necromante", 2).state;
    expect(names(s)).toEqual(["necromante"]);
    expect(s.enemies[0]!.nextAction).toBe("invocar");
    const peak: number[] = [];
    for (let turn = 0; turn < 12; turn++) {
      s = pass(s, 1);
      peak.push(alive(s, "esqueleto").length);
    }
    expect(Math.max(...peak)).toBe(2);
    expect(peak[0]).toBe(1);
  });

  it("o invocado entra com a escala do ato e só age a partir do turno seguinte", () => {
    let s = open("necromante", 2).state;
    const r = endTurn(C, JSON.parse(JSON.stringify(s)) as CombatState);
    const summon = r.events.find((e) => e.type === "summon");
    expect(summon).toMatchObject({ type: "summon", index: 1, enemy: { defId: "esqueleto", hp: 25, maxHp: 25 } });
    s = r.state;
    expect(s.enemies[1]).toMatchObject({ summoned: true, spawnTurn: 1, history: [] });
    // anunciou a 1ª ação (Golpe 7, escalado ×1,15 = 8) e ainda não agiu
    expect(s.enemies[1]!.nextAction).toBe("golpe");
    expect(getIntent(C, s, 1).damage).toBe(8);
    expect(r.events.filter((e) => e.type === "enemyAction" && e.enemy === 1)).toHaveLength(0);
    const t2 = endTurn(C, JSON.parse(JSON.stringify(s)) as CombatState);
    expect(t2.events.filter((e) => e.type === "enemyAction" && e.enemy === 1)).toHaveLength(1);
  });

  it("o evento 'summon' leva o espaço e os dados do novo inimigo", () => {
    const s = open("necromante", 2).state;
    const r = endTurn(C, s);
    expect(r.events.find((e) => e.type === "summon")).toMatchObject({ index: 1, enemy: { name: "Esqueleto" } });
    expect(r.events.findIndex((e) => e.type === "summon")).toBeLessThan(r.events.findIndex((e) => e.type === "intent" && e.enemy === 1));
  });

  it("o espaço de um invocado morto é reaproveitado (a lista não cresce sem limite)", () => {
    let s = open("necromante", 2).state;
    s = pass(s, 1);
    expect(s.enemies).toHaveLength(2);
    s.enemies[1]!.hp = 0; // o Esqueleto morreu
    const uidBefore = s.enemies[1]!.uid;
    s.enemies[0]!.nextAction = "invocar";
    s = pass(s, 1);
    expect(s.enemies).toHaveLength(2);
    expect(s.enemies[1]!.hp).toBeGreaterThan(0);
    expect(s.enemies[1]!.uid).not.toBe(uidBefore);
    for (let i = 0; i < 30; i++) s = pass(s, 1);
    expect(s.enemies.length).toBeLessThanOrEqual(MAX_ENEMIES);
    expect(alive(s, "esqueleto").length).toBeLessThanOrEqual(2);
  });

  it("o máximo vale por tipo: com 2 Esqueletos vivos, invocar não faz nada", () => {
    let s = open("necromante", 2).state;
    s = pass(s, 4); // invocar, Fraco, ataque, invocar de novo
    expect(alive(s, "esqueleto")).toHaveLength(2);
    s.enemies[0]!.nextAction = "invocar";
    const r = endTurn(C, JSON.parse(JSON.stringify(s)) as CombatState);
    expect(r.events.filter((e) => e.type === "summon")).toHaveLength(0);
    expect(alive(r.state, "esqueleto")).toHaveLength(2);
  });

  it("Senhor da Cripta: invoca 2 Esqueletos por ciclo, sem passar de 4 vivos nem de 5 espaços", () => {
    let s = open("senhor-da-cripta", 2).state;
    expect(s.enemies[0]).toMatchObject({ maxHp: 200, nextAction: "chamar" });
    s = pass(s, 1);
    expect(alive(s, "esqueleto")).toHaveLength(2);
    for (let i = 0; i < 20; i++) {
      s = pass(s, 1);
      expect(alive(s, "esqueleto").length).toBeLessThanOrEqual(4);
      expect(s.enemies.length).toBeLessThanOrEqual(MAX_ENEMIES);
    }
    expect(MAX_ENEMIES).toBe(5);
  });

  it("não há invocação além dos espaços da luta, mesmo com max alto", () => {
    const raw = JSON.parse(JSON.stringify(rawContent)) as typeof rawContent;
    const lord = raw.enemies.find((e) => e.id === "senhor-da-cripta")!;
    lord.actions.find((a) => a.id === "chamar")!.effects = [{ type: "summon", enemy: "esqueleto", count: 3, max: 50 }];
    const big = buildContent(raw);
    let s = createCombat(big, { seed: 1, character: "guerreiro", encounter: "senhor-da-cripta", act: 2 }).state;
    for (let i = 0; i < 6; i++) {
      s = JSON.parse(JSON.stringify(s)) as CombatState;
      s.player.hp = s.player.maxHp = 9999;
      s = endTurn(big, s).state;
      expect(s.enemies.length).toBeLessThanOrEqual(MAX_ENEMIES);
    }
    expect(alive(s, "esqueleto").length).toBe(4);
  });

  it("Senhor da Cripta, fase 2 (abaixo de 50%): anuncia Fúria, depois Peste, Lâmina dupla e invoca 1", () => {
    let s = open("senhor-da-cripta", 2).state;
    s.enemies[0]!.hp = 99; // menos de 50% de 200
    const first = applyAction(C, withHand(s, ["golpe"], 3), { type: "playCard", handIndex: 0, targetIndex: 0 });
    s = first.state;
    expect(s.enemies[0]!.phase).toBe(1);
    expect(first.events).toContainEqual({ type: "phase", enemy: 0, phase: 1 });
    expect(s.enemies[0]!.nextAction).toBe("furia");
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      s = pass(s, 1);
      seen.push(s.enemies[0]!.history.at(-1)!);
    }
    expect(seen).toEqual(["furia", "peste", "lamina-dupla", "chamar-um"]);
    expect(s.enemies[0]!.statuses.strength).toBe(3);
    expect(s.player.statuses.poison).toBeGreaterThan(0);
  });

  it("o Senhor da Cripta e o Necromante invocam o mesmo Esqueleto do ato 1 (escalado)", () => {
    expect(C.enemies["esqueleto"]!.act ?? 1).toBe(1);
    const s = pass(open("senhor-da-cripta", 2).state, 1);
    expect(s.enemies[1]!.maxHp).toBe(25);
  });

  it("as ações de invocação validam: só inimigos, inimigo existente, max >= count", () => {
    const bad = (f: (r: typeof rawContent) => void) => () => {
      const r = JSON.parse(JSON.stringify(rawContent)) as typeof rawContent;
      f(r);
      buildContent(r);
    };
    const nec = (r: typeof rawContent) => r.enemies.find((e) => e.id === "necromante")!.actions.find((a) => a.id === "invocar")!;
    expect(bad((r) => { nec(r).effects = [{ type: "summon", enemy: "nada", count: 1, max: 2 }]; })).toThrow(/summon: inimigo "nada"/);
    expect(bad((r) => { nec(r).effects = [{ type: "summon", enemy: "esqueleto", count: 3, max: 2 }]; })).toThrow(/summon.max/);
    expect(bad((r) => { nec(r).effects = [{ type: "summon", enemy: "esqueleto", count: 0, max: 2 }]; })).toThrow(/summon.count/);
    expect(bad((r) => { r.cards.find((c) => c.id === "golpe")!.effects.push({ type: "summon", enemy: "esqueleto", count: 1, max: 1 }); })).toThrow(/só inimigos invocam/);
  });
});

describe("dados dos atos 2 e 3", () => {
  const E = (id: string) => C.enemies[id]!;
  const dmgOf = (enemy: string, action: string) => {
    const e = E(enemy).actions.find((a) => a.id === action)!.effects.find((x) => x.type === "damage") as { amount: number; hits?: number };
    return [e.amount, e.hits ?? 1];
  };

  it("três atos, com 12, 14 e 15 andares", () => {
    expect(C.acts.map((a) => a.floors)).toEqual([12, 14, 15]);
    expect(C.acts.map((a) => a.name)).toEqual(["Ruínas Esquecidas", "Catacumbas", "Cume do Dragão"]);
    expect(C.acts.map((a) => a.restFloor)).toEqual([11, 13, 14]);
    expect(C.acts.map((a) => a.boss)).toEqual(["rei-ogro", "senhor-da-cripta", "dragao-do-cume"]);
  });

  it("ato 2: vida e grupos do documento", () => {
    expect(["rato-gigante", "aranha", "zumbi", "cavaleiro-caido", "necromante", "gargula"].map((id) => E(id).maxHp)).toEqual([30, 28, 36, 48, 36, 55]);
    expect(["cavaleiro-negro", "bruxa", "golem-de-pedra", "senhor-da-cripta"].map((id) => E(id).maxHp)).toEqual([80, 66, 90, 200]);
    const enemiesOf = (ids: string[]) => ids.flatMap((id) => C.encounters[id]!.enemies);
    expect(new Set(enemiesOf(C.acts[1]!.easy))).toEqual(new Set(["rato-gigante", "aranha", "zumbi"]));
    expect(new Set(enemiesOf(C.acts[1]!.hard))).toEqual(new Set(["cavaleiro-caido", "necromante", "gargula", "zumbi"]));
    expect(C.acts[1]!.elites).toEqual(["cavaleiro-negro", "bruxa", "golem-de-pedra"]);
  });

  it("ato 2: ações do documento", () => {
    expect(E("rato-gigante").behavior).toMatchObject({ order: ["mordida", "investida"] });
    expect([dmgOf("rato-gigante", "mordida"), dmgOf("rato-gigante", "investida")]).toEqual([[8, 1], [10, 1]]);
    expect(E("rato-gigante").actions[0]!.effects[1]).toEqual({ type: "applyStatus", status: "weak", amount: 1 });
    expect(E("aranha").actions[0]!.effects).toEqual([{ type: "damage", amount: 7 }, { type: "applyStatus", status: "poison", amount: 3 }]);
    expect([dmgOf("zumbi", "pancada"), dmgOf("zumbi", "pancada-forte")]).toEqual([[10, 1], [12, 1]]);
    expect([dmgOf("cavaleiro-caido", "duplo"), dmgOf("cavaleiro-caido", "estocada")]).toEqual([[8, 2], [14, 1]]);
    expect([dmgOf("gargula", "garra"), dmgOf("gargula", "mergulho")]).toEqual([[14, 1], [10, 1]]);
    expect(E("necromante").behavior).toMatchObject({ order: ["invocar", "maldizer", "raio-sombrio"] });
    expect(E("necromante").actions[0]!.effects).toEqual([{ type: "summon", enemy: "esqueleto", count: 1, max: 2 }]);
    expect([dmgOf("cavaleiro-negro", "golpe"), dmgOf("cavaleiro-negro", "triplo")]).toEqual([[16, 1], [8, 3]]);
    expect(E("bruxa").behavior).toMatchObject({ order: ["veneno", "pavor", "raio"] });
    expect(E("bruxa").actions[1]!.effects).toEqual([{ type: "addCard", card: "pavor", count: 1, to: "drawPile" }]);
    expect(E("golem-de-pedra").behavior).toMatchObject({ order: ["preparar", "preparar-mais", "esmagar"] });
    expect(E("golem-de-pedra").actions.slice(0, 2).every((a) => a.effects.length === 0 && a.text)).toBe(true);
    expect(dmgOf("golem-de-pedra", "esmagar")).toEqual([30, 1]);
  });

  it("Golem de Pedra: dois turnos preparando (sem atacar) e depois 30 de dano", () => {
    let s = open("golem-de-pedra", 2).state;
    s.player.hp = s.player.maxHp = 500;
    const lost: number[] = [];
    for (let i = 0; i < 3; i++) {
      const next = endTurn(C, JSON.parse(JSON.stringify(s)) as CombatState).state;
      lost.push(s.player.hp - next.player.hp);
      s = next;
    }
    expect(lost).toEqual([0, 0, 30]);
  });

  it("Senhor da Cripta: fase 1 em ciclo (invocar, Fraco, ataque 14)", () => {
    const lord = E("senhor-da-cripta");
    expect(lord.behavior).toEqual({ type: "cycle", order: ["chamar", "maldicao", "golpe"] });
    expect(lord.phases).toEqual([{ whenHpBelow: 0.5, behavior: { type: "cycle", order: ["peste", "lamina-dupla", "chamar-um"], intro: ["furia"] } }]);
    expect(dmgOf("senhor-da-cripta", "golpe")).toEqual([14, 1]);
    expect(dmgOf("senhor-da-cripta", "lamina-dupla")).toEqual([10, 2]);
  });

  it("ato 3: inimigos novos, elites e o Dragão do Cume", () => {
    expect([E("cavaleiro-de-fogo").maxHp, E("mago-das-tempestades").maxHp, E("ogro-ancestral").maxHp, E("guardiao-do-cume").maxHp, E("dragao-do-cume").maxHp])
      .toEqual([70, 60, 120, 100, 300]);
    expect(E("cavaleiro-de-fogo").actions[0]!.effects).toEqual([
      { type: "damage", amount: 14 }, { type: "addCard", card: "queimadura", count: 1, to: "drawPile" },
    ]);
    expect([dmgOf("cavaleiro-de-fogo", "lamina-rubra"), dmgOf("mago-das-tempestades", "relampago")]).toEqual([[18, 1], [12, 1]]);
    expect([dmgOf("ogro-ancestral", "golpe"), dmgOf("ogro-ancestral", "pisada"), dmgOf("guardiao-do-cume", "lancas")]).toEqual([[20, 1], [14, 1], [12, 2]]);
    expect(C.acts[2]!.elites).toEqual(["ogro-ancestral", "guardiao-do-cume"]);
    const hard = C.acts[2]!.hard.flatMap((id) => C.encounters[id]!.enemies);
    expect(hard).toEqual(expect.arrayContaining(["cavaleiro-de-fogo", "mago-das-tempestades"]));
    // os inimigos dos atos 1 e 2 voltam
    expect(new Set(C.acts[2]!.easy.concat(C.acts[2]!.hard).flatMap((id) => C.encounters[id]!.enemies.map((e) => E(e).act ?? 1)))).toEqual(new Set([1, 2, 3]));
  });

  it("Dragão do Cume: fase 1 em ciclo; fase 2 abaixo de 50% anuncia a Fúria antes e depois ataca 12 × 3 com sopro de 25", () => {
    const dragon = E("dragao-do-cume");
    expect(dragon.behavior).toEqual({ type: "cycle", order: ["garra", "escamas", "sopro"] });
    expect(dragon.actions.find((a) => a.id === "sopro")!.effects).toEqual([
      { type: "damage", amount: 10, area: true }, { type: "addCard", card: "queimadura", count: 1, to: "drawPile" },
    ]);
    expect(dmgOf("dragao-do-cume", "garra")).toEqual([18, 1]);
    expect(dragon.phases![0]).toEqual({ whenHpBelow: 0.5, behavior: { type: "cycle", order: ["rajada", "rajada", "sopro-infernal"], intro: ["furia-do-dragao"] } });
    expect(dmgOf("dragao-do-cume", "rajada")).toEqual([12, 3]);
    expect(dmgOf("dragao-do-cume", "sopro-infernal")).toEqual([25, 1]);
    let s = withHand(open("dragao-do-cume", 3).state, ["golpe"], 3);
    s.enemies[0]!.hp = 151;
    const r = playCard(C, s, 0, 0);
    expect(r.state.enemies[0]!.phase).toBe(1);
    expect(r.state.enemies[0]!.nextAction).toBe("furia-do-dragao"); // anunciada antes de acontecer
    expect(getIntent(C, r.state, 0).kind).toBe("buff");
    s = pass(r.state, 1);
    expect(s.enemies[0]!.statuses.strength).toBe(4);
    expect(s.enemies[0]!.nextAction).toBe("rajada");
  });

  it("recompensas de ouro por ato", () => {
    expect(C.acts.map((a) => a.gold)).toEqual([
      { normal: [10, 20], elite: [25, 35], boss: [60, 80] },
      { normal: [15, 25], elite: [30, 40], boss: [80, 100] },
      { normal: [20, 30], elite: [35, 50], boss: [0, 0] },
    ]);
  });
});

describe("mapas dos atos 2 e 3", () => {
  for (const act of [2, 3]) {
    const cfg = C.acts[act - 1]!;
    const maps = Array.from({ length: 150 }, (_, i) => generateMap(C, act, i + 1));
    const all = (m: (typeof maps)[number]) => m.floors.flat();

    it(`ato ${act}: ${cfg.floors} andares, 2 a 4 salas, chefe único no último`, () => {
      for (const m of maps) {
        expect(m.floors).toHaveLength(cfg.floors);
        for (const f of m.floors.slice(0, -1)) expect(f.length >= 2 && f.length <= 4).toBe(true);
        expect(m.floors.at(-1)).toHaveLength(1);
        expect(m.floors.at(-1)![0]).toMatchObject({ type: "boss", encounter: cfg.boss });
      }
    });

    it(`ato ${act}: andar 1 combate, fogueira antes do chefe, elites do andar 5 (no máximo 2), pelo menos 2 fogueiras a mais`, () => {
      for (const m of maps) {
        expect(m.floors[0]!.every((n) => n.type === "combat")).toBe(true);
        expect(m.floors[cfg.restFloor - 1]!.every((n) => n.type === "rest")).toBe(true);
        const elites = all(m).filter((n) => n.type === "elite");
        expect(elites.length).toBeLessThanOrEqual(2);
        expect(elites.every((n) => n.floor >= 5 && cfg.elites.includes(n.encounter!))).toBe(true);
        expect(all(m).filter((n) => n.type === "rest" && n.floor < cfg.restFloor).length).toBeGreaterThanOrEqual(2);
        const events = all(m).filter((n) => n.type === "event");
        expect(events.length >= 3 && events.length <= 4 && events.every((n) => n.floor >= 2)).toBe(true);
        expect(all(m).filter((n) => n.type === "treasure").length).toBeLessThanOrEqual(1);
      }
    });

    it(`ato ${act}: todos os caminhos chegam ao chefe, e os combates usam os grupos do ato`, () => {
      for (const m of maps) {
        const reach = (f: number, i: number): boolean => {
          const node = m.floors[f - 1]![i]!;
          return f === cfg.floors ? node.type === "boss" : node.next.length > 0 && node.next.every((j) => reach(f + 1, j));
        };
        expect(m.floors[0]!.every((_, i) => reach(1, i))).toBe(true);
        for (const n of all(m).filter((x) => x.type === "combat")) {
          const pool = n.floor <= cfg.easyFloors[1] ? cfg.easy : cfg.hard;
          expect(pool).toContain(n.encounter);
        }
      }
    });
  }

  it("a mesma semente dá o mesmo mapa em cada ato; atos diferentes têm mapas diferentes", () => {
    for (const act of [1, 2, 3]) expect(generateMap(C, act, 5)).toEqual(generateMap(C, act, 5));
    expect(generateMap(C, 2, 5)).not.toEqual(generateMap(C, 3, 5));
    expect(() => generateMap(C, 4, 5)).toThrow(/Ato 4/);
  });

  it("a run gera os três mapas com a semente, e o do ato 1 é o de sempre", () => {
    const run = createRun(C, { seed: 11, character: "guerreiro" });
    expect(run.act).toBe(1);
    expect(run.map.floors).toHaveLength(12);
    expect(run.nextMaps.map((m) => m.floors.length)).toEqual([14, 15]);
    expect(run).toEqual(createRun(C, { seed: 11, character: "guerreiro" }));
  });
});

describe("passagem entre atos", () => {
  const bossRoom = (run: RunState): RunState => {
    const floors = run.map.floors.length;
    const pos = { floor: floors, index: 0 };
    return { ...run, position: pos, path: [pos], phase: "combat" };
  };
  const winBoss = (run: RunState, hp = run.hp): RunState => {
    const r = bossRoom(run);
    const s = createCombat(C, { seed: 1, character: "guerreiro", encounter: C.acts[r.act - 1]!.boss, act: r.act }).state;
    return finishCombat(C, r, { ...s, phase: "won", player: { ...s.player, hp }, potions: r.potions });
  };
  const rich = (run: RunState): RunState => ({
    ...run, hp: 40, gold: 321, potions: ["pocao-de-cura", "frasco-de-fogo"], relics: [...run.relics, "ampulheta", "dente-de-ogro"],
    deck: [...run.deck, { uid: 100, id: "pancada+" }, { uid: 101, id: "corrosao" }], nextUid: 102,
  });

  it("vencer o chefe cura 30% da vida máxima, sem passar do máximo", () => {
    expect(winBoss(rich(createRun(C, { seed: 2, character: "guerreiro" })), 40).hp).toBe(40 + Math.floor(HP_GUERREIRO * 0.3));
    expect(winBoss(createRun(C, { seed: 2, character: "guerreiro" }), 70).hp).toBe(HP_GUERREIRO);
  });

  it("ao resolver a recompensa, o ato seguinte começa: mapa novo, sem posição, andar 1 à escolha", () => {
    const run = skipCard(winBoss(rich(createRun(C, { seed: 2, character: "guerreiro" }))));
    expect(run.act).toBe(2);
    expect(run.phase).toBe("map");
    expect(run.position).toBeNull();
    expect(run.path).toEqual([]);
    expect(run.map.floors).toHaveLength(14);
    expect(run.nextMaps).toHaveLength(1);
    expect(run.nextMaps[0]!.floors).toHaveLength(15);
  });

  it("baralho, relíquias, poções, ouro e vida seguem para o ato seguinte", () => {
    const before = winBoss(rich(createRun(C, { seed: 2, character: "guerreiro" })));
    const after = claimCard(before, 0);
    expect(after.deck).toEqual([...before.deck, { uid: before.nextUid, id: before.reward!.cards[0]! }]);
    expect(after.relics).toEqual(before.relics);
    expect(after.potions).toEqual(["pocao-de-cura", "frasco-de-fogo"]);
    expect(after.gold).toBe(before.gold);
    expect(after.hp).toBe(before.hp);
    expect(after.maxHp).toBe(HP_GUERREIRO);
    expect(after.fights).toBe(before.fights);
    expect(after.seenEvents).toEqual(before.seenEvents);
    expect(after.removals).toBe(before.removals);
  });

  it("a poção que o chefe soltou ainda pode ser pega já no mapa do ato seguinte", () => {
    const always = buildContent({ ...rawContent, run: { ...C.run, potionChance: { normal: 1, elite: 1, boss: 1 } } });
    const run = createRun(always, { seed: 3, character: "guerreiro" });
    const r = bossRoom(run);
    const s = createCombat(always, { seed: 1, character: "guerreiro", encounter: "rei-ogro" }).state;
    const reward = finishCombat(always, r, { ...s, phase: "won" });
    expect(reward.reward!.potion).not.toBeNull();
    const next = skipCard(reward);
    expect(next.act).toBe(2);
    expect(next.reward!.potion).toBe(reward.reward!.potion);
  });

  it("o ato 2 usa o ouro do ato 2 e o ato 3 o do ato 3 (combate e elite)", () => {
    const base = createRun(C, { seed: 4, character: "guerreiro" });
    for (const [act, normal, elite] of [[2, [15, 25], [30, 40]], [3, [20, 30], [35, 50]]] as const) {
      const run = { ...base, act } as RunState;
      const seen = { normal: new Set<number>(), elite: new Set<number>() };
      for (let seed = 1; seed <= 60; seed++) {
        const g = (kind: "combat" | "elite") => {
          const pos = { floor: 1, index: 0 };
          const m = JSON.parse(JSON.stringify({ ...run, seed, rng: { state: seed * 7919 } })) as RunState;
          m.map.floors[0]![0]!.type = kind;
          m.map.floors[0]![0]!.encounter = kind === "elite" ? "capitao-esqueleto" : "slime-verde";
          const s = createCombat(C, { seed: 1, character: "guerreiro", encounter: m.map.floors[0]![0]!.encounter!, act }).state;
          return finishCombat(C, { ...m, position: pos, path: [pos], phase: "combat" }, { ...s, phase: "won" }).reward!.gold;
        };
        seen.normal.add(g("combat"));
        seen.elite.add(g("elite"));
      }
      expect(Math.min(...seen.normal)).toBeGreaterThanOrEqual(normal[0]);
      expect(Math.max(...seen.normal)).toBeLessThanOrEqual(normal[1]);
      expect(Math.min(...seen.elite)).toBeGreaterThanOrEqual(elite[0]);
      expect(Math.max(...seen.elite)).toBeLessThanOrEqual(elite[1]);
      expect(Math.max(...seen.normal)).toBeGreaterThan(normal[0] + 4);
    }
  });

  it("o chefe do ato 2 dá 80 a 100 de ouro, 3 cartas raras e leva ao ato 3 com mais 30% de cura", () => {
    let run = skipCard(winBoss(createRun(C, { seed: 5, character: "guerreiro" })));
    run = { ...run, hp: 30 };
    const done = winBoss(run, 30);
    expect(done.reward!.gold).toBeGreaterThanOrEqual(80);
    expect(done.reward!.gold).toBeLessThanOrEqual(100);
    expect(done.reward!.cards).toHaveLength(3);
    expect(done.reward!.cards.every((id) => C.cards[id]!.rarity === "rare")).toBe(true);
    expect(done.hp).toBe(30 + Math.floor(HP_GUERREIRO * 0.3));
    const act3 = skipCard(done);
    expect([act3.act, act3.phase, act3.map.floors.length, act3.nextMaps.length]).toEqual([3, "map", 15, 0]);
  });

  it("vencer o chefe do ato 3 é a vitória da run: sem ouro, sem recompensa, sem próximo ato", () => {
    let run = skipCard(winBoss(createRun(C, { seed: 6, character: "guerreiro" })));
    run = skipCard(winBoss(run));
    expect(run.act).toBe(3);
    const gold = run.gold;
    const won = winBoss({ ...run, hp: 10 }, 10);
    expect(won.phase).toBe("won");
    expect(won.reward).toBeNull();
    expect(won.gold).toBe(gold);
    expect(won.fights).toBe(run.fights + 1);
    expect(() => skipCard(won)).toThrow(/fase/);
  });

  it("derrota no chefe de qualquer ato termina a run", () => {
    const s = createCombat(C, { seed: 1, character: "guerreiro", encounter: "senhor-da-cripta", act: 2 }).state;
    const run = bossRoom({ ...skipCard(winBoss(createRun(C, { seed: 6, character: "guerreiro" }))) });
    expect(finishCombat(C, run, { ...s, phase: "lost" }).phase).toBe("dead");
  });

  it("o combate seguinte já usa o ato novo (escala dos reaproveitados) e as sementes continuam", () => {
    const act2 = skipCard(winBoss(createRun(C, { seed: 7, character: "guerreiro" })));
    const room = act2.map.floors[0]![0]!;
    const entered = enterRoom(C, act2, room.index);
    const opts = (entered.phase === "combat" ? entered : null);
    expect(opts).not.toBeNull();
    const s = createCombat(C, { seed: 1, character: "guerreiro", encounter: room.encounter!, act: 2 }).state;
    expect(s.act).toBe(2);
    expect(entered.fights).toBe(act2.fights);
  });

  it("a run inteira dos três atos é JSON puro e determinística", () => {
    const a = skipCard(winBoss(createRun(C, { seed: 9, character: "guerreiro" })));
    const b = skipCard(winBoss(createRun(C, { seed: 9, character: "guerreiro" })));
    expect(a).toEqual(b);
    expect(JSON.parse(JSON.stringify(a))).toEqual(a);
  });
});
