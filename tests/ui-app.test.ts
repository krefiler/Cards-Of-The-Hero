import { describe, expect, it } from "vitest";
import { availableRooms, currentRoom, nodeAt, type RunState } from "../src/engine";
import { content } from "../src/data";
import { chooseAction } from "../src/tools/bot";
import { App } from "../src/ui/app";
import {
  CAMP_REST, CAMP_UPGRADE, GRID, MAP_POTION, REWARD_POTION, REWARD_SKIP, gridRect, maxScrollRows, mapNodeAt,
  nodeCenter, nodeRect, potionChipRect, rewardCardRect,
} from "../src/ui/layout";

const at = (r: { x: number; y: number }) => [r.x + 4, r.y + 4] as const;
const newApp = (seed = 7) => new App(content, { seed, character: "guerreiro" }, () => 1234);

/** Clique na sala (andar, índice) do mapa. */
function clickRoom(app: App, floor: number, index: number): void {
  const sizes = app.run.map.floors.map((f) => f.length);
  const c = nodeCenter(floor, index, sizes[floor - 1]!);
  app.pointerMove(c.x, c.y);
  app.pointerDown(c.x, c.y);
}

/** Entra na primeira sala alcançável do tipo (ou na primeira, se não houver). */
function enter(app: App, prefer?: string): void {
  const rooms = availableRooms(app.run);
  const room = (prefer ? rooms.find((n) => n.type === prefer) : undefined) ?? rooms[0]!;
  clickRoom(app, room.floor, room.index);
}

/**
 * O robô vence a luta atual (por baixo da tela) e a animação termina. Os inimigos entram com 1 de vida:
 * estes testes são do fluxo das telas, não de equilíbrio (o chefe derrota o baralho inicial).
 */
function winFight(app: App): void {
  app.update(100_000);
  const g = app.game as unknown as { state: Parameters<typeof chooseAction>[1]; dispatch(a: unknown): void };
  for (const e of g.state.enemies) e.hp = 1;
  while (g.state.phase === "player") {
    g.dispatch(chooseAction(content, g.state));
    app.update(100_000);
  }
  expect(app.game.result).toBe("won");
}

/** Do mapa até a tela de recompensa da primeira luta. */
function toReward(app: App): void {
  enter(app, "combat");
  expect(app.screen).toBe("combat");
  winFight(app);
  app.pointerDown(5, 5);
  expect(app.screen).toBe("reward");
}

/** Joga a run até a primeira fogueira, pulando as recompensas. Devolve false se o caminho não passa por uma. */
function toCampfire(app: App): boolean {
  const screen = () => app.screen as string;
  while (screen() === "map") {
    const rest = availableRooms(app.run).find((n) => n.type === "rest");
    const room = rest ?? availableRooms(app.run).find((n) => n.type === "combat") ?? availableRooms(app.run)[0]!;
    clickRoom(app, room.floor, room.index);
    if (screen() === "campfire") return true;
    if (screen() === "combat") {
      winFight(app);
      app.pointerDown(5, 5);
      app.keyDown("s");
    }
  }
  return false;
}

describe("tela do mapa", () => {
  it("a run começa no mapa, com as salas do andar 1 à escolha", () => {
    const app = newApp();
    expect(app.screen).toBe("map");
    expect(availableRooms(app.run)).toEqual(app.run.map.floors[0]);
    expect(app.infoLines()[0]).toContain("andar 1");
  });

  it("clicar numa sala do andar 1 entra nela; clicar fora de alcance não faz nada", () => {
    const app = newApp();
    clickRoom(app, 5, 0); // longe demais
    expect(app.screen).toBe("map");
    expect(app.run.position).toBeNull();
    clickRoom(app, 1, 0);
    expect(app.screen).toBe("combat");
    expect(app.run.position).toEqual({ floor: 1, index: 0 });
  });

  it("passar o mouse mostra o tipo da sala e se está ao alcance", () => {
    const app = newApp();
    const sizes = app.run.map.floors.map((f) => f.length);
    const c = nodeCenter(1, 0, sizes[0]!);
    app.pointerMove(c.x, c.y);
    expect(app.infoLines()).toEqual(["Andar 1: Combate", "Clique para entrar"]);
    const far = nodeCenter(12, 0, 1);
    app.pointerMove(far.x, far.y);
    expect(app.infoLines()).toEqual(["Andar 12: Chefe", "Fora de alcance"]);
  });

  it("as teclas 1-4 escolhem a sala na ordem em que aparecem", () => {
    const app = newApp();
    app.keyDown("2");
    expect(app.run.position).toEqual({ floor: 1, index: 1 });
    const other = newApp();
    other.keyDown("9");
    expect(other.screen).toBe("map");
  });

  it("depois da luta e da recompensa, o mapa só oferece as ligações da sala atual", () => {
    const app = newApp();
    toReward(app);
    app.keyDown("s");
    expect(app.screen).toBe("map");
    const here = currentRoom(app.run)!;
    expect(availableRooms(app.run).map((n) => n.index)).toEqual(here.next);
    const unreachable = app.run.map.floors[here.floor]!.find((n) => !here.next.includes(n.index));
    if (unreachable) {
      clickRoom(app, unreachable.floor, unreachable.index);
      expect(app.screen).toBe("map");
    }
  });
});

