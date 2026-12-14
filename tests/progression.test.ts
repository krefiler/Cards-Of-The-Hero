// Etapa 11: melhorias entre runs — Essência, XP, nível, talentos, Santuário do Herói, Modo Equilibrado, limite de vida e save/perfil.
import { afterEach, describe, expect, it } from "vitest";
import { liberacao } from "../src/ui/liberacao";

afterEach(() => { liberacao.personagens = true; });
import {
  EngineError, PROFILE_VERSION, MARCOS_DOS_HEROIS_NOVOS, buyPotion, SAVE_FORMAT, SAVE_VERSION, activeModifiers, buildContent, buyTalent, buyWorkshop, campfireHealAmount,
  cappedHpBonus, claimHeritage, combatOptions, createCombat, createProfile, createRun, endTurn, enterRoom, essenceFor, evaluateCombatEnd,
  evaluateRunEnd, finishCombat, floorsCleared, levelFromXp, levelProgress, lockedIds, modifiedCard, playCard, potionSlotsOf, removalPrice,
  restoreProfile, restoreRun, serializeProfile, serializeRun, settleRun, sumModifiers, talentPoints, talentsOf, treeOf, treeViolation, workshopCost,
  type CombatEvent, type CombatState, type Modifier, type RawContent, type Profile, type RunState,
} from "../src/engine";
import { rawContent as rawReal } from "../src/data";
import talentosAntigos from "./fixtures/guerreiro-talentos-antigos.json";
import { botStep } from "../src/tools/bot";
import { App } from "../src/ui/app";
import { MemoryStore, PROFILE_KEY, SAVE_KEY } from "../src/ui/storage";
import { withHand, withStatus } from "./helpers";

// Estes testes exercitam a mecânica dos talentos soltos (6 por personagem). O Guerreiro agora tem árvore
// (tests/guerreiro.test.ts), então aqui ele volta a ter os 6 talentos soltos de antes, só neste conteúdo de teste.
const progReal = rawReal.progression!;
const rawContent: RawContent = {
  ...rawReal,
  // Vida 75 como nas contas deste arquivo (a vida real do Guerreiro é testada em tests/guerreiro.test.ts).
  characters: rawReal.characters.map((c) => (c.id === "guerreiro" ? { ...c, maxHp: 75 } : c)),
  progression: {
    ...progReal,
    talents: [...progReal.talents.filter((t) => t.character !== "guerreiro"), ...(talentosAntigos as unknown as typeof progReal.talents)],
    trees: (progReal.trees ?? []).filter((t) => t.character !== "guerreiro"),
  } as RawContent["progression"],
};
const C = buildContent(rawContent);
/** O mesmo conteúdo sem os marcos do Santuário: o caminho antigo (comprar com Essência) continua no motor e é testado aqui. */
const CE = { ...C, progression: { ...C.progression, workshop: C.progression.workshop.map(({ unlocks: _u, ...w }) => w) } };
const HP_MAGO = C.characters["mago"]!.maxHp;
const P = C.progression;
const mk = (character = "guerreiro", extra: Parameters<typeof createRun>[1] extends infer O ? Partial<O> : never = {}) =>
  createRun(C, { seed: 5, character, ...extra });
const talent = (id: string) => P.talents.find((t) => t.id === id)!;
const work = (id: string) => P.workshop.find((w) => w.id === id)!;
/** Perfil com XP e Essência à escolha. */
const profile = (patch: Partial<Profile> = {}): Profile => ({ ...createProfile(), ...patch });

/** Combate com os modificadores dados (e as relíquias do personagem, se pedidas). */
function fight(character: string, modifiers: Modifier[], relics: string[] = [], encounter = "dupla-de-goblins"): CombatState {
  const s = createCombat(C, { seed: 3, character, encounter, modifiers, relics }).state;
  s.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
  return s;
}
const dmg = (events: CombatEvent[]) => events.flatMap((e) => (e.type === "damage" ? [e] : []));
const statusOf = (s: CombatState, i = 0) => s.enemies[i]!.statuses;

// ---------------------------------------------------------------- Dados

describe("dados de progressão", () => {
  it("regras da Essência e tabela de XP do documento", () => {
    expect(P.essence).toEqual({ perFloor: 2, perElite: 5, perBoss: 20, victory: 40, perAscension: 0.1 });
    expect(P.xpPerEssence).toBe(2);
    expect(P.levelXp).toEqual([180, 185, 190, 195, 200, 205, 210, 215, 220, 225, 230, 235, 240, 245, 250, 255, 260, 265, 270, 275, 280, 285, 290, 295, 300]);
    expect(P.levelXp).toHaveLength(P.talentPointCap!); // nível = pontos de talento
    expect(P.hpBonusCap).toBe(0.2);
  });

  it("a Maga, o Espadachim, a Bruxa e o Alquimista têm a árvore nova (38 talentos, tronco + 3 ramos, 97 pontos)", () => {
    expect(talentsOf(C, "mago").every((t) => t.id.startsWith("mg-") && t.effects.length > 0)).toBe(true);
    // (o Guerreiro deste arquivo usa a lista antiga de talentos, da fixture)
    for (const ch of ["mago", "espadachim", "bruxa_astral", "alquimista"]) {
      const list = talentsOf(C, ch);
      expect(list, ch).toHaveLength(38);
      expect(treeOf(C, ch), ch).toBeDefined();
      expect(list.reduce((n, t) => n + t.costs.reduce((a, b) => a + b, 0), 0), ch).toBe(97);
      expect(list.every((t) => t.effects.length > 0 && t.branch !== undefined), ch).toBe(true);
      expect(list.filter((t) => t.branch === "tronco" && t.costs.length === 3), ch).toHaveLength(1); // a Pele de cada um
      expect(list.some((t) => t.effects.some((m) => m.type === "heritage")), ch).toBe(true);
    }
  });

  it("o Santuário do Herói tem 7 melhorias com os custos e níveis do documento", () => {
    expect(P.workshop.map((w) => [w.id, w.costs])).toEqual([
      ["bolsa-de-viagem", [40, 80, 120]], ["corpo-forte", [60, 120, 180]], ["bolso-extra", [250]],
      ["acampamento-melhor", [100, 200]], ["mercador-amigo", [80, 160, 240]], ["olho-para-raridades", [120, 240]], ["segunda-chance", [600]],
    ]);
  });

  it("não há melhoria de energia nem de compra de cartas fixa", () => {
    const all = [...P.talents, ...P.workshop].flatMap((x) => x.effects);
    expect(all.some((m) => (m as { type: string }).type === "energy" || (m as { type: string }).type === "draw")).toBe(false);
  });

  it("dados inválidos são recusados", () => {
    const bad = (talents: unknown) => () => buildContent({ ...rawContent, progression: { ...P, talents: talents as never } });
    expect(bad([{ ...P.talents[0]!, effects: [{ type: "maxHp", amount: -1 }] }])).toThrow(/amount/);
    expect(bad([{ ...P.talents[0]!, effects: [{ type: "cardDamage", card: "fantasma", amount: 1 }] }])).toThrow(/não existe/);
    expect(bad([{ ...P.talents[0]!, character: "fantasma" }])).toThrow(/personagem/);
    expect(bad([{ ...P.talents[0]!, costs: [] }])).toThrow(/costs/);
    expect(bad([P.talents[0]!, P.talents[0]!])).toThrow(/duplicado/);
    expect(() => buildContent({ ...rawContent, progression: { ...P, hpBonusCap: 2 } })).toThrow(/hpBonusCap/);
    expect(() => buildContent({ ...rawContent, progression: { ...P, levelXp: [100, 50] } })).toThrow(/levelXp/);
  });
});

// ---------------------------------------------------------------- Essência e XP

