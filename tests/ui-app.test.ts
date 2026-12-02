import { describe, expect, it } from "vitest";
import { content } from "../src/data";
import { chooseAction } from "../src/tools/bot";
import { App } from "../src/ui/app";
import {
  GRID, INTERLUDE_POTION, REWARD_POTION, REWARD_SKIP, potionChipRect, SVC_CONTINUE, SVC_REMOVE, SVC_UPGRADE, gridRect, inside, maxScrollRows, gridIndexAt,
  rewardCardRect, rewardIndexAt,
} from "../src/ui/layout";

const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + 4, y: r.y + 4 });

const newApp = (seed = 7) => new App(content, { seed, character: "guerreiro" }, () => 1234);

/** O robô vence a luta atual (por baixo da tela) e a animação termina. */
function winCurrentFight(app: App): void {
  app.update(100_000);
  const g = app.game as unknown as { state: Parameters<typeof chooseAction>[1]; dispatch(a: unknown): void };
  while (g.state.phase === "player") {
    g.dispatch(chooseAction(content, g.state));
    app.update(100_000);
  }
  expect(app.game.result).toBe("won");
}

function toReward(app: App): void {
  winCurrentFight(app);
  app.pointerDown(5, 5);
  expect(app.screen).toBe("reward");
}

describe("fluxo da run na tela", () => {
  it("começa no combate com o baralho e a vida da run", () => {
    const app = newApp();
    expect(app.screen).toBe("combat");
    expect(app.game.state.player.hp).toBe(80);
    expect(app.game.encounter).toBe("goblin-solo");
  });

  it("vencer e clicar leva à recompensa; o ouro já foi somado", () => {
    const app = newApp();
    toReward(app);
    expect(app.run.phase).toBe("reward");
    expect(app.run.gold).toBe(99 + app.run.reward!.gold);
    expect(app.infoLines()[0]).toContain("Escolha");
  });

  it("clique numa carta da recompensa leva-a ao baralho e abre o intervalo", () => {
    const app = newApp();
    toReward(app);
    const id = app.run.reward!.cards[1]!;
    const p = center(rewardCardRect(1, 3));
    app.pointerMove(p.x, p.y);
    expect(app.hoverCard).toBe(1);
    expect(app.infoLines()[0]).toContain(content.cards[id]!.name);
    app.pointerDown(p.x, p.y);
    expect(app.screen).toBe("interlude");
    expect(app.run.deck.at(-1)!.id).toBe(id);
  });

  it("pular (botão ou S) mantém o baralho", () => {
    const a = newApp();
    toReward(a);
    const p = center(REWARD_SKIP);
    a.pointerMove(p.x, p.y);
    expect(a.hoverButton).toBe("skip");
    a.pointerDown(p.x, p.y);
    expect(a.screen).toBe("interlude");
    expect(a.run.deck).toHaveLength(10);

    const b = newApp();
    toReward(b);
    b.keyDown("s");
    expect(b.run.deck).toHaveLength(10);
  });

  it("teclas 1-3 escolhem a carta", () => {
    const app = newApp();
    toReward(app);
    const id = app.run.reward!.cards[2]!;
    app.keyDown("3");
    expect(app.run.deck.at(-1)!.id).toBe(id);
  });

  it("melhorar: botão, depois a carta; o intervalo fica usado", () => {
    const app = newApp();
    toReward(app);
    app.keyDown("s");
    app.pointerDown(...Object.values(center(SVC_UPGRADE)) as [number, number]);
    expect(app.mode).toBe("upgrade");
    const g0 = center(gridRect(0));
    app.pointerMove(g0.x, g0.y);
    expect(app.infoLines()[0]).toContain("Golpe → Golpe+");
    app.pointerDown(g0.x, g0.y);
    expect(app.run.deck[0]!.id).toBe("golpe+");
    expect(app.mode).toBeNull();
    expect(app.run.interludeUsed).toBe(true);
    // Não dá mais para usar o intervalo.
    app.pointerDown(...Object.values(center(SVC_REMOVE)) as [number, number]);
    expect(app.mode).toBeNull();
  });

  it("remover: tira a carta clicada", () => {
    const app = newApp();
    toReward(app);
    app.keyDown("s");
    app.keyDown("r");
    expect(app.mode).toBe("remove");
    const g0 = center(gridRect(0));
    app.pointerMove(g0.x, g0.y);
    expect(app.infoLines()[0]).toContain("Remover Golpe");
    app.pointerDown(g0.x, g0.y);
    expect(app.run.deck).toHaveLength(9);
  });

  it("Esc e clique direito cancelam o modo; clicar na mesma opção alterna", () => {
    const app = newApp();
    toReward(app);
    app.keyDown("s");
    app.keyDown("u");
    app.keyDown("Escape");
    expect(app.mode).toBeNull();
    app.keyDown("u");
    app.pointerDown(0, 0, 2);
    expect(app.mode).toBeNull();
    app.keyDown("u");
    app.keyDown("u");
    expect(app.mode).toBeNull();
  });

  it("carta já melhorada não pode ser melhorada de novo: aviso, e o intervalo não é gasto", () => {
    const app = newApp();
    toReward(app);
    app.keyDown("s");
    app.keyDown("u");
    app.pointerDown(...Object.values(center(gridRect(0))) as [number, number]); // golpe → golpe+
    app.keyDown("Enter");
    toReward(app); // 2ª luta
    app.keyDown("s");
    app.keyDown("u");
    const g0 = center(gridRect(0));
    app.pointerMove(g0.x, g0.y);
    expect(app.infoLines()[0]).toContain("não pode ser melhorada");
    app.pointerDown(g0.x, g0.y);
    expect(app.notice).toContain("não pode ser melhorada");
    expect(app.run.interludeUsed).toBe(false);
    expect(app.mode).toBe("upgrade"); // continua escolhendo
  });

  it("continuar inicia o próximo combate com a vida que sobrou e o baralho novo", () => {
    const app = newApp();
    toReward(app);
    const hp = app.run.hp;
    const id = app.run.reward!.cards[0]!;
    app.keyDown("1");
    app.keyDown("Enter");
    expect(app.screen).toBe("combat");
    expect(app.game.encounter).toBe("duo-inicial");
    expect(app.game.state.player.hp).toBe(hp);
    expect(app.game.state.player.maxHp).toBe(80);
    const total = app.game.state.drawPile.length + app.game.state.hand.length;
    expect(total).toBe(11);
    expect([...app.game.state.drawPile, ...app.game.state.hand].some((c) => c.id === id)).toBe(true);
  });

  it("a carta melhorada aparece no combate seguinte", () => {
    const app = newApp();
    toReward(app);
    app.keyDown("s");
    app.keyDown("u");
    app.pointerDown(...Object.values(center(gridRect(0))) as [number, number]);
    app.keyDown("Enter");
    const ids = [...app.game.state.drawPile, ...app.game.state.hand].map((c) => c.id);
    expect(ids).toContain("golpe+");
    expect(ids.filter((i) => i === "golpe")).toHaveLength(4);
  });

  it("derrota: um clique inicia uma run nova com semente nova", () => {
    const app = newApp();
    app.update(100_000);
    const g = app.game as unknown as { state: { player: { hp: number } }; endTurn(): void };
    g.state.player.hp = 1;
    for (let i = 0; i < 20 && app.game.result === null; i++) {
      g.endTurn(); // o inimigo pode defender em alguns turnos
      app.update(100_000);
    }
    expect(app.game.result).toBe("lost");
    expect(app.resultHint).toContain("nova run");
    app.pointerDown(5, 5);
    expect(app.screen).toBe("combat");
    expect(app.run.seed).toBe(1234);
    expect(app.run.fights).toBe(0);
    expect(app.run.hp).toBe(80);
    expect(app.run.deck).toHaveLength(10);
  });

  it("o combate não responde durante a animação, nem a recompensa antes de acabar", () => {
    const app = newApp();
    app.pointerDown(5, 5);
    expect(app.screen).toBe("combat");
  });

  it("uma run de várias lutas pela tela mantém o baralho coerente", () => {
    const app = newApp(3);
    for (let i = 0; i < 3; i++) {
      winCurrentFight(app);
      app.pointerDown(5, 5);
      app.keyDown("1");
      app.keyDown("Enter");
      expect(app.screen).toBe("combat");
    }
    expect(app.run.fights).toBe(3);
    expect(app.run.deck).toHaveLength(13);
  });
});

