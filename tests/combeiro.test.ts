import { describe, expect, it } from "vitest";
import { content } from "../src/data";
import { ARQUETIPOS, jogarRun, resumo } from "../src/tools/combeiro";
import { AJUSTES_DO_ESPECIALISTA } from "../src/tools/especialista";

describe("robô combeiro (só medição)", () => {
  it("todas as cartas dos arquétipos existem e são da classe certa", () => {
    for (const a of ARQUETIPOS) {
      expect(content.characters[a.heroi], a.id).toBeDefined();
      for (const id of [...a.dobradores, ...a.finalizadores, ...a.nucleo, ...a.manter, ...a.suporte]) {
        expect(content.cards[id], a.id + ": " + id).toBeDefined();
        expect(content.cards[id]!.character, a.id + ": " + id).toBe(a.heroi);
      }
    }
  });

  it("o especialista continua sem ajustes por padrão", () => {
    expect(AJUSTES_DO_ESPECIALISTA.noInimigo).toEqual({});
    expect(AJUSTES_DO_ESPECIALISTA.noHeroi).toEqual({});
  });

  it("a mesma semente dá a mesma run, e o resumo lê os registros", () => {
    const a = ARQUETIPOS.find((x) => x.id === "assassino-sangramento")!;
    const r1 = jogarRun(content, a, "combeiro", 3, 0);
    const r2 = jogarRun(content, a, "combeiro", 3, 0);
    expect(r1).toEqual(r2);
    expect(r1.golpe).toBeGreaterThan(0);
    expect(resumo([r1]).length).toBe(3);
  }, 60_000);
});