describe("Essência e XP no fim da run", () => {
  const inAct = (act: number, pathLen: number, extra: Partial<RunState> = {}): RunState => ({
    ...mk(), act, path: Array.from({ length: pathLen }, (_, i) => ({ floor: i + 1, index: 0 })), ...extra,
  });

  it("2 por andar vencido, 5 por elite, 20 por chefe, +40 na vitória", () => {
    const run = inAct(1, 7, { stats: { elites: 2, bosses: 0 } });
    expect(essenceFor(C, run, false)).toMatchObject({ floors: 14, elites: 10, bosses: 0, victory: 0, multiplier: 1, total: 24 });
    const boss = inAct(2, 4, { stats: { elites: 1, bosses: 1 } });
    expect(floorsCleared(C, boss)).toBe(C.acts[0]!.floors + 4);
    expect(essenceFor(C, boss, false).total).toBe(2 * (C.acts[0]!.floors + 4) + 5 + 20);
    expect(essenceFor(C, boss, true).total).toBe(2 * (C.acts[0]!.floors + 4) + 5 + 20 + 40);
  });

  it("a Ascensão multiplica por 1 + 0,1 × nível, arredondando para baixo", () => {
    const run = inAct(1, 7, { stats: { elites: 2, bosses: 0 }, ascension: 0 });
    for (const [asc, total] of [[0, 24], [1, 26], [3, 31], [8, 43]] as const) {
      expect(essenceFor(C, { ...run, ascension: asc }, false).total, `Ascensão ${asc}`).toBe(total);
    }
    expect(essenceFor(C, { ...run, ascension: 8 }, false).multiplier).toBeCloseTo(1.8);
  });

  it("derrota paga igual, sem o bônus de vitória; cair numa luta não conta o andar dela", () => {
    const fighting = inAct(1, 5, { phase: "combat" });
    expect(floorsCleared(C, fighting)).toBe(4);
    expect(floorsCleared(C, { ...fighting, phase: "dead" })).toBe(4);
    expect(floorsCleared(C, { ...fighting, phase: "map" })).toBe(5);
    expect(floorsCleared(C, { ...fighting, phase: "reward" })).toBe(5); // venceu a luta
    const won = inAct(3, 12, { phase: "won", stats: { elites: 3, bosses: 3 } });
    const lost = { ...won, phase: "dead" as const };
    expect(essenceFor(C, won, true).victory).toBe(40);
    expect(essenceFor(C, lost, false).victory).toBe(0);
    expect(essenceFor(C, won, true).total - essenceFor(C, won, false).total).toBe(40);
  });

  it("o XP é a Essência × 2 e entra no perfil junto com a Essência", () => {
    const run = inAct(1, 7, { stats: { elites: 2, bosses: 0 } });
    const r = settleRun(C, profile({ essence: 10, xp: { guerreiro: 30 } }), run, false);
    expect(r.summary.essence.total).toBe(24);
    expect(r.summary.xp).toBe(48);
    expect(r.profile.essence).toBe(34);
    expect(r.profile.xp.guerreiro).toBe(78);
    expect(r.summary).toMatchObject({ floors: 7, elites: 2, bosses: 0, won: false, balanced: false, levelBefore: 0, levelAfter: 0, pointsGained: 0 });
  });

  it("evaluateRunEnd devolve o resumo e soma ao perfil (vitória e derrota); abandonar é derrota", () => {
    const run = inAct(3, 12, { phase: "won", stats: { elites: 3, bosses: 3 }, ascension: 2 });
    const win = evaluateRunEnd(C, createProfile(), { run, won: true });
    expect(win.summary.essence.total).toBe(Math.floor((2 * floorsCleared(C, run) + 15 + 60 + 40) * 1.2));
    expect(win.profile.essence).toBe(win.summary.essence.total);
    expect(win.profile.xp.guerreiro).toBe(win.summary.xp);
    const lose = evaluateRunEnd(C, createProfile(), { run: { ...run, phase: "dead" }, won: false });
    expect(lose.summary.essence.victory).toBe(0);
    expect(lose.profile.essence).toBeGreaterThan(0); // até uma run ruim rende progresso
  });

  it("o resumo conta a subida de nível e os Pontos de Talento novos", () => {
    const run = inAct(2, 5, { stats: { elites: 2, bosses: 1 } }); // 34 + 10 + 20 = 64 de Essência = 128 de XP
    const r = settleRun(C, profile({ xp: { guerreiro: 90 } }), run, false);
    expect(r.summary).toMatchObject({ xp: 128, levelBefore: 0, levelAfter: 1, pointsGained: 1 }); // 90 + 128 = 218 passa dos 180 do nível 1
  });
});

// ---------------------------------------------------------------- Nível e Pontos de Talento

describe("nível do personagem", () => {
  it("de 0 a 25, com o XP da tabela", () => {
    expect(levelFromXp(C, 0)).toBe(0);
    expect(levelFromXp(C, 179)).toBe(0);
    expect(levelFromXp(C, 180)).toBe(1);
    expect(levelFromXp(C, 364)).toBe(1);
    expect(levelFromXp(C, 365)).toBe(2);
    const total = P.levelXp.reduce((a, b) => a + b, 0); // 6000
    expect(total).toBe(6000);
    expect(levelFromXp(C, total - 1)).toBe(24);
    expect(levelFromXp(C, total)).toBe(25);
    expect(levelFromXp(C, total * 10)).toBe(25); // não passa do 25
  });

  it("levelProgress mostra o XP dentro do nível e o que falta", () => {
    expect(levelProgress(C, 250)).toEqual({ level: 1, into: 70, needed: 185 });
    expect(levelProgress(C, 0)).toEqual({ level: 0, into: 0, needed: 180 });
    expect(levelProgress(C, 99999)).toMatchObject({ level: 25, needed: null });
  });

  it("nível = pontos de talento (0 no nível 0, 25 no nível 25), por personagem", () => {
    const p = profile({ xp: { guerreiro: 365, mago: 179 } });
    expect(talentPoints(C, p, "guerreiro")).toEqual({ earned: 2, spent: 0, free: 2 });
    expect(talentPoints(C, p, "mago").earned).toBe(0);
    expect(talentPoints(C, profile({ xp: { mago: 180 } }), "mago").earned).toBe(1);
    expect(talentPoints(C, p, "elfa").earned).toBe(0);
    expect(talentPoints(C, profile({ xp: { guerreiro: 1e6 } }), "guerreiro").earned).toBe(25);
  });
});

// ---------------------------------------------------------------- Comprar talentos e Santuário do Herói

describe("compras", () => {
  it("talento: gasta Pontos de Talento e sobe o nível; sem pontos, falha sem alterar nada", () => {
    const p = profile({ xp: { guerreiro: 180 } });
    const bought = buyTalent(C, p, "guerreiro", "pele-grossa");
    expect(bought.talents).toEqual({ guerreiro: { "pele-grossa": 1 } });
    expect(talentPoints(C, bought, "guerreiro").free).toBe(0);
    expect(() => buyTalent(C, bought, "guerreiro", "veterano")).toThrow(/Pontos de Talento insuficientes/);
    expect(bought.talents).toEqual({ guerreiro: { "pele-grossa": 1 } });
    expect(() => buyTalent(C, createProfile(), "guerreiro", "veterano")).toThrow(EngineError);
    expect(p.talents).toEqual({}); // o perfil original não muda
  });

  it("talento: nível máximo, talento de outro personagem e id desconhecido são recusados", () => {
    let p = profile({ xp: { guerreiro: 1e6 } });
    p = buyTalent(C, p, "guerreiro", "pele-grossa");
    p = buyTalent(C, p, "guerreiro", "pele-grossa");
    expect(p.talents.guerreiro!["pele-grossa"]).toBe(2);
    expect(() => buyTalent(C, p, "guerreiro", "pele-grossa")).toThrow(/nível máximo/);
    p = buyTalent(C, p, "guerreiro", "veterano");
    expect(() => buyTalent(C, p, "guerreiro", "veterano")).toThrow(/nível máximo/);
    expect(() => buyTalent(C, p, "guerreiro", "pele-arcana")).toThrow(/desconhecido/);
    expect(() => buyTalent(C, p, "guerreiro", "nada")).toThrow(/desconhecido/);
    expect(talentPoints(C, p, "guerreiro").spent).toBe(3);
  });

  it("os pontos são de cada personagem: o XP de um não paga o talento de outro", () => {
    const p = profile({ xp: { mago: 1000 } });
    expect(() => buyTalent(C, p, "guerreiro", "veterano")).toThrow(/insuficientes/);
    expect(buyTalent(C, p, "mago", "mg-pele-arcana").talents.mago).toEqual({ "mg-pele-arcana": 1 });
  });

  it("Santuário do Herói: a compra sem Essência suficiente falha e não altera o perfil", () => {
    const p = profile({ essence: 39 });
    expect(() => buyWorkshop(CE, p, "bolsa-de-viagem")).toThrow(/Essência insuficiente \(custa 40, você tem 39\)/);
    expect(p).toEqual(profile({ essence: 39 }));
    expect(() => buyWorkshop(CE, profile({ essence: 399 }), "segunda-chance")).toThrow(EngineError);
    expect(() => buyWorkshop(CE, p, "inexistente")).toThrow(/desconhecida/);
  });

  it("Santuário do Herói: com Essência, desconta o custo e sobe o nível; cada nível custa o seguinte", () => {
    let p = profile({ essence: 300 });
    p = buyWorkshop(CE, p, "bolsa-de-viagem");
    expect([p.essence, p.workshop["bolsa-de-viagem"]]).toEqual([260, 1]);
    expect(workshopCost(p, work("bolsa-de-viagem"))).toBe(80);
    p = buyWorkshop(CE, p, "bolsa-de-viagem");
    p = buyWorkshop(CE, p, "bolsa-de-viagem");
    expect([p.essence, p.workshop["bolsa-de-viagem"]]).toEqual([60, 3]);
    expect(workshopCost(p, work("bolsa-de-viagem"))).toBeNull();
    expect(() => buyWorkshop(CE, profile({ essence: 9999, workshop: { "bolsa-de-viagem": 3 } }), "bolsa-de-viagem")).toThrow(/nível máximo/);
  });

  it("os modificadores ativos multiplicam o efeito pelo nível comprado", () => {
    const p = profile({ talents: { guerreiro: { "pele-grossa": 2, veterano: 1 } }, workshop: { "corpo-forte": 3, "bolso-extra": 1 } });
    const mods = activeModifiers(C, p, "guerreiro");
    expect(sumModifiers(mods, "maxHp")).toBe(6 + 6);
    expect(sumModifiers(mods, "combatBlock")).toBe(3);
    expect(sumModifiers(mods, "potionSlots")).toBe(1);
    expect(activeModifiers(C, p, "mago").some((m) => m.type === "combatBlock")).toBe(false); // talento é do Guerreiro
    expect(sumModifiers(activeModifiers(C, p, "mago"), "maxHp")).toBe(6); // o Santuário do Herói vale para todos
    expect(activeModifiers(C, createProfile(), "guerreiro")).toEqual([]);
  });
});

