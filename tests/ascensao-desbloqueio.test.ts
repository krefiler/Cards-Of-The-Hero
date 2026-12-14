// Ascensão nova (mods novos e limite de remoção na loja) e desbloqueio de relíquias por Ascensão e herói.
import { describe, expect, it } from "vitest";
import {
  ascensionMods, buildContent, buyRemoval, canBuyRemoval, createProfile, createRun, enterRoom, evaluateRunEnd, heroesWonAt, lockedIds, makeProfileFile,
  maxAscension, potionSlotsOf, restoreProfile, shopRemovalsLeft, unlockProgress, type Profile, type RunState,
} from "../src/engine";
import { content, rawContent } from "../src/data";
import { reliquiasTravadas, simular } from "../src/tools/realista";
import { novasReliquias } from "../src/ui/text";

const comNivel = (modifiers: unknown[]) =>
  buildContent({ ...rawContent, unlocks: [], ascension: [{ level: 1, name: "Teste", description: "Teste", modifiers }] as never });

const naLoja = (c: typeof content, ascension: number, gold = 999): RunState => {
  const run = createRun(c, { seed: 3, character: "guerreiro", ascension });
  const i = run.map.floors[0]!.findIndex((r) => r.type === "combat");
  return { ...enterRoom(c, { ...run }, i), phase: "shop", gold, shop: { cards: [], relics: [], potions: [] } } as RunState;
};

describe("Ascensão: mods novos", () => {
  it("startHp faz a run começar ferida; potionSlots tira espaço; actHeal soma à cura entre atos; enemyDamage por tipo", () => {
    const c = comNivel([{ type: "startHp", mult: 0.9 }, { type: "potionSlots", delta: -1 }, { type: "enemyDamage", mult: 1.2, kind: "boss" }]);
    const run = createRun(c, { seed: 1, character: "guerreiro", ascension: 1 });
    expect(run.hp).toBe(Math.floor(run.maxHp * 0.9 + 1e-9));
    expect(potionSlotsOf(c, run)).toBe(content.run.potionSlots - 1);
    expect(potionSlotsOf(c, createRun(c, { seed: 1, character: "guerreiro" }))).toBe(content.run.potionSlots);
    expect(ascensionMods(c, 1).enemyDamage).toEqual({ normal: 1, elite: 1, boss: 1.2 });
    const cura = comNivel([{ type: "actHeal", delta: -0.1 }]);
    expect(ascensionMods(cura, 1).actHeal).toBeCloseTo(-0.1);
    expect(ascensionMods(cura, 0).actHeal).toBe(0);
  });

  it("a validação recusa valores inválidos dos mods novos", () => {
    expect(() => comNivel([{ type: "startHp", mult: 1.5 }])).toThrow(/startHp/);
    expect(() => comNivel([{ type: "potionSlots", delta: -content.run.potionSlots }])).toThrow(/potionSlots/);
    expect(() => comNivel([{ type: "potionSlots", delta: 0.5 }])).toThrow(/potionSlots/);
    expect(() => comNivel([{ type: "removalsPerShop", max: -1 }])).toThrow(/removalsPerShop/);
    expect(() => comNivel([{ type: "actHeal", delta: 2 }])).toThrow(/actHeal/);
    expect(() => comNivel([{ type: "enemyDamage", mult: 1.1, kind: "chefe" }])).toThrow(/kind/);
    expect(() => comNivel([{ type: "removalsPerShop", max: 1 }, { type: "actHeal", delta: -0.1 }])).not.toThrow();
  });

  it("A6: no máximo 1 remoção por visita à loja; sem limite antes do A6", () => {
    let loja = naLoja(content, 6);
    expect(shopRemovalsLeft(content, loja)).toBe(1);
    loja = buyRemoval(content, loja, loja.deck[0]!.uid);
    expect(shopRemovalsLeft(content, loja)).toBe(0);
    expect(canBuyRemoval(content, loja)).toBe(false);
    expect(() => buyRemoval(content, loja, loja.deck[0]!.uid)).toThrow(/Limite de remoções/);
    let livre = naLoja(content, 5);
    expect(shopRemovalsLeft(content, livre)).toBe(Infinity);
    livre = buyRemoval(content, livre, livre.deck[0]!.uid);
    livre = buyRemoval(content, livre, livre.deck[0]!.uid);
    expect(livre.removals).toBe(2);
  });
});