describe("baralho com muitas cartas (rolagem)", () => {
  it("rola por linhas, sem passar dos limites", () => {
    const app = newApp();
    toReward(app);
    app.keyDown("s");
    for (let i = 0; i < 20; i++) app.run.deck.push({ uid: 100 + i, id: "golpe" }); // 30 cartas
    expect(maxScrollRows(30)).toBe(1);
    app.wheel(1);
    expect(app.scroll).toBe(1);
    app.wheel(5);
    expect(app.scroll).toBe(1);
    app.wheel(-1);
    app.wheel(-1);
    expect(app.scroll).toBe(0);
  });

  it("o clique na grade respeita a linha rolada", () => {
    expect(gridIndexAt(30, 0, gridRect(0).x + 2, gridRect(0).y + 2)).toBe(0);
    expect(gridIndexAt(30, 1, gridRect(0).x + 2, gridRect(0).y + 2)).toBe(GRID.cols);
    expect(gridIndexAt(10, 0, gridRect(11).x + 2, gridRect(11).y + 2)).toBe(-1); // além do fim
    expect(gridIndexAt(30, 0, 1, 1)).toBe(-1);
  });
});

describe("layout das telas novas", () => {
  it("três cartas ampliadas cabem na tela, sem sobreposição, com os botões fora delas", () => {
    for (let i = 0; i < 3; i++) {
      const r = rewardCardRect(i, 3);
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(480);
      if (i > 0) expect(r.x).toBeGreaterThan(rewardCardRect(i - 1, 3).x + r.w);
      expect(inside(REWARD_SKIP, r.x, r.y + r.h - 1)).toBe(false);
    }
    expect(REWARD_SKIP.y).toBeGreaterThan(rewardCardRect(0, 3).y + rewardCardRect(0, 3).h);
    expect(rewardIndexAt(3, 0, 0)).toBe(-1);
  });

  it("a grade (3 linhas) cabe na tela e abaixo dos botões", () => {
    const last = gridRect(GRID.cols * GRID.rows - 1);
    expect(last.y + last.h).toBeLessThanOrEqual(270);
    expect(gridRect(0).y).toBeGreaterThan(SVC_UPGRADE.y + SVC_UPGRADE.h);
    expect(last.x + last.w).toBeLessThanOrEqual(480);
  });
});

