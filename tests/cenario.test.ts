// Cenário do combate: escolha da imagem (ato, tipo, semente, alternativas), arquivos no disco, partículas e opções.
import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CENARIOS_DISPONIVEIS, ParticulasDeCenario, caminhoDoCenario, escolherCenario, tipoDeCenarioDaLuta } from "../src/render/cenario";
import { carregarOpcoes, guardarOpcoes, OPCOES_KEY } from "../src/ui/opcoes";

const PUBLIC = new URL("../public", import.meta.url).pathname;

describe("cenário: escolha da imagem", () => {
  it("o caminho segue ato<N>/ato<N>_combate_<n>.webp, e os outros tipos ato<N>_<tipo>.webp", () => {
    expect(caminhoDoCenario(1, "combate", 1)).toBe("/assets/cenarios/ato1/ato1_combate_1.webp");
    expect(caminhoDoCenario(2, "chefe", 1)).toBe("/assets/cenarios/ato2/ato2_chefe.webp");
  });

  it("o tipo vem do tipo da luta", () => {
    expect([tipoDeCenarioDaLuta("normal"), tipoDeCenarioDaLuta("elite"), tipoDeCenarioDaLuta("boss")]).toEqual(["combate", "elite", "chefe"]);
  });

  it("sem imagem do tipo, cai no mais próximo do mesmo ato; sem nenhuma, null", () => {
    const so = { 1: { combate: 1 } };
    expect(escolherCenario(1, "combate", 5, so)).toBe(caminhoDoCenario(1, "combate", 1));
    for (const t of ["elite", "chefe", "fogueira", "loja", "evento", "tesouro"] as const) expect(escolherCenario(1, t, 5, so), t).toBe(caminhoDoCenario(1, "combate", 1));
    expect(escolherCenario(2, "combate", 5, so)).toBeNull();
    expect(escolherCenario(4, "chefe", 5)).toBeNull(); // sem arte do ato
    expect(escolherCenario(2, "chefe", 5)).toBe("/assets/cenarios/ato2/ato2_chefe.webp");
    expect(escolherCenario(3, "fogueira", 5)).toBe("/assets/cenarios/ato3/ato3_fogueira.webp");
  });

  it("com várias variações, a semente escolhe (sempre a mesma) e todas aparecem", () => {
    const tem = { 1: { combate: 3, elite: 1 } };
    const a = Array.from({ length: 60 }, (_, s) => escolherCenario(1, "combate", s, tem));
    expect(a).toEqual(Array.from({ length: 60 }, (_, s) => escolherCenario(1, "combate", s, tem)));
    expect(new Set(a)).toEqual(new Set([1, 2, 3].map((n) => caminhoDoCenario(1, "combate", n))));
    expect(escolherCenario(1, "elite", 9, tem)).toBe(caminhoDoCenario(1, "elite", 1));
    expect(escolherCenario(1, "chefe", 9, tem)).toBe(caminhoDoCenario(1, "elite", 1)); // chefe → elite
  });

  it("a lista de cenários bate com os arquivos da pasta", () => {
    for (const [ato, tipos] of Object.entries(CENARIOS_DISPONIVEIS)) {
      for (const [tipo, n] of Object.entries(tipos)) {
        for (let i = 1; i <= n!; i++) expect(existsSync(`${PUBLIC}${caminhoDoCenario(Number(ato), tipo as never, i)}`), `${ato} ${tipo} ${i}`).toBe(true);
      }
      const arquivos = readdirSync(`${PUBLIC}/assets/cenarios/ato${ato}`).filter((f) => /^ato\d+_[a-z]+(_\d+)?\.webp$/.test(f));
      const contados = Object.values(tipos).reduce((x, y) => x + (y ?? 0), 0);
      expect(arquivos.length, `ato${ato}: arquivos no padrão`).toBe(contados);
    }
  });
});

describe("cenário: partículas", () => {
  const mundo = { w: 480, h: 270, chaoY: 196 };
  it("cada ato tem as suas, poucas, e no celular vale a metade", () => {
    for (const ato of [1, 2, 3]) {
      const cheia = new ParticulasDeCenario(ato, 7, mundo, 1).quantidade;
      const celular = new ParticulasDeCenario(ato, 7, mundo, 0.5).quantidade;
      expect(cheia, `ato ${ato}`).toBeGreaterThan(8);
      expect(cheia).toBeLessThanOrEqual(30);
      expect(celular).toBeLessThan(cheia);
    }
  });

  it("andam e ficam sempre na tela (quem sai volta a nascer)", () => {
    const p = new ParticulasDeCenario(3, 1, mundo, 1);
    const n = p.quantidade;
    for (let i = 0; i < 400; i++) p.atualizar(50);
    expect(p.quantidade).toBe(n);
  });
});

describe("cenário: opções", () => {
  const guardado = (o: object) => ({ getItem: (k: string) => (k === OPCOES_KEY ? JSON.stringify(o) : null), setItem: () => {}, removeItem: () => {} });
  it("efeitos de cenário ligados e luz ambiente desligada por padrão; a escolha é guardada", () => {
    const o = carregarOpcoes(null, false);
    expect(o.efeitosDeCenario).toBeUndefined();
    expect(o.luzAmbiente).toBeUndefined();
    let salvo = "";
    guardarOpcoes({ getItem: () => null, setItem: (_k: string, v: string) => { salvo = v; }, removeItem: () => {} }, { reduzirMovimento: false, efeitosDeCenario: false });
    expect(JSON.parse(salvo)).toEqual({ reduzirMovimento: false, efeitosDeCenario: false });
    expect(carregarOpcoes(guardado({ reduzirMovimento: false, efeitosDeCenario: false, luzAmbiente: true }), false)).toEqual({ reduzirMovimento: false, efeitosDeCenario: false, luzAmbiente: true });
  });
});