const venceu = (p: Profile, character: string, ascension: number) =>
  evaluateRunEnd(content, p, { run: { ...createRun(content, { seed: 1, character, ascension }), phase: "won" }, won: true });

describe("Ascensão por herói", () => {
  it("cada herói sobe sozinho: vencer no A0 libera o A1 de quem venceu, mesmo depois do primeiro", () => {
    let p = venceu(createProfile(), "guerreiro", 0).profile;
    p = venceu(p, "mago", 0).profile;
    expect(maxAscension(content, p, "guerreiro")).toBe(1);
    expect(maxAscension(content, p, "mago")).toBe(1);
    expect(maxAscension(content, p, "elfa")).toBe(0);
    p = venceu(p, "mago", 1).profile;
    expect(maxAscension(content, p, "mago")).toBe(2);
    expect(maxAscension(content, p, "guerreiro")).toBe(1);
  });

  it("perder não libera nada", () => {
    const r = evaluateRunEnd(content, createProfile(), { run: createRun(content, { seed: 1, character: "guerreiro" }), won: false });
    expect(r.profile.ascension.guerreiro ?? 0).toBe(0);
  });
});

describe("relíquias bloqueadas por Ascensão e herói", () => {
  const relicUnlocks = content.unlocks.filter((u) => u.id.startsWith("reliquia-"));

  it("20 relíquias: 9 de classe (cada uma do próprio herói), 11 gerais (3 de chefe), 2 por herói e 2 de grupo", () => {
    expect(relicUnlocks).toHaveLength(20);
    const ids = relicUnlocks.flatMap((u) => (u.reward.type === "relic" ? u.reward.ids : []));
    const defs = ids.map((id) => content.relics[id]!);
    expect(defs.filter((r) => r.character)).toHaveLength(9);
    expect(defs.filter((r) => !r.character)).toHaveLength(11);
    expect(defs.filter((r) => r.rarity === "boss")).toHaveLength(3);
    for (const u of relicUnlocks) {
      const r = content.relics[(u.reward as { ids: string[] }).ids[0]!]!;
      if (r.character) expect(u.character).toBe(r.character);
    }
    for (const h of Object.keys(content.characters)) {
      const deles = relicUnlocks.filter((u) => u.character === h).map((u) => (u.condition as { minAscension: number }).minAscension).sort();
      expect(deles, h).toHaveLength(2);
      expect(deles[0]!, h).toBeLessThanOrEqual(1);
      expect(deles[1]!, h).toBeGreaterThanOrEqual(2);
    }
    const grupo = relicUnlocks.filter((u) => u.condition.type === "runWonByHeroes");
    expect(grupo.map((u) => [(u.reward as { ids: string[] }).ids[0], u.condition])).toEqual([
      ["coroa-de-ferro", { type: "runWonByHeroes", min: 3, minAscension: 3 }],
      ["muralha-de-pedra", { type: "runWonByHeroes", min: 3, minAscension: 5 }],
    ]);
  });

  it("começam bloqueadas no perfil novo e ficam fora do pool da run", () => {
    const travadas = reliquiasTravadas(content);
    expect(travadas).toHaveLength(22); // as 20 novas e as 2 que já eram de marco
    expect(lockedIds(content, createProfile())).toEqual(expect.arrayContaining(travadas));
  });

  it("runWon com minAscension: vale no nível pedido ou acima, só com o herói certo; libera em todos os níveis", () => {
    let r = venceu(createProfile(), "guerreiro", 0);
    expect(r.newly.map((u) => u.id)).not.toContain("reliquia-cicatriz-de-guerra");
    r = venceu(r.profile, "mago", 3);
    expect(r.newly.map((u) => u.id)).not.toContain("reliquia-cicatriz-de-guerra");
    expect(r.newly.map((u) => u.id)).toContain("reliquia-diadema-de-ressonancia");
    r = venceu(r.profile, "guerreiro", 2);
    expect(r.newly.map((u) => u.id)).toContain("reliquia-cicatriz-de-guerra");
    expect(novasReliquias(content, r.newly)).toContain("Cicatriz de Guerra");
    expect(lockedIds(content, r.profile)).not.toContain("cicatriz-de-guerra");
  });

  it("runWonByHeroes: 3 heróis diferentes vencendo no A3 ou acima", () => {
    let p = createProfile();
    for (const h of ["guerreiro", "mago"]) p = venceu(p, h, 3).profile;
    expect(heroesWonAt(p, 3)).toBe(2);
    expect(p.unlocked).not.toContain("reliquia-coroa-de-ferro");
    expect(unlockProgress(p, content.unlocks.find((u) => u.id === "reliquia-coroa-de-ferro")!)).toBe("2/3 heróis");
    p = venceu(p, "guerreiro", 4).profile; // o mesmo herói não conta duas vezes
    expect(p.unlocked).not.toContain("reliquia-coroa-de-ferro");
    const r = venceu(p, "guardiao", 3);
    expect(r.newly.map((u) => u.id)).toContain("reliquia-coroa-de-ferro");
    expect(r.profile.unlocked).not.toContain("reliquia-muralha-de-pedra");
  });

  it("a validação recusa minAscension fora dos níveis e condição de grupo sem min", () => {
    const base = content.unlocks.find((u) => u.id === "reliquia-coroa-de-ferro")!;
    const build = (u: unknown) => () => buildContent({ ...rawContent, unlocks: [u] as never });
    expect(build({ ...base, condition: { type: "runWonByHeroes", min: 3, minAscension: 9 } })).toThrow(/minAscension/);
    expect(build({ ...base, condition: { type: "runWonByHeroes", min: 0, minAscension: 3 } })).toThrow(/min/);
    expect(build({ ...base, condition: { type: "runWon", minAscension: 3 } })).not.toThrow();
  });
});