// ---------------------------------------------------------------- Vida: limite de 20%

describe("limite de vida extra (20% da vida inicial)", () => {
  it("soma talento e Santuário do Herói até o limite", () => {
    const p = profile({ talents: { guerreiro: { "pele-grossa": 2 } }, workshop: { "corpo-forte": 3 } });
    const run = createRun(C, { seed: 1, character: "guerreiro", modifiers: activeModifiers(C, p, "guerreiro") });
    expect(run.maxHp).toBe(75 + 6 + 6);
    expect(run.hp).toBe(run.maxHp);
  });

  it("a soma que passa de 20% é cortada em 20% da vida inicial (arredondado para baixo)", () => {
    const huge: Modifier[] = [{ type: "maxHp", amount: 100 }];
    expect(createRun(C, { seed: 1, character: "guerreiro", modifiers: huge }).maxHp).toBe(75 + 15); // 20% de 75 = 15
    expect(createRun(C, { seed: 1, character: "mago", modifiers: huge }).maxHp).toBe(HP_MAGO + Math.floor(HP_MAGO * 0.2)); // 20% da vida inicial
    expect(createRun(C, { seed: 1, character: "elfa", modifiers: huge }).maxHp).toBe(C.characters["elfa"]!.maxHp + Math.floor(C.characters["elfa"]!.maxHp * 0.2)); // 20% da vida inicial
    expect(cappedHpBonus([{ type: "maxHp", amount: 15 }], 75, 0.2)).toBe(15);
    expect(cappedHpBonus([{ type: "maxHp", amount: 16 }], 75, 0.2)).toBe(15);
    expect(cappedHpBonus([{ type: "maxHp", amount: 10 }, { type: "maxHp", amount: 20 }], 75, 0.2)).toBe(15);
  });

  it("o limite vale para todos os bônus de vida juntos, mesmo com conteúdo que dá muito mais", () => {
    const raw = { ...rawContent, progression: { ...P, workshop: [{ ...P.workshop[1]!, effects: [{ type: "maxHp" as const, amount: 50 }] }] } };
    const content = buildContent(raw);
    const mods = activeModifiers(content, profile({ essence: 0, workshop: { "corpo-forte": 3 }, talents: { guerreiro: { "pele-grossa": 2 } } }), "guerreiro");
    expect(sumModifiers(mods, "maxHp")).toBe(150 + 6);
    expect(createRun(content, { seed: 1, character: "guerreiro", modifiers: mods }).maxHp).toBe(90);
  });

  it("com todos os talentos e o Santuário do Herói no máximo, os dados do jogo ficam dentro do limite", () => {
    const maxed = profile({
      xp: { guerreiro: 1e6, mago: 1e6, elfa: 1e6 },
      workshop: Object.fromEntries(P.workshop.map((w) => [w.id, w.costs.length])),
      talents: Object.fromEntries(["guerreiro", "mago", "elfa"].map((ch) => [ch, Object.fromEntries(talentsOf(C, ch).map((t) => [t.id, t.costs.length]))])),
    });
    for (const ch of ["guerreiro", "mago", "elfa"]) {
      const base = C.characters[ch]!.maxHp;
      const run = createRun(C, { seed: 1, character: ch, modifiers: activeModifiers(C, maxed, ch) });
      expect(run.maxHp, ch).toBeLessThanOrEqual(base + Math.floor(base * 0.2));
      expect(run.maxHp).toBeGreaterThan(base);
    }
  });

  it("o limite é sobre a vida inicial; a Ascensão 8 reduz antes de somar os bônus", () => {
    const run = createRun(C, { seed: 1, character: "guerreiro", ascension: 8, modifiers: [{ type: "maxHp", amount: 100 }] });
    const semBonus = createRun(C, { seed: 1, character: "guerreiro", ascension: 8 }).maxHp;
    const bonusA0 = createRun(C, { seed: 1, character: "guerreiro", modifiers: [{ type: "maxHp", amount: 100 }] }).maxHp - C.characters["guerreiro"]!.maxHp;
    expect(semBonus).toBe(Math.floor(C.characters["guerreiro"]!.maxHp * 0.95 + 1e-9));
    expect(run.maxHp).toBe(semBonus + bonusA0);
  });
});

// ---------------------------------------------------------------- Aplicação das melhorias

describe("melhorias aplicadas na criação da run", () => {
  it("ouro inicial, vida, cartas iniciais e espaços de poção", () => {
    const mods: Modifier[] = [
      { type: "gold", amount: 20 }, { type: "maxHp", amount: 3 }, { type: "potionSlots", amount: 1 },
      { type: "startCard", card: "concentracao", amount: 1 },
    ];
    const run = createRun(C, { seed: 1, character: "mago", modifiers: mods });
    expect(run.gold).toBe(99 + 20);
    expect(run.maxHp).toBe(HP_MAGO + 3);
    expect(run.deck.filter((c) => c.id === "concentracao")).toHaveLength(1);
    expect(run.deck).toHaveLength(11);
    expect(new Set(run.deck.map((c) => c.uid)).size).toBe(11);
    expect(potionSlotsOf(C, run)).toBe(C.run.potionSlots + 1);
    expect(run.modifiers).toEqual(mods);
  });

  it("o espaço de poção a mais vale na loja e na luta", () => {
    const base = mk();
    const full = { ...base, potions: ["p", "p", "p"] as string[] };
    const a = { ...full, phase: "shop" as const, shop: { cards: [], relics: [], potions: [{ id: Object.keys(C.potions)[0]!, price: 1, sold: false }] } };
    expect(() => buyPotionHelper(a)).toThrow(/cheios/);
    const more = { ...a, modifiers: [{ type: "potionSlots" as const, amount: 1 }] };
    expect(buyPotionHelper(more).potions).toHaveLength(4);
    expect(combatOptions(C, { ...more, phase: "combat", position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }] }).potionSlots).toBe(4);
    expect(createCombat(C, { seed: 1, character: "guerreiro", encounter: "goblin", potionSlots: 4 }).state.potionSlots).toBe(4);
  });

  it("a fogueira cura mais com Acampamento Melhor", () => {
    const run = { ...mk(), hp: 1 };
    expect(campfireHealAmount(C, run)).toBe(22);
    const better = { ...run, modifiers: activeModifiers(C, profile({ workshop: { "acampamento-melhor": 2 } }), "guerreiro") };
    expect(campfireHealAmount(C, better)).toBe(30); // 40% de 75
  });

  it("a loja cobra menos com Mercador Amigo (estoque igual, preços −5% por nível)", () => {
    const base = atShop(7, []);
    const cheap = atShop(7, activeModifiers(C, profile({ workshop: { "mercador-amigo": 2 } }), "guerreiro"));
    expect(cheap.shop!.cards.map((x) => x.id)).toEqual(base.shop!.cards.map((x) => x.id));
    base.shop!.cards.forEach((item, i) => expect(cheap.shop!.cards[i]!.price).toBe(Math.round(item.price * 0.9)));
    expect(cheap.shop!.relics[0]!.price).toBeLessThan(base.shop!.relics[0]!.price);
    expect(removalPrice(C, cheap)).toBe(Math.round(75 * 0.9));
    expect(removalPrice(C, base)).toBe(75);
  });

  it("Olho para Raridades: mais cartas raras nas recompensas, sem mudar o resto", () => {
    const rares = (extra: number) => {
      let n = 0;
      for (let seed = 1; seed <= 150; seed++) {
        const run = createRun(C, { seed, character: "guerreiro", modifiers: extra ? [{ type: "rareChance", amount: extra }] : [] });
        const room = run.map.floors[0]![0]!;
        const inCombat = enterRoom(C, run, room.index);
        const combat = createCombat(C, combatOptions(C, inCombat)).state;
        combat.phase = "won";
        for (const id of finishCombat(C, inCombat, combat).reward!.cards) if (C.cards[id]!.rarity === "rare") n++;
      }
      return n;
    };
    expect(rares(0.5)).toBeGreaterThan(rares(0) + 40);
    expect(rares(0.06)).toBeGreaterThanOrEqual(rares(0));
  });

  it("Segunda Chance: uma vez por run, ao chegar a 0 de vida volta com 20%", () => {
    const run = createRun(C, { seed: 1, character: "guerreiro", modifiers: [{ type: "revive", amount: 0.2 }] });
    const inCombat = { ...run, phase: "combat" as const, position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }] };
    expect(combatOptions(C, inCombat).revive).toBeCloseTo(0.2);
    let s = createCombat(C, { ...combatOptions(C, inCombat), encounter: "goblin" }).state;
    s.player.hp = 1;
    const first = endTurn(C, s);
    expect(first.state.phase).toBe("player");
    expect(first.state.player.hp).toBe(15); // 20% de 75
    expect(first.state.reviveUsed).toBe(true);
    expect(first.state.revive).toBeNull();
    expect(first.events).toContainEqual({ type: "heal", target: "player", amount: 15, hp: 15 });
    s = { ...first.state, player: { ...first.state.player, hp: 1 } };
    expect(endTurn(C, s).state.phase).toBe("lost"); // a segunda vez não salva
    // A run lembra: depois de usada, a próxima luta não oferece mais.
    const won = { ...first.state, phase: "won" as const };
    const done = finishCombat(C, inCombat, won);
    expect(done.reviveUsed).toBe(true);
    expect(combatOptions(C, { ...done, phase: "combat" }).revive).toBeNull();
  });

  it("sem a melhoria, chegar a 0 de vida é derrota", () => {
    const s = createCombat(C, { seed: 1, character: "guerreiro", encounter: "goblin" }).state;
    s.player.hp = 1;
    expect(endTurn(C, s).state.phase).toBe("lost");
  });
});

