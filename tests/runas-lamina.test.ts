import { describe, it, expect } from "vitest";
import {
  DISPARO_MS, ENTRADA_DA_RUNA_MS, ORBITA_LARGURA_PX, RUNA_PX, VOLTA_DAS_RUNAS_MS, atualizarLamina, brilhoDaRuna, calcularRunas, carregarRunasDaLamina, desenharRunas, estadoNovoDaLamina,
  pontoDaLamina, posicaoNaOrbita, posicaoParada, quadroDaRuna, quantidadeDeRunas, sobrecarregada, type OpcoesDasRunas, type PontoDaLamina, type RunasDaLamina,
} from "../src/render/runas-lamina";
import type { DepsDeCarregamento } from "../src/render/sprites";

const LAMINA: PontoDaLamina = { base_x: 100, base_y: 150, ponta_x: 200, ponta_y: 150, visivel: true };
const base: OpcoesDasRunas = { escala: 1, pixelsPorUnidade: 2, pixelFisico: 2, ancora: { x: 144, y: 273 }, tempoMs: 0, n: 3 };
const estado = (p: PontoDaLamina = LAMINA, t = 0) => atualizarLamina(estadoNovoDaLamina(), p, t);

describe("quantas runas", () => {
  it("uma por ponto de Carga: 0, 1, 6 e 9 de Carga dão 0, 1, 6 e 6 (e a sobrecarga só passa de 6)", () => {
    expect([0, 1, 2, 6, 7, 9, 99].map(quantidadeDeRunas)).toEqual([0, 1, 2, 6, 6, 6, 6]);
    expect([0, 6, 7, 9].map(sobrecarregada)).toEqual([false, false, true, true]);
    expect([-3, NaN].map(quantidadeDeRunas)).toEqual([0, 0]);
  });
  it("calcularRunas devolve essa quantidade, cada uma com a sua tira (runa_1 a runa_6)", () => {
    for (const [n, esp] of [[0, 0], [1, 1], [6, 6], [9, 6]] as const) {
      const l = calcularRunas(estado(), 100, 200, { ...base, n });
      expect(l).toHaveLength(esp);
      expect(l.map((r) => r.tira)).toEqual(Array.from({ length: esp }, (_, i) => i));
    }
  });
});

describe("a órbita", () => {
  const l = { base: { x: 100, y: 150 }, ponta: { x: 200, y: 150 } };
  it("elipse estreita ao longo da lâmina, centrada no meio entre a base e a ponta; sin > 0 é a frente", () => {
    const a = posicaoNaOrbita(l, 0), b = posicaoNaOrbita(l, Math.PI / 2), c = posicaoNaOrbita(l, Math.PI), d = posicaoNaOrbita(l, (3 * Math.PI) / 2);
    expect([a.x, a.y]).toEqual([200, 150]); // na ponta
    expect(c.x).toBeCloseTo(100, 5); // na guarda
    expect(b.x).toBeCloseTo(150, 5); expect(d.x).toBeCloseTo(150, 5); // no meio
    expect(Math.abs(b.y - 150)).toBeCloseTo(ORBITA_LARGURA_PX, 5); // o semieixo menor
    expect(ORBITA_LARGURA_PX).toBeGreaterThanOrEqual(18); // aberta: a runa de 24 px passa ao lado da lâmina (7 de meia largura + 11 da runa), sem cobri-la
    expect(ORBITA_LARGURA_PX).toBeLessThan(30); // ainda é uma órbita estreita ao longo da lâmina
    expect(b.frente).toBe(true); expect(d.frente).toBe(false);
    expect(b.y - 150).toBeCloseTo(-(d.y - 150), 5);
  });
  it("uma volta em ~3 s, runas igualmente espaçadas; metade atrás e metade na frente", () => {
    const o = { ...base, n: 6 };
    const a = calcularRunas(estado(), 100, 200, { ...o, tempoMs: 0 });
    const b = calcularRunas(estado(), 100, 200, { ...o, tempoMs: VOLTA_DAS_RUNAS_MS });
    expect(b.map((r) => [r.x, r.y])).toEqual(a.map((r) => [r.x, r.y])); // voltou ao mesmo lugar
    const frente = a.filter((r) => r.frente).length;
    expect(frente).toBe(3);
    const meio = calcularRunas(estado(), 100, 200, { ...o, tempoMs: VOLTA_DAS_RUNAS_MS / 2 });
    expect(meio.map((r) => [r.x, r.y])).not.toEqual(a.map((r) => [r.x, r.y]));
  });
  it("1:1 em pixels inteiros: o lado é 24 px de arte e o canto cai na grade de pixels da tela", () => {
    for (const r of calcularRunas(estado(), 100.3, 200.7, { ...base, n: 6, tempoMs: 777 })) {
      expect(r.lado).toBe(RUNA_PX / 2);
      expect(Math.abs(r.x * 4 - Math.round(r.x * 4))).toBeLessThan(1e-9); // 2 px por unidade x 2 de tela
      expect(Math.abs(r.y * 4 - Math.round(r.y * 4))).toBeLessThan(1e-9);
    }
  });
  it("as runas não giram sobre si mesmas: sempre o mesmo recorte da tira, só anda o quadro do brilho", () => {
    const a = calcularRunas(estado(), 100, 200, { ...base, tempoMs: 0 });
    const b = calcularRunas(estado(), 100, 200, { ...base, tempoMs: 400 });
    expect(a.every((r) => r.lado === b[0]!.lado)).toBe(true);
    expect([0, 125, 250, 375, 500].map((t) => quadroDaRuna(t))).toEqual([0, 1, 2, 3, 0]);
  });
});