describe("migração do perfil (versão 4)", () => {
  it("quem venceu num nível ganha o seguinte e os marcos de relíquia que o histórico já cumpre", () => {
    const antigo = {
      ...createProfile(), unlocked: [], ascension: { guerreiro: 1 },
      best: {
        guerreiro: { won: true, act: 3, floor: 15, ascension: 4 }, mago: { won: true, act: 3, floor: 15, ascension: 0 },
        elfa: { won: true, act: 3, floor: 15, ascension: 3 }, guardiao: { won: false, act: 2, floor: 3, ascension: 5 },
      },
    };
    const texto = JSON.parse(makeProfileFile(antigo)) as Record<string, unknown>;
    const r = restoreProfile(JSON.stringify({ ...texto, version: 3, sig: texto["sig"] }), content);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.profile.ascension).toMatchObject({ guerreiro: 5, mago: 1, elfa: 4 });
    expect(r.profile.ascension.guardiao).toBeUndefined();
    expect(r.profile.unlocked).toEqual(expect.arrayContaining([
      "reliquia-cicatriz-de-guerra", "reliquia-gorjal-de-aco", "reliquia-olho-de-aguia-dourado", "reliquia-manoplas-de-bronze",
    ]));
    expect(r.profile.unlocked).not.toContain("reliquia-diadema-de-ressonancia"); // a Maga só venceu no A0
    expect(r.profile.unlocked).not.toContain("reliquia-coroa-de-ferro"); // só 2 heróis venceram no A3 ou acima
    expect(r.profile.unlocked).not.toContain("reliquia-muralha-de-pedra");
  });
});

describe("realista: relíquias travadas", () => {
  it("--travadas tira do pool as relíquias de marco; o padrão segue com tudo liberado", () => {
    const livre = simular(content, "guerreiro", "generico", "novo", 1, 6000, undefined, 0);
    const travada = simular(content, "guerreiro", "generico", "novo", 1, 6000, undefined, 0, true);
    expect(livre.comTravas).toBeUndefined();
    expect(travada.comTravas).toBe(true);
  });
});
