import { describe, expect, it } from "vitest";
import { INTERVALO_MIN_MS, VIDA_MAX_MS, gerarRaio, passoDoChoque, raiosDoChoque } from "../src/render/raios";

const corpo = { largura: 120, altura: 200 };
const amostras = (c: number, ate = 30000, opcoes = {}) => Array.from({ length: Math.floor(ate / 8) }, (_, i) => ({ t: i * 8, raios: raiosDoChoque(c, 3, i * 8, corpo, opcoes) }));
/** Os instantes em que um raio novo apareceu (o clarão do primeiro quadro). */
const nascimentos = (c: number, opcoes = {}) => { const a = amostras(c, 30000, opcoes); return a.filter((q, i) => q.raios.some((r) => r.clarao > 0) && !(i > 0 && a[i - 1]!.raios.some((r) => r.clarao > 0))).map((q) => q.t); };

describe("raios do Choque desenhados por código", () => {
  it("sem Choque não há raio", () => { expect(raiosDoChoque(0, 3, 1000, corpo)).toEqual([]); });

  it("nasce 1 raio a cada 0,6–1,4 s com 1 acúmulo e fica mais frequente com mais acúmulos, nunca abaixo de ~0,35 s", () => {
    const gaps = (c: number) => { const n = nascimentos(c); return n.slice(1).map((v, i) => v - n[i]!).filter((g) => g > 100); };
    const g1 = gaps(1), g9 = gaps(9);
    expect(Math.min(...g1)).toBeGreaterThanOrEqual(560); expect(Math.max(...g1)).toBeLessThanOrEqual(1480);
    expect(g9.length).toBeGreaterThan(g1.length);
    expect(Math.min(...g9)).toBeGreaterThanOrEqual(INTERVALO_MIN_MS - 25);
    expect(passoDoChoque(20)).toBeGreaterThanOrEqual(600);
  });

  it("forma: tronco de 4 a 7 segmentos, 25-60 px, galho de 2 a 3 segmentos em ~30%", () => {
    let galhos = 0;
    for (let i = 0; i < 400; i++) {
      const r = gerarRaio(i * 31 + 7, corpo, 0);
      expect(r.tronco.length - 1).toBeGreaterThanOrEqual(4); expect(r.tronco.length - 1).toBeLessThanOrEqual(7);
      const dist = Math.hypot(r.tronco.at(-1)!.x - r.tronco[0]!.x, r.tronco.at(-1)!.y - r.tronco[0]!.y);
      expect(dist).toBeGreaterThan(10); expect(dist).toBeLessThan(75);
      if (r.ramo) { galhos++; expect(r.ramo.length - 1).toBeGreaterThanOrEqual(2); expect(r.ramo.length - 1).toBeLessThanOrEqual(3); }
      for (const p of [...r.tronco, ...(r.ramo ?? [])]) { expect(Number.isInteger(p.x)).toBe(true); expect(Number.isInteger(p.y)).toBe(true); } // pixels inteiros
    }
    expect(galhos / 400).toBeGreaterThan(0.2); expect(galhos / 400).toBeLessThan(0.4);
  });

  it("o raio nasce dentro do corpo e o comprimento cresce com a altura", () => {
    for (let i = 0; i < 100; i++) {
      const r = gerarRaio(i + 1, corpo, 0);
      expect(Math.abs(r.origem.x)).toBeLessThanOrEqual(0.3 * corpo.largura + 1); expect(r.origem.y).toBeGreaterThan(0); expect(r.origem.y).toBeLessThan(corpo.altura);
    }
    const media = (alt: number) => Array.from({ length: 200 }, (_, i) => { const r = gerarRaio(i + 9, { largura: 100, altura: alt }, 0, { ang: 0, origem: { x: 0, y: 0 } }); return Math.hypot(r.tronco.at(-1)!.x, r.tronco.at(-1)!.y); }).reduce((a, b) => a + b, 0) / 200;
    expect(media(300)).toBeGreaterThan(media(60));
  });

  it("vida curta: some em ~180 ms e pisca (acende, apaga, acende) com os vértices se mexendo", () => {
    const n = nascimentos(3)[0]!;
    const quadros = Array.from({ length: 30 }, (_, i) => raiosDoChoque(3, 3, n - 8 + i * 8, corpo).length > 0);
    const acesos = quadros.filter(Boolean).length;
    expect(acesos).toBeGreaterThan(1);
    expect(raiosDoChoque(3, 3, n + VIDA_MAX_MS + 8, corpo).filter((r) => r.clarao > 0).length).toBe(0);
    // piscou: houve apagado entre dois acesos
    const s = quadros.map((v) => (v ? "1" : "0")).join("").replace(/^0+|0+$/g, "");
    expect(s).toContain("0");
  });

  it("Choque consumido: 4 a 6 raios juntos; reduzir movimento: 1 raio a cada ~2 s, sem piscar e sem rajada", () => {
    const j = { elementos: ["shock" as const], t0: 1000, piscar: true };
    const juntos = raiosDoChoque(0, 3, 1010, corpo, { rajadas: [j] });
    expect(juntos.length).toBeGreaterThanOrEqual(4); expect(juntos.length).toBeLessThanOrEqual(6);
    expect(raiosDoChoque(0, 3, 1000 + 300, corpo, { rajadas: [j] })).toEqual([]);
    const red = amostras(5, 20000, { reduzido: true });
    const maxJuntos = Math.max(...red.map((a) => a.raios.length));
    expect(maxJuntos).toBe(1);
    expect(raiosDoChoque(0, 3, 1010, corpo, { reduzido: true, rajadas: [j] })).toEqual([]);
    const n = red.filter((a, i) => a.raios.length > 0 && (i === 0 || red[i - 1]!.raios.length === 0)).length;
    expect(n).toBeGreaterThanOrEqual(8); expect(n).toBeLessThanOrEqual(11); // ~1 a cada 2 s em 20 s
    const cont = red.map((a) => a.raios.length > 0 ? 1 : 0).join("").replace(/^0+|0+$/g, "");
    expect(cont).toMatch(/^1+(0+1+)*$/); // aceso contínuo (sem piscar) em cada ocorrência
  });
});
