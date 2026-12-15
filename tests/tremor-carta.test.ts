import { describe, expect, it } from "vitest";
import { fullProfile } from "../src/engine";
import { content as C } from "../src/data";
import { App } from "../src/ui/app";
import { Game } from "../src/ui/game";
import { Renderer } from "../src/ui/render";
import { MemoryStore } from "../src/ui/storage";

const ctx = new Proxy({} as Record<string | symbol, unknown>, {
  get(t, p) { if (p in t) return t[p]; if (p === "measureText") return (s: string) => ({ width: s.length * 6 }); return () => undefined; },
  set(t, p, v) { t[p] = v; return true; },
}) as unknown as CanvasRenderingContext2D;

const deck = [...Array(6).fill("queimadura"), ...Array(6).fill("golpe")];

function combate() {
  const app = new App(C, { seed: 4, character: "assassino", profile: fullProfile(C), storage: new MemoryStore() }, () => 1);
  app.run = { ...app.run, relics: [], position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
  (app as any).afterChange("map");
  app.game = novoCombate();
  return app;
}
function novoCombate() {
  const g = new Game(C, { seed: 4, character: "assassino", encounter: "slime-verde", act: 1, deck }, () => 1);
  return g;
}
function quadros(app: App, r: Renderer, n: number) {
  for (let i = 0; i < n; i++) { app.update(16); r.frame(); }
}
/** Deslocamento lateral aplicado pelo tremor: x desenhado menos a posição guardada da carta, por uid. */
function tremores(r: any, app: App): Map<number, number> {
  const out = new Map<number, number>();
  const orig = r.cartaNaMao.bind(r);
  r.cartaNaMao = (def: unknown, x: number, y: number, o: any) => {
    const card = app.game.view.hand[o.index];
    if (card) out.set(card.uid, x - Math.round(r.cardPos.get(card.uid).x));
    return orig(def, x, y, o);
  };
  r.frame();
  r.cartaNaMao = orig;
  return out;
}

describe("tremor da carta de fim de turno", () => {
  it("a Queimadura ainda treme no fim do turno em que fica na mão", () => {
    const app = combate();
    const r: any = new Renderer(ctx, app, 1);
    quadros(app, r, 60);
    app.game.endTurn();
    let tremeu = false;
    for (let i = 0; i < 300 && !tremeu; i++) {
      app.update(16); r.frame();
      if (r.cartasPiscando.size > 0) {
        const t = tremores(r, app);
        tremeu = [...r.cartasPiscando.keys()].some((uid: number) => (t.get(uid) ?? 0) !== 0);
      }
    }
    expect(tremeu).toBe(true);
  });

  it("a marca de tremor de um combate não passa para o combate seguinte", () => {
    const app = combate();
    const r: any = new Renderer(ctx, app, 1);
    quadros(app, r, 60);
    for (let turno = 0; turno < 2; turno++) {
      app.game.endTurn();
      quadros(app, r, 500);
    }
    // A marca que a última Queimadura deixava guardada (uid que volta a existir no combate seguinte).
    const antiga = app.game.time;
    for (const c of app.game.view.hand) r.cartasPiscando.set(c.uid, antiga);

    app.game = novoCombate();
    quadros(app, r, 5);
    expect(r.cartasPiscando.size).toBe(0);
    for (let i = 0; i < 120; i++) {
      app.update(16);
      const t = tremores(r, app);
      for (const card of app.game.view.hand) expect(t.get(card.uid) ?? 0, `uid ${card.uid}`).toBe(0);
    }
  });

  it("marca com início no futuro é descartada, e marca de carta fora da mão também", () => {
    const app = combate();
    const r: any = new Renderer(ctx, app, 1);
    quadros(app, r, 60);
    const uid = app.game.view.hand[0]!.uid;
    r.cartasPiscando.set(uid, app.game.time + 50_000);
    r.cartasPiscando.set(9999, app.game.time);
    const t = tremores(r, app);
    expect(t.get(uid) ?? 0).toBe(0);
    expect(r.cartasPiscando.has(uid)).toBe(false);
    expect(r.cartasPiscando.has(9999)).toBe(false);
  });
});
