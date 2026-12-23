import { describe, it, expect } from "vitest";
import {
  ESTOURO_MS, SOMBRA_QUADRO_PX, SOMBRA_ENCAIXE, carregarSombraDaCapa, desenharSombraDaCapa, nivelDaSombra, quadroDaSombra, type OpcoesDaSombra, type SombraDaCapa,
} from "../src/render/sombra-capa";
import { SPRITES, alternativaDe } from "../src/render/catalogo";
import { apoioDoJsonManda } from "../src/render/efeitos";

const tira = (nome: string) => ({ width: 8 * SOMBRA_QUADRO_PX, height: SOMBRA_QUADRO_PX, nome }) as never;
const sombra = (visivel = true): SombraDaCapa => ({
  pontos: [{ x: 120, y: 160, visivel }, { x: 130, y: 170, visivel: true }, { x: 0, y: 0, visivel: false }],
  tiras: [tira("p"), tira("m"), tira("g")],
});
function ctxFalso() {
  const chamadas: { img: { nome?: string }; args: number[]; alfa: number }[] = [];
  const ctx = { globalAlpha: 1, imageSmoothingEnabled: true, save() {}, restore() {}, drawImage(img: { nome?: string }, ...args: number[]) { chamadas.push({ img, args, alfa: ctx.globalAlpha }); } };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, chamadas };
}
const base: OpcoesDaSombra = { escala: 1, pixelsPorUnidade: 2, pixelFisico: 2, ancora: { x: 144, y: 273 }, quadro: 0, tempoMs: 0, nivel: 0 };

