// Teto de nível por Ascensão: o XP leva o herói só até o nível da Ascensão jogada, o excedente se perde e o aviso aparece no resumo da run.
// Também confere a curva de XP (180 + 20 por nível, 10.500 no total) e a migração do perfil da versão 6.
import { describe, expect, it } from "vitest";
import {
  PROFILE_VERSION, ascensionLevelCap, createProfile, createRun, implausibleProfile, levelFromXp, makeProfileFile, restoreProfile, settleRun, talentPoints, xpToReachLevel,
} from "../src/engine";
import { content as C } from "../src/data";
import { App } from "../src/ui/app";
import { Renderer } from "../src/ui/render";
import { MemoryStore } from "../src/ui/storage";
import { fillTextJuntando } from "./helpers";

const H = "guerreiro";
const AVISO = "O XP máximo para essa ascensão foi alcançado";
const xpAte = (n: number) => xpToReachLevel(C, n);
const perfilCom = (xp: number) => ({ ...createProfile(), xp: { [H]: xp } });
/** Vitória típica (3 elites e os 3 chefes): rende cerca de 390 de XP no A0 e mais nas Ascensões altas. */
const vitoria = (ascension = 0, balanced = false) => ({
  ...createRun(C, { seed: 1, character: H, ascension, balanced }), act: 3, phase: "won" as const,
  path: Array.from({ length: 15 }, (_, i) => ({ floor: i + 1, index: 0 })), stats: { elites: 3, bosses: 3 },
});
const CAPS = [3, 6, 9, 13, 16, 19, 22, 25, 25];

describe("curva de XP", () => {
  it("o nível 1 custa 180, cada nível custa 20 a mais e o nível 25 custa 660 (10.500 no total)", () => {
    const l = C.progression.levelXp;
    expect(l).toHaveLength(25);
    expect(l[0]).toBe(180);
    expect(l[24]).toBe(660);
    for (let i = 1; i < l.length; i++) expect(l[i]! - l[i - 1]!).toBe(20);
    expect(xpAte(25)).toBe(10500);
  });
});

describe("tabela de tetos por Ascensão", () => {
  it("A0 3, A1 6, A2 9, A3 13, A4 16, A5 19, A6 22, A7 25, A8 25", () => {
    expect(C.progression.ascensionLevelCap).toEqual(CAPS);
    CAPS.forEach((cap, a) => expect(ascensionLevelCap(C, a), `A${a}`).toBe(cap));
    expect(C.ascension.length).toBe(8);
  });
});

