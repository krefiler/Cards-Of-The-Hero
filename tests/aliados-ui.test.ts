// Interface dos aliados: modelo de visão, desenho em fila entre o herói e os inimigos, dica e aviso do alvo (Provocação).
import { describe, expect, it } from "vitest";
import { createCombat, endTurn, fullProfile, playCard, type CombatState } from "../src/engine";
import { content as C } from "../src/data";
import { App } from "../src/ui/app";
import { ALLY_H, ALLY_W, HAND_Y, HERO, W, allyPlace, allyRect, enemyRect, intentRect, type Rect } from "../src/ui/layout";
import { Renderer } from "../src/ui/render";
import { intentInfo } from "../src/ui/text";
import { applyEvent, initialView, snapView } from "../src/ui/view";
import { withHand } from "./helpers";

const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function fakeCtx() {
  const texts: string[] = [];
  const store: Record<string | symbol, unknown> = {};
  const ctx = new Proxy(store, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === "measureText") return (s: string) => ({ width: s.length * 6 });
      if (p === "fillText") return (s: string) => { texts.push(s); };
      return () => undefined;
    },
    set(t, p, v) { t[p] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, texts };
}

function setup() {
  const app = new App(C, { seed: 4, character: "guardiao", profile: fullProfile(C) }, () => 1);
  app.run = { ...app.run, position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
  (app as unknown as { afterChange(p: string): void }).afterChange("map");
  app.update(100_000);
  const g = app.game as unknown as {
    state: CombatState;
    view: ReturnType<typeof initialView>;
    dispatch(a: unknown): void;
  };
  const { ctx, texts } = fakeCtx();
  const renderer = new Renderer(ctx, app, 1);
  const frames = (n: number, ms = 16) => { for (let i = 0; i < n; i++) { app.update(ms); renderer.frame(); } };
  return { app, g, renderer, texts, frames };
}

describe("layout dos aliados", () => {
  it("5 aliados (7 com o Senhor dos Mortos) à frente do herói, em duas fileiras, sem se cobrir e fora da área dos inimigos e da mão", () => {
    for (const n of [1, 3, 5, 7]) {
      const rs = Array.from({ length: n }, (_, i) => allyRect(i, n));
      const ps = Array.from({ length: n }, (_, i) => allyPlace(i, n));
      rs.forEach((r, i) => {
        expect(r.w).toBe(ALLY_W);
        expect(r.h).toBe(ALLY_H);
        expect(r.x, `x ${i}/${n}`).toBeGreaterThanOrEqual(HERO.x + HERO.w);
        expect(r.x + r.w).toBeLessThanOrEqual(W);
        expect(ps[i]!.feet, `pé ${i}/${n}`).toBeLessThanOrEqual(HAND_Y);
        expect(r.y).toBeGreaterThanOrEqual(enemyRect(0).y + enemyRect(0).h + 4); // abaixo dos inimigos (o corpo deles termina antes da barra de vida)
      });
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) expect(overlap(rs[i]!, rs[j]!), `${i}/${j} de ${n}`).toBe(false);
    }
  });

  it("fileiras alternadas: a de trás é mais alta na tela e 90% da escala da frente; o campo apertado encolhe", () => {
    const normal = Array.from({ length: 5 }, (_, i) => allyPlace(i, 5));
    expect(normal.map((p) => p.fileira)).toEqual(["tras", "frente", "tras", "frente", "tras"]);
    expect(normal[0]!.feet).toBeLessThan(normal[1]!.feet);
    expect(normal[0]!.escala / normal[1]!.escala).toBeCloseTo(0.9, 1);
    const apertado = Array.from({ length: 7 }, (_, i) => allyPlace(i, 7));
    expect(apertado[1]!.escala).toBeLessThan(normal[1]!.escala);
    expect(apertado[6]!.cx).toBeLessThan(enemyRect(2).x + 140);
  });
});