describe("a fumaça da capa do Assassino", () => {
  it("o nível pela Sombra: 0 → p; 1 e 2 → m; 3 ou mais → g", () => {
    expect([0, 1, 2, 3, 4, 7, 20].map(nivelDaSombra)).toEqual([0, 1, 1, 2, 2, 2, 2]);
  });

  it("desenha a tira do nível com o encaixe (112, 64) no ponto do quadro, 1:1", () => {
    for (const [nivel, nome] of [[0, "p"], [1, "m"], [2, "g"]] as const) {
      const { ctx, chamadas } = ctxFalso();
      expect(desenharSombraDaCapa(ctx, sombra(), 100, 200, { ...base, nivel })).toBe(1);
      expect(chamadas[0]!.img.nome).toBe(nome);
      const [sx, sy, sw, sh, dx, dy, dw, dh] = chamadas[0]!.args;
      expect([sx, sy, sw, sh]).toEqual([0, 0, 128, 128]);
      expect([dw, dh]).toEqual([64, 64]); // 128 px de arte = 64 unidades (2 px por unidade)
      // o encaixe da tira cai no ponto: chão + (ponto - âncora), em unidades
      expect(dx! + SOMBRA_ENCAIXE.x / 2).toBeCloseTo(100 + (120 - 144) / 2, 5);
      expect(dy! + SOMBRA_ENCAIXE.y / 2).toBeCloseTo(200 + (160 - 273) / 2, 5);
    }
  });

  it("segue o quadro; visivel = false não desenha; o brilho anda 8 quadros e para com Reduzir movimento", () => {
    const a = ctxFalso();
    desenharSombraDaCapa(a.ctx, sombra(), 100, 200, { ...base, quadro: 1 });
    expect(a.chamadas[0]!.args[4]! + SOMBRA_ENCAIXE.x / 2).toBeCloseTo(100 + (130 - 144) / 2, 5);
    for (const quadro of [2, 99]) {
      const { ctx, chamadas } = ctxFalso();
      expect(desenharSombraDaCapa(ctx, sombra(), 100, 200, { ...base, quadro })).toBe(0);
      expect(chamadas).toHaveLength(0);
    }
    const b = ctxFalso();
    expect(desenharSombraDaCapa(b.ctx, sombra(false), 100, 200, base)).toBe(0);
    expect([0, 100, 200, 700, 800].map((t) => quadroDaSombra(t))).toEqual([0, 1, 2, 7, 0]);
    expect(quadroDaSombra(500, true)).toBe(0);
    const c = ctxFalso();
    desenharSombraDaCapa(c.ctx, sombra(), 100, 200, { ...base, tempoMs: 500, reduzir: true });
    expect(c.chamadas[0]!.args[0]).toBe(0); // quadro parado
  });

  it("troca de nível com fade de ~0,3 s (a antiga some, a nova aparece); com Reduzir movimento, troca direta", () => {
    const { ctx, chamadas } = ctxFalso();
    expect(desenharSombraDaCapa(ctx, sombra(), 100, 200, { ...base, nivel: 2, de: 1, desdeMs: 1000, tempoMs: 1150 })).toBe(2);
    expect(chamadas.map((c) => [c.img.nome, c.alfa])).toEqual([["m", 0.5], ["g", 0.5]]);
    const r = ctxFalso();
    expect(desenharSombraDaCapa(r.ctx, sombra(), 100, 200, { ...base, nivel: 2, de: 1, desdeMs: 1000, tempoMs: 1150, reduzir: true })).toBe(1);
  });

  it("gastar Sombra: a fumaça de antes estoura (cresce em torno do encaixe e some) e fica o nível novo; sem estouro com Reduzir movimento", () => {
    const { ctx, chamadas } = ctxFalso();
    const n = desenharSombraDaCapa(ctx, sombra(), 100, 200, { ...base, nivel: 1, estouro: { nivel: 2, desdeMs: 1000 }, tempoMs: 1000 + ESTOURO_MS / 2 });
    expect(n).toBe(2);
    expect(chamadas[0]!.img.nome).toBe("g"); // o estouro, por baixo
    expect(chamadas[0]!.args[6]).toBeGreaterThan(64); // maior que a lua... que a fumaça normal
    expect(chamadas[0]!.alfa).toBeLessThan(0.8);
    expect(chamadas[1]!.img.nome).toBe("m"); // o nível novo, inteiro
    expect(chamadas[1]!.args[6]).toBe(64);
    const fim = ctxFalso();
    expect(desenharSombraDaCapa(fim.ctx, sombra(), 100, 200, { ...base, nivel: 1, estouro: { nivel: 2, desdeMs: 1000 }, tempoMs: 1000 + ESTOURO_MS })).toBe(1);
    const r = ctxFalso();
    expect(desenharSombraDaCapa(r.ctx, sombra(), 100, 200, { ...base, nivel: 1, estouro: { nivel: 2, desdeMs: 1000 }, tempoMs: 1100, reduzir: true })).toBe(1);
  });

  it("sem os arquivos nada quebra: carregarSombraDaCapa devolve null", async () => {
    const ok = { json: async () => [{ x: 1, y: 2, visivel: true }], imagem: async () => tira("x") };
    expect(await carregarSombraDaCapa("/s.json", "/s/", ok as never)).not.toBeNull();
    expect(await carregarSombraDaCapa("/s.json", "/s/", { ...ok, json: async () => { throw new Error("404"); } } as never)).toBeNull();
    expect(await carregarSombraDaCapa("/s.json", "/s/", { ...ok, imagem: async () => { throw new Error("404"); } } as never)).toBeNull();
    expect(await carregarSombraDaCapa("/s.json", "/s/", { ...ok, imagem: async () => ({ width: 128, height: 128 }) } as never)).toBeNull();
    expect(await carregarSombraDaCapa("/s.json", "/s/", { ...ok, json: async () => "<html>" } as never)).toBeNull();
  });

  it("catálogo: folha v5 com a v4 de antes como alternativa; sombra na pasta sombra/", () => {
    const a = SPRITES["assassino"]!;
    expect(a.folha).toMatch(/assassino_288_v5\.json$/);
    expect(alternativaDe(a.folha)).toMatch(/assassino_288_v4\.json$/);
    expect(a.sombraNaCapa).toEqual({ json: "/assets/sprites/herois/assassino/sombra/assassino_sombra.json", pasta: "/assets/sprites/herois/assassino/sombra/" });
  });

  it("apoio: o `apoio` do JSON manda na emboscada (centro nova / sem apoio como antes) e nos demais a lista de sempre", () => {
    expect(apoioDoJsonManda("emboscada", "centro")).toBe(true);
    expect(apoioDoJsonManda("emboscada", undefined)).toBe(false);
    expect(apoioDoJsonManda("fumaca", "pes")).toBe(false);
  });
});