describe("talentos no combate", () => {
  it("Mãos Firmes, Escudo Treinado e Veterano", () => {
    const mods = activeModifiers(C, profile({ talents: { guerreiro: { "maos-firmes": 1, "escudo-treinado": 1, veterano: 1 } } }), "guerreiro");
    let s = fight("guerreiro", mods);
    expect(s.player.block).toBe(3); // Veterano: começa o combate com 3 de bloqueio
    s = withHand(s, ["golpe", "golpe+", "defesa"], 5);
    expect(dmg(playCard(C, s, 0, 0).events)[0]!.amount).toBe((C.cards["golpe"]!.effects[0] as { amount: number }).amount + 1);
    expect(dmg(playCard(C, s, 1, 0).events)[0]!.amount).toBe((C.cards["golpe+"]!.effects[0] as { amount: number }).amount + 1); // a melhorada também
    expect(playCard(C, s, 2).state.player.block).toBe(3 + (C.cards["defesa"]!.effects[0] as { amount: number }).amount + 1);
    expect(dmg(playCard(C, withHand(fight("guerreiro", []), ["golpe"], 5), 0, 0).events)[0]!.amount).toBe((C.cards["golpe"]!.effects[0] as { amount: number }).amount);
  });

  it("Fôlego de Ferro: a Medalha de Ferro cura +3", () => {
    const mods: Modifier[] = [{ type: "relicAmount", relic: "medalha-de-ferro", amount: 3 }];
    const win = (m: Modifier[]) => {
      const s = createCombat(C, { seed: 1, character: "guerreiro", encounter: "goblin", relics: ["medalha-de-ferro"], modifiers: m }).state;
      s.player.hp = 20;
      s.enemies.forEach((e) => { e.hp = 1; });
      return playCard(C, withHand(s, ["golpe"], 3), 0, 0);
    };
    expect(win([]).state.player.hp).toBe(27);
    expect(win(mods).state.player.hp).toBe(30);
  });

  it("Chama Viva (Maga) e a Primeira Faísca: +1 de elemento (a primeira vez, no caso da Faísca)", () => {
    const mods = activeModifiers(C, profile({ talents: { mago: { "mg-chama-viva": 1 } }, arvores: ["mago"] }), "mago");
    const s = withHand(fight("mago", mods), ["chama", "brisa-gelida", "chama+"], 5);
    expect(statusOf(playCard(C, s, 0, 0).state)["burn"]).toBe((C.cards["chama"]!.effects[1] as { amount: number }).amount + 1);
    expect(statusOf(playCard(C, s, 1, 0).state)["chill"]).toBe((C.cards["brisa-gelida"]!.effects[1] as { amount: number }).amount); // só a Chama ganha
    const spark = withHand(fight("mago", [{ type: "firstStatusBonus", element: true, amount: 1 }]), ["chama", "chama", "brisa-gelida"], 5);
    const one = playCard(C, spark, 0, 0).state;
    expect(statusOf(one)["burn"]).toBe((C.cards["chama"]!.effects[1] as { amount: number }).amount + 1); // a primeira aplicação elemental
    const two = playCard(C, one, 0, 1).state;
    expect(statusOf(two, 1)["burn"]).toBe((C.cards["chama"]!.effects[1] as { amount: number }).amount); // a segunda já não ganha
  });

  it("Reserva de Mana: o Cristal Arcano compra +1 carta", () => {
    const react = (mods: Modifier[]) => {
      let s = withHand(fight("mago", mods, ["cristal-arcano"]), ["chama", "brisa-gelida"], 5);
      s = playCard(C, s, 0, 0).state;
      return playCard(C, s, 0, 0).state.hand.length;
    };
    expect(react([])).toBe(2);
    expect(react([{ type: "relicAmount", relic: "cristal-arcano", amount: 1 }])).toBe(3);
  });

  it("Marca Duradoura (1ª aplicação) e Aljava Maior (relicAmount) continuam valendo como modificadores genéricos", () => {
    const dur = withHand(fight("elfa", [{ type: "firstStatusBonus", status: "mark", amount: 1 }]), ["marcar-alvo", "marcar-alvo"], 3);
    const first = playCard(C, dur, 0, 0).state;
    expect(statusOf(first)["mark"]).toBe(3);
    expect(statusOf(playCard(C, first, 0, 0).state)["mark"]).toBe(5); // só a primeira é maior
    const quiver = (m: Modifier[]) => fight("elfa", m, ["aljava-antiga"]).enemies.map((e) => e.statuses["mark"] ?? 0);
    expect(quiver([]).every((n) => n === 1)).toBe(true);
    expect(quiver([{ type: "relicAmount", relic: "aljava-antiga", effect: "applyStatus", amount: 1 }]).every((n) => n === 2)).toBe(true);
  });

  it("Veterano é o combatBlock (bloqueio no início do combate)", () => {
    expect(fight("elfa", talent("veterano").effects).player.block).toBe(3);
  });

  it("modifiedCard só mexe na carta citada, devolve a mesma sem melhoria e some a carta melhorada", () => {
    const def = C.cards["golpe"]!;
    expect(modifiedCard(def, [])).toBe(def);
    expect(modifiedCard(def, [{ type: "cardDamage", card: "centelha", amount: 5 }])).toBe(def);
    expect(modifiedCard(def, [{ type: "cardDamage", card: "golpe", amount: 2 }]).effects).toEqual([{ type: "damage", amount: (def.effects[0] as { amount: number }).amount + 2 }]);
    expect(modifiedCard(C.cards["golpe+"]!, [{ type: "cardDamage", card: "golpe", amount: 2 }]).effects).toEqual([{ type: "damage", amount: (C.cards["golpe+"]!.effects[0] as { amount: number }).amount + 2 }]);
    expect(modifiedCard(C.cards["marcar-alvo"]!, [{ type: "cardStatus", card: "marcar-alvo", amount: 1, status: "poison" }])).toBe(C.cards["marcar-alvo"]);
  });
});

// ---------------------------------------------------------------- Herança