describe("o quadro da folha", () => {
  it("visivel = false (ou quadro fora da lista) não mostra runa; a opacidade desce em ~0,15 s", () => {
    const r = { pontos: [LAMINA, { ...LAMINA, visivel: false }] };
    expect(pontoDaLamina(r, 0)).toBeDefined();
    expect(pontoDaLamina(r, 1)).toBeUndefined();
    expect(pontoDaLamina(r, 9)).toBeUndefined();
    const e = estado();
    expect(calcularRunas(e, 100, 200, base)).toHaveLength(3);
    atualizarLamina(e, undefined, 150);
    expect(e.alfa).toBe(0);
    expect(calcularRunas(e, 100, 200, base)).toHaveLength(0);
    const m = estado(); atualizarLamina(m, undefined, 75);
    expect(m.alfa).toBeCloseTo(0.5, 5);
    expect(calcularRunas(m, 100, 200, base)[0]!.alfa).toBeCloseTo(0.5, 5);
  });
  it("acompanha a espada com transição suave entre as poses (sem salto)", () => {
    const e = estado();
    atualizarLamina(e, { ...LAMINA, ponta_x: 300 }, 16);
    expect(e.lamina!.ponta.x).toBeGreaterThan(200);
    expect(e.lamina!.ponta.x).toBeLessThan(300);
    atualizarLamina(e, { ...LAMINA, ponta_x: 300 }, 2000);
    expect(e.lamina!.ponta.x).toBeCloseTo(300, 1);
  });
});

