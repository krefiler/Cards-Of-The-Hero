import { describe, expect, it } from "vitest";
import { legacy as content } from "./fixtures/legacy";
import { Game } from "../src/ui/game";
import { END_TURN, enemyRect, handRects, HAND_Y } from "../src/ui/layout";

const make = (encounter = "duo-inicial", seed = 5, deck?: string[]) => {
  const g = new Game(content, { seed, character: "guerreiro", encounter, deck }, () => 99);
  g.update(100_000); // deixa a animação de abertura terminar
  return g;
};
const cardPoint = (g: Game, i: number) => {
  const r = handRects(g.view.hand.length)[i]!;
  return { x: r.x + 4, y: HAND_Y + 20 };
};
const idxOf = (g: Game, pred: (id: string) => boolean) => g.state.hand.findIndex((c) => pred(c.id));

describe("tela: abertura", () => {
  it("anima a compra: a mão começa vazia e termina igual ao motor", () => {
    const g = new Game(content, { seed: 5, character: "guerreiro", encounter: "duo-inicial" });
    expect(g.view.hand).toHaveLength(0);
    expect(g.busy).toBe(true);
    g.update(450); // banner do turno (350ms) + as primeiras compras
    expect(g.view.hand.length).toBeGreaterThan(0);
    expect(g.view.hand.length).toBeLessThan(5);
    g.update(100_000);
    expect(g.busy).toBe(false);
    expect(g.view.hand.map((c) => c.uid)).toEqual(g.state.hand.map((c) => c.uid));
  });

  it("não aceita cliques enquanto anima", () => {
    const g = new Game(content, { seed: 5, character: "guerreiro", encounter: "duo-inicial" });
    g.pointerDown(END_TURN.x + 2, END_TURN.y + 2);
    expect(g.state.turn).toBe(1);
  });
});

describe("tela: jogar cartas", () => {
  it("carta de defesa joga ao clicar, sem alvo", () => {
    const g = make();
    const i = idxOf(g, (id) => id === "defesa");
    expect(i).toBeGreaterThanOrEqual(0);
    const p = cardPoint(g, i);
    g.pointerMove(p.x, p.y);
    g.pointerDown(p.x, p.y);
    expect(g.state.player.block).toBe(5);
    expect(g.state.player.energy).toBe(2);
  });

  it("ataque com dois inimigos pede alvo: primeiro seleciona, depois o clique no inimigo joga", () => {
    const g = make();
    const i = idxOf(g, (id) => id === "golpe");
    const p = cardPoint(g, i);
    g.pointerMove(p.x, p.y);
    g.pointerDown(p.x, p.y);
    expect(g.selected).toBe(i);
    expect(g.state.player.energy).toBe(3); // nada foi jogado ainda
    expect(g.isTargetable(0) && g.isTargetable(1)).toBe(true);
    const e = enemyRect(1);
    g.pointerDown(e.x + 5, e.y + 5);
    expect(g.selected).toBeNull();
    expect(g.state.enemies[1]!.hp).toBe(14);
    expect(g.state.enemies[0]!.hp).toBe(28);
  });

  it("clique direito, Esc ou clique no vazio cancelam a seleção", () => {
    const g = make();
    const i = idxOf(g, (id) => id === "golpe");
    const p = cardPoint(g, i);
    g.pointerDown(p.x, p.y);
    g.pointerDown(0, 0, 2);
    expect(g.selected).toBeNull();
    g.pointerDown(p.x, p.y);
    g.keyDown("Escape");
    expect(g.selected).toBeNull();
    g.pointerDown(p.x, p.y);
    g.pointerDown(300, 20);
    expect(g.selected).toBeNull();
  });

  it("com um só inimigo vivo o ataque vai direto nele", () => {
    const g = make("goblin-solo");
    const i = idxOf(g, (id) => id === "golpe");
    const p = cardPoint(g, i);
    g.pointerDown(p.x, p.y);
    expect(g.state.enemies[0]!.hp).toBe(14);
  });

  it("carta sem energia suficiente é ignorada", () => {
    const g = make("goblin-solo");
    g.state.player.energy = 0;
    g.view.energy = 0;
    const p = cardPoint(g, 0);
    g.pointerDown(p.x, p.y);
    expect(g.state.hand).toHaveLength(5);
  });

  it("teclas numéricas escolhem a carta", () => {
    const g = make("goblin-solo");
    const i = idxOf(g, (id) => id === "defesa");
    g.keyDown(String(i + 1));
    expect(g.state.player.block).toBe(5);
  });

  it("durante a animação a ação já foi decidida pelo motor, mas a tela ainda não terminou", () => {
    const g = make("goblin-solo");
    const i = idxOf(g, (id) => id === "golpe");
    const p = cardPoint(g, i);
    g.pointerDown(p.x, p.y);
    expect(g.state.enemies[0]!.hp).toBe(14); // motor: já resolvido
    expect(g.view.enemies[0]!.hp).toBe(20); // tela: ainda não animou
    expect(g.busy).toBe(true);
    g.update(100_000);
    expect(g.view.enemies[0]!.hp).toBe(14);
    expect(g.busy).toBe(false);
  });
});

