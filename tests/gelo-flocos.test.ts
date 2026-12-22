import { describe, expect, it } from "vitest";
import { DISPERSAO_MS, QUEDA_MS, RAJADA_MS, configDoGelo, flocosDoGelo } from "../src/render/gelo";

describe("flocos de neve do Congelado", () => {
  it("quantidade e tipos pelo corpo: pequeno 4, humanoide 6, ogro/chefe 8 (com floco_3)", () => {
    expect(configDoGelo(127, false).orbita).toBe(4); // rato
    expect(configDoGelo(127, false).tipos.sort()).toEqual(["cristal", "floco_1", "floco_4"]);
    expect(configDoGelo(234, false).orbita).toBe(6); // zumbi
    expect(configDoGelo(260, false).orbita).toBe(8); // ogro
    expect(configDoGelo(260, false).tipos).toContain("floco_3");
    expect(configDoGelo(100, true).orbita).toBe(8); // chefe
  });

  it("a órbita tem flocos atrás e na frente do corpo, em alturas diferentes, até 15% além da caixa", () => {
    const cfg = configDoGelo(260, false);
    const vistos = new Set<boolean>(), alturas = new Set<number>();
    for (let t = RAJADA_MS + 100; t < 9000; t += 250) for (const f of flocosDoGelo(cfg, 7, t)) { vistos.add(f.atras); alturas.add(Math.round(f.y * 10)); expect(Math.abs(f.x)).toBeLessThanOrEqual(0.5 * 1.15 + 0.01); }
    expect(vistos.size).toBe(2);
    expect(alturas.size).toBeGreaterThan(4);
    expect(flocosDoGelo(cfg, 7, 3000).filter((f) => f.alfa > 0 && !f.atras || f.atras).length).toBeGreaterThanOrEqual(cfg.orbita);
  });

  it("a queda desce da cabeça aos pés e some ao tocar o chão", () => {
    const cfg = configDoGelo(127, false);
    const quedas = (t: number) => flocosDoGelo(cfg, 3, t).filter((f) => !f.atras && f.giro === 0 && (f.tipo === "floco_4" || f.tipo === "cristal"));
    const a = quedas(5000).map((f) => f.y), b = quedas(5000 + 400).map((f) => f.y);
    expect(a.length).toBeGreaterThan(0);
    expect(Math.min(...flocosDoGelo(cfg, 3, QUEDA_MS * 0.97).map((f) => f.y))).toBeLessThan(0.2); // alguém perto do chão...
    expect(b.some((y, i) => y < a[i]! || y > a[i]!)).toBe(true); // ...e em movimento
  });

  it("rajada ao congelar e dispersão ao descongelar (some em ~0,4 s)", () => {
    const cfg = configDoGelo(234, false);
    const n0 = flocosDoGelo(cfg, 1, 10).length, n1 = flocosDoGelo(cfg, 1, RAJADA_MS + 50).length;
    expect(n0).toBeGreaterThan(n1); // a rajada some depois dos 450 ms
    const meio = flocosDoGelo(cfg, 1, 4000, { desdeDescongelar: DISPERSAO_MS / 2 });
    expect(meio.length).toBeGreaterThan(0);
    expect(meio.every((f) => f.alfa <= 0.6)).toBe(true);
    expect(flocosDoGelo(cfg, 1, 4000, { desdeDescongelar: DISPERSAO_MS })).toEqual([]);
  });

  it("reduzir movimento: 2 ou 3 flocos parados, só piscando", () => {
    const cfg = configDoGelo(260, false);
    const a = flocosDoGelo(cfg, 5, 1000, { reduzido: true }), b = flocosDoGelo(cfg, 5, 2000, { reduzido: true });
    expect(a.length).toBeGreaterThanOrEqual(2); expect(a.length).toBeLessThanOrEqual(3);
    expect(b.map((f) => [f.x, f.y])).toEqual(a.map((f) => [f.x, f.y]));
    expect(b.map((f) => f.alfa)).not.toEqual(a.map((f) => f.alfa));
  });
});
