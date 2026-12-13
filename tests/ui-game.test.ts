import { describe, expect, it } from "vitest";
import { legacy as content } from "./fixtures/legacy";
import { Game } from "../src/ui/game";
import { END_TURN, enemyRect, handRects, HAND_Y, potionSlotRect, relicCombatRect } from "../src/ui/layout";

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
    expect(g.state.player.block).toBe(4); // Defesa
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
    const e = enemyRect(1, g.state.enemies.length);
    g.pointerDown(e.x + 5, e.y + 5);
    expect(g.selected).toBeNull();
    expect(g.state.enemies[1]!.hp).toBe(15);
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
    expect(g.state.enemies[0]!.hp).toBe(15);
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
    expect(g.state.player.block).toBe(4); // Defesa
  });

  it("durante a animação a ação já foi decidida pelo motor, mas a tela ainda não terminou", () => {
    const g = make("goblin-solo");
    const i = idxOf(g, (id) => id === "golpe");
    const p = cardPoint(g, i);
    g.pointerDown(p.x, p.y);
    expect(g.state.enemies[0]!.hp).toBe(15); // motor: já resolvido
    expect(g.view.enemies[0]!.hp).toBe(20); // tela: ainda não animou
    expect(g.busy).toBe(true);
    g.update(100_000);
    expect(g.view.enemies[0]!.hp).toBe(15);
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
    const e = enemyRect(0, g.state.enemies.length);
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

  // Custo condicional: o Corte Dimensional (Mago) custa 1 em vez de 2 com 3 ou mais de Carga Arcana.
  const makeMago = () => {
    const g = new Game(content, { seed: 5, character: "mago", encounter: "goblin-solo" }, () => 99);
    g.update(100_000);
    return g;
  };

  it("Corte Dimensional com 3 de Carga Arcana custa 1 e é jogável com 1 de energia pela tela", () => {
    const g = makeMago();
    setHand(g, ["corte-dimensional"]);
    g.state.player.statuses["arcaneCharge"] = 3;
    g.view.player.statuses["arcaneCharge"] = 3; // a tela mostra o custo a partir do que ela exibe
    g.state.player.energy = 1;
    g.view.energy = 1;
    const p = cardPoint(g, 0);
    g.pointerMove(p.x, p.y);
    expect(g.infoLines()[0]).toContain("custo 1");
    g.pointerDown(p.x, p.y);
    expect(g.state.enemies[0]!.hp).toBeLessThan(20); // jogou com 1 de energia (custo 2 sem a Carga)
    expect(g.state.player.energy).toBe(0);
  });

  it("sem a Carga Arcana e sem energia, a mesma carta é ignorada", () => {
    const g = makeMago();
    setHand(g, ["corte-dimensional"]);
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

describe("tela: poções e relíquias no combate", () => {
  const withItems = (potions: string[], encounter = "duo-inicial", relics: string[] = []) => {
    const g = new Game(content, { seed: 5, character: "guerreiro", encounter, potions, relics }, () => 99);
    g.update(100_000);
    return g;
  };
  const slotPoint = (i: number) => {
    const r = potionSlotRect(i, content.run.potionSlots);
    return { x: r.x + 3, y: r.y + 3 };
  };

  it("poção sem alvo usa-se com um clique no espaço, não custa energia e libera o espaço", () => {
    const g = withItems(["pocao-de-escudo", "pocao-de-energia"]);
    const p = slotPoint(0);
    g.pointerMove(p.x, p.y);
    expect(g.infoLines()[0]).toContain("Poção de Escudo");
    g.pointerDown(p.x, p.y);
    g.update(100_000);
    expect(g.state.player.block).toBe(12);
    expect(g.state.player.energy).toBe(3);
    expect(g.view.potions).toEqual(["pocao-de-energia"]);
    expect(g.view.player.block).toBe(12);
  });

  it("as teclas Z, X e C usam o 1º, 2º e 3º espaço", () => {
    const g = withItems(["pocao-de-energia", "pocao-de-escudo", "pocao-de-cura"]);
    g.keyDown("x");
    g.update(100_000);
    expect(g.state.potions).toEqual(["pocao-de-energia", "pocao-de-cura"]);
    expect(g.state.player.block).toBe(12);
    g.keyDown("x"); // agora o 2º espaço é a de cura
    g.update(100_000);
    expect(g.state.potions).toEqual(["pocao-de-energia"]);
    g.keyDown("c"); // 3º espaço vazio: nada acontece
    g.keyDown("x");
    expect(g.state.potions).toEqual(["pocao-de-energia"]);
  });

  it("poção de um inimigo com dois vivos espera o alvo; clicar no inimigo usa", () => {
    const g = withItems(["frasco-de-fogo"]);
    const p = slotPoint(0);
    g.pointerDown(p.x, p.y);
    expect(g.selectedPotion).toBe(0);
    expect(g.infoLines()[0]).toContain("alvo");
    expect(g.isTargetable(0)).toBe(true);
    const hp = g.state.enemies[1]!.hp;
    const e = enemyRect(1, g.state.enemies.length);
    g.pointerDown(e.x + 5, e.y + 5);
    g.update(100_000);
    expect(g.state.enemies[1]!.hp).toBe(Math.max(0, hp - 15));
    expect(g.state.potions).toEqual([]);
    expect(g.selectedPotion).toBeNull();
  });

  it("Esc e clique direito cancelam a escolha do alvo da poção; clicar na mesma de novo também", () => {
    const g = withItems(["frasco-de-fogo"]);
    const p = slotPoint(0);
    g.pointerDown(p.x, p.y);
    g.keyDown("Escape");
    expect(g.selectedPotion).toBeNull();
    g.pointerDown(p.x, p.y);
    g.pointerDown(0, 0, 2);
    expect(g.selectedPotion).toBeNull();
    g.pointerDown(p.x, p.y);
    g.pointerDown(p.x, p.y);
    expect(g.selectedPotion).toBeNull();
    expect(g.state.potions).toEqual(["frasco-de-fogo"]);
  });

  it("com um único inimigo vivo a poção de alvo é usada direto", () => {
    const g = withItems(["frasco-de-fogo"], "goblin-solo");
    const p = slotPoint(0);
    g.pointerDown(p.x, p.y);
    g.update(100_000);
    expect(g.state.potions).toEqual([]);
    expect(g.state.enemies[0]!.hp).toBeLessThan(g.state.enemies[0]!.maxHp);
  });

  it("escolher uma carta tira a poção selecionada, e não se usa poção durante a animação", () => {
    const g = withItems(["frasco-de-fogo", "pocao-de-escudo"]);
    g.pointerDown(slotPoint(0).x, slotPoint(0).y);
    const i = g.state.hand.findIndex((c) => c.id === "golpe");
    const r = handRects(g.view.hand.length)[i]!;
    g.pointerDown(r.x + 4, HAND_Y + 20);
    expect(g.selectedPotion).toBeNull();
    expect(g.selected).toBe(i);
    g.keyDown("Escape");
    g.pointerDown(slotPoint(1).x, slotPoint(1).y); // dispara e começa a animar
    expect(g.busy).toBe(true);
    g.pointerDown(slotPoint(0).x, slotPoint(0).y); // ignorado: ocupado
    expect(g.selectedPotion).toBeNull();
    g.update(100_000);
    expect(g.state.potions).toEqual(["frasco-de-fogo"]);
  });

  it("passar o mouse numa relíquia mostra o nome e o efeito", () => {
    const g = withItems([], "duo-inicial", ["ombreira-do-veterano", "ampulheta"]);
    const r = relicCombatRect(1);
    g.pointerMove(r.x + 2, r.y + 2);
    expect(g.infoLines()).toEqual(["Ampulheta", "Ao embaralhar o descarte, ganha 3 de bloqueio."]);
    g.pointerMove(0, 0);
    expect(g.infoLines()).toEqual([]);
  });

  it("o Amuleto de Bronze mostra o bloqueio já na primeira tela do combate", () => {
    const g = withItems([], "duo-inicial", ["amuleto-de-bronze"]);
    expect(g.view.player.block).toBe(8);
    expect(g.state.player.block).toBe(8);
  });

  it("vencer com a poção encerra o combate com resultado 'won'", () => {
    const g = withItems(["frasco-de-fogo"], "goblin-solo");
    g.state.enemies[0]!.hp = 5;
    g.pointerDown(slotPoint(0).x, slotPoint(0).y);
    g.update(100_000);
    expect(g.result).toBe("won");
  });
});
