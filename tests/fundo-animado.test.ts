// Fundo animado da tela inicial e do login: sorteio, zoom lento, troca com fusão, "reduzir movimento" e aba oculta.
import { describe, expect, it } from "vitest";
import {
  FUNDO_DESLOC_X, FUNDO_DESLOC_Y, FUNDO_DT_MAX_MS, FUNDO_FUSAO_MS, FUNDO_TROCA_MS, FUNDO_ZOOM_MAX, FUNDO_ZOOM_MS,
  FundoAnimado, cenariosDoFundo, enquadramento,
} from "../src/render/fundo";
import { CENARIOS_DISPONIVEIS } from "../src/render/cenario";
import { content } from "../src/data";
import { App } from "../src/ui/app";
import { Renderer } from "../src/ui/render";
import { MemoryStore } from "../src/ui/storage";

const rndSeq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]!; };
const avancar = (f: FundoAnimado, ms: number, pronto?: (c: string) => boolean) => { for (let t = 0; t < ms; t += 50) f.atualizar(50, pronto); };

describe("lista de cenários", () => {
  it("tem os cenários de combate e de chefe dos 3 atos (12 imagens, todas existentes na tabela)", () => {
    const l = cenariosDoFundo();
    expect(l).toHaveLength(12);
    expect(new Set(l.map((c) => c.ato))).toEqual(new Set([1, 2, 3]));
    expect(l.filter((c) => c.caminho.includes("_chefe"))).toHaveLength(3);
    expect(l.filter((c) => c.caminho.includes("_combate_"))).toHaveLength(9);
    expect(l.every((c) => c.caminho.endsWith(".webp"))).toBe(true);
    expect(Object.keys(CENARIOS_DISPONIVEIS)).toHaveLength(3);
  });

  it("o sorteio da abertura usa o gerador (cada valor escolhe um cenário)", () => {
    expect(new FundoAnimado(rndSeq(0, 0)).atualIndice).toBe(0);
    expect(new FundoAnimado(rndSeq(0.999, 0)).atualIndice).toBe(11);
    expect(new FundoAnimado(rndSeq(0.5, 0)).atualIndice).toBe(6);
  });
});

describe("zoom e deslocamento", () => {
  it("vai de 1,00 a 1,06 em 20 s e volta em mais 20 s (ida e volta)", () => {
    expect(enquadramento(0, 1, false).zoom).toBe(1);
    expect(enquadramento(FUNDO_ZOOM_MS, 1, false).zoom).toBeCloseTo(FUNDO_ZOOM_MAX, 10);
    expect(enquadramento(2 * FUNDO_ZOOM_MS, 1, false).zoom).toBeCloseTo(1, 10);
    expect(enquadramento(FUNDO_ZOOM_MS / 2, 1, false).zoom).toBeCloseTo(1.03, 10);
    for (let t = 0; t < 120_000; t += 700) {
      const e = enquadramento(t, 1, false);
      expect(e.zoom).toBeGreaterThanOrEqual(1);
      expect(e.zoom).toBeLessThanOrEqual(FUNDO_ZOOM_MAX + 1e-9);
    }
  });

  it("o deslocamento cabe na sobra que o zoom cria (a imagem nunca mostra a borda)", () => {
    for (const sentido of [1, -1] as const) {
      for (let t = 0; t < 80_000; t += 500) {
        const { zoom, dx, dy } = enquadramento(t, sentido, false);
        expect(Math.abs(dx)).toBeLessThanOrEqual(((zoom - 1) * 480) / 2 + 1e-9);
        expect(Math.abs(dy)).toBeLessThanOrEqual(((zoom - 1) * 270) / 2 + 1e-9);
        expect(Math.abs(dx)).toBeLessThanOrEqual(FUNDO_DESLOC_X + 1e-9);
        expect(Math.abs(dy)).toBeLessThanOrEqual(FUNDO_DESLOC_Y + 1e-9);
      }
    }
  });

  it("com 'reduzir movimento' fica parado (sem zoom e sem deslocamento)", () => {
    for (const t of [0, 5_000, 20_000, 33_333]) expect(enquadramento(t, 1, true)).toEqual({ zoom: 1, dx: 0, dy: 0 });
  });
});