describe("Herança: escolher 1 entre 3 cartas incomuns no início da run", () => {
  const mods = activeModifiers(C, profile({ talents: { guerreiro: { "heranca-de-guerra": 1 } } }), "guerreiro");

  it("a run começa na escolha, com 3 cartas incomuns do personagem", () => {
    const run = createRun(C, { seed: 4, character: "guerreiro", modifiers: mods });
    expect(run.phase).toBe("heritage");
    expect(run.heritage).toHaveLength(3);
    expect(new Set(run.heritage).size).toBe(3);
    for (const id of run.heritage!) expect(C.cards[id]).toMatchObject({ rarity: "uncommon", character: "guerreiro" });
  });

  it("escolher leva a carta ao baralho e abre o mapa; a mesma semente oferece as mesmas cartas", () => {
    const run = createRun(C, { seed: 4, character: "guerreiro", modifiers: mods });
    const after = claimHeritage(run, 1);
    expect(after.phase).toBe("map");
    expect(after.heritage).toBeNull();
    expect(after.deck).toHaveLength(11);
    expect(after.deck[10]!.id).toBe(run.heritage![1]);
    expect(createRun(C, { seed: 4, character: "guerreiro", modifiers: mods }).heritage).toEqual(run.heritage);
    expect(() => claimHeritage(run, 3)).toThrow(EngineError);
    expect(() => claimHeritage(after, 0)).toThrow(EngineError);
  });

  it("cada personagem vê só as incomuns dele, e as bloqueadas não entram", () => {
    for (const ch of ["mago", "elfa"]) {
      const m: Modifier[] = [{ type: "heritage", rarity: "common", choices: 3 }];
      const locked = lockedIds(C, createProfile());
      for (let seed = 1; seed <= 12; seed++) {
        const run = createRun(C, { seed, character: ch, modifiers: m, locked: locked.filter((id) => id !== ch) });
        for (const id of run.heritage!) {
          expect(C.cards[id]!.character).toBe(ch);
          expect(locked).not.toContain(id);
        }
      }
    }
  });

  it("o robô joga uma run que começa pela Herança", () => {
    let run = createRun(C, { seed: 4, character: "guerreiro", modifiers: mods });
    run = botStep(C, run);
    expect(run.phase).toBe("map");
    expect(run.deck).toHaveLength(11);
  });
});

// ---------------------------------------------------------------- Modo Equilibrado

describe("Modo Equilibrado", () => {
  const maxedProfile = profile({
    xp: { guerreiro: 1e6 }, essence: 999,
    talents: { guerreiro: { "pele-grossa": 2, veterano: 1, "heranca-de-guerra": 1 } },
    workshop: { "corpo-forte": 3, "bolso-extra": 1, "segunda-chance": 1, "bolsa-de-viagem": 3 },
  });
  const all = activeModifiers(C, maxedProfile, "guerreiro");

  it("não aplica nenhuma melhoria: vida, ouro, baralho, espaços e fase iniciais são os de sempre", () => {
    expect(all.length).toBeGreaterThan(4);
    const balanced = createRun(C, { seed: 3, character: "guerreiro", modifiers: all, balanced: true });
    const plain = createRun(C, { seed: 3, character: "guerreiro" });
    expect(balanced).toEqual({ ...plain, balanced: true });
    expect(balanced.modifiers).toEqual([]);
    expect(balanced.maxHp).toBe(75);
    expect(balanced.gold).toBe(99);
    expect(balanced.phase).toBe("map");
    expect(potionSlotsOf(C, balanced)).toBe(C.run.potionSlots);
    expect(combatOptions(C, { ...balanced, phase: "combat", position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }] })).toMatchObject({ modifiers: [], revive: null });
    // Sem Modo Equilibrado as mesmas melhorias valem.
    const normal = createRun(C, { seed: 3, character: "guerreiro", modifiers: all });
    expect(normal.maxHp).toBeGreaterThan(75);
    expect(normal.phase).toBe("heritage");
  });

  it("não dá Essência nem XP, mas a run conta como terminada", () => {
    const run = { ...createRun(C, { seed: 1, character: "guerreiro", modifiers: all, balanced: true }), act: 2, path: [{ floor: 1, index: 0 }, { floor: 2, index: 0 }], stats: { elites: 2, bosses: 1 } };
    const end = evaluateRunEnd(C, maxedProfile, { run, won: true });
    expect(end.summary).toMatchObject({ balanced: true, xp: 0, essence: { total: 0 }, pointsGained: 0 });
    expect(end.profile.essence).toBe(maxedProfile.essence);
    expect(end.profile.xp).toEqual(maxedProfile.xp);
    expect(end.profile.runs).toBe(1);
    expect(end.profile.wins.guerreiro).toBe(1);
  });

  it("conta para os desbloqueios de combate e de fim de run", () => {
    const run = createRun(C, { seed: 1, character: "guerreiro", balanced: true });
    const combat = createCombat(C, { seed: 1, character: "guerreiro", encounter: "rei-ogro", kind: "boss", act: 1 }).state;
    combat.phase = "won";
    expect(evaluateCombatEnd(C, createProfile(), { run, combat }).newly.map((u) => u.id)).toContain("chefe-do-ato-1");
    const won = evaluateRunEnd(C, createProfile(), { run: { ...run, phase: "won" }, won: true });
    expect(won.newly.map((u) => u.id)).toContain("vencer-o-ato-3");
    expect(won.profile.ascension.guerreiro).toBe(1);
  });

  it("pela tela: o aviso aparece, e a run começa sem melhorias mesmo com talentos e Santuário do Herói", () => {
    const app = new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore(), profile: { ...maxedProfile, unlocked: [] } }, () => 9);
    app.pressTitle(1);
    expect(app.balancedMode).toBe(false);
    app.keyDown("e");
    expect(app.balancedMode).toBe(true);
    expect(app.infoLines().join(" ")).toMatch(/Modo Equilibrado/);
    app.keyDown("1");
    app.keyDown("Enter");
    expect(app.run).toMatchObject({ balanced: true, maxHp: 75, gold: 99, modifiers: [], phase: "map" });
    const off = new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore(), profile: { ...maxedProfile, unlocked: [] } }, () => 9);
    off.pressTitle(1);
    off.keyDown("1");
    off.keyDown("Enter");
    expect(off.run.balanced).toBe(false);
    expect(off.run.maxHp).toBeGreaterThan(75);
    expect(off.run.phase).toBe("heritage");
  });
});

// ---------------------------------------------------------------- Save e perfil restauram igual

