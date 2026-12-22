import { describe, expect, it } from "vitest";
import { PISCA_DO_CHOQUE_MS, RAJADA_ELEMENTAL_MS, nivelDaBrasa, particulasDeStatus } from "../src/render/particulas";
import { LARGURA_DA_FAIXA, PASSADA_MS, bandaNoCorpo, passadaDoReflexo } from "../src/render/reflexo";

const sem = { brasa: 0, choque: 0, gelado: 0 };

describe("partículas de status", () => {
  it("a Brasa cresce com os acúmulos: poucas, brasas e chamas, muitas com chama_2", () => {
    expect(nivelDaBrasa(2).n).toBeLessThan(nivelDaBrasa(5).n);
    expect(nivelDaBrasa(5).n).toBeLessThan(nivelDaBrasa(9).n);
    const tipos = (b: number) => new Set(Array.from({ length: 60 }, (_, i) => particulasDeStatus({ ...sem, brasa: b }, 3, i * 90, 234).map((p) => p.tipo)).flat());
    expect(tipos(2).has("chama_1")).toBe(false);
    expect(tipos(5).has("chama_1")).toBe(true);
    expect(tipos(5).has("chama_2")).toBe(false);
    expect(tipos(9).has("chama_2")).toBe(true);
  });

  it("as brasas sobem ~40-80 px, balançam e apagam; reduzir movimento deixa metade", () => {
    const alturaPx = 200;
    const todas = Array.from({ length: 80 }, (_, i) => particulasDeStatus({ ...sem, brasa: 9 }, 5, i * 100, alturaPx).filter((p) => p.tipo !== "faisca"));
    const ys = todas.flat().map((p) => p.y);
    expect(Math.max(...ys) * alturaPx).toBeLessThan(0.7 * alturaPx + 80 + 1);
    expect(todas.flat().some((p) => p.alfa < 1)).toBe(true);
    const cheio = particulasDeStatus({ ...sem, brasa: 9 }, 5, 1000, alturaPx).filter((p) => p.tipo !== "faisca").length;
    const meio = particulasDeStatus({ ...sem, brasa: 9 }, 5, 1000, alturaPx, { reduzido: true }).length;
    expect(meio).toBeLessThanOrEqual(Math.ceil(cheio / 2));
  });

  it("o Choque estala nervoso: mais raios com mais acúmulos, na borda; o consumo pisca todos juntos", () => {
    const conta = (c: number) => Array.from({ length: 400 }, (_, i) => particulasDeStatus({ ...sem, choque: c }, 9, i * 16, 200).filter((p) => p.tipo.startsWith("raio")).length).reduce((a, b) => a + b, 0);
    expect(conta(6)).toBeGreaterThan(conta(1));
    const raio = particulasDeStatus({ ...sem, choque: 6 }, 9, 500, 200).concat(...Array.from({ length: 200 }, (_, i) => particulasDeStatus({ ...sem, choque: 6 }, 9, i * 16, 200))).find((p) => p.tipo.startsWith("raio"))!;
    expect(Math.hypot(raio.x / 0.46, (raio.y - 0.5) / 0.46)).toBeCloseTo(1, 1); // na borda da elipse
    const juntos = particulasDeStatus(sem, 9, 10, 200, { rajadas: [{ elementos: ["shock"], t0: 0, piscar: true }] }).filter((p) => p.tipo.startsWith("raio"));
    expect(juntos.length).toBeGreaterThanOrEqual(6);
    expect(particulasDeStatus(sem, 9, PISCA_DO_CHOQUE_MS + 10, 200, { rajadas: [{ elementos: ["shock"], t0: 0, piscar: true }] })).toEqual([]);
  });

  it("Gelado: poucos flocos caindo; dois elementos juntos mostram as partículas dos dois; rajada some em ~0,4 s; reduzir movimento sem rajadas", () => {
    const g = particulasDeStatus({ ...sem, gelado: 2 }, 4, 3000, 200);
    expect(g.length).toBeGreaterThan(0); expect(g.length).toBeLessThanOrEqual(3);
    expect(g.every((p) => p.tipo === "floco_4" || p.tipo === "cristal")).toBe(true);
    const dois = new Set(Array.from({ length: 200 }, (_, i) => particulasDeStatus({ brasa: 5, choque: 5, gelado: 0 }, 2, i * 16, 200).map((p) => p.tipo)).flat());
    expect([...dois].some((t) => t.startsWith("brasa") || t.startsWith("chama"))).toBe(true);
    expect([...dois].some((t) => t.startsWith("raio") || t === "estalo")).toBe(true);
    const r = { elementos: ["burn", "chill"] as ("burn" | "chill")[], t0: 0 };
    const rajada = (t: number, red = false) => particulasDeStatus(sem, 2, t, 200, { rajadas: [r], reduzido: red });
    expect(rajada(100).length).toBeGreaterThan(8);
    expect(rajada(RAJADA_ELEMENTAL_MS + 5)).toEqual([]);
    expect(rajada(100, true)).toEqual([]);
  });
});

describe("reflexo de luz no Congelado", () => {
  it("passada imediata e mais forte ao congelar, depois uma a cada ~2-3 s, de 0,5 s, com variação por inimigo", () => {
    const a = passadaDoReflexo(100, 1)!;
    expect(a.forca).toBe(1);
    expect(passadaDoReflexo(PASSADA_MS + 50, 1)).toBeNull();
    const inicios = (sem: number) => { const r: number[] = []; let dentro = false; for (let t = 600; t < 30000; t += 10) { const p = passadaDoReflexo(t, sem); if (p && !dentro) r.push(t); dentro = !!p; } return r; };
    const i1 = inicios(1), i2 = inicios(2);
    expect(i1.length).toBeGreaterThan(8);
    const gaps = i1.slice(1).map((v, k) => v - i1[k]!);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(2200); expect(Math.max(...gaps)).toBeLessThanOrEqual(3300);
    expect(i1).not.toEqual(i2);
    expect(passadaDoReflexo(i1[0]! + 100, 1)!.forca).toBeLessThan(1);
  });

  it("a faixa varre o corpo da quina superior esquerda à inferior direita, com 18-30% da largura dele", () => {
    const caixa = { x0: 100, y0: 20, x1: 160, y1: 120 };
    const ini = bandaNoCorpo(0, 1, caixa), fim = bandaNoCorpo(1, 1, caixa);
    expect(fim.a).toBeGreaterThan(ini.a);
    const largura = 2 * ini.hw / (caixa.x1 - caixa.x0);
    expect(largura).toBeGreaterThanOrEqual(0.18); expect(largura).toBeLessThanOrEqual(0.3);
    expect(LARGURA_DA_FAIXA).toBeCloseTo(largura, 5);
    // Antes de começar, a faixa está toda fora do canto superior esquerdo; ao fim, toda fora do inferior direito.
    expect(ini.a + ini.hw).toBeCloseTo((caixa.x0 + caixa.y0) * Math.SQRT1_2, 5);
    expect(fim.a - fim.hw).toBeCloseTo((caixa.x1 + caixa.y1) * Math.SQRT1_2, 5);
  });
});