describe("modelo de visão", () => {
  it("os eventos de invocar, crescer, ser atingido e morrer deixam a tela igual ao estado do motor", () => {
    const abertura = createCombat(C, { seed: 1, character: "guardiao", encounter: "goblin", relics: ["semente-ancestral"] });
    const view = initialView(abertura.state, abertura.events);
    for (const ev of abertura.events) applyEvent(view, ev, C);
    expect(view.allies).toHaveLength(1);
    // Um Guardião de Musgo de 3 de vida na frente: o golpe do goblin o mata.
    let s = withHand(abertura.state, ["guardiao-de-musgo"], 3);
    const jogada = playCard(C, s, 0);
    for (const ev of jogada.events) applyEvent(view, ev, C);
    s = jogada.state;
    expect(view.allies.map((a) => a.defId)).toEqual(["cogumelo-aliado", "guardiao-de-musgo"]);
    s.allies[1]!.hp = 3;
    s.enemies[0]!.nextAction = "golpe";
    const fim = endTurn(C, s);
    for (const ev of fim.events) applyEvent(view, ev, C);
    snapView(view, fim.state);
    expect(view.allies.map((a) => [a.uid, a.hp, a.attack, a.stage])).toEqual(fim.state.allies.map((a) => [a.uid, a.hp, a.attack, a.stage]));
    expect(fim.events.some((e) => e.type === "allyDeath")).toBe(true);
  });

  it("morte de aliado e ataque viram efeitos da tela (recuo, fade)", () => {
    const abertura = createCombat(C, { seed: 1, character: "guardiao", encounter: "goblin", relics: ["semente-ancestral"] });
    const view = initialView(abertura.state, abertura.events);
    for (const ev of abertura.events) applyEvent(view, ev, C);
    const fx = abertura.events.length > 0 ? endTurn(C, abertura.state).events.map((ev) => applyEvent(view, ev, C)).flatMap((st) => st.fx) : [];
    expect(fx.some((f) => f.type === "allyLunge")).toBe(true);
  });
});

describe("desenho", () => {
  it("desenha cada aliado com vida e ataque, e dá uma dica ao passar o mouse", () => {
    const { g, renderer, texts, frames } = setup();
    g.state.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
    g.state.allies = [
      { uid: 90, defId: "cogumelo-aliado", name: "Cogumelo Aliado", hp: 5, maxHp: 8, attack: 3, stage: 1, taunt: false, thorns: 0, statuses: {} },
      { uid: 91, defId: "guardiao-de-musgo", name: "Guardião de Musgo", hp: 14, maxHp: 14, attack: 1, stage: 3, taunt: true, thorns: 0, statuses: {} },
    ];
    snapView(g.view as never, g.state);
    texts.length = 0;
    frames(2);
    expect(texts).toContain("5/8");
    expect(texts).toContain("14/14");
    const hot = (renderer as unknown as { hotspots: { key: string; title: string; body: string }[] }).hotspots;
    const musgo = hot.find((h) => h.key === "a:91")!;
    expect(musgo.title).toBe("Guardião de Musgo");
    expect(musgo.body).toContain("Provocação");
    expect(musgo.body).toContain("Adulto");
    expect(hot.find((h) => h.key === "a:90")!.body).toContain("crescimento 1/3");
  });

  it("o aviso do alvo considera a Provocação: a intenção diz em quem o golpe cai", () => {
    const s = createCombat(C, { seed: 3, character: "guardiao", encounter: "goblin", relics: [] }).state;
    s.enemies[0]!.nextAction = "golpe";
    expect(intentInfo(C, s, 0).alvo).toBe("heroi");
    s.allies = [{ uid: 91, defId: "guardiao-de-musgo", name: "Guardião de Musgo", hp: 14, maxHp: 14, attack: 1, stage: 0, taunt: true, thorns: 0, statuses: {} }];
    const info = intentInfo(C, s, 0);
    expect([info.alvo, info.allyUid]).toEqual(["aliado", 91]);
    expect(info.description).toContain("Guardião de Musgo");
  });

  it("sem aliados nada muda no desenho do combate dos outros heróis", () => {
    const app = new App(C, { seed: 4, character: "guerreiro", profile: fullProfile(C) }, () => 1);
    app.update(100_000);
    const { ctx } = fakeCtx();
    const renderer = new Renderer(ctx, app, 1);
    for (let i = 0; i < 3; i++) { app.update(16); renderer.frame(); }
    const hot = (renderer as unknown as { hotspots: { key: string }[] }).hotspots;
    expect(hot.some((h) => h.key.startsWith("a:") || h.key === "alvo-heroi")).toBe(false);
  });
});
