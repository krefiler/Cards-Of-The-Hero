// A Essência deixou de existir: o XP da run sai direto dos andares, elites, chefes e vitória (os mesmos valores finais de antes),
// o XP além do nível 25 é descartado, o perfil não guarda mais Essência (versão 8) e a tela de resumo não a menciona.
import { describe, expect, it } from "vitest";
import {
  PROFILE_VERSION, createProfile, createRun, floorsCleared, makeProfileFile, restoreProfile, runXpFor, settleRun, xpToReachLevel, type Profile, type RunState,
} from "../src/engine";
import { content as C } from "../src/data";
import { sign } from "../src/engine/integrity";
import { App } from "../src/ui/app";
import { Renderer } from "../src/ui/render";
import { MemoryStore, PROFILE_KEY } from "../src/ui/storage";
import { fillTextJuntando } from "./helpers";

const H = "guerreiro";

/** A fórmula de antes, escrita à mão: Essência = 2/andar + 5/elite + 20/chefe + 40/vitória, × (1 + 0,1 × Ascensão), arredondada para baixo; XP = Essência × 2. */
function xpAntigo(floors: number, elites: number, bosses: number, won: boolean, ascension: number): number {
  const essencia = Math.floor((floors * 2 + elites * 5 + bosses * 20 + (won ? 40 : 0)) * (1 + 0.1 * ascension) + 1e-9);
  return essencia * 2;
}

/** Uma run no ato 1 com `andares` vencidos (a sala em que se está não conta se for combate). */
const run = (andares: number, elites: number, bosses: number, ascension: number, act = 1): RunState => ({
  ...createRun(C, { seed: 1, character: H, ascension }), act, phase: "map" as const,
  path: Array.from({ length: andares }, (_, i) => ({ floor: i + 1, index: 0 })), stats: { elites, bosses },
});

describe("XP da run igual ao de antes (sem Essência)", () => {
  it("os dados trazem os pesos do XP já multiplicados pela antiga razão de 2 por 1 e o arredondamento em múltiplos de 2", () => {
    expect(C.progression.runXp).toEqual({ perFloor: 4, perElite: 10, perBoss: 40, victory: 80, perAscension: 0.1, round: 2 });
    expect(C.progression).not.toHaveProperty("essence");
    expect(C.progression).not.toHaveProperty("xpPerEssence");
  });

  it("bate com a fórmula antiga em todas as combinações de andares, elites, chefes, vitória e Ascensão", () => {
    let n = 0;
    for (const andares of [0, 1, 5, 7, 11, 14, 15]) {
      for (const elites of [0, 1, 2, 3, 5]) {
        for (const chefes of [0, 1, 2, 3]) {
          for (const ascensao of [0, 1, 2, 3, 4, 5, 6, 7, 8]) {
            for (const venceu of [false, true]) {
              const r = run(andares, elites, chefes, ascensao);
              const esperado = xpAntigo(floorsCleared(C, r), elites, chefes, venceu, ascensao);
              expect(runXpFor(C, r, venceu).total, `${andares}/${elites}/${chefes}/A${ascensao}/${venceu}`).toBe(esperado);
              n++;
            }
          }
        }
      }
    }
    expect(n).toBeGreaterThan(1000);
  });

  it("vale também em atos mais adiantados (os andares dos atos concluídos contam)", () => {
    for (const [ato, andares, elites, chefes, asc, venceu] of [[2, 4, 1, 1, 0, false], [3, 12, 3, 3, 2, true], [2, 7, 2, 1, 5, false], [3, 3, 4, 2, 8, true]] as const) {
      const r = run(andares, elites, chefes, asc, ato);
      expect(runXpFor(C, r, venceu).total).toBe(xpAntigo(floorsCleared(C, r), elites, chefes, venceu, asc));
    }
  });

  it("valores de conferência escritos à mão (A0 e A2, com e sem vitória)", () => {
    expect(runXpFor(C, run(7, 2, 0, 0), false).total).toBe(48); // (14 + 10) × 2
    expect(runXpFor(C, run(7, 2, 0, 2), false).total).toBe(56); // floor(24 × 1,2) = 28, × 2
    expect(runXpFor(C, run(7, 2, 0, 0), true).total).toBe(128); // (14 + 10 + 40) × 2
    expect(runXpFor(C, run(7, 2, 0, 8), true).total).toBe(230); // floor(64 × 1,8) = 115, × 2
  });

  it("settleRun entrega o mesmo XP ao perfil e o resumo traz a divisão por origem", () => {
    const r = run(7, 2, 1, 3);
    const out = settleRun(C, createProfile(), r, true);
    const { runXp } = out.summary;
    expect(runXp.total).toBe(xpAntigo(floorsCleared(C, r), 2, 1, true, 3));
    expect(out.summary.xp).toBe(runXp.total);
    expect(out.profile.xp[H]).toBe(runXp.total);
    expect(runXp).toMatchObject({ floors: floorsCleared(C, r) * 4, elites: 20, bosses: 40, victory: 80 });
    expect(runXp.multiplier).toBeCloseTo(1.3);
    expect(out.summary).not.toHaveProperty("essence");
    expect(out.profile).not.toHaveProperty("essence");
  });
});