describe("Carga nova, Carga zerada, brilho e Reduzir movimento", () => {
  it("a runa nova sai da guarda e entra na órbita em ~0,25 s", () => {
    const o = { ...base, n: 4, entrada: { de: 3, desdeMs: 1000 } };
    const guarda = calcularRunas(estado(), 100, 200, { ...o, tempoMs: 1000 })[3]!;
    expect(guarda.alfa).toBe(0);
    expect(guarda.x + guarda.lado / 2).toBeCloseTo(100 + (100 - 144) / 2, 0); // na guarda (base_x)
    const meio = calcularRunas(estado(), 100, 200, { ...o, tempoMs: 1000 + ENTRADA_DA_RUNA_MS / 2 })[3]!;
    expect(meio.alfa).toBeGreaterThan(0.3); expect(meio.alfa).toBeLessThan(0.7);
    const fim = calcularRunas(estado(), 100, 200, { ...o, tempoMs: 1000 + ENTRADA_DA_RUNA_MS })[3]!;
    expect(fim.alfa).toBe(1);
    const sem = calcularRunas(estado(), 100, 200, { ...o, n: 3, entrada: undefined, tempoMs: 1000 + ENTRADA_DA_RUNA_MS });
    expect(sem).toHaveLength(3);
  });
  it("sem Carga: as runas entram na lâmina e disparam até o alvo em ~0,3 s, na frente", () => {
    const alvo = { x: 300, y: 120 };
    const o = { ...base, n: 0, disparo: { n: 3, desdeMs: 500, alvos: [alvo] } };
    const e = estado();
    expect(calcularRunas(e, 100, 200, { ...o, tempoMs: 500 })).toHaveLength(3);
    const quase = calcularRunas(e, 100, 200, { ...o, tempoMs: 500 + DISPARO_MS * 0.95 });
    expect(quase.every((r) => r.frente)).toBe(true);
    const dist = (t: number) => calcularRunas(e, 100, 200, { ...o, tempoMs: 500 + t })[0]!;
    const d = (r: { x: number; lado: number }) => Math.abs(r.x + r.lado / 2 - alvo.x);
    expect(d(dist(DISPARO_MS * 0.95))).toBeLessThan(d(dist(DISPARO_MS * 0.6)));
    expect(d(dist(DISPARO_MS * 0.6))).toBeLessThan(d(dist(DISPARO_MS * 0.3)));
    expect(calcularRunas(e, 100, 200, { ...o, tempoMs: 500 + DISPARO_MS })).toHaveLength(0);
  });
  it("só acima de 6 de Carga o brilho pulsa; com Reduzir movimento as runas ficam paradas ao longo da lâmina, sem órbita", () => {
    expect(brilhoDaRuna(100, false)).toBe(0);
    const v = [0, 100, 200, 300].map((t) => brilhoDaRuna(t, true));
    expect(Math.max(...v)).toBeGreaterThan(Math.min(...v));
    expect(Math.min(...v)).toBeGreaterThan(0);
    const a = calcularRunas(estado(), 100, 200, { ...base, reduzir: true, tempoMs: 0 });
    const b = calcularRunas(estado(), 100, 200, { ...base, reduzir: true, tempoMs: 1234 });
    expect(b.map((r) => [r.x, r.y, r.quadro])).toEqual(a.map((r) => [r.x, r.y, r.quadro]));
    expect(a.every((r) => r.quadro === 0 && r.frente)).toBe(true);
    const xs = [0, 1, 2].map((i) => posicaoParada({ base: { x: 100, y: 150 }, ponta: { x: 200, y: 150 } }, i, 3).x);
    expect(xs).toEqual([125, 150, 175]);
  });
  it("desenhar: a tira da runa, o recorte de 24x24 e o brilho (soma) só com sobrecarga", () => {
    const chamadas: { nome?: string; args: number[]; op: string }[] = [];
    const ctx = { globalAlpha: 1, globalCompositeOperation: "source-over", imageSmoothingEnabled: true, save() {}, restore() {},
      drawImage(img: { nome?: string }, ...args: number[]) { chamadas.push({ nome: img.nome, args, op: ctx.globalCompositeOperation }); } } as unknown as CanvasRenderingContext2D;
    const r: RunasDaLamina = { pontos: [LAMINA], tiras: Array.from({ length: 6 }, (_, i) => ({ nome: `runa_${i + 1}` })) as never };
    const l = calcularRunas(estado(), 100, 200, { ...base, n: 2, tempoMs: 100 });
    expect(desenharRunas(ctx, r, l, true) + desenharRunas(ctx, r, l, false)).toBe(2);
    expect(chamadas.map((c) => c.nome).sort()).toEqual(["runa_1", "runa_2"]);
    expect(chamadas.every((c) => c.args[2] === 24 && c.args[3] === 24 && c.op === "source-over")).toBe(true);
    chamadas.length = 0;
    desenharRunas(ctx, r, calcularRunas(estado(), 100, 200, { ...base, n: 1, sobrecarga: true, tempoMs: 100 }), true);
    desenharRunas(ctx, r, calcularRunas(estado(), 100, 200, { ...base, n: 1, sobrecarga: true, tempoMs: 100 }), false);
    expect(chamadas.map((c) => c.op)).toEqual(["source-over", "lighter"]);
  });
});

describe("os arquivos", () => {
  const imagem = (w = 96, h = 24) => async () => ({ width: w, height: h }) as never;
  const ok = (): DepsDeCarregamento => ({ json: async () => [LAMINA], imagem: imagem() });
  it("carrega o JSON e as seis tiras", async () => {
    const r = await carregarRunasDaLamina("/x/l.json", "/x/", ok());
    expect(r?.pontos).toHaveLength(1);
    expect(r?.tiras).toHaveLength(6);
  });
  it("falta de arquivo, JSON ruim ou tira curta viram null, sem erro", async () => {
    expect(await carregarRunasDaLamina("/x/l.json", "/x/", { json: async () => { throw new Error("404"); }, imagem: imagem() })).toBeNull();
    expect(await carregarRunasDaLamina("/x/l.json", "/x/", { json: async () => [LAMINA], imagem: async () => { throw new Error("404"); } })).toBeNull();
    expect(await carregarRunasDaLamina("/x/l.json", "/x/", { json: async () => [LAMINA], imagem: imagem(48) })).toBeNull();
    expect(await carregarRunasDaLamina("/x/l.json", "/x/", { json: async () => [{ base_x: 1 }], imagem: imagem() })).toBeNull();
    expect(await carregarRunasDaLamina("/x/l.json", "/x/", { json: async () => [], imagem: imagem() })).toBeNull();
  });
});
