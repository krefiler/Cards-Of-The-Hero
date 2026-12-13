import { describe, expect, it } from "vitest";
import { RELIC_LIMITS } from "../src/engine/actions";
import { applyAction, buildContent, claimRelic, createCombat, createRun, finishCombat, type CombatState, type RunState } from "../src/engine";
import { bossRelicPool, relicPool } from "../src/engine/runutil";
import { content as real, rawContent } from "../src/data";

/** Joga a carta da mão (a primeira com este id) no inimigo 0. */
const jogar = (s: CombatState, id: string) => {
  const i = s.hand.findIndex((c) => c.id === id);
  if (i < 0) throw new Error("carta fora da mão: " + id);
  return applyAction(real, s, { type: "playCard", handIndex: i, targetIndex: 0 });
};
const relicas = (ids: string[], character = "guerreiro") => [real.characters[character]!.startingRelic!, ...ids];

describe("relíquias novas: catálogo", () => {
  it("58 novas: 16 comuns, 25 incomuns, 12 raras e 5 de chefe; 24 de classe", () => {
    const all = Object.values(real.relics);
    const novas = all.slice(19);
    expect(novas).toHaveLength(58);
    const n = (r: string) => novas.filter((x) => x.rarity === r).length;
    expect([n("common"), n("uncommon"), n("rare"), n("boss")]).toEqual([16, 25, 12, 5]);
    expect(novas.filter((x) => x.character).length).toBe(24);
    for (const c of Object.keys(real.characters)) expect(novas.filter((x) => x.character === c).length, c).toBeGreaterThanOrEqual(2);
  });

  it("validação: personagem inexistente, pickup sem gainMaxHp, cardNumber fora de cardPlayed, encounter inválido", () => {
    const com = (r: object) => () => buildContent({ ...rawContent, relics: [...rawContent.relics, { id: "x", name: "X", rarity: "common", triggers: [], ...r }] } as never);
    expect(com({ character: "ninguem", triggers: [{ on: "combatStart", effects: [{ type: "block", amount: 1 }] }] })).toThrow(/personagem "ninguem"/);
    expect(com({ triggers: [{ on: "pickup", effects: [{ type: "heal", amount: 1 }] }] })).toThrow(/gainMaxHp/);
    expect(com({ triggers: [{ on: "combatStart", effects: [{ type: "gainMaxHp", amount: 1 }] }] })).toThrow(/gainMaxHp/);
    expect(com({ triggers: [{ on: "turnStart", cardNumber: 2, effects: [{ type: "draw", amount: 1 }] }] })).toThrow(/cardNumber/);
    expect(com({ triggers: [{ on: "combatEnd", encounter: "chefao", effects: [{ type: "heal", amount: 1 }] }] })).toThrow(/encounter/);
    expect(com({})).toThrow(/sem gatilhos/);
    expect(com({ modifiers: [{ type: "maxHp", amount: 5 }] })).toThrow(/não vale em relíquias/);
    expect(com({ modifiers: [{ type: "shopDiscount", amount: 0.1 }] })).not.toThrow();
  });
});

describe("relíquias de classe (campo character)", () => {
  it("o pool de cada classe só tem as genéricas e as dela, nunca as de chefe", () => {
    for (const c of Object.keys(real.characters)) {
      const pool = relicPool(real, createRun(real, { seed: 1, character: c }));
      expect(pool.every((r) => r.character === undefined || r.character === c), c).toBe(true);
      expect(pool.some((r) => r.character === c), c).toBe(true);
      expect(pool.some((r) => r.rarity === "boss" || r.rarity === "starter"), c).toBe(false);
    }
  });
});

describe("relíquia de chefe", () => {
  const venceChefe = (seed: number): RunState => {
    const run = createRun(real, { seed, character: "guerreiro" });
    const room = run.map.floors.flat().find((n) => n.type === "boss")!;
    const pos = { floor: room.floor, index: room.index };
    const s = createCombat(real, { seed: 1, character: "guerreiro", encounter: room.encounter!, kind: "boss" }).state;
    return finishCombat(real, { ...run, position: pos, path: [pos], phase: "combat" }, { ...s, phase: "won" });
  };

  it("o chefe do ato 1 oferece 1 relíquia de chefe, que só entra ao pegar", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const after = venceChefe(seed);
      const id = after.reward!.relic!;
      expect(real.relics[id]!.rarity).toBe("boss");
      expect(after.relics).not.toContain(id);
      expect(claimRelic(after, real).relics).toContain(id);
    }
  });

  it("sem relíquias de chefe sobrando, não oferece nenhuma", () => {
    const run = createRun(real, { seed: 1, character: "guerreiro" });
    const todas = bossRelicPool(real, run).map((r) => r.id);
    expect(todas).toHaveLength(5);
    expect(bossRelicPool(real, { ...run, relics: [...run.relics, ...todas] })).toEqual([]);
  });

  it("Coração do Colosso: ao pegar, ganha vida máxima e atual (gancho pickup)", () => {
    const after = venceChefe(1);
    const ganho = (real.relics["coracao-do-colosso"]!.triggers.find((t) => t.on === "pickup")!.effects[0] as { amount: number }).amount;
    const r = claimRelic({ ...after, reward: { ...after.reward!, relic: "coracao-do-colosso", relicTaken: false } }, real);
    expect(r.maxHp).toBe(after.maxHp + ganho);
    expect(r.hp).toBe(after.hp + ganho);
  });
});