describe("save e perfil restauram igual", () => {
  const full = profile({
    runs: 4, essence: 123, xp: { guerreiro: 1000, mago: 1000 }, wins: { guerreiro: 1 }, unlocked: ["chefe-do-ato-1"], ascension: { guerreiro: 2 },
    talents: { guerreiro: { "pele-grossa": 2, "heranca-de-guerra": 1 }, mago: { "mg-pele-arcana": 1 } }, arvores: ["mago"],
    workshop: { "corpo-forte": 2, "segunda-chance": 1, "mercador-amigo": 1 }, best: { guerreiro: { won: true, act: 3, floor: 12, ascension: 1 } },
  });

  it("o perfil volta idêntico (inclusive Essência, XP, talentos e Santuário do Herói)", () => {
    const back = restoreProfile(serializeProfile(full));
    expect(back).toEqual({ ok: true, profile: full });
    expect(JSON.parse(serializeProfile(full)).version).toBe(PROFILE_VERSION);
  });

  it("perfil de versão 1 (sem melhorias) é migrado sem perder nada; outras versões só avisam", () => {
    const old = { runs: 3, wins: { guerreiro: 1 }, best: {}, unlocked: ["chefe-do-ato-1"], ascension: { guerreiro: 1 } };
    const r = restoreProfile(JSON.stringify({ format: "cards-of-the-hero/profile", version: 1, profile: old }));
    expect(r).toEqual({ ok: true, profile: { ...createProfile(), ...old, unlocked: [...old.unlocked, ...MARCOS_DOS_HEROIS_NOVOS] } }); // quem já jogava tinha todos os heróis
    expect(restoreProfile(JSON.stringify({ format: "cards-of-the-hero/profile", version: 9, profile: old }))).toMatchObject({ ok: false, reason: "version" });
    expect(restoreProfile(JSON.stringify({ format: "cards-of-the-hero/profile", version: 2, profile: { ...full, talents: { guerreiro: { a: "x" } } } }))).toMatchObject({ ok: false });
    expect(restoreProfile(JSON.stringify({ format: "cards-of-the-hero/profile", version: 2, profile: { ...full, essence: 1.5 } }))).toMatchObject({ ok: false });
  });

  it("a run com melhorias, Herança, Modo Equilibrado e segunda chance volta idêntica", () => {
    const mods = activeModifiers(C, full, "guerreiro");
    for (const run of [
      createRun(C, { seed: 8, character: "guerreiro", ascension: 2, modifiers: mods }),
      createRun(C, { seed: 8, character: "guerreiro", modifiers: mods, balanced: true }),
      { ...createRun(C, { seed: 8, character: "mago", modifiers: activeModifiers(C, full, "mago") }), reviveUsed: true },
    ]) {
      const back = restoreRun(C, serializeRun(run));
      expect(back).toEqual({ ok: true, run });
    }
  });

  it("depois de jogar com melhorias, restaurar e continuar dá o mesmo resultado", () => {
    let run = createRun(C, { seed: 11, character: "guerreiro", modifiers: activeModifiers(C, full, "guerreiro") });
    for (let i = 0; i < 25 && run.phase !== "won" && run.phase !== "dead"; i++) {
      const back = restoreRun(C, serializeRun(run));
      expect(back.ok && back.run).toEqual(run);
      run = botStep(C, run);
    }
    expect(run.fights).toBeGreaterThan(0);
    const back = restoreRun(C, serializeRun(run));
    if (!back.ok) throw new Error(back.message);
    const go = (r: RunState) => { for (let i = 0; i < 40 && r.phase !== "won" && r.phase !== "dead"; i++) r = botStep(C, r); return r; };
    expect(go(back.run)).toEqual(go(run));
  });

  it("save da versão 1 entra como run normal (sem melhorias); versão desconhecida só avisa", () => {
    const run = createRun(C, { seed: 3, character: "guerreiro" });
    const { modifiers: _m, balanced: _b, reviveUsed: _r, heritage: _h, ...rest } = run;
    const old = { ...rest, stats: { elites: 1 } };
    const r = restoreRun(C, JSON.stringify({ format: SAVE_FORMAT, version: 1, run: old }));
    expect(r.ok && r.run).toEqual({ ...run, stats: { elites: 1, bosses: 0 } });
    expect(restoreRun(C, JSON.stringify({ format: SAVE_FORMAT, version: SAVE_VERSION + 1, run }))).toMatchObject({ ok: false, reason: "version" });
    const bad = (patch: object) => restoreRun(C, JSON.stringify({ format: SAVE_FORMAT, version: SAVE_VERSION, run: { ...run, ...patch } }));
    expect(bad({ modifiers: "x" })).toMatchObject({ ok: false });
    expect(bad({ balanced: 1 })).toMatchObject({ ok: false });
    expect(bad({ heritage: [1] })).toMatchObject({ ok: false });
    expect(bad({ stats: { elites: 0 } })).toMatchObject({ ok: false });
  });

  it("o navegador guarda e relê perfil e save iguais", () => {
    const store = new MemoryStore();
    store.setItem(PROFILE_KEY, serializeProfile(full));
    const app = new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: store }, () => 9);
    expect(app.profile).toEqual(full);
    app.pressTitle(1);
    app.keyDown("1"); // Guerreiro, com Herança
    app.keyDown("Enter");
    expect(app.run.phase).toBe("heritage");
    app.keyDown("1"); // escolhe a 1ª carta: entra no mapa e salva
    expect(app.screen).toBe("map");
    const saved = restoreRun(C, store.getItem(SAVE_KEY)!);
    expect(saved.ok && saved.run).toEqual(app.run);
    const again = new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: store }, () => 9);
    expect(again.run).toEqual(app.run);
    expect(again.profile).toEqual({ ...full, preferencias: { ultimoPersonagem: "guerreiro" } }); // a run guarda o último personagem jogado
  });
});

// ---------------------------------------------------------------- Telas

describe("telas: resumo, árvore de talentos, Santuário do Herói e personagem", () => {
  const mkApp = (p: Profile, store = new MemoryStore()) =>
    new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: store, profile: p }, () => 9);
  const press = (app: App, id: string) => app.pressTitle(app.titleButtons.findIndex((b) => b.id === id));

  it("o resumo aparece ao abandonar, com Essência, XP e subida de nível; depois vem o menu", () => {
    const store = new MemoryStore();
    const app = mkApp(profile({ unlocked: [], xp: { guerreiro: 90 } }), store);
    press(app, "new");
    app.keyDown("1");
    app.keyDown("Enter");
    app.run = { ...app.run, act: 2, path: Array.from({ length: 5 }, (_, i) => ({ floor: i + 1, index: 0 })), stats: { elites: 2, bosses: 1 } };
    press(app, "abandon");
    press(app, "abandon");
    expect(app.screen).toBe("summary");
    const s = app.lastSummary!;
    expect(s).toMatchObject({ won: false, floors: 17, elites: 2, bosses: 1, xp: 128, levelBefore: 0, levelAfter: 1, pointsGained: 1 });
    expect(s.essence.total).toBe(64);
    expect(app.profile.essence).toBe(64);
    expect(JSON.parse(store.getItem(PROFILE_KEY)!).profile.essence).toBe(64); // o perfil foi guardado
    app.pointerDown(5, 5);
    expect(app.screen).toBe("title");
  });

  it("perder o combate também mostra o resumo", () => {
    const app = mkApp(profile({ unlocked: [] }));
    press(app, "new");
    app.keyDown("1");
    app.keyDown("Enter");
    const room = app.run.map.floors[0]![0]!;
    (app as unknown as { run: RunState }).run = { ...app.run, phase: "combat", position: { floor: 1, index: room.index }, path: [{ floor: 1, index: room.index }] };
    (app as unknown as { afterChange(p: string): void }).afterChange("map");
    app.update(100_000);
    const g = app.game as unknown as { state: CombatState; result: string };
    g.state.player.hp = 0;
    g.state.phase = "lost";
    g.result = "lost";
    app.pointerDown(5, 5);
    expect(app.screen).toBe("summary");
    expect(app.lastSummary).toMatchObject({ won: false, floors: 0 });
    expect(app.infoLines()[0]).toMatch(/continuar/i);
  });

  it("Salão dos Heróis: abre a página do herói; as setas trocam de herói e Esc volta ao menu", () => {
    liberacao.personagens = false; // aqui valem as regras de desbloqueio (o interruptor temporário volta no afterEach)
    const app = mkApp(profile({ unlocked: ["chefe-do-ato-1", ...MARCOS_DOS_HEROIS_NOVOS], xp: { guerreiro: 130, mago: 0 } }));
    press(app, "characters");
    expect(app.screen).toBe("select");
    expect(app.viewable.map((c) => c.id)).toEqual(["guerreiro", "mago", "guardiao", "alquimista", "espadachim", "necromante", "assassino", "bruxa_astral"]); // a Elfa está bloqueada
    expect(app.characters[app.selected]!.id).toBe("guerreiro");
    app.keyDown("ArrowRight");
    expect(app.characters[app.selected]!.id).toBe("mago");
    app.keyDown("Escape");
    expect(app.screen).toBe("title");
  });

  it("Salão dos Heróis: com uma run em andamento dá para ver os heróis, mas Jogar não começa outra", () => {
    const app = mkApp(profile({ unlocked: [], xp: {} }));
    app.active = true; // há uma run para continuar
    press(app, "characters");
    const antes = app.run;
    app.keyDown("Enter");
    expect(app.screen).toBe("select");
    expect(app.run).toBe(antes);
    expect(app.notice).toMatch(/run em andamento/);
  });

  it("talentos: comprar pelo teclado e pelo mouse; sem pontos, avisa", () => {
    const store = new MemoryStore();
    const app = mkApp(profile({ unlocked: [], xp: { guerreiro: 180 } }), store);
    press(app, "characters");
    app.keyDown("t");
    expect(app.screen).toBe("talents");
    app.keyDown("Enter"); // o foco começa no 1º talento
    expect(app.profile.talents.guerreiro).toEqual({ "pele-grossa": 1 });
    expect(JSON.parse(store.getItem(PROFILE_KEY)!).profile.talents.guerreiro).toEqual({ "pele-grossa": 1 });
    app.keyDown("Tab");
    app.keyDown("Enter");
    expect(app.notice).toMatch(/Pontos de Talento insuficientes/);
    expect(app.profile.talents.guerreiro).toEqual({ "pele-grossa": 1 });
    app.keyDown("Escape");
    expect(app.screen).toBe("select"); // a árvore volta para a página do herói
  });

  it("Santuário do Herói: comprar com Essência; sem Essência suficiente, avisa e não compra", () => {
    const app = new App(CE, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore(), profile: profile({ unlocked: [], essence: 100 }) }, () => 9);
    app.abrirSantuario();
    expect(app.screen).toBe("workshop");
    app.keyDown("1"); // Bolsa de Viagem, 40
    expect(app.profile.essence).toBe(60);
    app.keyDown("1"); // custa 80
    expect(app.notice).toMatch(/Essência insuficiente/);
    expect(app.profile.workshop).toEqual({ "bolsa-de-viagem": 1 });
    app.keyDown("7"); // Segunda Chance, 400
    expect(app.profile.workshop["segunda-chance"]).toBeUndefined();
    app.keyDown("Escape");
    expect(app.screen).toBe("title");
  });

  it("as melhorias compradas valem na run seguinte (ouro, vida e carta inicial)", () => {
    const app = mkApp(profile({
      unlocked: [], workshop: { "bolsa-de-viagem": 2, "corpo-forte": 1 }, xp: { guerreiro: 100 }, talents: { guerreiro: { "pele-grossa": 1 } },
    }));
    press(app, "new");
    app.keyDown("1");
    app.keyDown("Enter");
    expect(app.run.gold).toBe(99 + 20);
    expect(app.run.maxHp).toBe(75 + 3 + 2);
    expect(app.run.balanced).toBe(false);
  });

  it("a escolha do herói mostra o nível de cada personagem", () => {
    const app = mkApp(profile({ unlocked: [], xp: { guerreiro: 365 } }));
    press(app, "new");
    expect(levelFromXp(C, app.profile.xp.guerreiro!)).toBe(2);
  });
});