describe("fluxo: sala → combate → recompensa", () => {
  it("a luta usa o encontro da sala, e vencer leva à recompensa com o ouro somado", () => {
    const app = newApp();
    enter(app, "combat");
    const room = currentRoom(app.run)!;
    expect(app.game.encounter).toBe(room.encounter);
    expect(app.game.state.player.hp).toBe(75);
    winFight(app);
    app.pointerDown(5, 5);
    expect(app.run.phase).toBe("reward");
    expect(app.run.gold).toBe(99 + app.run.reward!.gold);
    expect(app.infoLines()[0]).toContain("Escolha");
  });

  it("clique numa carta leva-a ao baralho e volta ao mapa; pular (botão ou S) mantém o baralho", () => {
    const a = newApp();
    toReward(a);
    const id = a.run.reward!.cards[1]!;
    const p = at(rewardCardRect(1, 3));
    a.pointerMove(...p);
    expect(a.hoverCard).toBe(1);
    expect(a.infoLines()[0]).toContain(content.cards[id]!.name);
    a.pointerDown(...p);
    expect(a.screen).toBe("map");
    expect(a.run.deck.at(-1)!.id).toBe(id);

    const b = newApp();
    toReward(b);
    b.pointerMove(...at(REWARD_SKIP));
    expect(b.hoverButton).toBe("skip");
    b.pointerDown(...at(REWARD_SKIP));
    expect(b.screen).toBe("map");
    expect(b.run.deck).toHaveLength(10);

    const c = newApp();
    toReward(c);
    c.keyDown("3");
    expect(c.run.deck).toHaveLength(11);
  });

  it("a vida que sobrou e o baralho novo seguem para a luta seguinte", () => {
    const app = newApp(3);
    toReward(app);
    const hp = app.run.hp;
    const id = app.run.reward!.cards[0]!;
    app.keyDown("1");
    enter(app, "combat");
    if (app.screen !== "combat") return; // próximo andar pode ser fogueira
    expect(app.game.state.player.hp).toBe(hp);
    const all = [...app.game.state.drawPile, ...app.game.state.hand];
    expect(all).toHaveLength(11);
    expect(all.some((c) => c.id === id)).toBe(true);
  });

  it("derrota: um clique inicia uma run nova (semente nova, mapa novo)", () => {
    const app = newApp();
    enter(app, "combat");
    app.update(100_000);
    const g = app.game as unknown as { state: { player: { hp: number } }; endTurn(): void };
    g.state.player.hp = 1;
    for (let i = 0; i < 30 && app.game.result === null; i++) {
      g.endTurn();
      app.update(100_000);
    }
    expect(app.game.result).toBe("lost");
    expect(app.resultHint).toContain("nova run");
    const oldMap = JSON.stringify(app.run.map);
    app.pointerDown(5, 5);
    expect(app.screen).toBe("map");
    expect(app.run.seed).toBe(1234);
    expect([app.run.fights, app.run.hp, app.run.position]).toEqual([0, 75, null]);
    expect(JSON.stringify(app.run.map)).not.toBe(oldMap);
  });

  it("o combate não responde a cliques durante a animação", () => {
    const app = newApp();
    enter(app, "combat");
    app.pointerDown(5, 5);
    expect(app.screen).toBe("combat");
  });
});

