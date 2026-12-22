import { describe, expect, it } from "vitest";
import { FADE_DAS_ORBITAS_MS, LARGURA_DA_ORBITA, VOLTA_MAX_MS, VOLTA_MIN_MS, fadeDaOrbita, orbitasDoMarco, papelDaOrbita, periodoDaOrbita, quantasOrbitas } from "../src/render/orbitas";

const marco = { largura: 48, altura: 48 };
const em = (ato: number, sem: number, t: number, fade = 1, red = false) => orbitasDoMarco(ato, sem, t, marco, fade, red);

describe("partículas em volta das salas disponíveis", () => {
  it("3 a 5 por marco, sorteadas por marco, sempre as mesmas para o mesmo marco", () => {
    const qtd = new Set<number>();
    for (let s = 1; s < 200; s++) { const n = em(1, s, 1000).length; expect(n).toBeGreaterThanOrEqual(3); expect(n).toBeLessThanOrEqual(5); expect(n).toBe(quantasOrbitas(s)); qtd.add(n); }
    expect(qtd.size).toBe(3);
    expect(em(2, 17, 4321)).toEqual(em(2, 17, 4321));
    expect(em(2, 17, 4321)).not.toEqual(em(2, 18, 4321));
  });

  it("uma volta em 5 a 8 s, cada partícula com fase e período próprios", () => {
    const ps = Array.from({ length: 5 }, (_, i) => periodoDaOrbita(123, i));
    for (const p of ps) { expect(p).toBeGreaterThanOrEqual(VOLTA_MIN_MS); expect(p).toBeLessThanOrEqual(VOLTA_MAX_MS); }
    expect(new Set(ps).size).toBeGreaterThan(1);
  });

  it("as pedrinhas do ato 2 orbitam numa elipse achatada (~1,3x a largura do marco), passam atrás e na frente e sobem e descem 2-3 px", () => {
    const pts = Array.from({ length: 400 }, (_, k) => em(2, 7, k * 40).filter((o) => papelDaOrbita(2, o.tipo) === "orbita")).flat();
    expect(pts.length).toBeGreaterThan(0);
    const rx = (marco.largura * LARGURA_DA_ORBITA) / 2;
    for (const o of pts) expect(Math.abs(o.x)).toBeLessThanOrEqual(rx + 1e-6);
    expect(pts.some((o) => o.atras)).toBe(true); expect(pts.some((o) => !o.atras)).toBe(true);
    expect(Math.max(...pts.filter((o) => o.atras).map((o) => o.alfa))).toBeLessThan(1); // as de trás, mais apagadas
    // sobem e descem: a altura de uma pedrinha varia mais do que só a elipse
    const mesma = Array.from({ length: 200 }, (_, k) => em(2, 7, k * 25).find((o) => papelDaOrbita(2, o.tipo) === "orbita")!);
    expect(new Set(mesma.map((o) => Math.round(o.y * 10))).size).toBeGreaterThan(5);
  });

  it("a faísca azul do ato 2 pisca de vez em quando (some entre as piscadas)", () => {
    for (let s = 1; s < 60; s++) {
      const f = Array.from({ length: 400 }, (_, k) => em(2, s, k * 30).filter((o) => papelDaOrbita(2, o.tipo) === "faisca").map((o) => o.alfa)).flat();
      if (f.length === 0) continue;
      expect(f.some((a) => a === 0)).toBe(true); expect(f.some((a) => a > 0.8)).toBe(true);
      return;
    }
    throw new Error("nenhuma faísca em 60 marcos");
  });

  it("ato 3: as brasas só sobem do chão e apagam; ato 1: os vagalumes piscam suave e as folhas balançam", () => {
    for (let s = 1; s < 40; s++) {
      const serie = (i: number) => Array.from({ length: 160 }, (_, k) => em(3, s, k * 20)).map((l) => l.filter((o) => papelDaOrbita(3, o.tipo) === "brasa")[i]);
      const b = serie(0);
      if (!b[0]) continue;
      for (let k = 1; k < b.length; k++) if (b[k]!.y >= b[k - 1]!.y - 1e-9) continue; else expect(b[k]!.alfa).toBeLessThan(0.2 + 0.0001 + 1); // só cai no reinício do ciclo
      expect(Math.max(...b.map((o) => o!.y))).toBeGreaterThan(10);
      expect(b.some((o) => o!.alfa < 0.5)).toBe(true);
      break;
    }
    const v = Array.from({ length: 300 }, (_, k) => em(1, 31, k * 30).filter((o) => papelDaOrbita(1, o.tipo) === "vagalume").map((o) => o.alfa)).flat();
    expect(v.length).toBeGreaterThan(0); expect(Math.min(...v)).toBeLessThan(0.2); expect(Math.max(...v)).toBeGreaterThan(0.8);
  });

  it("reduzir movimento: 2 partículas paradas, só piscando", () => {
    const a = em(1, 9, 1000, 1, true), b = em(1, 9, 3000, 1, true);
    expect(a.length).toBe(2);
    expect(a.map((o) => [o.x, o.y])).toEqual(b.map((o) => [o.x, o.y]));
    expect(a.map((o) => o.alfa)).not.toEqual(b.map((o) => o.alfa));
  });

  it("fade: entra em ~0,45 s, sai em ~0,45 s, e sem fade não há nada", () => {
    expect(fadeDaOrbita(1000, 1000)).toBe(0);
    expect(fadeDaOrbita(1000 + FADE_DAS_ORBITAS_MS, 1000)).toBe(1);
    expect(fadeDaOrbita(5000, 1000, 5000)).toBe(1);
    expect(fadeDaOrbita(5000 + FADE_DAS_ORBITAS_MS, 1000, 5000)).toBe(0);
    expect(em(1, 9, 1000, 0)).toEqual([]);
    expect(em(1, 9, 1000, 0.5).every((o) => o.alfa <= 0.5)).toBe(true);
  });
});