// ---------------------------------------------------------------- O motor não conhece os talentos

describe("o motor não tem regra de personagem fora dos dados", () => {
  it("nenhum arquivo do motor cita talentos, melhorias ou cartas pelo id", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const dir = new URL("../src/engine/", import.meta.url);
    const words = [
      "pele-grossa", "maos-firmes", "veterano", "folego-de-ferro", "mente-agucada", "marca-duradoura", "aljava-maior", "heranca-de-guerra",
      "bolsa-de-viagem", "corpo-forte", "bolso-extra", "mercador-amigo", "segunda-chance", "guerreiro", "mago", "elfa", "medalha-de-ferro",
    ];
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".ts"))) {
      const src = readFileSync(new URL(f, dir), "utf8");
      for (const w of words) expect(src, `${f} cita "${w}"`).not.toContain(`"${w}"`);
    }
  });
});

// ---------------------------------------------------------------- Auxiliares

/** Compra a poção 0 da loja (sem passar pela tela). */
function buyPotionHelper(run: RunState): RunState {
  return buyPotion(C, run, 0);
}

/** Uma run parada numa loja, com os modificadores dados (o estoque sai da semente e do andar). */
function atShop(seed: number, modifiers: Modifier[]): RunState {
  const base = createRun(C, { seed, character: "guerreiro", modifiers });
  const node = base.map.floors.flat().find((n) => n.type === "shop")!;
  const parent = base.map.floors[node.floor - 2]!.find((p) => p.next.includes(node.index))!;
  const pos = { floor: parent.floor, index: parent.index };
  return enterRoom(C, { ...base, position: pos, path: [pos] }, node.index);
}

// ---------------------------------------------------------------- Resetar talentos e Santuário do Herói

import { resetTalents, resetWorkshop, workshopSpent } from "../src/engine";
import { RESET_BUTTON } from "../src/ui/layout";

describe("resetar talentos e Santuário do Herói", () => {
  const spent = profile({
    xp: { guerreiro: 400, mago: 260 }, essence: 20,
    talents: { guerreiro: { "pele-grossa": 2, veterano: 1 }, mago: { "mg-pele-arcana": 1 } }, arvores: ["mago"],
    workshop: { "bolsa-de-viagem": 3, "corpo-forte": 1, "segunda-chance": 1 },
  });

  it("talentos: zera só os do personagem e devolve os pontos (o nível não muda)", () => {
    const before = talentPoints(C, spent, "guerreiro");
    expect(before.spent).toBe(3);
    const r = resetTalents(C, spent, "guerreiro");
    expect(r.talents.guerreiro).toBeUndefined();
    expect(r.talents.mago).toEqual({ "mg-pele-arcana": 1 }); // o do outro personagem fica
    const after = talentPoints(C, r, "guerreiro");
    expect(after).toEqual({ earned: before.earned, spent: 0, free: before.earned });
    expect(r.xp).toEqual(spent.xp);
    expect(spent.talents.guerreiro).toEqual({ "pele-grossa": 2, veterano: 1 }); // o perfil original não muda
    expect(activeModifiers(C, r, "guerreiro")).toEqual(activeModifiers(C, profile({ ...spent, talents: {} }), "guerreiro"));
  });

  it("talentos: depois de resetar dá para gastar os pontos de outro jeito", () => {
    const r = buyTalent(C, resetTalents(C, spent, "guerreiro"), "guerreiro", "maos-firmes");
    expect(r.talents.guerreiro).toEqual({ "maos-firmes": 1 });
  });

  it("talentos: sem nada comprado, recusa", () => {
    expect(() => resetTalents(C, spent, "elfa")).toThrow(/Não há talentos/);
    expect(() => resetTalents(C, createProfile(), "guerreiro")).toThrow(EngineError);
    expect(() => resetTalents(C, spent, "fantasma")).toThrow(/desconhecido/);
  });

  it("Santuário do Herói: devolve toda a Essência gasta e zera os níveis", () => {
    expect(workshopSpent(CE, spent)).toBe(40 + 80 + 120 + 60 + 600);
    const r = resetWorkshop(CE, spent);
    expect(r.essence).toBe(20 + 900);
    expect(r.workshop).toEqual({});
    expect(spent.essence).toBe(20);
    expect(workshopSpent(CE, r)).toBe(0);
  });

  it("Santuário do Herói: comprar e resetar não cria nem perde Essência", () => {
    let p = profile({ essence: 500 });
    p = buyWorkshop(CE, p, "bolsa-de-viagem");
    p = buyWorkshop(CE, p, "bolsa-de-viagem");
    p = buyWorkshop(CE, p, "corpo-forte");
    expect(p.essence).toBe(500 - 40 - 80 - 60);
    expect(resetWorkshop(CE, p).essence).toBe(500);
    expect(() => resetWorkshop(CE, createProfile())).toThrow(/Não há melhorias/);
  });

  it("pela tela: o botão pede confirmação, devolve os pontos e guarda o perfil", () => {
    const store = new MemoryStore();
    const app = new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: store, profile: spent }, () => 9);
    app.pressTitle(app.titleButtons.findIndex((b) => b.id === "characters"));
    app.keyDown("t");
    expect(app.screen).toBe("talents");
    app.pointerDown(RESET_BUTTON.x + 3, RESET_BUTTON.y + 3);
    expect(app.confirmReset).toBe(true);
    expect(app.profile.talents.guerreiro).toEqual({ "pele-grossa": 2, veterano: 1 }); // ainda não
    expect(app.notice).toMatch(/Clique de novo/);
    app.keyDown("r"); // segunda vez (tecla)
    expect(app.profile.talents.guerreiro).toBeUndefined();
    expect(app.confirmReset).toBe(false);
    expect(app.notice).toMatch(/resetados/);
    expect(JSON.parse(store.getItem(PROFILE_KEY)!).profile.talents.guerreiro).toBeUndefined();
    app.keyDown("r");
    app.keyDown("r"); // nada mais para resetar
    expect(app.notice).toMatch(/Não há talentos/);
  });

  it("pela tela: confirmar pede de novo se mudou de ideia (comprar ou sair cancela)", () => {
    const app = new App(CE, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore(), profile: { ...spent, essence: 1000 } }, () => 9);
    app.abrirSantuario();
    expect(app.screen).toBe("workshop");
    app.keyDown("r");
    expect(app.confirmReset).toBe(true);
    expect(app.notice).toMatch(/900 de Essência/);
    app.keyDown("2"); // comprar outra coisa cancela a confirmação
    expect(app.confirmReset).toBe(false);
    expect(app.profile.workshop["corpo-forte"]).toBe(2);
    app.keyDown("r");
    app.keyDown("Escape");
    expect(app.confirmReset).toBe(false); // sair cancela
    app.abrirSantuario();
    const total = workshopSpent(CE, app.profile) + app.profile.essence;
    app.keyDown("r");
    app.keyDown("r");
    expect(app.profile.workshop).toEqual({});
    expect(app.profile.essence).toBe(total);
    expect(app.notice).toMatch(/Santuário do Herói resetado/);
  });

  it("uma run que já começou não muda ao resetar (as melhorias dela estão guardadas)", () => {
    const run = createRun(CE, { seed: 1, character: "guerreiro", modifiers: activeModifiers(CE, spent, "guerreiro") });
    const mods = JSON.stringify(run.modifiers);
    resetTalents(CE, spent, "guerreiro");
    resetWorkshop(CE, spent);
    expect(JSON.stringify(run.modifiers)).toBe(mods);
    expect(run.maxHp).toBeGreaterThan(75);
  });
});

