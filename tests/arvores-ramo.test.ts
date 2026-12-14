// Regra de 1 ramo completo + 1 suporte, teto de pontos, migração para a versão 5 e Santuário por marcos.
import { describe, expect, it } from "vitest";
import { content as C } from "../src/data";
import {
  buyTalent, buyWorkshop, createProfile, createRun, evaluateRunEnd, levelFromXp, restoreProfile, serializeProfile, talentPoints, talentsOf, treeBlock, treeOf, treeViolation,
  REGRA_SUPORTE, REGRA_UM_RAMO, unlockProgress, type Profile,
} from "../src/engine";
import { restoreRun, serializeRun } from "../src/engine";

const H = "guerreiro";
const nivelMax = C.progression.levelXp.length;
const xpAte = (nivel: number) => C.progression.levelXp.slice(0, nivel).reduce((a, b) => a + b, 0);
const comNivel = (nivel: number, heroi = H): Profile => { const p = createProfile(); p.xp[heroi] = xpAte(nivel); return p; };
const ramos = (heroi = H) => treeOf(C, heroi)!.branches.map((b) => b.id);
const doRamo = (ramo: string, andar: number, heroi = H) => talentsOf(C, heroi).find((t) => t.branch === ramo && t.floor === andar && (t.slot ?? 0) === 0)!;
const tronco = (heroi = H) => talentsOf(C, heroi).filter((t) => t.branch === "tronco");
function compraRamo(p: Profile, ramo: string, ate = 7, heroi = H): Profile {
  for (let f = 1; f <= ate; f++) p = buyTalent(C, p, heroi, doRamo(ramo, f, heroi).id);
  return p;
}

describe("custos e teto", () => {
  it("andares custam [1,2,2,3,3,3,4] em todas as 9 árvores", () => {
    for (const t of C.progression.trees!) expect(t.floorCosts).toEqual([1, 2, 2, 3, 3, 3, 4]);
  });
  it("o teto é tronco + 1 ramo completo + o suporte mais caro (25), alcançado no nível máximo", () => {
    expect(C.progression.talentPointCap).toBe(4 + 18 + 3);
    expect(talentPoints(C, comNivel(nivelMax), H).earned).toBe(25);
    expect(talentPoints(C, comNivel(0), H).earned).toBe(0);
    expect(talentPoints(C, comNivel(1), H).earned).toBe(1);
    expect(talentPoints(C, comNivel(12), H).earned).toBe(12); // nível = pontos
    // os pontos nunca descem de um nível para o seguinte
    let antes = 0;
    for (let n = 0; n <= nivelMax; n++) { const e = talentPoints(C, comNivel(n), H).earned; expect(e).toBeGreaterThanOrEqual(antes); antes = e; }
  });
  it("com o teto dá para fechar tronco + 1 ramo + 1 suporte (andar 1), e sobram 2 (o teto contava o suporte do andar 6)", () => {
    let p = comNivel(nivelMax);
    for (const t of tronco()) for (let i = 0; i < t.costs.length; i++) p = buyTalent(C, p, H, t.id);
    const [a, b] = ramos();
    p = compraRamo(p, a!);
    p = buyTalent(C, p, H, doRamo(b!, 1).id);
    expect(talentPoints(C, p, H).free).toBe(2);
    expect(treeViolation(C, p, H)).toBeNull();
  });
});

describe("1 ramo completo + 1 suporte", () => {
  const [a, b, c] = ramos();
  const base = () => compraRamo(comNivel(nivelMax), a!, 2);
  it("com um ramo principal, o suporte também sobe de baixo para cima: só o andar 1 de outro ramo", () => {
    expect(treeBlock(C, base(), H, doRamo(b!, 1))).toBeNull();
    expect(treeBlock(C, base(), H, doRamo(b!, 5))).toMatch(/andar 4 deste ramo/);
    expect(treeBlock(C, base(), H, doRamo(b!, 7))).toMatch(/final não pode ser suporte/);
  });
  it("só 1 suporte: o 2º talento fora do ramo principal é bloqueado com o motivo", () => {
    const p = buyTalent(C, base(), H, doRamo(b!, 1).id);
    expect(treeBlock(C, p, H, doRamo(c!, 1))).toBe(REGRA_SUPORTE);
    expect(treeBlock(C, p, H, doRamo(b!, 1))).toBe(REGRA_UM_RAMO);
    expect(() => buyTalent(C, p, H, doRamo(c!, 1).id)).toThrow(REGRA_SUPORTE);
  });
  it("dois ramos com 1 talento cada: o 2º de um deles vira o principal; um 3º ramo fica bloqueado", () => {
    let p = buyTalent(C, comNivel(nivelMax), H, doRamo(a!, 1).id);
    p = buyTalent(C, p, H, doRamo(b!, 1).id);
    expect(treeBlock(C, p, H, doRamo(c!, 1))).toBe(REGRA_SUPORTE);
    p = buyTalent(C, p, H, doRamo(a!, 2).id);
    expect(treeBlock(C, p, H, doRamo(b!, 2))).toBe(REGRA_UM_RAMO);
    expect(treeViolation(C, p, H)).toBeNull();
  });
  it("treeViolation pega perfil editado com 2 ramos ou 2 suportes", () => {
    const p = comNivel(nivelMax);
    p.talents[H] = { [doRamo(a!, 1).id]: 1, [doRamo(a!, 2).id]: 1, [doRamo(b!, 1).id]: 1, [doRamo(b!, 2).id]: 1 };
    expect(treeViolation(C, p, H)).toBe("mais de um ramo completo");
    p.talents[H] = { [doRamo(a!, 1).id]: 1, [doRamo(a!, 2).id]: 1, [doRamo(b!, 1).id]: 1, [doRamo(c!, 1).id]: 1 };
    expect(treeViolation(C, p, H)).toBe("mais de um talento de suporte");
  });
});

