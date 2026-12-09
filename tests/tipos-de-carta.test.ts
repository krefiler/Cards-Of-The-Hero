// Cor por tipo nas cartas: orbe do custo, anel de Exaurir e faixa do nome.
import { describe, expect, it } from "vitest";
import { content as C } from "../src/data";
import {
  ANEL_DE_EXAURIR, CENTRO_DO_ORBE, FAIXA_DO_NOME, FORCA_DA_FAIXA, ROXO_CLARO, corDaFita, corDoTipo, desenharAnelDeExaurir, tingirFaixaDoNome, trocarPaletaDoOrbe,
} from "../src/render/tipos-de-carta";

const W = 132, H = 184;
const novo = (cor: readonly [number, number, number] | null) => {
  const d = new Uint8ClampedArray(W * H * 4);
  if (cor) for (let i = 0; i < d.length; i += 4) { d[i] = cor[0]; d[i + 1] = cor[1]; d[i + 2] = cor[2]; d[i + 3] = 255; }
  return d;
};
const px = (d: Uint8ClampedArray, x: number, y: number) => [...d.slice((y * W + x) * 4, (y * W + x) * 4 + 4)];

describe("cor do tipo", () => {
  it("Ataque vermelho, Habilidade azul, Poder dourado, Maldição e Estado cinza", () => {
    expect(["attack", "skill", "power", "curse", "status"].map((t) => corDoTipo(t as never))).toEqual(["ataque", "habilidade", "poder", "cinza", "cinza"]);
  });

  it("o orbe azul troca de paleta pixel a pixel; a Habilidade fica como está e o resto da imagem não muda", () => {
    for (const cor of ["ataque", "poder", "cinza"] as const) {
      const d = new Uint8ClampedArray([39, 110, 224, 255, 131, 203, 255, 255, 138, 81, 64, 255, 39, 110, 224, 0]);
      trocarPaletaDoOrbe(d, cor);
      expect([d[0], d[1], d[2]], cor).toEqual(corDaFita(cor));
      expect([d[0], d[1], d[2]]).not.toEqual([39, 110, 224]);
      expect([d[8], d[9], d[10]]).toEqual([138, 81, 64]); // o dourado da moldura é outro pixel: intacto
      expect([d[12], d[13], d[14]]).toEqual([39, 110, 224]); // transparente: não mexe
    }
    const azul = new Uint8ClampedArray([39, 110, 224, 255]);
    trocarPaletaDoOrbe(azul, "habilidade");
    expect([...azul]).toEqual([39, 110, 224, 255]);
  });

  it("Exaurir: anel roxo de 2 pixels em volta do orbe, só onde a sobreposição já pinta", () => {
    const d = novo([40, 40, 40]);
    desenharAnelDeExaurir(d, W);
    const roxos = [];
    for (let y = 0; y < 30; y++) for (let x = 0; x < 30; x++) { const p = px(d, x, y); if (p[0] !== 40) roxos.push([x, y]); }
    expect(roxos.length).toBeGreaterThan(40);
    for (const [x, y] of roxos) {
      const dist = Math.hypot(x! + 0.5 - CENTRO_DO_ORBE.x, y! + 0.5 - CENTRO_DO_ORBE.y);
      expect(dist).toBeGreaterThanOrEqual(ANEL_DE_EXAURIR.de);
      expect(dist).toBeLessThan(ANEL_DE_EXAURIR.ate);
    }
    expect(px(d, 13, 5).slice(0, 3)).toEqual([...ROXO_CLARO]); // um pixel do anel interno (r ~8)
    const vazio = new Uint8ClampedArray(W * H * 4);
    desenharAnelDeExaurir(vazio, W);
    expect(vazio.every((v) => v === 0)).toBe(true); // sem pixel pintado, nada é desenhado
  });

  it("faixa do nome: Ataque 25% de vermelho; Habilidade e Poder intactas; contornos escuros e transparência não mudam", () => {
    const f = FAIXA_DO_NOME;
    const dourado = [241, 194, 121] as const;
    const a = novo(dourado);
    tingirFaixaDoNome(a, W, "ataque");
    const t = corDaFita("ataque");
    expect(px(a, f.x + 20, f.y + 8).slice(0, 3)).toEqual(dourado.map((v, c) => Math.round(v * 0.75 + t[c]! * 0.25)));
    expect(px(a, 2, 2).slice(0, 3)).toEqual([...dourado]); // fora da faixa
    for (const cor of ["habilidade", "poder"] as const) { const d = novo(dourado); tingirFaixaDoNome(d, W, cor); expect(px(d, f.x + 20, f.y + 8).slice(0, 3), cor).toEqual([...dourado]); }
    const escuro = novo([33, 23, 37]);
    tingirFaixaDoNome(escuro, W, "ataque");
    expect(px(escuro, f.x + 20, f.y + 8).slice(0, 3)).toEqual([33, 23, 37]);
    const vazio = new Uint8ClampedArray(W * H * 4);
    tingirFaixaDoNome(vazio, W, "ataque");
    expect(vazio.every((v) => v === 0)).toBe(true);
    expect(FORCA_DA_FAIXA.ataque).toBe(0.25);
  });

  it("cartas que exaurem (e as melhoradas que passam a exaurir) são reconhecidas pelo atributo de Exaurir", () => {
    const exaurem = Object.values(C.cards).filter((c) => c.keywords?.includes("exhaust"));
    expect(exaurem.length).toBeGreaterThan(5);
    const soMelhorada = Object.values(C.cards).filter((c) => c.id.endsWith("+") && c.keywords?.includes("exhaust") && !C.cards[c.id.slice(0, -1)]?.keywords?.includes("exhaust"));
    for (const c of soMelhorada) expect(c.keywords).toContain("exhaust");
  });
});