describe("talentos do Espadachim Arcano e da Bruxa Astral", () => {
  const comboDe = (s: CombatState) => s.combo;

  it("os 6 talentos antigos de cada um continuam na árvore (com os mesmos ids)", () => {
    expect(talentsOf(C, "espadachim").map((t) => t.id)).toEqual(expect.arrayContaining(["pele-de-aco", "lamina-afiada", "guarda-firme", "bussola-calibrada", "primeiro-movimento", "heranca-da-lamina"]));
    expect(talentsOf(C, "bruxa_astral").map((t) => t.id)).toEqual(expect.arrayContaining(["pele-estelar", "foco-estelar", "veu-reforcado", "astrolabio-polido", "orbita-inicial", "heranca-cosmica"]));
    expect(talent("pele-de-aco").costs).toEqual([1, 1, 1]);
    expect(talent("pele-estelar").costs).toEqual([1, 1, 1]);
    expect(talent("heranca-da-lamina").effects).toEqual([{ type: "heritage", rarity: "common", choices: 3 }]);
    expect(talent("heranca-cosmica").effects).toEqual([{ type: "heritage", rarity: "common", choices: 3 }]);
  });

  it("Pele de Aço e Pele Estelar: +1 de vida máxima por nível", () => {
    for (const [ch, id] of [["espadachim", "pele-de-aco"], ["bruxa_astral", "pele-estelar"]] as const) {
      const base = mk(ch).maxHp;
      const run = mk(ch, { modifiers: activeModifiers(C, profile({ talents: { [ch]: { [id]: 2 } } }), ch) });
      expect(run.maxHp).toBe(base + 2);
    }
  });

  it("Lâmina Afiada +1; Guarda Firme, Foco Estelar e Véu Reforçado: +2 nas cartas iniciais", () => {
    const esp = activeModifiers(C, profile({ talents: { espadachim: { "lamina-afiada": 1, "guarda-firme": 1 } } }), "espadachim");
    expect(modifiedCard(C.cards["golpe-de-espada"]!, esp).effects[0]).toMatchObject({ amount: C.cards["golpe-de-espada"]!.effects[0]!["amount" as never] as number + 1 });
    for (const id of ["golpe-de-espada", "corte-arcano"]) {
      const antes = (C.cards[id]!.effects[0] as { amount: number }).amount;
      expect((modifiedCard(C.cards[id]!, esp).effects[0] as { amount: number }).amount).toBe(antes + 1);
      expect((modifiedCard(C.cards[id + "+"]!, esp).effects[0] as { amount: number }).amount).toBe((C.cards[id + "+"]!.effects[0] as { amount: number }).amount + 1);
    }
    for (const id of ["guarda", "postura-arcana"]) {
      const antes = (C.cards[id]!.effects[0] as { amount: number }).amount;
      expect((modifiedCard(C.cards[id]!, esp).effects[0] as { amount: number }).amount).toBe(antes + 2);
    }
    const bru = activeModifiers(C, profile({ talents: { bruxa_astral: { "foco-estelar": 1, "veu-reforcado": 1 } } }), "bruxa_astral");
    for (const [id, mais] of [["projetil-estelar", 1], ["veu-estelar", 2]] as const) {
      const antes = (C.cards[id]!.effects[0] as { amount: number }).amount;
      expect((modifiedCard(C.cards[id]!, bru).effects[0] as { amount: number }).amount).toBe(antes + mais);
    }
  });

  it("Bússola Calibrada: 2 de Combo no início do combate; a Carga Arcana continua 1", () => {
    const abrir = (m: Modifier[]) => createCombat(C, { seed: 3, character: "espadachim", encounter: "dupla-de-goblins", relics: ["bussola-arcana"], modifiers: m }).state;
    const sem = abrir([]);
    const com = abrir(activeModifiers(C, profile({ talents: { espadachim: { "bussola-calibrada": 1 } } }), "espadachim"));
    expect(comboDe(sem)).toBe(1);
    expect(comboDe(com)).toBe(2);
    expect(sem.player.statuses["arcaneCharge"]).toBe(1);
    expect(com.player.statuses["arcaneCharge"]).toBe(1);
  });

  it("Primeiro Movimento: só o primeiro ataque do combate dá +1 de Combo", () => {
    const mods: Modifier[] = [{ type: "firstAttackCombo", amount: 1 }];
    let s = withHand(fight("espadachim", mods), ["guarda", "golpe-de-espada", "golpe-de-espada", "golpe-de-espada"], 5);
    s = playCard(C, s, 0).state; // habilidade: não conta
    expect(s.combo).toBe(1);
    s = playCard(C, s, 0, 0).state; // 1º ataque: +1 de Combo a mais
    expect(s.combo).toBe(3);
    s = playCard(C, s, 0, 0).state; // 2º ataque: só o +1 normal
    expect(s.combo).toBe(4);
    // sem o talento, cada carta soma 1
    let t = withHand(fight("espadachim", []), ["golpe-de-espada", "golpe-de-espada"], 5);
    t = playCard(C, t, 0, 0).state;
    expect(t.combo).toBe(1);
    // no combate seguinte vale de novo
    let u = withHand(fight("espadachim", mods), ["golpe-de-espada"], 5);
    u = playCard(C, u, 0, 0).state;
    expect(u.combo).toBe(2);
  });

  it("Astrolábio Polido: ao ativar o Astrolábio, além da energia, compra 1 carta", () => {
    const girar = (m: Modifier[]) => {
      let s = withHand(fight("bruxa_astral", m, ["astrolabio-de-prata"]), ["girar-astros", "constelacao"], 5);
      s.fase = 0; // Crescente: girar leva à Cheia
      const e0 = s.player.energy, h0 = s.hand.length;
      s = playCard(C, s, 0, 0).state;
      return { energia: s.player.energy - e0, mao: s.hand.length - h0 };
    };
    const base = girar([]);
    const polido = girar([{ type: "relicDraw", relic: "astrolabio-de-prata", amount: 1 }]);
    expect(polido.mao).toBe(base.mao + 1);
    expect(polido.energia).toBe(base.energia);
  });

  it("Órbita Inicial: compra 1 na primeira vez que uma carta avança a fase; o avanço do turno não conta", () => {
    const mods: Modifier[] = [{ type: "firstPhaseDraw", amount: 1 }];
    const abrir = (m: Modifier[]) => {
      const s = withHand(fight("bruxa_astral", m), ["fenda-no-tempo", "fenda-no-tempo", "fenda-no-tempo"], 9);
      s.fase = 0;
      return s;
    };
    const m0 = abrir(mods).hand.length;
    let s = abrir(mods);
    s = playCard(C, s, 0).state;
    expect(s.hand.length - m0).toBe(-1 + 1); // jogou 1 carta, comprou 1
    s = playCard(C, s, 0).state;
    expect(s.hand.length - m0).toBe(-2 + 1); // 2ª vez: sem compra
    const sem = playCard(C, abrir([]), 0).state;
    expect(sem.hand.length - m0).toBe(-1);
    // o avanço automático do início do turno não gasta nem dispara o bônus
    let t = fight("bruxa_astral", mods);
    t = endTurn(C, t).state;
    expect(t.modsUsed).toEqual([]);
  });

  it("o Modo Equilibrado continua ignorando os talentos novos", () => {
    const prof = profile({ xp: { espadachim: 580, bruxa_astral: 580 }, talents: { espadachim: { "primeiro-movimento": 1 }, bruxa_astral: { "orbita-inicial": 1 } } });
    for (const ch of ["espadachim", "bruxa_astral"]) {
      expect(mk(ch, { balanced: true, modifiers: activeModifiers(C, prof, ch) }).modifiers).toEqual([]);
    }
  });

  it("a árvore de talentos mostra e vende talentos de cada um, seguindo as regras da árvore", () => {
    const app = new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore(), profile: profile({ unlocked: [], xp: { espadachim: 5000, bruxa_astral: 5000 } }) }, () => 9);
    app.pressTitle(app.titleButtons.findIndex((b) => b.id === "characters"));
    for (const ch of ["espadachim", "bruxa_astral"]) {
      while (app.characters[app.selected]!.id !== ch) app.keyDown("ArrowRight");
      app.keyDown("t");
      expect(app.screen).toBe("talents");
      for (let i = 0; i < 6; i++) app.buyTalentAt(i);
      const comprados = Object.keys(app.profile.talents[ch] ?? {});
      expect(comprados.length).toBeGreaterThan(0);
      expect(talentsOf(C, ch).map((t) => t.id)).toEqual(expect.arrayContaining(comprados));
      expect(treeViolation(C, app.profile, ch)).toBeNull();
      app.keyDown("Escape");
    }
  });
});