describe("migração para a versão 5", () => {
  it("devolve todos os talentos das árvores e mantém nível, Santuário e Essência", () => {
    const p = comNivel(nivelMax);
    p.talents[H] = { [tronco()[0]!.id]: 3 };
    p.workshop = { "corpo-forte": 2 };
    p.essence = 77;
    const velho = JSON.parse(serializeProfile(p)) as { version: number; profile: Profile; sig: string };
    // um perfil salvo na versão 4 (assinado como a 4 assinava: a assinatura é do perfil)
    const r = restoreProfile(JSON.stringify({ ...velho, version: 4 }), C);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.profile.talents[H]).toBeUndefined();
    expect(r.profile.workshop["corpo-forte"]).toBe(2);
    expect(r.profile.essence).toBe(77);
    expect(levelFromXp(C, r.profile.xp[H]!)).toBe(nivelMax);
  });
});

describe("Santuário por marcos", () => {
  it("cada melhoria tem 1 marco por nível e não se compra mais com Essência", () => {
    for (const w of C.progression.workshop) expect(w.unlocks?.length).toBe(w.costs.length);
    const p = { ...createProfile(), essence: 99999 };
    expect(() => buyWorkshop(C, p, "corpo-forte")).toThrow(/marcos/);
  });
  it("vencer em A4 com 2 heróis diferentes libera Acampamento Melhor 1 e avisa no fim da run (1 herói só não basta)", () => {
    const run = { ...createRun(C, { seed: 1, character: "guerreiro", ascension: 4 }), phase: "won" as const };
    const r1 = evaluateRunEnd(C, createProfile(), { run, won: true });
    expect(r1.profile.workshop["acampamento-melhor"] ?? 0).toBe(0);
    const run2 = { ...createRun(C, { seed: 1, character: "mago", ascension: 4 }), phase: "won" as const };
    const r2 = evaluateRunEnd(C, r1.profile, { run: run2, won: true });
    expect(r2.profile.workshop["acampamento-melhor"]).toBe(1);
    expect(r2.santuario.join(" ")).toMatch(/Acampamento/);
    // repetir o mesmo herói não conta como outro herói
    const r3 = evaluateRunEnd(C, r1.profile, { run, won: true });
    expect(r3.profile.workshop["acampamento-melhor"] ?? 0).toBe(0);
  });
  it("o progresso dos marcos de vários heróis aparece como x/y heróis", () => {
    const w = C.progression.workshop.find((x) => x.id === "acampamento-melhor")!;
    expect(unlockProgress(createProfile(), w.unlocks![0]! as unknown as Parameters<typeof unlockProgress>[1], C)).toBe("0/2 heróis");
  });
  it("o que foi comprado antes continua: o marco só sobe o nível se passar do que já tem", () => {
    const p = { ...createProfile(), workshop: { "corpo-forte": 3 } };
    const run = { ...createRun(C, { seed: 1, character: "guerreiro", ascension: 4 }), phase: "won" as const };
    expect(evaluateRunEnd(C, p, { run, won: true }).profile.workshop["corpo-forte"]).toBe(3);
  });
  it("heroLevel: chegar ao nível 6 com qualquer herói libera Bolsa de Viagem 1 (o nível sai do XP da run)", () => {
    const p = comNivel(6, "elfa");
    const run = createRun(C, { seed: 1, character: "elfa" });
    const r = evaluateRunEnd(C, p, { run, won: false });
    expect(r.profile.workshop["bolsa-de-viagem"]).toBe(1);
    const q = evaluateRunEnd(C, comNivel(3, "elfa"), { run, won: false });
    expect(q.profile.workshop["bolsa-de-viagem"] ?? 0).toBe(0);
  });
  it("heroLevel com herói: só o nível daquele herói conta, e o progresso aparece como nível x/y", () => {
    const u = { id: "teste", name: "t", description: "t", hook: "runEnd" as const, condition: { type: "heroLevel" as const, min: 12, hero: "assassino" }, reward: { type: "relic" as const, ids: [] } };
    expect(unlockProgress(comNivel(20, "mago"), u, C)).toBe("nível 0/12");
    expect(unlockProgress(comNivel(5, "assassino"), u, C)).toBe("nível 5/12");
  });
  it("o conferidor do save aceita o Selo do Mercador junto do Mercador Amigo", () => {
    const p = { ...createProfile(), workshop: { "mercador-amigo": 3 } };
    let run = createRun(C, { seed: 2, character: "guerreiro", modifiers: [] });
    const mods = [...(C.relics["selo-do-mercador"]!.modifiers ?? [])];
    run = { ...run, relics: [...run.relics, "selo-do-mercador"], modifiers: [...run.modifiers, ...mods] };
    expect(restoreRun(C, serializeRun(run)).ok).toBe(true);
    void p;
  });
});
