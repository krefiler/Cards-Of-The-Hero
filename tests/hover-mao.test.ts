import { describe, expect, it } from "vitest";
import { fullProfile } from "../src/engine";
import { content as C } from "../src/data";
import { App } from "../src/ui/app";
import { Game } from "../src/ui/game";
import { handRects, handIndexAt } from "../src/ui/layout";
import { Renderer } from "../src/ui/render";
import { MemoryStore } from "../src/ui/storage";

function combate() {
  const app = new App(C, { seed: 4, character: "assassino", profile: fullProfile(C), storage: new MemoryStore() }, () => 1);
  app.run = { ...app.run, relics: [], position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
  (app as any).afterChange("map");
  const g = new Game(C, { seed: 4, character: "assassino", encounter: "slime-verde", act: 1 }, () => 1);
  g.update(100_000);
  app.game = g;
  return app;
}
const ctx = new Proxy({} as Record<string | symbol, unknown>, {
  get(t, p) { if (p in t) return t[p]; if (p === "measureText") return (s: string) => ({ width: s.length * 6 }); return () => undefined; },
  set(t, p, v) { t[p] = v; return true; },
}) as unknown as CanvasRenderingContext2D;

describe("hover da mão", () => {
  it("cursor parado na borda superior da carta de repouso: o hover não muda em 60 quadros", () => {
    for (const n of [3, 5, 8]) for (const dx of [0, 1, 5, 20, 36]) for (const dy of [0, 0.5, 1]) {
      const r = handRects(n)[n >> 1]!;
      const x = r.x + dx, y = r.y + dy;
      let h = handIndexAt(n, x, y, -1);
      const visto = new Set<number>([h]);
      for (let i = 0; i < 60; i++) { h = handIndexAt(n, x, y, h); visto.add(h); }
      expect(visto.size, `${n} cartas, +${dx},+${dy}`).toBe(1);
    }
  });

  it("subir da carta de repouso até a ampliada não solta o hover; passar à vizinha troca uma vez", () => {
    const n = 5;
    const base = handRects(n), prev = handRects(n, 2)[2]!;
    let h = handIndexAt(n, base[2]!.x + 10, base[2]!.y + 2, -1);
    expect(h).toBe(2);
    for (let y = base[2]!.y; y >= prev.y; y -= 1) { h = handIndexAt(n, base[2]!.x + 10, y, h); expect(h).toBe(2); }
    const trocas: number[] = [];
    let anterior = h;
    for (let x = base[2]!.x + 10; x <= base[3]!.x + 30; x += 0.5) { h = handIndexAt(n, x, base[2]!.y + 20, h); if (h !== anterior) { trocas.push(h); anterior = h; } }
    expect(trocas).toEqual([3]);
  });

  it("no jogo: o mouse parado (mesmo reenviado a cada quadro) não faz a carta alternar", () => {
    const app = combate();
    const r = new Renderer(ctx, app, 1);
    for (let i = 0; i < 20; i++) { app.update(16); r.frame(); }
    const n = app.game.view.hand.length;
    const rect = handRects(n)[0]!;
    const hist: number[] = [], zoom: number[] = [];
    for (let i = 0; i < 60; i++) {
      app.pointerMove(rect.x + 3, rect.y + 0.5);
      app.update(16); r.frame();
      hist.push(app.game.hoverCard);
      zoom.push([...((r as any).zoomT as Map<number, number>).values()][0] ?? 0);
    }
    expect(new Set(hist).size).toBe(1);
    for (let i = 1; i < zoom.length; i++) expect(zoom[i]!).toBeGreaterThanOrEqual(zoom[i - 1]!);
  });
});

describe("hover da mão no toque (dedo parado)", () => {
  it("segurar repetidamente sobre a carta ampliada não derruba o hover", () => {
    const app = combate();
    const r = new Renderer(ctx, app, 1);
    for (let i = 0; i < 20; i++) { app.update(16); r.frame(); }
    const n = app.game.view.hand.length;
    const base = handRects(n)[1]!, prev = handRects(n, 1)[1]!;
    app.segurar(base.x + 3, base.y + 3);
    expect(app.game.hoverCard).toBe(1);
    const hist = new Set<number>();
    for (let i = 0; i < 60; i++) { app.segurar(base.x + 3, prev.y + 2 > base.y ? base.y + 1 : prev.y + 2); hist.add(app.game.hoverCard); }
    expect([...hist]).toEqual([1]);
  });
});