describe("modificadores de relíquia", () => {
  it("Selo do Mercador entra nos modificadores da run; Pena de Fênix vira o reviver do combate", () => {
    const run = createRun(real, { seed: 1, character: "guerreiro" });
    const comRelic = (id: string): RunState => claimRelic({ ...run, phase: "reward", reward: { gold: 0, cards: [], resolved: true, picked: null, potion: null, potionTaken: false, relic: id, relicTaken: false } } as RunState, real);
    expect(comRelic("selo-do-mercador").modifiers).toContainEqual({ type: "shopDiscount", amount: 0.1 });
    expect(comRelic("pena-de-fenix").modifiers.some((m) => m.type === "revive")).toBe(true);
  });
});

describe("ganchos e filtros novos", () => {
  it("encounter: Troféu de Elite cura só ao vencer elite", () => {
    for (const kind of ["elite", "normal"] as const) {
      let s = createCombat(real, { seed: 1, character: "guerreiro", encounter: "ogro", kind, relics: relicas(["trofeu-de-elite"]), deck: Array(10).fill("golpe"), hp: 40 }).state;
      s.enemies.forEach((e) => (e.hp = 1));
      const r = jogar(s, "golpe");
      expect(r.state.phase).toBe("won");
      expect(r.events.some((e) => e.type === "relic" && e.relic === "trofeu-de-elite"), kind).toBe(kind === "elite");
    }
  });

  it("cardNumber: Metrônomo compra 1 só na 3ª carta do turno", () => {
    let s = createCombat(real, { seed: 1, character: "guerreiro", encounter: "ogro", relics: relicas(["metronomo"]), deck: Array(12).fill("defesa") }).state;
    const disparos: number[] = [];
    for (let i = 1; i <= 3; i++) {
      const r = jogar(s, "defesa");
      if (r.events.some((e) => e.type === "relic" && e.relic === "metronomo")) disparos.push(i);
      s = r.state;
    }
    expect(disparos).toEqual([3]);
    expect(s.hand).toHaveLength(3);
  });

  it("potionUsed: Frasco de Sorte compra 1 e cura 4 ao usar poção", () => {
    const s = createCombat(real, { seed: 1, character: "guerreiro", encounter: "ogro", relics: relicas(["frasco-de-sorte"]), potions: ["pocao-de-escudo"], deck: Array(12).fill("defesa"), hp: 40 }).state;
    const r = applyAction(real, s, { type: "usePotion", slot: 0 });
    expect(r.events.some((e) => e.type === "relic" && e.relic === "frasco-de-sorte")).toBe(true);
    expect(r.state.hand).toHaveLength(s.hand.length + 1);
    expect(r.state.player.hp).toBe(44);
  });

  it("sacrifice: Cálice de Ossos compra 1 ao sacrificar", () => {
    const s = createCombat(real, { seed: 1, character: "necromante", encounter: "ogro", relics: relicas(["calice-de-ossos"], "necromante"), deck: Array(12).fill("sacrificio") }).state;
    expect(s.allies.length).toBeGreaterThan(0);
    const r = jogar(s, "sacrificio");
    expect(r.events.some((e) => e.type === "relic" && e.relic === "calice-de-ossos")).toBe(true);
    expect(r.state.hand).toHaveLength(s.hand.length);
  });
});

