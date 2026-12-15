// Níveis de 0 a 25 (nível = pontos de talento), XP mais lenta, marcos de nível na escala nova e migração para a versão 6.
import { describe, expect, it } from "vitest";
import { content as C } from "../src/data";
import {
  createProfile, createRun, evaluateRunEnd, implausibleProfile, levelFromXp, makeProfileFile, restoreProfile, settleRun, talentPoints, type Profile,
} from "../src/engine";
import { perfilDeProgressao } from "../src/tools/realista";

const H = "guerreiro";
const xpAte = (nivel: number) => C.progression.levelXp.slice(0, nivel).reduce((a, b) => a + b, 0);
const total = xpAte(25);
/** Uma run vencida no A0 com 3 elites e os 3 chefes (a vitória típica, ~390 de XP). */
const vitoria = (ascension = 0) => ({
  ...createRun(C, { seed: 1, character: H, ascension }), act: 3, phase: "won" as const,
  path: Array.from({ length: 15 }, (_, i) => ({ floor: i + 1, index: 0 })), stats: { elites: 3, bosses: 3 },
});
const arquivoV5 = (p: Profile) => JSON.stringify({ ...JSON.parse(makeProfileFile(p)), version: 5 });

describe("níveis de 0 a 25", () => {
  it("o nível máximo é o teto de pontos e cada nível dá 1 ponto", () => {
    expect(C.progression.levelXp).toHaveLength(C.progression.talentPointCap!);
    for (let n = 0; n <= 25; n++) {
      const p = { ...createProfile(), xp: { [H]: xpAte(n) } };
      expect(levelFromXp(C, xpAte(n))).toBe(n);
      expect(talentPoints(C, p, H).earned).toBe(n);
    }
  });

  it("uma vitória no A0 a partir do nível 0 rende 1 ou 2 níveis (antes eram 3 ou 4)", () => {
    const r = settleRun(C, createProfile(), vitoria(), true);
    expect(r.summary.xp).toBeGreaterThan(300);
    expect(r.summary.levelBefore).toBe(0);
    expect(r.summary.levelAfter).toBeGreaterThanOrEqual(1);
    expect(r.summary.levelAfter).toBeLessThanOrEqual(2);
    expect(r.summary.pointsGained).toBe(r.summary.levelAfter);
  });

  it("o XP que passa do nível 25 é descartado (nada vira moeda)", () => {
    const quase = { ...createProfile(), xp: { [H]: total - 100 } };
    const r = settleRun(C, quase, vitoria(7), true);
    expect(r.summary.levelAfter).toBe(25);
    expect(r.summary.runXp.total).toBeGreaterThan(100);
    expect(r.summary.xp).toBe(100);
    expect(r.profile.xp[H]).toBe(total);
    expect(r.profile).not.toHaveProperty("essence");
    const cheio = settleRun(C, { ...createProfile(), xp: { [H]: total } }, vitoria(7), true);
    expect(cheio.profile.xp[H]).toBe(total);
    expect(cheio.summary).toMatchObject({ xp: 0, pointsGained: 0, levelAfter: 25 });
    expect(cheio.profile).not.toHaveProperty("essence");
  });

  it("quem já guardava mais XP que o total do nível 25 não perde nada", () => {
    const sobra = { ...createProfile(), xp: { [H]: total + 777 } };
    const r = settleRun(C, sobra, vitoria(7), true);
    expect(r.profile.xp[H]).toBe(total + 777);
    expect(r.summary.xp).toBe(0);
  });
});

describe("marcos de nível na escala nova", () => {
  const marcos = () => C.progression.workshop.flatMap((w) => (w.unlocks ?? []).filter((m) => m.condition.type === "heroLevel").map((m) => [w.id, (m.condition as { min: number }).min, m.description] as const));
  it("Bolsa de Viagem no nível 6 e Corpo Forte no nível 16 (eram 8 e 20 na escala de 30)", () => {
    expect(marcos()).toEqual([["bolsa-de-viagem", 6, "Chegar ao nível 6 com qualquer herói"], ["corpo-forte", 16, "Chegar ao nível 16 com qualquer herói"]]);
  });
  it("o nível 16 libera Corpo Forte 1 no fim da run; o 15 não", () => {
    const run = createRun(C, { seed: 1, character: "mago" });
    const com = evaluateRunEnd(C, { ...createProfile(), xp: { mago: xpAte(16) } }, { run, won: false });
    expect(com.profile.workshop["corpo-forte"]).toBe(1);
    const sem = evaluateRunEnd(C, { ...createProfile(), xp: { mago: xpAte(15) } }, { run: { ...run, balanced: true }, won: false });
    expect(sem.profile.workshop["corpo-forte"] ?? 0).toBe(0);
  });
});

describe("perfis da simulação", () => {
  it("quarto = nível 6, metade = 12, 75% = 19, máximo = 25 (os mesmos pontos de antes)", () => {
    const esperado = { quarto: 6, metade: 12, tresQuartos: 19, maximo: 25 } as const;
    for (const [perfil, n] of Object.entries(esperado)) {
      const p = perfilDeProgressao(C, "elfa", perfil as keyof typeof esperado, "especialista", "cacadora");
      expect(levelFromXp(C, p.xp["elfa"]!), perfil).toBe(n);
      expect(talentPoints(C, p, "elfa").earned, perfil).toBe(n);
      expect(talentPoints(C, p, "elfa").free, perfil).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("migração para a versão 6", () => {
  it("o nível sai do XP guardado; quem tem mais talentos do que pontos recebe os talentos de volta", () => {
    const p = createProfile();
    p.xp["elfa"] = 600; // nível 3 na tabela nova (era o nível 6 na antiga)
    p.talents["elfa"] = { "el-pele-de-floresta": 3, "el-heranca-da-cacada": 1 }; // 4 pontos gastos no nível 3
    p.xp["mago"] = xpAte(25);
    p.talents["mago"] = { "mg-pele-arcana": 1 };
    (p as unknown as Record<string, unknown>)["essence"] = 40; // campo antigo (versão 5): é descartado ao carregar
    p.arvores = ["elfa", "mago"];
    const r = restoreProfile(arquivoV5(p), C);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(levelFromXp(C, r.profile.xp["elfa"]!)).toBe(3);
    expect(r.profile.talents["elfa"]).toBeUndefined();
    expect(talentPoints(C, r.profile, "elfa")).toEqual({ earned: 3, spent: 0, free: 3 });
    expect(r.profile.talents["mago"]).toEqual({ "mg-pele-arcana": 1 }); // cabia nos pontos: fica
    expect(r.profile).not.toHaveProperty("essence");
    expect(implausibleProfile(C, r.profile)).toBeNull();
  });

  it("o conferidor do save recusa um perfil atual com mais talentos do que o nível dá", () => {
    const p = createProfile();
    p.xp["mago"] = xpAte(1);
    p.talents["mago"] = { "mg-pele-arcana": 2 };
    p.arvores = ["mago"];
    expect(implausibleProfile(C, p)).toBe("mais talentos do que pontos");
    const r = restoreProfile(makeProfileFile(p), C);
    expect(r.ok).toBe(false);
  });
});
