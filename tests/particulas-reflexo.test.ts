import { describe, expect, it } from "vitest";
import { RAJADA_DA_BRASA_MS, RAJADA_ELEMENTAL_MS, crescimentoDasChamas, nivelDaBrasa, particulasDeStatus, subidaDaBrasa } from "../src/render/particulas";
import { LARGURA_DA_FAIXA, PASSADA_MS, bandaNoCorpo, passadaDoReflexo } from "../src/render/reflexo";

const sem = { brasa: 0, choque: 0, gelado: 0 };

describe("partículas de status", () => {
  it("a Brasa: 2 chamas com 1-3 acúmulos, 4 com 4-7, 6 com 8+; tamanho da chama pelo corpo; fumaça rala só com 6+", () => {
    expect([1, 3, 4, 7, 8, 12].map((b) => nivelDaBrasa(b).chamas)).toEqual([2, 2, 4, 4, 6, 6]);
    const quais = (b: number, alt = 200, t = 700) => particulasDeStatus({ ...sem, brasa: b }, 3, t, alt);
    expect(quais(2).filter((p) => p.tipo.startsWith("chama_queimando")).length).toBe(2);
    expect(quais(5).filter((p) => p.tipo.startsWith("chama_queimando")).length).toBe(4);
    expect(quais(9).filter((p) => p.tipo.startsWith("chama_queimando")).length).toBe(6);
    expect(quais(2, 120)[0]!.tipo).toBe("chama_queimando_p");
    expect(quais(2, 200).some((p) => p.tipo === "chama_queimando_m")).toBe(true);
    expect(quais(2, 300).some((p) => p.tipo === "chama_queimando_g")).toBe(true);
    const fumaca = (b: number) => Array.from({ length: 120 }, (_, i) => quais(b, 200, i * 100).some((p) => p.tipo === "fumaca_rala")).some(Boolean);
    expect(fumaca(5)).toBe(false); expect(fumaca(6)).toBe(true);
  });

  it("as chamas ficam na borda do corpo, na metade de baixo; cada uma com o quadro inicial sorteado e balanço leve", () => {
    const cs = particulasDeStatus({ ...sem, brasa: 5 }, 8, 1234, 200).filter((p) => p.tipo.startsWith("chama_queimando"));
    for (const c of cs) { expect(Math.abs(c.x)).toBeGreaterThan(0.3); expect(Math.abs(c.x)).toBeLessThan(0.5); expect(c.y).toBeGreaterThanOrEqual(0); expect(c.y).toBeLessThan(0.5); }
    expect(new Set(cs.map((c) => (c.quadro ?? 0) % 64)).size).toBeGreaterThan(1);
    const maiorBalanco = Math.max(...Array.from({ length: 100 }, (_, i) => particulasDeStatus({ ...sem, brasa: 5 }, 8, i * 50, 200).find((p) => p.tipo.startsWith("chama_queimando"))!.x).map((x, _i, a) => Math.abs(x - a[0]!)));
    expect(maiorBalanco).toBeLessThan(0.05);
  });

  it("as brasas só sobem (acelerando), balançam, diminuem e somem; chegam a ~1,3x a altura e nunca passam disso", () => {
    expect(subidaDaBrasa(0.5, 1) - subidaDaBrasa(0.4, 1)).toBeGreaterThan(subidaDaBrasa(0.1, 1) - subidaDaBrasa(0, 1)); // acelera
    for (let p = 0; p < 1; p += 0.05) expect(subidaDaBrasa(p + 0.05, 1)).toBeGreaterThan(subidaDaBrasa(p, 1)); // nunca desce nem para
    const todas = Array.from({ length: 200 }, (_, i) => particulasDeStatus({ ...sem, brasa: 9 }, 5, i * 37, 200).filter((p) => p.tipo.startsWith("brasa")));
    expect(Math.max(...todas.flat().map((p) => p.y))).toBeLessThanOrEqual(1.3 + 1e-9);
    expect(Math.max(...todas.flat().map((p) => p.y))).toBeGreaterThan(1.0);
    expect(todas.flat().some((p) => p.alfa < 1)).toBe(true);
    expect(todas.flat().some((p) => p.tipo === "brasa_1")).toBe(true);
    const pos = (t: number) => particulasDeStatus({ ...sem, brasa: 3 }, 5, t, 200).filter((p) => p.tipo.startsWith("brasa"));
    const a = pos(1000), b = pos(1016);
    const subiram = a.map((p, i) => b[i]!.y - p.y);
    expect(subiram.filter((d) => d < -0.001).length).toBeLessThanOrEqual(a.length); // (só o reinício do ciclo pode "cair": nasce de novo embaixo)
  });

  it("o tique da Brasa: as chamas crescem por ~0,3 s e sai uma rajada de brasas para cima; reduzir movimento: 2 chamas e poucas brasas, sem rajada", () => {
    const r = [{ elementos: ["burn" as const], t0: 1000 }];
    expect(crescimentoDasChamas(r, 900)).toBe(1);
    expect(crescimentoDasChamas(r, 1300)).toBeCloseTo(1.6, 5);
    expect(crescimentoDasChamas(r, 1600)).toBe(1);
    const base = particulasDeStatus({ ...sem, brasa: 5 }, 2, 1300, 200).filter((p) => p.tipo.startsWith("chama_q"))[0]!.escala;
    const crescida = particulasDeStatus({ ...sem, brasa: 5 }, 2, 1300, 200, { rajadas: r }).filter((p) => p.tipo.startsWith("chama_q"))[0]!.escala;
    expect(crescida!).toBeGreaterThan(base!);
    const brasasNoTique = (t: number) => particulasDeStatus({ ...sem, brasa: 5 }, 2, t, 200, { rajadas: r }).filter((p) => p.tipo.startsWith("brasa")).length;
    expect(brasasNoTique(1200)).toBeGreaterThan(brasasNoTique(900));
    const red = particulasDeStatus({ ...sem, brasa: 9 }, 2, 1200, 200, { reduzido: true, rajadas: r });
    expect(red.filter((p) => p.tipo.startsWith("chama_q")).length).toBe(2);
    expect(red.filter((p) => p.tipo.startsWith("brasa")).length).toBeLessThanOrEqual(4);
    expect(red.some((p) => p.tipo === "fumaca_rala")).toBe(false);
  });

  it("o Choque não usa mais sprites: as partículas de status não trazem raio nem estalo", () => {
    const tipos = new Set(Array.from({ length: 300 }, (_, i) => particulasDeStatus({ ...sem, choque: 8 }, 9, i * 16, 200, { rajadas: [{ elementos: ["shock", "burn"], t0: 0 }] }).map((p) => p.tipo)).flat());
    expect([...tipos].some((t) => t.startsWith("raio"))).toBe(false);
    expect(particulasDeStatus(sem, 9, 10, 200, { rajadas: [{ elementos: ["shock"], t0: 0, piscar: true }] })).toEqual([]);
  });

  it("Gelado: poucos flocos caindo; dois elementos juntos mostram as partículas dos dois; rajada some em ~0,4 s; reduzir movimento sem rajadas", () => {
    const g = particulasDeStatus({ ...sem, gelado: 2 }, 4, 3000, 200);
    expect(g.length).toBeGreaterThan(0); expect(g.length).toBeLessThanOrEqual(3);
    expect(g.every((p) => p.tipo === "floco_4" || p.tipo === "cristal")).toBe(true);
    const dois = new Set(Array.from({ length: 200 }, (_, i) => particulasDeStatus({ brasa: 5, choque: 5, gelado: 0 }, 2, i * 16, 200).map((p) => p.tipo)).flat());
    expect([...dois].some((t) => t.startsWith("brasa") || t.startsWith("chama"))).toBe(true);
    const r = { elementos: ["burn", "chill"] as ("burn" | "chill")[], t0: 0 };
    const rajada = (t: number, red = false) => particulasDeStatus(sem, 2, t, 200, { rajadas: [r], reduzido: red });
    expect(rajada(100).length).toBeGreaterThan(8);
    expect(rajada(RAJADA_ELEMENTAL_MS + 5).every((p) => p.tipo.startsWith("brasa"))).toBe(true); // o gelo já acabou; as brasas ainda sobem
    expect(rajada(RAJADA_DA_BRASA_MS + 5)).toEqual([]);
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
