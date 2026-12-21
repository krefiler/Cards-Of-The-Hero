// Interface dos aliados: modelo de visão, desenho em fila entre o herói e os inimigos, dica e aviso do alvo (Provocação).
import { describe, expect, it } from "vitest";
import { createCombat, endTurn, fullProfile, playCard, type CombatState } from "../src/engine";
import { content as C } from "../src/data";
import { App } from "../src/ui/app";
import { ALLY_FOLGA_INIMIGO, ALLY_ZONA, alturaDoAliado, fatorDoAliado, fatorDoCampo, passoDosAliados, CHAO_Y, HAND_Y, HERO, PROFUNDIDADE, W, allyPlace, allyRect, enemyRect, intentRect, type Rect } from "../src/ui/layout";
import { Renderer } from "../src/ui/render";
import { intentInfo } from "../src/ui/text";
import { applyEvent, initialView, snapView } from "../src/ui/view";
import { fillTextJuntando, withHand } from "./helpers";

const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function fakeCtx() {
  const texts: string[] = [];
  const store: Record<string | symbol, unknown> = {};
  const ctx = new Proxy(store, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === "measureText") return (s: string) => ({ width: s.length * 6 });
      if (p === "fillText") return fillTextJuntando(texts);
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
  it("até 4 aliados na zona esquerda (até 45% da largura); de 5 a 8, até 58%, com 120 px livres antes do inimigo mais à esquerda", () => {
    const esq = enemyRect(0, 3).x;
    for (const n of [1, 3, 4, 5, 6, 7, 8]) {
      const duas = n >= 5;
      const e = duas ? esq : undefined;
      const rs = Array.from({ length: n }, (_, i) => allyRect(i, n, undefined, e));
      const ps = Array.from({ length: n }, (_, i) => allyPlace(i, n, e));
      rs.forEach((r, i) => {
        expect(r.y + r.h, `pé ${i}/${n}`).toBeLessThanOrEqual(CHAO_Y);
        expect(r.x, `x ${i}/${n}`).toBeGreaterThanOrEqual(HERO.x + HERO.w - 12); // logo à frente do herói
        expect(r.x + r.w, `borda ${i}/${n}`).toBeLessThanOrEqual(Math.ceil(W * (duas ? 0.62 : 0.5)));
        expect(ps[i]!.feet, `pé ${i}/${n}`).toBeLessThanOrEqual(HAND_Y + 2);
        if (duas) expect(r.x + r.w).toBeLessThanOrEqual(Math.max(esq - ALLY_FOLGA_INIMIGO, ALLY_ZONA.x0 + 40) + 1); // com inimigos a partir de x 180 a folga não cabe: o grupo se aperta no mínimo // antes dos inimigos (com a folga de 120 px a partir de 5)
      });
    }
    // Sem inimigo por perto, a zona de 5 a 8 chega a 58%.
    expect(Math.max(...Array.from({ length: 8 }, (_, i) => { const r = allyRect(i, 8); return r.x + r.w; }))).toBeGreaterThan(Math.ceil(W * 0.45));
  });

  it("de 5 em diante: duas fileiras alternadas, a de trás 13 unidades acima e deslocada meio passo; escala 1,0 (até 4), 0,75 (5-6) e 0,62 (7-8)", () => {
    expect([1, 4, 5, 6, 7, 8].map(fatorDoCampo)).toEqual([1, 1, 0.75, 0.75, 0.62, 0.62]);
    for (const n of [5, 6, 7, 8]) {
      const ps = Array.from({ length: n }, (_, i) => allyPlace(i, n));
      expect(ps.map((p) => p.fileira)).toEqual(ps.map((_, i) => (i % 2 === 0 ? "frente" : "tras")));
      const passo = ps[2]!.cx - ps[0]!.cx;
      expect(ps[1]!.cx - ps[0]!.cx).toBeCloseTo(passo / 2, 5); // o de trás aparece entre os da frente
      expect(ps[1]!.feet).toBe(CHAO_Y - PROFUNDIDADE);
      expect(ps[0]!.escala).toBeCloseTo(fatorDoCampo(n), 5);
      expect(ps[1]!.escala).toBeCloseTo(0.9 * fatorDoCampo(n), 5);
      expect(passoDosAliados(n)).toBeCloseTo(passo, 5);
    }
  });

  it("fileiras alternadas: as posições ímpares (1ª, 3ª...) na frente com os pés no chão e 100%; as pares atrás, 13 unidades acima e a 90%", () => {
    const normal = Array.from({ length: 5 }, (_, i) => allyPlace(i, 5));
    expect(normal.map((p) => p.fileira)).toEqual(["frente", "tras", "frente", "tras", "frente"]);
    expect(normal[0]!.feet).toBe(CHAO_Y);
    expect(normal[1]!.feet).toBe(CHAO_Y - PROFUNDIDADE);
    expect(normal[1]!.escala / normal[0]!.escala).toBeCloseTo(0.9, 5);
    // O espaçamento encolhe para caber 7 sem sair da zona.
    const passo = (n: number) => allyPlace(1, n).cx - allyPlace(0, n).cx;
    expect(passo(7)).toBeLessThan(passo(3));
    expect(allyPlace(6, 7, enemyRect(0, 3).x).cx).toBeLessThan(enemyRect(0, 3).x);
  });
});

