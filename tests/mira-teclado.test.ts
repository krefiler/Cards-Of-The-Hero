// Alvo pelo teclado: modo de mirar (números, setas, Tab, Enter, Esc), atalho com um inimigo só e convivência com o mouse.
import { describe, expect, it } from "vitest";
import { fullProfile, type CombatState } from "../src/engine";
import { content as C } from "../src/data";
import { App } from "../src/ui/app";

type G = {
  state: CombatState; view: { hand: unknown[]; enemies: unknown[] }; mira: number; mirando: boolean; selected: number | null;
  keyDown(k: string): void; pointerMove(x: number, y: number): void; pointerDown(x: number, y: number, b?: number): void;
  numeroDoAlvo(i: number): number; infoLines(): string[]; busy: boolean;
};

function setup(vivos = 3) {
  const app = new App(C, { seed: 4, character: "guerreiro", profile: fullProfile(C) }, () => 1);
  app.run = { ...app.run, relics: [], position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
  (app as unknown as { afterChange(p: string): void }).afterChange("map");
  app.update(100_000);
  const g = app.game as unknown as G;
  const base = g.state.enemies[0]!;
  g.state.enemies = Array.from({ length: 3 }, (_, i) => ({ ...structuredClone(base), uid: 700 + i, hp: i < vivos ? 999 : 0, maxHp: 999}));
  const vbase = g.view.enemies[0]!;
  g.view.enemies = g.state.enemies.map((e) => ({ ...structuredClone(vbase), hp: e.hp, maxHp: e.maxHp, dead: e.hp <= 0 }));
  const mao = (ids: string[], energia = 10) => {
    g.state.hand = ids.map((id, i) => ({ uid: 9000 + i, id }));
    g.view.hand = g.state.hand.map((c) => ({ ...c }));
    g.state.player.energy = energia;
  };
  const passa = (ms: number) => { for (let t = 0; t < ms; t += 50) app.update(50); };
  const vida = () => g.state.enemies.map((e) => e.hp);
  return { app, g, mao, passa, vida };
}

describe("mira pelo teclado", () => {
  it("carta com alvo entra no modo de mirar; o número do inimigo joga na hora nele", () => {
    const { g, mao, vida } = setup();
    mao(["golpe", "defesa"]);
    g.keyDown("1");
    expect(g.mirando).toBe(true);
    expect(g.selected).toBe(0);
    g.keyDown("3");
    expect(g.mirando).toBe(false);
    expect(vida()[2]).toBeLessThan(999);
    expect(vida()[0]).toBe(999);
    expect(vida()[1]).toBe(999);
  });

  it("os números contam só os vivos, da esquerda para a direita", () => {
    const { g, mao, vida } = setup();
    g.state.enemies[0]!.hp = 0;
    mao(["golpe"]);
    g.keyDown("1");
    expect([0, 1, 2].map((i) => g.numeroDoAlvo(i))).toEqual([0, 1, 2]);
    g.keyDown("2");
    expect(vida()[2]).toBeLessThan(999);
    expect(vida()[1]).toBe(999);
  });

  it("o primeiro destacado é o primeiro vivo; depois, o último inimigo mirado no combate", () => {
    const { g, mao, passa } = setup();
    mao(["golpe", "golpe"]);
    g.keyDown("1");
    expect(g.mira).toBe(0);
    g.keyDown("2"); // joga no inimigo 2 (índice 1)
    passa(3000);
    g.keyDown("1");
    expect(g.mira).toBe(1);
  });

  it("se o último alvo morreu, destaca o primeiro vivo", () => {
    const { g, mao, passa } = setup();
    mao(["golpe", "golpe"]);
    g.keyDown("1");
    g.keyDown("2");
    passa(3000);
    g.state.enemies[1]!.hp = 0;
    g.keyDown("1");
    expect(g.mira).toBe(0);
  });

  it("setas e Tab movem o destaque, com volta ao fim; Enter joga no destacado (e não encerra o turno)", () => {
    const { g, mao, vida } = setup();
    mao(["golpe"]);
    g.keyDown("1");
    g.keyDown("ArrowRight");
    expect(g.mira).toBe(1);
    g.keyDown("Tab");
    expect(g.mira).toBe(2);
    g.keyDown("ArrowRight");
    expect(g.mira).toBe(0);
    g.keyDown("ArrowLeft");
    expect(g.mira).toBe(2);
    g.keyDown("ArrowLeft");
    g.keyDown("Enter");
    expect(g.state.turn).toBe(1);
    expect(vida()[1]).toBeLessThan(999);
    expect(g.mirando).toBe(false);
  });

  it("apertar de novo o número da própria carta joga no destacado", () => {
    const { g, mao, vida, passa } = setup();
    mao(["defesa", "golpe"]);
    g.keyDown("2");
    g.keyDown("ArrowRight");
    g.keyDown("2"); // mesmo número da carta, mesmo sendo também o inimigo 2: vale o destacado (índice 1)
    expect(vida()[1]).toBeLessThan(999);
    passa(3000);
    mao(["golpe"]);
    g.keyDown("1"); // começa no último alvo (índice 1)
    g.keyDown("ArrowRight");
    g.keyDown("1");
    expect(vida()[2]).toBeLessThan(999);
  });

  it("Esc cancela e a carta volta à mão", () => {
    const { g, mao } = setup();
    mao(["golpe"]);
    g.keyDown("1");
    g.keyDown("Escape");
    expect(g.mirando).toBe(false);
    expect(g.state.hand).toHaveLength(1);
    expect(g.state.player.energy).toBe(10);
  });

  it("número sem inimigo correspondente não faz nada e continua mirando", () => {
    const { g, mao } = setup();
    mao(["golpe", "defesa", "golpe"]);
    g.keyDown("1");
    g.keyDown("9");
    g.keyDown("4");
    expect(g.mirando).toBe(true);
    expect(g.state.hand).toHaveLength(3);
  });

  it("com um só inimigo vivo, a carta com alvo é jogada nele direto", () => {
    const { g, mao, vida } = setup(1);
    mao(["golpe"]);
    g.keyDown("1");
    expect(g.mirando).toBe(false);
    expect(vida()[0]).toBeLessThan(999);
  });

  it("cartas sem alvo (bloqueio) continuam sendo jogadas direto pelo número", () => {
    const { g, mao } = setup();
    mao(["defesa"]);
    g.keyDown("1");
    expect(g.mirando).toBe(false);
    expect(g.state.player.block).toBeGreaterThan(0);
  });

  it("Enter fora da mira ainda encerra o turno", () => {
    const { g, mao } = setup();
    mao(["golpe"]);
    g.keyDown("Enter");
    expect(g.state.turn).toBe(2);
  });

  it("a ajuda na tela explica as teclas durante a mira", () => {
    const { g, mao } = setup();
    mao(["golpe"]);
    g.keyDown("1");
    expect(g.infoLines().join(" ")).toMatch(/1-3/);
    expect(g.infoLines().join(" ")).toMatch(/Esc/);
  });
});

describe("mira: teclado e mouse juntos", () => {
  const centro = (g: unknown, i: number) => { const r = (g as { areaDoInimigo(i: number): { x: number; y: number; w: number; h: number } }).areaDoInimigo(i); return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; };

  it("passar o mouse num inimigo move o destaque; as setas continuam a partir dele", () => {
    const { g, mao } = setup();
    mao(["golpe"]);
    g.keyDown("1");
    const c = centro(g, 2);
    g.pointerMove(c.x, c.y);
    expect(g.mira).toBe(2);
    g.keyDown("ArrowLeft");
    expect(g.mira).toBe(1);
  });

  it("clicar num inimigo joga a carta escolhida pelo teclado nele", () => {
    const { g, mao, vida } = setup();
    mao(["golpe"]);
    g.keyDown("1");
    const c = centro(g, 1);
    g.pointerDown(c.x, c.y);
    expect(vida()[1]).toBeLessThan(999);
    expect(g.mirando).toBe(false);
  });

  it("clique fora ou botão direito cancela a mira feita pelo teclado", () => {
    const { g, mao } = setup();
    mao(["golpe"]);
    g.keyDown("1");
    g.pointerDown(5, 5);
    expect(g.mirando).toBe(false);
    g.keyDown("1");
    g.pointerDown(5, 5, 2);
    expect(g.mirando).toBe(false);
    expect(g.state.hand).toHaveLength(1);
  });

  it("escolher a carta com o mouse e depois mirar pelo teclado funciona", () => {
    const { g, mao, vida } = setup();
    mao(["golpe"]);
    (g as unknown as { selectCard(i: number): void }).selectCard(0);
    g.keyDown("ArrowRight");
    g.keyDown("Enter");
    expect(vida()[1]).toBeLessThan(999);
  });
});