describe("XP acima do nível 25 é descartado", () => {
  const total = xpToReachLevel(C, 25);
  it("o perfil nunca passa do total do nível 25 e nada vira moeda", () => {
    const r = settleRun(C, { ...createProfile(), xp: { [H]: total - 50 } }, run(14, 3, 3, 8, 3), true);
    expect(r.profile.xp[H]).toBe(total);
    expect(r.summary).toMatchObject({ xp: 50, levelAfter: 25 });
    expect(r.summary.xpLost).toBe(r.summary.runXp.total - 50);
    expect(r.profile).not.toHaveProperty("essence");
    const de_novo = settleRun(C, r.profile, run(14, 3, 3, 8, 3), true);
    expect(de_novo.profile.xp[H]).toBe(total);
    expect(de_novo.summary.xp).toBe(0);
  });
});

describe("perfil sem Essência (versão 8)", () => {
  const velho = (version: number, extra: Record<string, unknown> = {}) => {
    const profile = {
      runs: 9, wins: { guerreiro: 2 }, best: {}, unlocked: ["chefe-do-ato-1"], ascension: { guerreiro: 3 }, essence: 4321,
      xp: { guerreiro: 2000, mago: 777 }, talents: { mago: { "mg-pele-arcana": 1 } }, arvores: ["mago"], workshop: { "corpo-forte": 2 }, ...extra,
    };
    return JSON.stringify({ format: "cards-of-the-hero/profile", version, profile, sig: sign(JSON.stringify(profile)) });
  };

  it("a versão é 8 e o perfil novo não tem Essência", () => {
    expect(PROFILE_VERSION).toBe(8);
    expect(createProfile()).not.toHaveProperty("essence");
    const salvo = JSON.parse(makeProfileFile(createProfile()));
    expect(salvo.version).toBe(8);
    expect(salvo.profile).not.toHaveProperty("essence");
  });

  it("um perfil da versão 7 perde só o campo essence: XP, níveis, talentos e Santuário ficam iguais", () => {
    const r = restoreProfile(velho(7), C);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.profile).not.toHaveProperty("essence");
    expect(r.profile.xp).toEqual({ guerreiro: 2000, mago: 777 }); // nem a curva nem o XP mudam na 7 -> 8
    expect(r.profile.talents).toEqual({ mago: { "mg-pele-arcana": 1 } });
    expect(r.profile.workshop).toEqual({ "corpo-forte": 2 });
    expect(r.profile.runs).toBe(9);
    expect(r.profile.ascension).toEqual({ guerreiro: 3 });
  });

  it("perfis antigos (versão 6) também chegam sem Essência, e o perfil salvo de novo já é da 8", () => {
    const r = restoreProfile(velho(6), C);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.profile).not.toHaveProperty("essence");
    const salvo = JSON.parse(makeProfileFile(r.profile));
    expect(salvo.version).toBe(8);
    expect(restoreProfile(JSON.stringify(salvo), C)).toEqual({ ok: true, profile: r.profile });
  });

  it("um perfil da versão 7 com Essência inválida (ou perfil da 8 com o campo) não é aceito como a 8 sem assinatura certa", () => {
    const comCampo = JSON.parse(makeProfileFile(createProfile()));
    comCampo.profile.essence = 5;
    expect(restoreProfile(JSON.stringify(comCampo), C)).toMatchObject({ ok: false, reason: "tampered" });
  });
});

describe("resumo da run e telas sem Essência", () => {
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
  const store = new MemoryStore();
  const resumo = (profile: Profile, balanced = false) => {
    const app = new App(C, { seed: 7, character: H, chooseCharacter: true, title: true, storage: store, profile: { ...profile, unlocked: [] } }, () => 9);
    const press = (id: string) => app.pressTitle(app.titleButtons.findIndex((b) => b.id === id));
    press("new");
    if (balanced) app.keyDown("e");
    app.keyDown("1");
    app.keyDown("Enter");
    app.run = { ...app.run, act: 2, path: Array.from({ length: 5 }, (_, i) => ({ floor: i + 1, index: 0 })), stats: { elites: 2, bosses: 1 } };
    press("abandon");
    press("abandon");
    expect(app.screen).toBe("summary");
    return app;
  };

  it("mostra o XP da run, o XP ganho, a divisão e o nível, e nenhuma palavra sobre Essência", () => {
    const app = resumo({ ...createProfile(), xp: { [H]: 90 } });
    const t = textos(app).join(" | ");
    expect(t).toContain("XP da run");
    expect(t).toContain("XP ganho");
    expect(t).toContain("Andares vencidos (17)");
    expect(t).toContain("Multiplicador de Ascensão");
    expect(t).toContain("Nível 0 -> 1");
    expect(t).not.toMatch(/ess[eê]ncia/i);
    expect(JSON.parse(store.getItem(PROFILE_KEY)!).profile).not.toHaveProperty("essence");
  });

  it("o resumo do Modo Equilibrado diz só \"sem XP\"", () => {
    const app = resumo(createProfile(), true);
    expect(app.lastSummary!.balanced).toBe(true);
    const t = textos(app).join(" | ");
    expect(t).toContain("sem XP");
    expect(t).not.toMatch(/ess[eê]ncia/i);
  });

  it("o texto do Modo Equilibrado na escolha do herói também não fala em Essência", () => {
    const app = new App(C, { seed: 7, character: H, chooseCharacter: true, title: true, storage: new MemoryStore(), profile: createProfile() }, () => 9);
    app.pressTitle(app.titleButtons.findIndex((b) => b.id === "new"));
    app.keyDown("e");
    expect(app.balancedMode).toBe(true);
    expect(textos(app).join(" | ")).not.toMatch(/ess[eê]ncia/i);
  });
});