describe("tela da fogueira", () => {
  function campApp(): App {
    for (let seed = 1; seed < 60; seed++) {
      const app = newApp(seed);
      if (toCampfire(app)) return app;
    }
    throw new Error("nenhuma semente chegou a uma fogueira");
  }

  it("descansar (botão ou R) cura 30% e volta ao mapa", () => {
    const app = campApp();
    app.run.hp = 40;
    app.pointerMove(...at(CAMP_REST));
    expect(app.hoverButton).toBe("rest");
    expect(app.infoLines()[0]).toContain("recupera 22 de vida");
    app.pointerDown(...at(CAMP_REST));
    expect(app.run.hp).toBe(62);
    expect(app.screen).toBe("map");

    const b = campApp();
    b.run.hp = 70;
    b.keyDown("r");
    expect(b.run.hp).toBe(75);
  });

  it("melhorar: botão, depois a carta; volta ao mapa e a vida não muda", () => {
    const app = campApp();
    const hp = app.run.hp;
    app.pointerDown(...at(CAMP_UPGRADE));
    expect(app.upgrading).toBe(true);
    const g0 = at(gridRect(0));
    app.pointerMove(...g0);
    expect(app.infoLines()[0]).toContain("Golpe → Golpe+");
    app.pointerDown(...g0);
    expect(app.run.deck[0]!.id).toBe("golpe+");
    expect(app.screen).toBe("map");
    expect(app.run.hp).toBe(hp);
  });

  it("clicar numa carta sem estar em modo melhorar não faz nada; Esc e clique direito cancelam", () => {
    const app = campApp();
    app.pointerDown(...at(gridRect(0)));
    expect(app.run.deck[0]!.id).toBe("golpe");
    expect(app.screen).toBe("campfire");
    app.keyDown("u");
    app.keyDown("Escape");
    expect(app.upgrading).toBe(false);
    app.keyDown("u");
    app.pointerDown(0, 0, 2);
    expect(app.upgrading).toBe(false);
    app.keyDown("u");
    app.keyDown("u");
    expect(app.upgrading).toBe(false);
  });

  it("carta já melhorada não pode ser melhorada de novo: aviso e continua na fogueira", () => {
    const app = campApp();
    app.run.deck[0]!.id = "golpe+";
    app.keyDown("u");
    const g0 = at(gridRect(0));
    app.pointerMove(...g0);
    expect(app.infoLines()[0]).toContain("não pode ser melhorada");
    app.pointerDown(...g0);
    expect(app.notice).toContain("não pode ser melhorada");
    expect(app.screen).toBe("campfire");
    expect(app.upgrading).toBe(true);
  });

  it("não há como sair sem escolher: só descansar ou melhorar", () => {
    const app = campApp();
    app.keyDown("Enter");
    app.pointerDown(300, 150);
    expect(app.screen).toBe("campfire");
  });
});

describe("chefe e fim da run pela tela", () => {
  /** Leva a run direto ao chefe, forçando a posição, e vence a luta. */
  function atBossReward(): App {
    const app = newApp();
    const boss = app.run.map.floors[11]![0]!;
    app.run = { ...app.run, position: { floor: 12, index: 0 }, path: [{ floor: 12, index: 0 }], phase: "combat" } as RunState;
    // cria o combate do chefe pela API normal da tela: entrar de novo na sala via helper interno
    (app as unknown as { afterChange(b: string): void }).afterChange("map");
    expect(app.game.encounter).toBe(boss.encounter);
    winFight(app);
    app.pointerDown(5, 5);
    return app;
  }

  it("o chefe mostra a recompensa própria e resolver a carta termina a run em vitória", () => {
    const app = atBossReward();
    expect(app.screen).toBe("reward");
    expect(app.run.reward!.cards.every((id) => content.cards[id]!.rarity === "rare")).toBe(true);
    expect(app.run.reward!.gold).toBeGreaterThanOrEqual(60);
    app.keyDown("1");
    expect(app.screen).toBe("won");
    expect(app.infoLines()[0]).toContain("Rei Ogro derrotado");
  });

  it("na vitória, um clique inicia uma run nova", () => {
    const app = atBossReward();
    app.keyDown("s");
    expect(app.screen).toBe("won");
    app.pointerDown(100, 100);
    expect(app.screen).toBe("map");
    expect(app.run.fights).toBe(0);
    expect(app.run.seed).toBe(1234);
  });
});

