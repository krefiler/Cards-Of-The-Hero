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

describe("inimigo que morre pela Sublimação", () => {
  it("evapora (sublimados) e não toca o \"morrer\" (inimigoMorrendo)", () => {
    const app = new App(C, { seed: 4, character: "alquimista", profile: fullProfile(C), storage: new MemoryStore() }, () => 1);
    app.run = { ...app.run, relics: [], position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
    (app as any).afterChange("map");
    const g = new Game(C, { seed: 4, character: "alquimista", encounter: "slime-verde", act: 1 }, () => 1);
    g.update(100_000);
    app.game = g;
    g.state.enemies[0]!.hp = 3; g.state.enemies[0]!.statuses["poison"] = 5;
    g.view.enemies[0]!.hp = 3;
    const r = new Renderer(ctx, app, 1);
    for (let i = 0; i < 5; i++) { app.update(16); r.frame(); }
    g.endTurn();
    for (let i = 0; i < 400 && !g.view.enemies[0]!.dead; i++) { app.update(16); r.frame(); }
    for (let i = 0; i < 10; i++) { app.update(16); r.frame(); }
    expect(g.view.enemies[0]!.dead).toBe(true);
    expect((r as any).sublimados.size).toBe(1);
    expect((r as any).inimigoMorrendo.size).toBe(0);
  });
});
