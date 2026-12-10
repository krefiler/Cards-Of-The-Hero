// Versão para celular: escala e retrato, margens do sistema, toque (sem hover), segurar para ver a dica e arrastar para rolar.
import { describe, expect, it } from "vitest";
import { fullProfile } from "../src/engine";
import { content as C } from "../src/data";
import { App } from "../src/ui/app";
import { BACK_BUTTON, END_TURN, areaUtil, canvasOffset, displayMetrics, handRects, pedeGirar, type Rect } from "../src/ui/layout";
import { readFileSync } from "node:fs";
import { Renderer } from "../src/ui/render";
import { BARRA_Y, INTENCAO_Y, CHIPS_Y } from "../src/ui/layout";

const centro = (r: { x: number; y: number; w: number; h: number }) => ({ x: Math.round(r.x + r.w / 2), y: Math.round(r.y + r.h / 2) });

function combate(char = "guerreiro") {
  const app = new App(C, { seed: 4, character: char, profile: fullProfile(C) }, () => 1);
  app.run = { ...app.run, relics: [], position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
  (app as unknown as { afterChange(p: string): void }).afterChange("map");
  app.update(100_000);
  return app;
}

describe("tela do celular", () => {
  it("no celular a escala é fracionária e ocupa o máximo; no desktop segue inteira quando a sobra é pequena", () => {
    const cel = displayMetrics(800, 360, 1, false);
    expect(cel.scale).toBeCloseTo(360 / 540, 5); // a altura manda: fracionária, sem arredondar
    expect(cel.height).toBeLessThanOrEqual(360);
    expect(Math.max(cel.width, cel.height)).toBeGreaterThan(0);
    const desk = displayMetrics(1000, 600, 1, true);
    expect(Number.isInteger(desk.scale)).toBe(true);
    expect(displayMetrics(1000, 600, 1, false).scale).toBeGreaterThan(desk.scale); // 1000x600 cabe 1,11 de 960x540
  });

  it("respeita o entalhe: o jogo cabe na área útil e fica deslocado pela margem", () => {
    const margens = { topo: 0, direita: 44, baixo: 20, esquerda: 44 };
    const a = areaUtil(844, 390, margens);
    expect(a).toEqual({ w: 756, h: 370 });
    const m = displayMetrics(a.w, a.h, 3, false);
    const o = canvasOffset(a.w, a.h, 3, false, margens);
    expect(o.left).toBeGreaterThanOrEqual(44);
    expect(o.left + m.cssWidth).toBeLessThanOrEqual(844 - 44 + 0.01);
    expect(o.top + m.cssHeight).toBeLessThanOrEqual(390 - 20 + 0.01);
  });

  it("só pede para girar em aparelho de toque em retrato", () => {
    expect(pedeGirar(true, 390, 844)).toBe(true);
    expect(pedeGirar(true, 844, 390)).toBe(false);
    expect(pedeGirar(false, 390, 844)).toBe(false);
  });
});

describe("toque no combate", () => {
  it("tocar numa carta sem alvo a amplia; tocar de novo a joga", () => {
    const app = combate();
    const g = app.game as unknown as { state: { hand: { uid: number; id: string }[]; player: { energy: number; block: number } }; view: { hand: unknown[] }; cartaTocada: number; hoverCard: number };
    g.state.hand = [{ uid: 9001, id: "defesa" }, { uid: 9002, id: "defesa" }];
    g.view.hand = g.state.hand.map((c) => ({ ...c }));
    g.state.player.energy = 3;
    const r = centro(handRects(2)[0]!);
    app.tocar(r.x, r.y, 16);
    expect(g.cartaTocada).toBe(0);
    expect(g.hoverCard).toBe(0); // ampliada
    expect(g.state.hand).toHaveLength(2); // ainda não jogou
    const r2 = centro(handRects(2, 0)[0]!);
    app.tocar(r2.x, r2.y, 16);
    expect(g.state.hand.length).toBeLessThan(2); // jogou
    expect(g.cartaTocada).toBe(-1);
  });

  it("tocar fora tira a ampliação; sem hover sobrando", () => {
    const app = combate();
    const g = app.game as unknown as { cartaTocada: number; hoverCard: number; view: { hand: unknown[] } };
    const r = centro(handRects(g.view.hand.length)[0]!);
    app.tocar(r.x, r.y, 0);
    expect(g.cartaTocada).toBe(0);
    app.tocar(240, 40, 0);
    expect(g.cartaTocada).toBe(-1);
    expect(g.hoverCard).toBe(-1);
  });

  it("carta com alvo e vários inimigos: o toque na carta entra na mira e o toque no inimigo joga; tocar fora cancela", () => {
    const app = combate();
    const g = app.game as unknown as {
      state: { hand: { uid: number; id: string }[]; player: { energy: number }; enemies: { hp: number; maxHp: number; defId: string; statuses: Record<string, number> }[] };
      view: { hand: unknown[]; enemies: unknown[] }; mirando: boolean; busy: boolean; areaDoInimigo(i: number): Rect;
    };
    while (g.state.enemies.length < 2) g.state.enemies.push({ ...g.state.enemies[0]!, statuses: {} });
    g.view.enemies = g.state.enemies.map((e) => ({ ...(g.view.enemies[0] as object), hp: e.hp }));
    g.state.hand = [{ uid: 9003, id: "golpe" }];
    g.view.hand = g.state.hand.map((c) => ({ ...c }));
    g.state.player.energy = 3;
    app.tocar(centro(handRects(1)[0]!).x, centro(handRects(1)[0]!).y, 0);
    expect(g.mirando).toBe(true);
    app.tocar(240, 20, 0);
    expect(g.mirando).toBe(false);
    app.tocar(centro(handRects(1)[0]!).x, centro(handRects(1)[0]!).y, 0);
    expect(g.mirando).toBe(true);
    const e = centro(g.areaDoInimigo(1));
    app.tocar(e.x, e.y, 0);
    expect(g.state.hand).toHaveLength(0);
  });

  it("segurar mostra a dica do inimigo e soltar a esconde", () => {
    const app = combate();
    const g = app.game as unknown as { hoverEnemy: number; state: { enemies: unknown[] }; areaDoInimigo(i: number): Rect };
    const e = centro(g.areaDoInimigo(0));
    app.segurar(e.x, e.y);
    expect(g.hoverEnemy).toBe(0);
    app.soltar();
    expect(g.hoverEnemy).toBe(-1);
  });

  it("a folga do dedo: um toque a poucas unidades do botão ainda o aciona", () => {
    const app = combate();
    const p = app.pontoDoToque(END_TURN.x + END_TURN.w / 2, END_TURN.y - 8, 16);
    expect(p.y).toBeGreaterThanOrEqual(END_TURN.y);
    const longe = app.pontoDoToque(240, 20, 16);
    expect(longe).toEqual({ x: 240, y: 20 });
  });
});

describe("dicas ao segurar, na HUD nova", () => {
  function tela() {
    const app = combate();
    const store: Record<string | symbol, unknown> = {};
    const ctx = new Proxy(store, {
      get(t, p) { if (p in t) return t[p]; if (p === "measureText") return (s: string) => ({ width: s.length * 6 }); return () => undefined; },
      set(t, p, v) { t[p] = v; return true; },
    }) as unknown as CanvasRenderingContext2D;
    const r = new Renderer(ctx, app, 1);
    app.update(16); r.frame();
    return { app, r };
  }

  it("a barra de vida e a intenção de cada inimigo têm dica (também segurando)", () => {
    const { app, r } = tela();
    const hot = (r as unknown as { hotspots: { key: string; title: string; rect: Rect }[] }).hotspots;
    const barra = hot.find((h) => h.key.startsWith("vida:e0"))!;
    const intencao = hot.find((h) => h.key.startsWith("int:"))!;
    expect(barra.rect.y).toBe(BARRA_Y);
    expect(intencao.rect.y).toBeGreaterThanOrEqual(INTENCAO_Y - 2);
    expect(hot.some((h) => h.key === "vida:p")).toBe(true);
    expect(app.mode).toBeNull();
  });

  it("o dedo perto de algo pequeno (ícone de status, intenção) vai para a dica mais próxima, até a folga", () => {
    const { r } = tela();
    const hot = (r as unknown as { hotspots: { rect: Rect }[] }).hotspots;
    const i = hot.find((h) => h.rect.y >= INTENCAO_Y - 2 && h.rect.y <= INTENCAO_Y + 2)!;
    const c = centro(i.rect);
    expect(r.pontoDaDica(c.x, c.y, 0)).toMatchObject({ achou: true, x: c.x, y: c.y });
    const perto = r.pontoDaDica(i.rect.x - 6, i.rect.y + 3, 12);
    expect(perto.achou).toBe(true);
    expect(r.pontoDaDica(240, CHIPS_Y + 200, 4).achou).toBe(false); // longe de tudo: nada
  });
});

describe("toque nos menus", () => {
  it("botão pequeno no topo (Voltar) responde a um toque meio fora; arrastar rola a lista de Feitos", () => {
    const app = new App(C, { seed: 1, character: "guerreiro", chooseCharacter: true, title: true, profile: fullProfile(C) }, () => 1);
    app.mode = "unlocks";
    app.tocar(BACK_BUTTON.x - 8, BACK_BUTTON.y + BACK_BUTTON.h / 2, 16);
    expect(app.mode).toBe("title");
    app.mode = "unlocks";
    app.listScroll = 0;
    app.arrastar(-27 * 3);
    expect(app.listScroll).toBeGreaterThan(0); // arrastar para cima rola para baixo
    app.fimDoArrasto();
  });
});

describe("app instalável", () => {
  it("manifest em paisagem, tela cheia e ícones que existem", () => {
    const m = JSON.parse(readFileSync(new URL("../public/manifest.webmanifest", import.meta.url), "utf8"));
    expect(m.orientation).toBe("landscape");
    expect(["fullscreen", "standalone"]).toContain(m.display);
    for (const i of m.icons) expect(readFileSync(new URL(`../public/${i.src}`, import.meta.url)).readUInt32BE(16)).toBe(parseInt(i.sizes));
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    expect(html).toContain('rel="manifest"');
    expect(html).toContain("user-scalable=no");
    expect(html).toContain("viewport-fit=cover");
  });
});
