// Fonte de títulos "Heroi Titulo" e o tratamento de efeito.
import { describe, expect, it } from "vitest";
import { cobertura } from "./cmap";
import { CacheLRU, PALETAS, TAMANHOS_TITULO, desenharTitulo, tamanhoDeTitulo } from "../src/ui/titulo";

describe("fonte de títulos", () => {
  const cob = cobertura("public/assets/fonts/heroi-titulo.woff2");
  it("título com ÁÉÍÓÚÇãõç (e o resto do português) não cai na fonte de reserva", () => {
    for (const ch of "ÁÉÍÓÚÇãõç ÀÂÊÔÃÕáéíóúâêôà0123456789!?.,:-+/%") if (ch !== " ") expect(cob.has(ch.codePointAt(0)!), ch).toBe(true);
    expect(cob.size).toBeGreaterThan(90);
  });
});

describe("tamanhos", () => {
  it("só 13, 19,5, 26 e 32,5 unidades (26, 39, 52 e 65 px internos, múltiplos de 13)", () => {
    expect([...TAMANHOS_TITULO]).toEqual([13, 19.5, 26, 32.5]);
    for (const t of TAMANHOS_TITULO) expect((t * 2) % 13).toBe(0);
  });
  it("qualquer pedido vira um tamanho da lista", () => {
    for (let s = 1; s < 60; s += 0.7) expect((TAMANHOS_TITULO as readonly number[]).includes(tamanhoDeTitulo(s))).toBe(true);
    expect(tamanhoDeTitulo(20)).toBe(19.5);
    expect(tamanhoDeTitulo(5)).toBe(13);
  });
  it("as paletas têm 4 paradas por estilo", () => {
    for (const p of Object.values(PALETAS)) { expect(p.length).toBe(4); for (const c of p) expect(c).toMatch(/^#[0-9a-f]{6}$/); }
    expect(PALETAS.ouro).toEqual(["#fff4aa", "#ffce32", "#ec940c", "#b05600"]);
  });
});

describe("cache", () => {
  it("não cresce sem limite: LRU de 200 entradas, descartando a menos recente", () => {
    const c = new CacheLRU<number>(200);
    for (let i = 0; i < 1000; i++) c.set(`t${i}`, i);
    expect(c.size).toBe(200);
    expect(c.has("t0")).toBe(false);
    expect(c.has("t999")).toBe(true);
    c.get("t800"); // usar renova
    for (let i = 0; i < 199; i++) c.set(`n${i}`, i);
    expect(c.has("t800")).toBe(true);
    expect(c.has("t801")).toBe(false);
  });
});

describe("sem canvas de efeito (testes)", () => {
  it("cai no texto simples, na mesma fonte", () => {
    const chamadas: { s: string; font: string }[] = [];
    const st: Record<string, unknown> = {};
    const ctx = new Proxy(st, {
      get(t, p) { if (p in t) return t[p as string]; if (p === "measureText") return (s: string) => ({ width: s.length * 8 }); if (p === "fillText") return (s: string) => { chamadas.push({ s, font: String(t["font"]) }); }; return () => undefined; },
      set(t, p, v) { t[p as string] = v; return true; },
    }) as unknown as CanvasRenderingContext2D;
    desenharTitulo(ctx, "Vitória!", 10, 10, 26, "ouro", "center");
    expect(chamadas).toEqual([{ s: "Vitória!", font: '700 26px "Heroi Titulo", monospace' }]);
  });
});