describe("poção na tela de recompensa", () => {
  /** App cuja primeira luta solta poção. */
  function appWithPotion(): App {
    for (let seed = 1; seed < 200; seed++) {
      const app = newApp(seed);
      toReward(app);
      if (app.run.reward!.potion) return app;
    }
    throw new Error("nenhuma semente soltou poção");
  }

  it("mostra o botão, descreve a poção ao passar o mouse e pega ao clicar", () => {
    const app = appWithPotion();
    expect(app.potionOffered).toBe(true);
    const p = center(REWARD_POTION);
    app.pointerMove(p.x, p.y);
    expect(app.hoverButton).toBe("potion");
    expect(app.infoLines()[0]).toContain(content.potions[app.run.reward!.potion!]!.name);
    app.pointerDown(p.x, p.y);
    expect(app.run.potions).toEqual([app.run.reward!.potion]);
    expect(app.potionOffered).toBe(false);
    expect(app.screen).toBe("reward"); // pegar a poção não encerra a escolha da carta
  });

  it("a tecla P pega a poção, na recompensa e no intervalo", () => {
    const a = appWithPotion();
    a.keyDown("p");
    expect(a.run.potions).toHaveLength(1);

    const b = appWithPotion();
    b.keyDown("s");
    expect(b.screen).toBe("interlude");
    expect(b.potionOffered).toBe(true);
    const p = center(INTERLUDE_POTION);
    b.pointerMove(p.x, p.y);
    expect(b.hoverButton).toBe("potion");
    b.pointerDown(p.x, p.y);
    expect(b.run.potions).toHaveLength(1);
  });

  it("clicar numa poção carregada a descarta", () => {
    const app = appWithPotion();
    app.keyDown("p");
    const c = center(potionChipRect(0, "reward"));
    app.pointerMove(c.x, c.y);
    expect(app.infoLines()[1]).toContain("descartar");
    app.pointerDown(c.x, c.y);
    expect(app.run.potions).toEqual([]);
  });

  it("com os espaços cheios, mostra o aviso do motor e nada muda", () => {
    const app = appWithPotion();
    app.run.potions = ["pocao-de-bloqueio", "pocao-explosiva", "pocao-venenosa"];
    app.keyDown("p");
    expect(app.notice).toContain("cheios");
    expect(app.run.potions).toHaveLength(3);
    expect(app.potionOffered).toBe(true);
  });

  it("a poção pega vai para a luta seguinte da run", () => {
    const app = appWithPotion();
    app.keyDown("p");
    const id = app.run.potions[0];
    app.keyDown("s");
    app.keyDown("Enter");
    expect(app.screen).toBe("combat");
    expect(app.run.potions).toEqual([id]);
  });
});