describe("tela: encerrar turno e fim de combate", () => {
  it("o botão encerra o turno; os inimigos agem e a mão é refeita", () => {
    const g = make("goblin-solo");
    g.pointerMove(END_TURN.x + 3, END_TURN.y + 3);
    expect(g.hoverEnd).toBe(true);
    g.pointerDown(END_TURN.x + 3, END_TURN.y + 3);
    g.update(100_000);
    expect(g.state.turn).toBe(2);
    expect(g.view.turn).toBe(2);
    expect(g.view.hand).toHaveLength(5);
    expect(g.view.player.hp).toBeLessThan(80);
  });

  it("derrota mostra o resultado e um clique inicia novo combate com a semente nova", () => {
    const g = make("goblin-solo");
    g.state.player.hp = 1;
    g.endTurn();
    g.update(100_000);
    expect(g.result).toBe("lost");
    expect(g.view.player.hp).toBe(0);
    g.pointerDown(10, 10);
    g.update(100_000);
    expect(g.result).toBeNull();
    expect(g.seed).toBe(99);
    expect(g.state.player.hp).toBe(80);
    expect(g.state.turn).toBe(1);
  });

  it("vitória: matar o último inimigo", () => {
    const g = make("goblin-solo");
    g.state.enemies[0]!.hp = 5;
    g.view.enemies[0]!.hp = 5;
    const i = idxOf(g, (id) => id === "golpe" || id === "pancada");
    const p = cardPoint(g, i);
    g.pointerDown(p.x, p.y);
    g.update(100_000);
    expect(g.result).toBe("won");
    expect(g.view.enemies[0]!.dead).toBe(true);
  });
});

describe("tela: textos de informação", () => {
  it("mostra a descrição da carta sob o mouse", () => {
    const g = make();
    const i = idxOf(g, (id) => id === "pancada");
    if (i < 0) return;
    const p = cardPoint(g, i);
    g.pointerMove(p.x, p.y);
    expect(g.infoLines()[0]).toContain("Pancada");
  });

  it("mostra a intenção do inimigo sob o mouse", () => {
    const g = make();
    const e = enemyRect(0);
    g.pointerMove(e.x + 5, e.y + 5);
    expect(g.infoLines()[0]).toContain("Lodo Verde");
    expect(g.infoLines()[0]).toContain("ataca por 6");
  });
});

describe("tela: custo condicional e poderes", () => {
  const setHand = (g: Game, ids: string[]) => {
    g.state.hand = ids.map((id, i) => ({ uid: 9000 + i, id }));
    g.view.hand = g.state.hand.map((c) => ({ ...c }));
  };

  it("Fúria Final com vida baixa é jogável com 0 de energia pela tela", () => {
    const g = make("goblin-solo");
    setHand(g, ["furia-final"]);
    g.state.player.hp = 30;
    g.view.player.hp = 30; // a tela mostra o custo a partir da vida que ela exibe
    g.state.player.energy = 0;
    g.view.energy = 0;
    const p = cardPoint(g, 0);
    g.pointerMove(p.x, p.y);
    expect(g.infoLines()[0]).toContain("custo 0");
    g.pointerDown(p.x, p.y);
    expect(g.state.enemies[0]!.hp).toBe(2);
  });

  it("com vida cheia e sem energia, a mesma carta é ignorada", () => {
    const g = make("goblin-solo");
    setHand(g, ["furia-final"]);
    g.state.player.energy = 1;
    g.view.energy = 1;
    const p = cardPoint(g, 0);
    g.pointerDown(p.x, p.y);
    expect(g.state.hand).toHaveLength(1);
    expect(g.state.enemies[0]!.hp).toBe(20);
  });

  it("jogar um Poder: a animação termina com a carta fora da mão e o status no herói", () => {
    const g = make("goblin-solo");
    setHand(g, ["couraca-de-espinhos"]);
    const p = cardPoint(g, 0);
    g.pointerDown(p.x, p.y);
    g.update(100_000);
    expect(g.view.hand).toHaveLength(0);
    expect(g.view.powerCount).toBe(1);
    expect(g.view.player.statuses).toEqual({ thorns: 3 });
    expect(g.state.powerPile).toHaveLength(1);
  });
});