describe("XP com teto de nível por Ascensão", () => {
  it("abaixo do teto ganha o XP todo e não avisa", () => {
    const r = settleRun(C, perfilCom(0), vitoria(0), true);
    expect(r.summary.xp).toBeGreaterThan(300);
    expect(xpAte(3)).toBeGreaterThan(r.summary.xp);
    expect(r.profile.xp[H]).toBe(r.summary.xp);
    expect(r.summary).toMatchObject({ levelCap: 3, xpCapped: false, xpLost: 0 });
    expect(r.summary.levelAfter).toBeLessThan(3);
  });

  it("cruzar o teto: o excedente se perde, o nível fica no teto e o XP do nível fica em 0", () => {
    const r = settleRun(C, perfilCom(xpAte(3) - 100), vitoria(0), true);
    const ganho = r.summary.xp;
    expect(ganho).toBe(100);
    expect(r.profile.xp[H]).toBe(xpAte(3)); // nada guardado além do teto
    expect(r.summary).toMatchObject({ levelAfter: 3, levelCap: 3, xpCapped: true });
    expect(r.summary.xpLost).toBeGreaterThan(0);
    expect(r.summary.xpLost).toBe(r.summary.runXp.total - 100); // o excedente se perde: não vira nada
  });

  it("já no teto: não ganha XP, mantém o nível e avisa", () => {
    const r = settleRun(C, perfilCom(xpAte(3)), vitoria(0), true);
    expect(r.summary.xp).toBe(0);
    expect(r.profile.xp[H]).toBe(xpAte(3));
    expect(r.summary).toMatchObject({ levelBefore: 3, levelAfter: 3, pointsGained: 0, xpCapped: true });
    expect(r.summary.xpLost).toBe(r.summary.runXp.total);
    expect(r.profile).not.toHaveProperty("essence");
  });

  it("acima do teto (herói nível 20 no A0): não ganha XP e nunca perde nível", () => {
    const xp = xpAte(20) + 50;
    const r = settleRun(C, perfilCom(xp), vitoria(0), true);
    expect(r.profile.xp[H]).toBe(xp);
    expect(r.summary).toMatchObject({ levelBefore: 20, levelAfter: 20, pointsGained: 0, xp: 0, xpCapped: true });
    expect(talentPoints(C, r.profile, H).earned).toBe(20);
    const derrota = settleRun(C, perfilCom(xp), vitoria(2), false);
    expect(derrota.profile.xp[H]).toBe(xp);
    expect(derrota.summary.levelAfter).toBe(20);
  });

  it("o teto vale pela Ascensão jogada: o mesmo herói ganha XP numa Ascensão mais alta", () => {
    const xp = xpAte(3);
    expect(settleRun(C, perfilCom(xp), vitoria(0), true).summary.xp).toBe(0);
    const a1 = settleRun(C, perfilCom(xp), vitoria(1), true);
    expect(a1.summary.xp).toBeGreaterThan(0);
    expect(a1.summary.xpCapped).toBe(false);
  });

  it("cada Ascensão para no seu teto (A0 a A8) e só A0 a A6 avisam", () => {
    CAPS.forEach((cap, a) => {
      const r = settleRun(C, perfilCom(xpAte(cap) - 50), vitoria(a), true);
      expect(r.summary.levelAfter, `A${a}`).toBe(cap);
      if (a <= 6) expect(r.profile.xp[H], `A${a}`).toBe(xpAte(cap));
      expect(r.summary.xpCapped, `A${a}`).toBe(a <= 6);
    });
  });

  it("A7 e A8 chegam ao nível 25; o excesso ali também se perde, mas sem o aviso do teto (não há teto abaixo do máximo)", () => {
    for (const a of [7, 8]) {
      const r = settleRun(C, perfilCom(xpAte(25) - 100), vitoria(a), true);
      expect(r.summary.levelAfter).toBe(25);
      expect(r.summary.levelCap).toBeNull();
      expect(r.summary.xpCapped).toBe(false);
      expect(r.summary.xp).toBe(100); // só cabe o que falta para o nível 25
      expect(r.summary.xpLost).toBe(r.summary.runXp.total - 100);
      expect(r.profile.xp[H]).toBe(xpAte(25));
    }
  });

  it("o Modo Equilibrado não rende XP e não avisa", () => {
    const r = settleRun(C, perfilCom(xpAte(3)), vitoria(0, true), true);
    expect(r.summary).toMatchObject({ xp: 0, xpCapped: false });
    expect(r.profile.xp[H]).toBe(xpAte(3));
  });

  it("sem a lista de tetos nos dados, nada é limitado", () => {
    const sem = { ...C, progression: { ...C.progression, ascensionLevelCap: undefined } };
    const r = settleRun(sem, perfilCom(xpAte(3)), vitoria(0), true);
    expect(r.summary).toMatchObject({ levelCap: null, xpCapped: false });
    expect(r.summary.xp).toBeGreaterThan(0);
  });
});

describe("aviso no resumo da run", () => {
  const textos = (app: App) => {
    const texts: string[] = [];
    const ctx = new Proxy({} as Record<string | symbol, unknown>, {
      get(t, p) {
        if (p in t) return t[p];
        if (p === "measureText") return (s: string) => ({ width: s.length * 6 });
        if (p === "fillText") return fillTextJuntando(texts);
        return () => undefined;
      },
      set(t, p, v) { t[p] = v; return true; },
    }) as unknown as CanvasRenderingContext2D;
    new Renderer(ctx, app, 1).frame();
    return texts;
  };
  const resumoDe = (xp: number) => {
    const app = new App(C, { seed: 7, character: H, chooseCharacter: true, title: true, storage: new MemoryStore(), profile: { ...createProfile(), unlocked: [], xp: { [H]: xp } } }, () => 9);
    const press = (id: string) => app.pressTitle(app.titleButtons.findIndex((b) => b.id === id));
    press("new");
    app.keyDown("1");
    app.keyDown("Enter");
    app.run = { ...app.run, act: 2, path: Array.from({ length: 5 }, (_, i) => ({ floor: i + 1, index: 0 })), stats: { elites: 2, bosses: 1 } };
    press("abandon");
    press("abandon");
    expect(app.screen).toBe("summary");
    return app;
  };

  it("quem já está no teto da Ascensão vê o aviso", () => {
    const app = resumoDe(xpAte(3));
    expect(app.lastSummary!.xpCapped).toBe(true);
    expect(textos(app)).toContain(AVISO);
  });

  it("quem ainda está abaixo do teto não vê o aviso", () => {
    const app = resumoDe(0);
    expect(app.lastSummary!.xpCapped).toBe(false);
    expect(textos(app)).not.toContain(AVISO);
  });
});