describe("poção na tela", () => {
  function appWithPotion(): App {
    for (let seed = 1; seed < 200; seed++) {
      const app = newApp(seed);
      toReward(app);
      if (app.run.reward!.potion) return app;
    }
    throw new Error("nenhuma semente soltou poção");
  }

  it("mostra o botão na recompensa, descreve a poção e pega ao clicar (sem encerrar a escolha)", () => {
    const app = appWithPotion();
    expect(app.potionOffered).toBe(true);
    app.pointerMove(...at(REWARD_POTION));
    expect(app.hoverButton).toBe("potion");
    expect(app.infoLines()[0]).toContain(content.potions[app.run.reward!.potion!]!.name);
    app.pointerDown(...at(REWARD_POTION));
    expect(app.run.potions).toEqual([app.run.reward!.potion]);
    expect(app.screen).toBe("reward");
  });

  it("a tecla P pega a poção na recompensa e também no mapa, depois de escolher a carta", () => {
    const a = appWithPotion();
    a.keyDown("p");
    expect(a.run.potions).toHaveLength(1);

    const b = appWithPotion();
    b.keyDown("s");
    expect(b.screen).toBe("map");
    expect(b.potionOffered).toBe(true);
    b.pointerMove(...at(MAP_POTION));
    expect(b.hoverButton).toBe("potion");
    b.pointerDown(...at(MAP_POTION));
    expect(b.run.potions).toHaveLength(1);
    expect(b.screen).toBe("map");
  });

  it("clicar numa poção carregada a descarta; espaços cheios mostram o aviso do motor", () => {
    const app = appWithPotion();
    app.keyDown("p");
    const c = at(potionChipRect(0, "reward"));
    app.pointerMove(...c);
    expect(app.infoLines()[1]).toContain("descartar");
    app.pointerDown(...c);
    expect(app.run.potions).toEqual([]);

    const full = appWithPotion();
    full.run.potions = ["pocao-de-bloqueio", "pocao-explosiva", "pocao-venenosa"];
    full.keyDown("p");
    expect(full.notice).toContain("cheios");
    expect(full.potionOffered).toBe(true);
  });

  it("entrar na sala seguinte sem pegar a poção a perde", () => {
    const app = appWithPotion();
    app.keyDown("s");
    enter(app);
    expect(app.potionOffered).toBe(false);
    expect(app.run.potions).toEqual([]);
  });
});

describe("run completa jogada pela tela, de sala em sala", () => {
  it("do andar 1 ao 12 clicando no mapa, com recompensas e fogueiras, até a vitória", () => {
    const app = newApp(9);
    let steps = 0;
    while (app.screen !== "won" && steps++ < 100) {
      if (app.screen === "map") enter(app, "combat");
      else if (app.screen === "combat") {
        winFight(app);
        app.pointerDown(5, 5);
      } else if (app.screen === "reward") app.keyDown("s");
      else if (app.screen === "campfire") app.keyDown("r");
    }
    expect(app.screen).toBe("won");
    expect(app.run.path.map((p) => p.floor)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const last = app.run.path.at(-1)!;
    expect(nodeAt(app.run.map, last).type).toBe("boss");
  });
});

describe("rolagem do baralho na fogueira", () => {
  it("rola por linhas, sem passar dos limites", () => {
    expect(maxScrollRows(30)).toBe(1);
    expect(maxScrollRows(10)).toBe(0);
    expect(GRID.cols * GRID.rows).toBe(24);
  });
});

describe("layout do mapa", () => {
  const sizes = [3, 2, 4, 3, 2, 3, 4, 2, 3, 3, 2, 1];

  it("o andar 1 fica embaixo e o chefe em cima, tudo dentro da tela", () => {
    expect(nodeCenter(1, 0, 2).y).toBeGreaterThan(nodeCenter(12, 0, 1).y);
    for (let f = 1; f <= 12; f++) for (let i = 0; i < sizes[f - 1]!; i++) {
      const r = nodeRect(f, i, sizes[f - 1]!);
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(480);
      expect(r.y).toBeGreaterThanOrEqual(16); // abaixo da barra de status
      expect(r.y + r.h).toBeLessThanOrEqual(270);
    }
  });

  it("as salas de um andar não se sobrepõem e os andares estão separados", () => {
    for (let f = 1; f <= 12; f++) {
      const n = sizes[f - 1]!;
      for (let i = 1; i < n; i++) expect(nodeRect(f, i, n).x).toBeGreaterThan(nodeRect(f, i - 1, n).x + 14);
      if (f > 1) expect(nodeRect(f - 1, 0, sizes[f - 2]!).y).toBeGreaterThan(nodeRect(f, 0, n).y + 14);
    }
  });

  it("acerta a sala sob o ponto (com folga) e devolve null fora delas", () => {
    for (let f = 1; f <= 12; f++) for (let i = 0; i < sizes[f - 1]!; i++) {
      const c = nodeCenter(f, i, sizes[f - 1]!);
      expect(mapNodeAt(sizes, c.x, c.y)).toEqual({ floor: f, index: i });
    }
    expect(mapNodeAt(sizes, 2, 100)).toBeNull();
  });
});
