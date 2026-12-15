// Árvores limitadas só pelos pontos (sem limite de ramos), teto de pontos, migração para a versão 5 e Santuário por marcos.
import { describe, expect, it } from "vitest";
import { content as C } from "../src/data";
import {
  buyTalent, workshopMaxLevel, createProfile, createRun, evaluateRunEnd, levelFromXp, restoreProfile, serializeProfile, talentPoints, talentsOf, treeBlock, treeOf, treeViolation,
  unlockProgress, type Profile,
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
  it("o teto é 25 pontos, alcançado no nível máximo", () => {
    expect(C.progression.talentPointCap).toBe(4 + 18 + 3);
    expect(talentPoints(C, comNivel(nivelMax), H).earned).toBe(25);
    expect(talentPoints(C, comNivel(0), H).earned).toBe(0);
    expect(talentPoints(C, comNivel(1), H).earned).toBe(1);
    expect(talentPoints(C, comNivel(12), H).earned).toBe(12); // nível = pontos
    // os pontos nunca descem de um nível para o seguinte
    let antes = 0;
    for (let n = 0; n <= nivelMax; n++) { const e = talentPoints(C, comNivel(n), H).earned; expect(e).toBeGreaterThanOrEqual(antes); antes = e; }
  });
  it("com o teto dá para fechar tronco + 1 ramo completo + andares 1 e 2 de outro ramo, e sobra 0", () => {
    let p = comNivel(nivelMax);
    for (const t of tronco()) for (let i = 0; i < t.costs.length; i++) p = buyTalent(C, p, H, t.id);
    const [a, b] = ramos();
    p = compraRamo(p, a!);
    p = buyTalent(C, p, H, doRamo(b!, 1).id);
    p = buyTalent(C, p, H, doRamo(b!, 2).id);
    expect(talentPoints(C, p, H).free).toBe(0);
    expect(treeViolation(C, p, H)).toBeNull();
  });
});

describe("sem limite de ramos: só os pontos limitam", () => {
  const [a, b, c] = ramos();
  it("dá para espalhar pontos pelos 3 ramos, cada um de baixo para cima", () => {
    let p = comNivel(nivelMax);
    for (const r of [a!, b!, c!]) {
      expect(treeBlock(C, p, H, doRamo(r, 1))).toBeNull();
      p = compraRamo(p, r, 3);
    }
    expect(talentPoints(C, p, H).spent).toBe(3 * (1 + 2 + 2));
    expect(treeViolation(C, p, H)).toBeNull();
  });
  it("em cada ramo, o andar N continua pedindo o andar N-1 do mesmo ramo", () => {
    let p = compraRamo(comNivel(nivelMax), a!, 7);
    for (const r of [b!, c!]) {
      expect(treeBlock(C, p, H, doRamo(r, 2))).toMatch(/andar 1 deste ramo/);
      p = buyTalent(C, p, H, doRamo(r, 1).id);
      expect(treeBlock(C, p, H, doRamo(r, 3))).toMatch(/andar 2 deste ramo/);
    }
  });
  it("o teto de 25 pontos continua valendo", () => {
    let p = comNivel(nivelMax);
    for (const t of tronco()) for (let i = 0; i < t.costs.length; i++) p = buyTalent(C, p, H, t.id);
    p = compraRamo(p, a!);
    p = buyTalent(C, p, H, doRamo(b!, 1).id);
    expect(talentPoints(C, p, H).free).toBe(2);
    p = buyTalent(C, p, H, doRamo(b!, 2).id);
    expect(talentPoints(C, p, H).free).toBe(0);
    expect(() => buyTalent(C, p, H, doRamo(c!, 1).id)).toThrow(/insuficientes/);
  });
  it("só 1 talento final: o andar 7 de outro ramo (com o andar 6 dele) é bloqueado", () => {
    let p = compraRamo(comNivel(nivelMax), a!, 7);
    p.talents[H] = { ...p.talents[H], ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((f) => [doRamo(b!, f).id, 1])) };
    expect(treeBlock(C, p, H, doRamo(b!, 7))).toMatch(/Só 1 talento final/);
  });
  it("treeViolation aceita 3 ramos e saves antigos com suporte de andar alto, e pega andar sem o anterior", () => {
    const p = comNivel(nivelMax);
    p.talents[H] = { [doRamo(a!, 1).id]: 1, [doRamo(a!, 2).id]: 1, [doRamo(a!, 3).id]: 1, [doRamo(b!, 1).id]: 1, [doRamo(b!, 2).id]: 1, [doRamo(b!, 3).id]: 1 };
    expect(treeViolation(C, p, H)).toBeNull();
    p.talents[H] = { [doRamo(a!, 1).id]: 1, [doRamo(b!, 1).id]: 1, [doRamo(c!, 1).id]: 1 };
    expect(treeViolation(C, p, H)).toBeNull();
    // suporte de andar alto da regra antiga continua aceito (o save carrega)
    p.talents[H] = { [doRamo(a!, 1).id]: 1, [doRamo(a!, 2).id]: 1, [doRamo(a!, 3).id]: 1, [doRamo(b!, 5).id]: 1 };
    expect(treeViolation(C, p, H)).toBeNull();
    expect(restoreProfile(serializeProfile(p), C).ok).toBe(true);
    // dois talentos sem o andar anterior não eram válidos em regra nenhuma
    p.talents[H] = { [doRamo(a!, 1).id]: 1, [doRamo(b!, 5).id]: 1, [doRamo(c!, 4).id]: 1 };
    expect(treeViolation(C, p, H)).toMatch(/sem o andar anterior/);
  });
});

describe("migração para a versão 5", () => {
  it("devolve todos os talentos das árvores e mantém nível e Santuário (e descarta a Essência antiga)", () => {
    const p = comNivel(nivelMax);
    p.talents[H] = { [tronco()[0]!.id]: 3 };
    p.workshop = { "corpo-forte": 2 };
    (p as unknown as Record<string, unknown>)["essence"] = 77; // campo antigo: descartado ao carregar
    const velho = JSON.parse(serializeProfile(p)) as { version: number; profile: Profile; sig: string };
    // um perfil salvo na versão 4 (assinado como a 4 assinava: a assinatura é do perfil)
    const r = restoreProfile(JSON.stringify({ ...velho, version: 4 }), C);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.profile.talents[H]).toBeUndefined();
    expect(r.profile.workshop["corpo-forte"]).toBe(2);
    expect(r.profile).not.toHaveProperty("essence");
    expect(levelFromXp(C, r.profile.xp[H]!)).toBe(nivelMax);
  });
});

describe("Santuário por marcos", () => {
  it("cada melhoria tem 1 marco por nível e nenhum preço (o nível máximo é o número de marcos)", () => {
    for (const w of C.progression.workshop) {
      expect(w.unlocks.length).toBe(workshopMaxLevel(w));
      expect(w).not.toHaveProperty("costs");
    }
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