describe("perfil da versão 6 (curva de XP antiga: 180 + 5 por nível)", () => {
  const antiga = (n: number) => Array.from({ length: n }, (_, i) => 180 + 5 * i).reduce((a, b) => a + b, 0);
  const nivelAntigo = (xp: number) => { let n = 0; let r = xp; while (n < 25 && r >= 180 + 5 * n) r -= 180 + 5 * n++; return n; };
  const arquivoV6 = (xp: Record<string, number>, extra: object = {}) => {
    const p = { ...createProfile(), xp, ...extra };
    return JSON.stringify({ ...JSON.parse(makeProfileFile(p)), version: 6 });
  };

  it("a versão do perfil é a atual (8, sem Essência)", () => {
    expect(PROFILE_VERSION).toBe(9);
    expect(JSON.parse(makeProfileFile(createProfile())).version).toBe(9);
  });

  it("ninguém perde nível: cada herói mantém o nível da curva antiga, em qualquer ponto do nível", () => {
    const amostras = [0, 1, 179, 180, 364, 365, 1000, antiga(10), antiga(10) + 100, antiga(24), antiga(25) - 1, antiga(25), antiga(25) + 5000];
    const r = restoreProfile(arquivoV6(Object.fromEntries(amostras.map((x, i) => [`h${i}`, x]))), C);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    amostras.forEach((x, i) => {
      const novo = r.profile.xp[`h${i}`]!;
      expect(levelFromXp(C, novo), String(x)).toBe(nivelAntigo(x));
      expect(novo).toBeGreaterThanOrEqual(0);
    });
  });

  it("nível 25 vai para o total da curva nova, e XP no início de um nível fica no início do nível novo", () => {
    const r = restoreProfile(arquivoV6({ a: antiga(25) + 800, b: antiga(7), c: 0 }), C);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.profile.xp["a"]).toBe(xpAte(25));
    expect(r.profile.xp["b"]).toBe(xpAte(7));
    expect(r.profile.xp["c"]).toBe(0);
  });

  it("a fração percorrida do nível é mantida, e os talentos não mudam (a Essência antiga é descartada)", () => {
    const meio = antiga(5) + 102; // 102 de 205 no nível 5 -> 6 da curva antiga
    const p = createProfile();
    p.xp["elfa"] = meio;
    p.talents["elfa"] = { "el-pele-de-floresta": 2 };
    (p as unknown as Record<string, unknown>)["essence"] = 77; // o campo antigo existia nos perfis até a versão 7
    p.arvores = ["elfa"];
    const r = restoreProfile(JSON.stringify({ ...JSON.parse(makeProfileFile(p)), version: 6 }), C);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const dentro = r.profile.xp["elfa"]! - xpAte(5);
    expect(dentro).toBe(Math.floor((102 * C.progression.levelXp[5]!) / 205));
    expect(r.profile.talents["elfa"]).toEqual({ "el-pele-de-floresta": 2 });
    expect(r.profile).not.toHaveProperty("essence");
    expect(implausibleProfile(C, r.profile)).toBeNull();
  });

  it("um perfil já na versão atual não é convertido de novo", () => {
    const p = perfilCom(xpAte(10) + 40);
    const r = restoreProfile(makeProfileFile(p), C);
    expect(r.ok && r.profile.xp[H]).toBe(xpAte(10) + 40);
  });
});