describe("travas contra combos sem fim (relíquias)", () => {
  const fimDeTurno = (s: CombatState) => applyAction(real, s, { type: "endTurn" }).state;
  it("Força vinda de relíquias: no máximo 3 por combate (Cicatriz + Cutelo + Tomo + Luva + Cálice)", () => {
    const ids = ["cicatriz-de-guerra", "cutelo-sedento", "tomo-ritual", "luva-de-couro-cru", "calice-sombrio"];
    let s = createCombat(real, { seed: 1, character: "guerreiro", encounter: "rei-ogro", kind: "boss", relics: relicas(ids), deck: Array(12).fill("defesa"), hp: 900, maxHp: 900 }).state;
    for (let t = 0; t < 12 && s.phase === "player"; t++) {
      expect(s.player.statuses.strength ?? 0).toBeLessThanOrEqual(RELIC_LIMITS.strengthPerCombat);
      s = fimDeTurno(s);
    }
    expect(s.player.statuses.strength ?? 0).toBe(3);
  });

  it("energia vinda de relíquias: no máximo +2 por turno (Tocha, Relógio, Sino, Núcleo, Coroa e Cálice juntos)", () => {
    const ids = ["tocha-de-abertura", "relogio-de-bolso", "sino-da-torre", "nucleo-instavel", "coroa-de-ferro", "calice-sombrio"];
    let s = createCombat(real, { seed: 1, character: "mago", encounter: "rei-ogro", kind: "boss", relics: relicas(ids, "mago"), deck: Array(12).fill("barreira-arcana"), hp: 900, maxHp: 900 }).state;
    for (let t = 0; t < 8 && s.phase === "player"; t++) {
      expect(s.player.energy).toBeLessThanOrEqual(3 + RELIC_LIMITS.energyPerTurn);
      s = fimDeTurno(s);
    }
  });

  it("Lua Cheia em cadeia: a Diadema Estelar compra no máximo 1 carta por turno, mesmo com várias Luas Cheias", () => {
    let s = createCombat(real, { seed: 1, character: "bruxa_astral", encounter: "ogro", relics: relicas(["diadema-estelar"], "bruxa_astral"), deck: Array(14).fill("fulgor"), hp: 900, maxHp: 900 }).state;
    let luas = 0, diademas = 0;
    for (let k = 0; k < 12 && s.hand.some((c) => c.id === "fulgor"); k++) {
      const r = jogar(s, "fulgor");
      luas += r.events.filter((e) => e.type === "moon" && e.phase === 1).length;
      diademas += r.events.filter((e) => e.type === "relic" && e.relic === "diadema-estelar").length;
      s = r.state;
    }
    expect(luas).toBeGreaterThanOrEqual(2);
    expect(diademas).toBe(1);
  });

  it("golpes múltiplos: Manoplas dá bloqueio no máximo 3 vezes e o Estandarte 2 vezes por turno", () => {
    const ids = ["manoplas-de-bronze", "estandarte-do-cacador", "espelho-rachado"];
    let s = createCombat(real, { seed: 1, character: "assassino", encounter: "ogro", relics: relicas(ids, "assassino"), deck: Array(12).fill("as-estocada-rapida"), hp: 900, maxHp: 900 }).state;
    s.player.energy = 10;
    const conta = { "manoplas-de-bronze": 0, "estandarte-do-cacador": 0 } as Record<string, number>;
    for (let k = 0; k < 3; k++) {
      const r = jogar(s, "as-estocada-rapida");
      for (const e of r.events) if (e.type === "relic" && e.relic in conta) conta[e.relic]!++;
      s = r.state;
    }
    expect(conta).toEqual({ "manoplas-de-bronze": 3, "estandarte-do-cacador": 2 });
  });

  it("validação: relíquia não dá status que cresce sozinho, e recurso em gancho repetido exige limite", () => {
    const com = (r: object) => () => buildContent({ ...rawContent, relics: [...rawContent.relics, { id: "x", name: "X", rarity: "common", ...r }] } as never);
    expect(com({ triggers: [{ on: "combatStart", effects: [{ type: "applyStatus", status: "pain", amount: 1, to: "self" }] }] })).toThrow(/cresce sem teto/);
    expect(com({ triggers: [{ on: "attackHit", effects: [{ type: "draw", amount: 1 }] }] })).toThrow(/precisa de once, limit ou cardNumber/);
    expect(com({ triggers: [{ on: "attackHit", limit: { turn: 1 }, effects: [{ type: "draw", amount: 1 }] }] })).not.toThrow();
    expect(com({ triggers: [{ on: "attackHit", limit: { turn: 0 }, effects: [{ type: "block", amount: 1 }] }] })).toThrow(/limit/);
    expect(com({ triggers: [{ on: "fullMoon", effects: [{ type: "draw", amount: 1 }] }] })).toThrow(/precisa de once, limit ou cardNumber/);
    expect(com({ triggers: [{ on: "fullMoon", limit: { turn: 1 }, effects: [{ type: "draw", amount: 1 }] }] })).not.toThrow();
  });

  it("hpLost: Cicatriz de Guerra dá Força só na primeira perda de vida do turno", () => {
    let s = createCombat(real, { seed: 1, character: "guerreiro", encounter: "ogro", relics: relicas(["cicatriz-de-guerra", "calice-sombrio"]), deck: Array(12).fill("defesa"), hp: 900, maxHp: 900 }).state;
    expect(s.player.statuses.strength ?? 0).toBe(1); // o Cálice tirou 1 de vida no início do turno 1
    s = fimDeTurno(s);
    expect(s.player.statuses.strength ?? 0).toBeLessThanOrEqual(3);
  });
});