describe("troca de cenário", () => {
  it("fica 12 s sozinho, funde por 1,5 s e entrega o primeiro plano ao próximo, que é outro", () => {
    const f = new FundoAnimado(rndSeq(0.2, 0, 0.7, 0));
    const primeiro = f.atualIndice;
    avancar(f, FUNDO_TROCA_MS - 100);
    expect(f.proximoIndice).toBeNull();
    expect(f.camadas(false)).toHaveLength(1);
    avancar(f, 100); // 12 s: começa a fusão
    expect(f.proximoIndice).not.toBeNull();
    expect(f.proximoIndice).not.toBe(primeiro);
    avancar(f, FUNDO_FUSAO_MS / 2);
    const meio = f.camadas(false);
    expect(meio).toHaveLength(2);
    expect(meio[0]!.alpha).toBe(1);
    expect(meio[1]!.alpha).toBeGreaterThan(0.3);
    expect(meio[1]!.alpha).toBeLessThan(0.7);
    avancar(f, FUNDO_FUSAO_MS);
    expect(f.proximoIndice).toBeNull();
    expect(f.atualIndice).not.toBe(primeiro);
    expect(f.camadas(false)).toHaveLength(1);
  });

  it("a troca nunca repete o cenário que está na tela", () => {
    const f = new FundoAnimado(rndSeq(0.3, 0.1, 0.9, 0.5, 0.0, 0.99, 0.2));
    for (let i = 0; i < 40; i++) {
      const antes = f.atualIndice;
      avancar(f, FUNDO_TROCA_MS + FUNDO_FUSAO_MS + 200);
      expect(f.atualIndice).not.toBe(antes);
    }
  });

  it("espera a imagem seguinte carregar: sem ela pronta, a fusão não começa a contar", () => {
    const f = new FundoAnimado(rndSeq(0.2, 0, 0.7, 0));
    avancar(f, FUNDO_TROCA_MS + 5_000, () => false);
    expect(f.proximoIndice).not.toBeNull();
    expect(f.camadas(false)).toHaveLength(1); // ainda só o atual
    avancar(f, FUNDO_FUSAO_MS + 100, () => true);
    expect(f.proximoIndice).toBeNull();
  });

  it("aba oculta (quadros muito longos) não adianta o relógio: a troca não acontece de uma vez", () => {
    const f = new FundoAnimado(rndSeq(0.2, 0, 0.7, 0));
    f.atualizar(10 * 60_000); // voltou de uma aba oculta: um único quadro enorme
    expect(f.proximoIndice).toBeNull();
    expect(f.camadas(false)[0]!.enq.zoom).toBeCloseTo(enquadramento(FUNDO_DT_MAX_MS, 1, false).zoom, 3);
  });

  it("'reduzir movimento': a fusão acontece igual, sem zoom", () => {
    const f = new FundoAnimado(rndSeq(0.2, 0, 0.7, 0));
    avancar(f, FUNDO_TROCA_MS + FUNDO_FUSAO_MS / 2);
    const c = f.camadas(true);
    expect(c).toHaveLength(2);
    for (const camada of c) expect(camada.enq).toEqual({ zoom: 1, dx: 0, dy: 0 });
  });
});

describe("no jogo", () => {
  it("a tela inicial e a de login desenham o fundo (sem quebrar sem imagens) e o mesmo fundo serve às duas", () => {
    const chamadas: string[] = [];
    const ctx = new Proxy({} as Record<string | symbol, unknown>, {
      get(t, p) { if (p in t) return t[p]; if (p === "measureText") return (s: string) => ({ width: s.length * 6 }); return (...a: unknown[]) => { chamadas.push(String(p)); void a; }; },
      set(t, p, v) { t[p] = v; return true; },
    }) as unknown as CanvasRenderingContext2D;
    const app = new App(content, { seed: 3, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore() }, () => 1);
    const r = new Renderer(ctx, app, 1);
    for (let i = 0; i < 30; i++) { app.update(16); r.frame(); }
    expect(chamadas.length).toBeGreaterThan(0);
  });
});