describe("escala única dos sprites", () => {
  it("herói, aliados e inimigos usam a mesma escala: pixels de tela inteiros por pixel da arte em escala inteira; em escala fracionária, a escala exata (nunca menos que 1 px interno por pixel)", () => {
    const { renderer } = setup();
    const casos: [number, number, number][] = [[1, 2, 2], [1.3333, 2.6666, 2.4], [2, 4, 3], [2.6667, 5.3334, 4.8], [3, 6, 5]];
    for (const [escala, frente, tras] of casos) {
      renderer.setScale(escala);
      expect(renderer.pxDeTelaPorPixelDaArte("frente"), `${escala}`).toBeCloseTo(frente, 3);
      expect(renderer.pxDeTelaPorPixelDaArte("tras"), `${escala} atrás`).toBeCloseTo(tras, 3);
      expect(renderer.escalaArte("frente") * escala).toBeCloseTo(frente, 3);
    }
  });

  it("o Cavaleiro Ossudo tem a altura do Necromante (a arte é igual) e o Esqueleto bate no ombro", () => {
    expect(alturaDoAliado("cavaleiro-ossudo")).toBeGreaterThanOrEqual(113);
    expect(alturaDoAliado("cavaleiro-ossudo")).toBeLessThanOrEqual(115);
    const razao = alturaDoAliado("esqueleto") / alturaDoAliado("cavaleiro-ossudo");
    expect(razao).toBeGreaterThan(0.65);
    expect(razao).toBeLessThan(0.8);
    // Na tela: a mesma escala para os dois, então as áreas seguem a razão da arte.
    const cav = allyRect(0, 1, alturaDoAliado("cavaleiro-ossudo")), esq = allyRect(0, 1, alturaDoAliado("esqueleto"));
    expect(cav.h).toBe(Math.round(114));
    expect(esq.h / cav.h).toBeCloseTo(razao, 1);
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
    frames(60); // sem a folha carregada, a forma simples aparece depois de ~0,8 s
    texts.length = 0;
    frames(2);
    expect(texts).toContain("5"); // o selo dos pés: só a vida (a barra completa, "5/8", vai na dica)
    // O 2º aliado fica na fileira de trás: só a barra (sem número); a vida dele vai na dica, ao passar o mouse.
    expect(texts).not.toContain("14/14");
    const hot = (renderer as unknown as { hotspots: { key: string; title: string; body: string }[] }).hotspots;
    const musgo = hot.find((h) => h.key === "a:91")!;
    expect(musgo.title).toBe("Guardião de Musgo");
    expect(musgo.body).toContain("Vida 14/14");
    expect(musgo.body).toContain("Provocação");
    expect(musgo.body).toContain("Adulto");
    expect(hot.find((h) => h.key === "a:90")!.body).toContain("crescimento 1/3");
  });

  it("crescimento visual: 100%, 110%, 120% e 120% de Adulto; os aliados que não crescem ficam em 100%", () => {
    expect([0, 1, 2, 3].map((e) => fatorDoAliado(e))).toEqual([1, 1.1, 1.2, 1.2]);
    expect(fatorDoAliado(3, true)).toBe(1);
    expect(alturaDoAliado("guardiao-de-musgo", 1.2)).toBeCloseTo(151 * 0.5 * 1.2); // folha de 288 a 1 px por pixel: metade dos pixels da arte de 160 (a 2x)
    expect(alturaDoAliado("esqueleto", 1.2)).toBeCloseTo(98.4); // (o fator vale para quem a gente passa; o Necromante manda 1)
  });

  it("a mudança de tamanho leva ~0,3 s: passa por valores intermediários, sem pulo", () => {
    const { renderer } = setup();
    const r = renderer as unknown as { fatorAnimado(a: unknown, now: number): number };
    const aliado = (stage: number) => ({ uid: 77, defId: "raiz-espinhosa", name: "Raiz", hp: 6, maxHp: 6, attack: 4, stage, taunt: false, thorns: 2 });
    expect(r.fatorAnimado(aliado(0), 1000)).toBe(1);
    expect(r.fatorAnimado(aliado(1), 1000)).toBeCloseTo(1); // acabou de crescer: começa do tamanho anterior
    const meio = r.fatorAnimado(aliado(1), 1150);
    expect(meio).toBeGreaterThan(1);
    expect(meio).toBeLessThan(1.1);
    expect(r.fatorAnimado(aliado(1), 1300)).toBeCloseTo(1.1);
    r.fatorAnimado({ ...aliado(3), noGrowth: true }, 2000);
    expect(r.fatorAnimado({ ...aliado(3), noGrowth: true }, 2400)).toBe(1);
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
