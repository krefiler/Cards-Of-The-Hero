import { describe, expect, it } from "vitest";
import { availableRooms, currentRoom, nodeAt, type RunState } from "../src/engine";
import { content } from "../src/data";
import { chooseAction } from "../src/tools/bot";
import { App } from "../src/ui/app";
import {
  CAMP_REST, CAMP_UPGRADE, UPGRADE_CANCEL, UPGRADE_CONFIRM, DECK_CLOSE, REWARD_DECK, EVENT_CONTINUE, GRID, MAP_POTION, MAP_RELIC, REWARD_RELIC_TAKE, TREASURE_TAKE, TREASURE_BUTTON, TREASURE_CHEST, eventOptionRect, REWARD_POTION, REWARD_RELIC, REWARD_SKIP, SHOP_LEAVE, SHOP_REMOVE, gridRect,
  maxScrollRows, mapNodeAt, nodeCenter, definirRolagemDoMapa, rolagemAlvoDoMapa, nodeRect, potionChipRect, relicBarRect, rewardCardRect, shopCardRect, shopPotionRect,
  shopRelicRect,
} from "../src/ui/layout";
const HP_GUERREIRO = content.characters["guerreiro"]!.maxHp;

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
  app.pularFalas(); app.update(100_000);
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
    expect(app.game.state.player.hp).toBe(HP_GUERREIRO);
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
    expect([app.run.fights, app.run.hp, app.run.position]).toEqual([0, HP_GUERREIRO, null]);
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
    expect(app.infoLines()[0]).toContain(`recupera ${Math.floor(HP_GUERREIRO * 0.3)} de vida`);
    app.pointerDown(...at(CAMP_REST));
    expect(app.run.hp).toBe(40 + Math.floor(HP_GUERREIRO * 0.3));
    expect(app.screen).toBe("map");

    const b = campApp();
    b.run.hp = 70;
    b.keyDown("r");
    expect(b.run.hp).toBe(Math.min(HP_GUERREIRO, 70 + Math.floor(HP_GUERREIRO * 0.3)));
  });

  it("melhorar: escolhe a carta, mostra a prévia e só confirma no botão", () => {
    const app = campApp();
    const hp = app.run.hp;
    app.pointerDown(...at(CAMP_UPGRADE));
    expect(app.upgrading).toBe(true);
    const g0 = at(gridRect(0));
    app.pointerMove(...g0);
    expect(app.infoLines()[0]).toContain("Golpe → Golpe+");
    app.pointerDown(...g0);
    expect(app.upgradeAlvo).toBe(0);
    expect(app.run.deck[0]!.id).toBe("golpe");
    expect(app.screen).toBe("campfire");
    app.pointerDown(...at(UPGRADE_CANCEL));
    expect(app.upgradeAlvo).toBeNull();
    expect(app.upgrading).toBe(true);
    expect(app.run.deck[0]!.id).toBe("golpe");
    app.pointerDown(...g0);
    app.keyDown("Escape");
    expect(app.upgradeAlvo).toBeNull();
    expect(app.upgrading).toBe(true);
    app.pointerDown(...g0);
    app.pointerMove(...at(UPGRADE_CONFIRM));
    expect(app.hoverUpgrade).toBe("confirm");
    app.pointerDown(...at(UPGRADE_CONFIRM));
    expect(app.run.deck[0]!.id).toBe("golpe+");
    expect(app.screen).toBe("map");
    expect(app.run.hp).toBe(hp);
  });

  it("no evento, melhorar também pede confirmação; remover continua no clique", () => {
    const app = newApp();
    app.run.phase = "event";
    app.run.event = { id: "forja-abandonada", chosen: 0, prompt: { type: "upgradeCard" }, rest: [], log: [], done: false };
    app.pointerDown(...at(gridRect(0)));
    expect(app.upgradeAlvo).toBe(0);
    expect(app.run.deck[0]!.id).toBe("golpe");
    app.keyDown("Enter");
    expect(app.run.deck[0]!.id).toBe("golpe+");
    expect(app.upgradeAlvo).toBeNull();
    expect(app.run.event!.done).toBe(true);

    const remover = newApp();
    remover.run.phase = "event";
    remover.run.event = { id: "forja-abandonada", chosen: 1, prompt: { type: "removeCard", left: 1 }, rest: [], log: [], done: false };
    const n = remover.run.deck.length;
    remover.pointerDown(...at(gridRect(0)));
    expect(remover.upgradeAlvo).toBeNull();
    expect(remover.run.deck.length).toBe(n - 1);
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

  it("o chefe mostra a recompensa própria; resolver a carta leva ao ato 2, com 30% de cura e o mesmo baralho", () => {
    const app = newApp();
    app.run = { ...app.run, hp: 20 };
    const gold = app.run.gold;
    const boss = app.run.map.floors[11]![0]!;
    app.run = { ...app.run, position: { floor: 12, index: 0 }, path: [{ floor: 12, index: 0 }], phase: "combat" } as RunState;
    (app as unknown as { afterChange(b: string): void }).afterChange("map");
    expect(app.game.encounter).toBe(boss.encounter);
    winFight(app);
    const left = app.game.state.player.hp;
    app.pointerDown(5, 5);
    expect(app.screen).toBe("reward");
    expect(app.run.hp).toBe(Math.min(HP_GUERREIRO, left + Math.floor(HP_GUERREIRO * 0.3))); // 30% da vida máxima, arredondado para baixo
    expect(app.run.reward!.cards.every((id) => content.cards[id]!.rarity === "rare")).toBe(true);
    expect(app.run.reward!.gold).toBeGreaterThanOrEqual(60);
    expect(app.run.gold).toBe(gold + app.run.reward!.gold);
    app.keyDown("1");
    expect(app.screen).toBe("map");
    expect(app.run.act).toBe(2);
    expect(app.run.deck).toHaveLength(11);
    expect(app.infoLines()[0]).toBe("Ato 2: Catacumbas. Escolha a sala do andar 1");
    expect(availableRooms(app.run)).toEqual(app.run.map.floors[0]);
    expect(app.run.map.floors).toHaveLength(14);
  });

  it("vencer o chefe do último ato vai direto à vitória, sem recompensa", () => {
    const app = newApp();
    const run = app.run;
    const floors = run.nextMaps[1]!.floors.length;
    app.run = {
      ...run, act: 3, map: run.nextMaps[1]!, nextMaps: [], position: { floor: floors, index: 0 },
      path: [{ floor: floors, index: 0 }], phase: "combat",
    } as RunState;
    (app as unknown as { afterChange(b: string): void }).afterChange("map");
    expect(app.game.encounter).toBe("dragao-do-cume");
    winFight(app);
    app.pointerDown(5, 5);
    expect(app.screen).toBe("epilogo"); // o epílogo vem antes da tela de vitória
    app.pointerDown(5, 5); // epílogo do herói
    app.pointerDown(5, 5); // linha final
    expect(app.screen).toBe("won");
    expect(app.run.reward).toBeNull();
    expect(app.infoLines()[0]).toContain("Dragão do Cume");
  });

  it("na vitória, um clique inicia uma run nova", () => {
    const app = newApp();
    const run = app.run;
    const floors = run.nextMaps[1]!.floors.length;
    app.run = {
      ...run, act: 3, map: run.nextMaps[1]!, nextMaps: [], position: { floor: floors, index: 0 },
      path: [{ floor: floors, index: 0 }], phase: "combat",
    } as RunState;
    (app as unknown as { afterChange(b: string): void }).afterChange("map");
    winFight(app);
    app.pointerDown(5, 5);
    expect(app.screen).toBe("epilogo"); // o epílogo vem antes da tela de vitória
    app.pointerDown(5, 5); // epílogo do herói
    app.pointerDown(5, 5); // linha final
    expect(app.screen).toBe("won");
    app.pointerDown(100, 100);
    expect(app.screen).toBe("map");
    expect(app.run.act).toBe(1);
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

describe("ato 1 inteiro jogado pela tela, de sala em sala", () => {
  it("do andar 1 ao chefe clicando no mapa (combates, eventos, tesouros, lojas, fogueiras), até o ato 2", () => {
    const app = newApp(9);
    let steps = 0;
    let bossPath: { floor: number }[] = [];
    const screen = () => app.screen as string;
    while (app.run.act === 1 && steps++ < 200) {
      if (screen() === "map") {
        const rooms = availableRooms(app.run);
        const room = rooms.find((n) => n.type === "combat") ?? rooms[0]!;
        clickRoom(app, room.floor, room.index);
        if (room.type === "boss") bossPath = app.run.path;
      } else if (screen() === "combat") {
        winFight(app);
        app.pointerDown(5, 5);
      } else if (screen() === "reward") app.keyDown("s");
      else if (screen() === "campfire") app.keyDown("r");
      else if (screen() === "shop") app.keyDown("Escape");
      else if (screen() === "treasure") app.keyDown("Enter");
      else if (screen() === "event") {
        const ev = app.run.event!;
        if (ev.chosen === null) app.keyDown(String(content.events[ev.id]!.options.length)); // a última escolha: não fazer nada
        else app.keyDown("Enter");
      }
    }
    expect(app.run.act).toBe(2);
    expect(app.screen).toBe("map");
    expect(bossPath.map((p) => p.floor)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
});

describe("rolagem do baralho na fogueira", () => {
  it("rola por linhas, sem passar dos limites", () => {
    // Grade de 7 colunas x 2 linhas (14 cartas à vista): 30 cartas ocupam 5 linhas, então 3 de rolagem.
    expect(GRID.cols * GRID.rows).toBe(14);
    expect(maxScrollRows(30)).toBe(3);
    expect(maxScrollRows(14)).toBe(0);
    expect(maxScrollRows(15)).toBe(1);
    expect(maxScrollRows(10)).toBe(0);
  });
});

describe("layout do mapa", () => {
  const sizes = [3, 2, 4, 3, 2, 3, 4, 2, 3, 3, 2, 1];

  it("o andar 1 fica à esquerda e o chefe à direita; com a rolagem, a sala atual e a próxima sempre aparecem", () => {
    expect(nodeCenter(1, 0, 2).x).toBeLessThan(nodeCenter(12, 0, 1).x);
    for (let atual = 0; atual < 12; atual++) {
      definirRolagemDoMapa(rolagemAlvoDoMapa(12, atual));
      for (const f of [atual, atual + 1]) {
        if (f < 1) continue;
        const r = nodeRect(f, 0, sizes[f - 1]!);
        expect(r.x, `andar ${f} (atual ${atual})`).toBeGreaterThanOrEqual(0);
        expect(r.x + r.w).toBeLessThanOrEqual(480);
        expect(r.y).toBeGreaterThanOrEqual(16); // abaixo da barra de status
        expect(r.y + r.h).toBeLessThanOrEqual(270);
      }
    }
    definirRolagemDoMapa(0);
  });

  it("as salas de um andar não se sobrepõem e os andares estão separados", () => {
    for (let f = 1; f <= 12; f++) {
      const n = sizes[f - 1]!;
      for (let i = 1; i < n; i++) expect(nodeRect(f, i, n).y).toBeGreaterThan(nodeRect(f, i - 1, n).y + 14);
      if (f > 1) expect(nodeRect(f, 0, n).x).toBeGreaterThan(nodeRect(f - 1, 0, sizes[f - 2]!).x + 14);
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

// ---------- loja ----------

/** Põe a run no andar anterior à primeira loja do mapa e clica nela: a tela da loja abre. */
function toShop(app: App, mutate: (r: RunState) => RunState = (r) => r): void {
  const run = app.run;
  const shop = run.map.floors.flat().find((n) => n.type === "shop")!;
  const parent = run.map.floors[shop.floor - 2]!.find((p) => p.next.includes(shop.index))!;
  const pos = { floor: parent.floor, index: parent.index };
  app.run = mutate({ ...run, position: pos, path: [pos], gold: 500 });
  clickRoom(app, shop.floor, shop.index);
  expect(app.screen).toBe("shop");
}

describe("tela da loja", () => {
  it("clicar numa sala de loja do mapa abre a loja, e o mapa mostra o tipo", () => {
    const app = newApp(3);
    const shop = app.run.map.floors.flat().find((n) => n.type === "shop")!;
    const c = nodeCenter(shop.floor, shop.index, app.run.map.floors[shop.floor - 1]!.length);
    app.pointerMove(c.x, c.y);
    expect(app.infoLines()[0]).toBe(`Andar ${shop.floor}: Loja`);
    toShop(app);
    expect(app.run.shop!.cards).toHaveLength(5);
    expect(app.infoLines()[0]).toContain("Loja");
  });

  it("clicar numa carta compra: ouro desce, a carta entra no baralho, e o item fica vendido", () => {
    const app = newApp(3);
    toShop(app);
    const item = app.run.shop!.cards[2]!;
    app.pointerDown(...at(shopCardRect(2)));
    expect(app.run.gold).toBe(500 - item.price);
    expect(app.run.deck).toHaveLength(11);
    expect(app.run.deck.at(-1)!.id).toBe(item.id);
    app.pointerDown(...at(shopCardRect(2)));
    expect(app.infoLines()).toEqual(["Este item já foi vendido"]);
    expect(app.run.deck).toHaveLength(11);
  });

  it("passar o mouse mostra nome, preço e efeito; sem ouro avisa", () => {
    const app = newApp(3);
    toShop(app, (r) => r);
    const item = app.run.shop!.cards[0]!;
    app.pointerMove(...at(shopCardRect(0)));
    expect(app.infoLines()[0]).toContain(`${item.price} de ouro`);
    app.run.gold = 1;
    expect(app.infoLines()[0]).toContain("ouro insuficiente");
    const relic = app.run.shop!.relics[0]!;
    app.pointerMove(...at(shopRelicRect(0)));
    expect(app.infoLines()[0]).toContain(content.relics[relic.id]!.name);
    expect(app.infoLines()[1]).toBe(content.relics[relic.id]!.description);
  });

  it("ouro insuficiente: o aviso vem do motor e nada muda", () => {
    const app = newApp(3);
    toShop(app);
    app.run.gold = 20;
    app.pointerDown(...at(shopCardRect(0)));
    expect(app.infoLines()[0]).toMatch(/Ouro insuficiente/);
    expect(app.run.gold).toBe(20);
    expect(app.run.deck).toHaveLength(10);
    app.pointerDown(...at(shopRelicRect(1)));
    expect(app.infoLines()[0]).toMatch(/Ouro insuficiente/);
  });

  it("relíquia comprada aparece na barra e mostra o efeito ao passar o mouse", () => {
    const app = newApp(3);
    toShop(app);
    const item = app.run.shop!.relics[0]!;
    app.pointerDown(...at(shopRelicRect(0)));
    expect(app.run.relics).toEqual(["ombreira-do-veterano", item.id]);
    app.pointerMove(...at(relicBarRect(1)));
    expect(app.infoLines()).toEqual([content.relics[item.id]!.name, content.relics[item.id]!.description]);
    app.pointerMove(...at(relicBarRect(0)));
    expect(app.infoLines()[0]).toBe("Ombreira do Veterano");
  });

  it("poção: compra com espaço livre; com os 3 espaços cheios, o motor recusa e o ouro fica", () => {
    const app = newApp(3);
    toShop(app);
    app.pointerDown(...at(shopPotionRect(0)));
    expect(app.run.potions).toHaveLength(1);
    app.run.potions = ["pocao-de-cura", "pocao-de-escudo", "frasco-de-fogo"];
    const gold = app.run.gold;
    app.pointerDown(...at(shopPotionRect(1)));
    expect(app.infoLines()).toEqual(["Espaços de poção cheios"]);
    expect(app.run.gold).toBe(gold);
    // descartar libera espaço
    app.pointerMove(...at(potionChipRect(0, "shop")));
    app.pointerDown(...at(potionChipRect(0, "shop")));
    expect(app.run.potions).toHaveLength(2);
    app.pointerDown(...at(shopPotionRect(1)));
    expect(app.run.potions).toHaveLength(3);
  });

  it("remover: botão → escolher a carta → paga 75, e a próxima remoção custa 100", () => {
    const app = newApp(3);
    toShop(app);
    app.pointerMove(...at(SHOP_REMOVE));
    expect(app.infoLines()[0]).toContain("75 de ouro");
    app.pointerDown(...at(SHOP_REMOVE));
    expect(app.removing).toBe(true);
    app.pointerMove(...at(gridRect(0)));
    expect(app.infoLines()[0]).toContain("Remover Golpe por 75");
    const uid = app.run.deck[0]!.uid;
    app.pointerDown(...at(gridRect(0)));
    // O clique só abre a confirmação (a carta e o preço); nada sai ainda.
    expect(app.removing).toBe(true);
    expect(app.upgradeAlvo).toBe(0);
    expect(app.run.deck).toHaveLength(10);
    app.pointerDown(...at(UPGRADE_CANCEL));
    expect(app.upgradeAlvo).toBeNull();
    expect(app.run.deck).toHaveLength(10);
    app.pointerDown(...at(gridRect(0)));
    app.pointerDown(...at(UPGRADE_CONFIRM));
    expect(app.removing).toBe(false);
    expect(app.run.deck).toHaveLength(9);
    expect(app.run.deck.some((c) => c.uid === uid)).toBe(false);
    expect(app.run.gold).toBe(425);
    app.keyDown("r");
    expect(app.infoLines()[0]).toContain("100 de ouro");
  });

  it("remover sem ouro: avisa; Esc e clique direito cancelam a escolha", () => {
    const app = newApp(3);
    toShop(app);
    app.run.gold = 74;
    app.keyDown("r");
    app.pointerDown(...at(gridRect(1)));
    app.pointerDown(...at(UPGRADE_CONFIRM));
    expect(app.infoLines()[0]).toMatch(/Ouro insuficiente \(custa 75/);
    expect(app.run.deck).toHaveLength(10);
    app.keyDown("r");
    app.keyDown("Escape");
    expect(app.removing).toBe(false);
    expect(app.screen).toBe("shop"); // o Esc só fecha a escolha; sair é outro Esc
    app.keyDown("r");
    app.pointerDown(5, 5, 2);
    expect(app.removing).toBe(false);
  });

  it("sair: botão, Esc ou L voltam ao mapa, com a posição da loja", () => {
    for (const how of ["click", "esc", "l"]) {
      const app = newApp(3);
      toShop(app);
      const pos = app.run.position;
      if (how === "click") app.pointerDown(...at(SHOP_LEAVE));
      else app.keyDown(how === "esc" ? "Escape" : "l");
      expect(app.screen).toBe("map");
      expect(app.run.shop).toBeNull();
      expect(app.run.position).toEqual(pos);
      expect(availableRooms(app.run).every((n) => n.floor === pos!.floor + 1)).toBe(true);
    }
  });

  it("teclas 1-5 compram cartas, 6-7 relíquias, 8-9 poções", () => {
    const app = newApp(3);
    toShop(app);
    app.keyDown("1");
    app.keyDown("6");
    app.keyDown("8");
    const s = app.run.shop!;
    expect([s.cards[0]!.sold, s.relics[0]!.sold, s.potions[0]!.sold]).toEqual([true, true, true]);
    expect(app.run.deck).toHaveLength(11);
    expect(app.run.relics).toHaveLength(2);
    expect(app.run.potions).toHaveLength(1);
  });

  it("o estoque é o mesmo da run (mesma semente, mesma loja), mesmo saindo e entrando pelo mapa", () => {
    const a = newApp(8), b = newApp(8);
    toShop(a);
    toShop(b);
    expect(a.run.shop).toEqual(b.run.shop);
  });
});

describe("recompensa de elite na tela", () => {
  it("a elite mostra a relíquia nova, com o efeito ao passar o mouse, e ela já está na barra", () => {
    const app = newApp(3);
    const elite = app.run.map.floors.flat().find((n) => n.type === "elite")!;
    const parent = app.run.map.floors[elite.floor - 2]!.find((p) => p.next.includes(elite.index))!;
    const pos = { floor: parent.floor, index: parent.index };
    app.run = { ...app.run, position: pos, path: [pos] };
    clickRoom(app, elite.floor, elite.index);
    expect(app.screen).toBe("combat");
    winFight(app);
    app.pointerDown(5, 5);
    expect(app.screen).toBe("reward");
    const id = app.run.reward!.relic!;
    expect(id).toBeTruthy();
    expect(app.run.relics).not.toContain(id); // ela só entra na run se for pega
    expect(app.relicOffered).toBe(true);
    app.pointerMove(...at(REWARD_RELIC));
    expect(app.hoverButton).toBe("relic");
    expect(app.infoLines()).toEqual([`Relíquia: ${content.relics[id]!.name}`, content.relics[id]!.description ?? ""]);
    app.pointerDown(...at(REWARD_RELIC_TAKE)); // o botão Pegar
    expect(app.run.relics).toContain(id);
    expect(app.relicOffered).toBe(false);
    app.keyDown("s");
    expect(app.screen).toBe("map");
    expect(app.run.relics).toContain(id);
  });

  /** Vence a primeira elite do mapa e chega à recompensa; devolve o id da relíquia oferecida. */
  function eliteVencida() {
    const app = newApp(3);
    const elite = app.run.map.floors.flat().find((n) => n.type === "elite")!;
    const parent = app.run.map.floors[elite.floor - 2]!.find((p) => p.next.includes(elite.index))!;
    const pos = { floor: parent.floor, index: parent.index };
    app.run = { ...app.run, position: pos, path: [pos] };
    clickRoom(app, elite.floor, elite.index);
    winFight(app);
    app.pointerDown(5, 5);
    return { app, id: app.run.reward!.relic! };
  }

  it("pelo teclado: R pega na recompensa e também no mapa, depois de pular a carta", () => {
    const a = eliteVencida();
    a.app.keyDown("r");
    expect(a.app.run.relics).toContain(a.id);
    const b = eliteVencida();
    b.app.keyDown("s"); // pulou a carta: já no mapa, a relíquia continua oferecida
    expect(b.app.screen).toBe("map");
    expect(b.app.relicOffered).toBe(true);
    b.app.pointerMove(...at(MAP_RELIC));
    expect(b.app.hoverButton).toBe("relic");
    b.app.keyDown("r");
    expect(b.app.run.relics).toContain(b.id);
    expect(b.app.relicOffered).toBe(false);
  });

  it("seguir para a próxima sala sem pegar deixa a relíquia para trás", () => {
    const { app, id } = eliteVencida();
    app.keyDown("s");
    const sala = availableRooms(app.run)[0]!;
    clickRoom(app, sala.floor, sala.index);
    expect(app.run.relics).not.toContain(id);
    expect(app.relicOffered).toBe(false);
  });
});

describe("combate com poções e relíquias da run", () => {
  it("o combate recebe as relíquias e poções da run, e a poção usada some da run ao vencer", () => {
    const app = newApp(3);
    app.run = { ...app.run, potions: ["pocao-de-escudo", "pocao-de-energia"], relics: ["ombreira-do-veterano", "amuleto-de-bronze"] };
    enter(app, "combat");
    expect(app.game.state.relics).toEqual(["ombreira-do-veterano", "amuleto-de-bronze"]);
    expect(app.game.state.player.block).toBe(8);
    app.update(100_000); // termina a animação de abertura
    app.keyDown("z");
    app.update(100_000);
    expect(app.game.state.potions).toEqual(["pocao-de-energia"]);
    winFight(app);
    app.pointerDown(5, 5);
    expect(app.run.potions).toEqual(["pocao-de-energia"]);
  });

  it("a Medalha de Ferro cura 6 ao vencer, e a run guarda a vida", () => {
    const app = newApp(3);
    app.run = { ...app.run, hp: 40, relics: ["medalha-de-ferro"] };
    enter(app, "combat");
    winFight(app);
    const hp = app.game.state.player.hp;
    app.pointerDown(5, 5);
    expect(app.run.hp).toBe(hp);
    expect(hp).toBeGreaterThanOrEqual(46 - 20); // 40 menos o dano da luta, mais 6 (nunca passa de 92)
  });
});

// ---------- evento e tesouro ----------

/** Põe a run no andar anterior à primeira sala do tipo e clica nela. Se `eventId` vier, força aquele evento. */
function toRoom(app: App, type: "event" | "treasure", eventId?: string, mutate: (r: RunState) => RunState = (r) => r): void {
  const run = app.run;
  const node = run.map.floors.flat().find((n) => n.type === type)!;
  const parent = run.map.floors[node.floor - 2]!.find((p) => p.next.includes(node.index))!;
  const pos = { floor: parent.floor, index: parent.index };
  app.run = mutate({ ...run, position: pos, path: [pos] });
  clickRoom(app, node.floor, node.index);
  expect(app.screen).toBe(type);
  if (eventId) app.run = { ...app.run, event: { ...app.run.event!, id: eventId } };
}

describe("tela de evento", () => {
  it("abrir uma sala '?' mostra o evento da semente; passar o mouse mostra o custo e o benefício", () => {
    const app = newApp(4);
    toRoom(app, "event");
    const def = content.events[app.run.event!.id]!;
    app.pointerMove(...at(eventOptionRect(0)));
    expect(app.hoverOption).toBe(0);
    expect(app.infoLines()[0]).toBe(def.options[0]!.description);
    app.pointerMove(0, 0);
    expect(app.infoLines()[0]).toContain("Escolha");
  });

  it("clicar numa escolha aplica o efeito; Continuar volta ao mapa", () => {
    const app = newApp(4);
    toRoom(app, "event", "estatua-dourada");
    app.pointerDown(...at(eventOptionRect(0)));
    expect(app.run.gold).toBe(99 + 60);
    expect(app.run.deck.map((c) => c.id)).toContain("corrosao");
    expect(app.run.event!.done).toBe(true);
    expect(app.run.event!.log).toEqual(["Ganhou 60 de ouro.", "Recebeu Corrosão."]);
    app.pointerMove(...at(EVENT_CONTINUE));
    app.pointerDown(...at(EVENT_CONTINUE));
    expect(app.screen).toBe("map");
    expect(app.run.event).toBeNull();
  });

  it("as teclas 1-3 escolhem e Enter continua; escolha bloqueada mostra o motivo e não faz nada", () => {
    const app = newApp(4);
    toRoom(app, "event", "mercador-perdido", (r) => ({ ...r, gold: 10 }));
    app.pointerMove(...at(eventOptionRect(0)));
    expect(app.infoLines()[1]).toMatch(/Ouro insuficiente/);
    app.keyDown("1");
    expect(app.infoLines()).toEqual([expect.stringMatching(/Ouro insuficiente/)]);
    expect(app.run.event!.chosen).toBeNull();
    app.keyDown("3");
    expect(app.run.event!.done).toBe(true);
    app.keyDown("Enter");
    expect(app.screen).toBe("map");
  });

  it("remover carta: escolher no baralho; o preço do evento não existe, só a carta", () => {
    const app = newApp(4);
    toRoom(app, "event", "fonte-misteriosa");
    app.keyDown("2");
    expect(app.run.event!.prompt).toEqual({ type: "removeCard", left: 1 });
    app.pointerMove(...at(gridRect(0)));
    expect(app.hoverCard).toBe(0);
    expect(app.infoLines()[0]).toContain("clique para remover");
    app.pointerDown(...at(gridRect(0)));
    expect(app.run.deck).toHaveLength(9);
    expect(app.run.event!.done).toBe(true);
  });

  it("melhorar carta: passar o mouse ou selecionar pelo teclado mostra a prévia (antes → depois), e Enter melhora", () => {
    const app = newApp(4);
    toRoom(app, "event", "forja-abandonada");
    app.run = { ...app.run, deck: app.run.deck.map((c, i) => (i === 0 ? { ...c, id: "golpe+" } : c)) };
    app.keyDown("1");
    app.pointerMove(...at(gridRect(1)));
    const antes = content.cards[app.run.deck[1]!.id]!;
    const depois = content.cards[`${antes.id}+`]!;
    expect(app.infoLines()[0]).toBe(`${antes.name} → ${depois.name}`);
    expect(app.infoLines()[1]).toBe(depois.description ?? expect.any(String));
    app.keyDown("ArrowLeft"); // teclado: seleciona a anterior (já melhorada)
    expect(app.hoverCard).toBe(0);
    expect(app.infoLines()[0]).toMatch(/não pode ser melhorada/);
    app.keyDown("Enter");
    expect(app.run.event!.done).toBe(false);
    app.keyDown("ArrowRight");
    expect(app.infoLines()[0]).toBe(`${antes.name} → ${depois.name}`);
    app.keyDown("Enter");
    expect(app.upgradeAlvo).toBe(1);
    expect(app.run.deck[1]!.id).toBe(antes.id);
    app.keyDown("Enter");
    expect(app.run.deck[1]!.id).toBe(depois.id);
    expect(app.run.event!.done).toBe(true);
  });

  it("melhorar carta: só as que têm melhoria; clicar numa já melhorada é recusado", () => {
    const app = newApp(4);
    toRoom(app, "event", "forja-abandonada");
    app.run = { ...app.run, deck: app.run.deck.map((c, i) => (i === 0 ? { ...c, id: "golpe+" } : c)) };
    app.keyDown("1");
    expect(app.run.hp).toBe(HP_GUERREIRO - 8);
    app.pointerDown(...at(gridRect(0)));
    expect(app.infoLines()[0]).toMatch(/não pode ser melhorada/);
    expect(app.run.event!.done).toBe(false);
    app.pointerDown(...at(gridRect(1)));
    expect(app.upgradeAlvo).toBe(1);
    expect(app.run.deck[1]!.id).toBe("golpe");
    app.pointerDown(...at(UPGRADE_CONFIRM));
    expect(app.run.deck[1]!.id).toBe("golpe+");
    expect(app.run.event!.done).toBe(true);
  });

  it("Biblioteca: as 3 cartas oferecidas aparecem em tamanho grande; clique ou teclas 1-3 escolhem", () => {
    const app = newApp(4);
    toRoom(app, "event", "biblioteca-velha");
    app.keyDown("1");
    const prompt = app.run.event!.prompt as { cards: string[] };
    expect(prompt.cards).toHaveLength(3);
    app.pointerMove(...at(rewardCardRect(2, 3, "evento")));
    expect(app.hoverCard).toBe(2);
    expect(app.infoLines()[0]).toContain(content.cards[prompt.cards[2]!]!.name);
    app.pointerDown(...at(rewardCardRect(2, 3, "evento")));
    expect(app.run.deck.at(-1)!.id).toBe(prompt.cards[2]);
    expect(app.run.event!.done).toBe(true);
  });

  it("Goblins: lutar abre o combate da Dupla de Goblins; vencer dá a recompensa de 40 de ouro com 4 cartas", () => {
    const app = newApp(4);
    toRoom(app, "event", "acampamento-de-goblins");
    app.keyDown("1");
    expect(app.screen).toBe("combat");
    expect(app.game.encounter).toBe("dupla-de-goblins");
    winFight(app);
    app.pointerDown(5, 5);
    expect(app.screen).toBe("reward");
    expect(app.run.reward!.gold).toBe(40);
    expect(app.run.reward!.cards).toHaveLength(4);
    app.keyDown("s");
    expect(app.screen).toBe("map");
    expect(app.run.eventFight).toBeNull();
  });

  it("a rolagem do baralho vale também nas decisões do evento", () => {
    const app = newApp(4);
    toRoom(app, "event", "fonte-misteriosa", (r) => ({ ...r, deck: [...r.deck, ...r.deck, ...r.deck] }));
    app.keyDown("2");
    app.wheel(1);
    expect(app.scroll).toBe(1);
    for (let i = 0; i < 10; i++) app.wheel(1);
    expect(app.scroll).toBe(maxScrollRows(30));
    app.keyDown("ArrowUp");
    expect(app.scroll).toBe(maxScrollRows(30) - 1);
  });
});

describe("tela de tesouro", () => {
  it("o baú começa fechado; clicar (ou Enter) abre e mostra o prêmio; de novo sai", () => {
    const app = newApp(2);
    toRoom(app, "treasure");
    expect(app.run.treasure!.opened).toBe(false);
    expect(app.infoLines()[0]).toContain("baú fechado");
    app.pointerMove(...at(TREASURE_CHEST));
    expect(app.hoverButton).toBe("skip");
    app.pointerDown(...at(TREASURE_CHEST));
    const t = app.run.treasure!;
    expect(t.opened).toBe(true);
    expect(t.relic !== null || (t.gold >= 25 && t.gold <= 40)).toBe(true);
    expect(app.run.gold).toBe(99 + t.gold);
    expect(app.infoLines()[0]).toContain("continuar");
    app.pointerDown(...at(TREASURE_BUTTON));
    expect(app.screen).toBe("map");
    expect(app.run.treasure).toBeNull();
  });

  it("baú com relíquia: Pegar (R ou botão) a leva; Enter sem pegar diz 'Seguir sem a relíquia' e a deixa no baú", () => {
    const novo = () => {
      const app = newApp(2);
      toRoom(app, "treasure");
      app.run = { ...app.run, treasure: { opened: true, gold: 0, relic: "ampulheta", relicTaken: false } };
      return app;
    };
    const a = novo();
    expect(a.relicOffered).toBe(true);
    a.pointerMove(...at(TREASURE_TAKE));
    expect(a.hoverButton).toBe("relic");
    expect(a.infoLines()[0]).toContain("Ampulheta");
    a.pointerDown(...at(TREASURE_TAKE));
    expect(a.run.relics).toContain("ampulheta");
    expect(a.relicOffered).toBe(false);
    const b = novo();
    b.keyDown("r");
    expect(b.run.relics).toContain("ampulheta");
    const c = novo();
    c.keyDown("Enter"); // sai sem pegar, sem confirmação
    expect(c.screen).toBe("map");
    expect(c.run.relics).not.toContain("ampulheta");
  });

  it("Enter abre e Enter sai", () => {
    const app = newApp(2);
    toRoom(app, "treasure");
    app.keyDown("Enter");
    expect(app.run.treasure!.opened).toBe(true);
    app.keyDown("Enter");
    expect(app.screen).toBe("map");
  });
});

describe("mapa dos atos 2 e 3 na tela", () => {
  it("14 e 15 andares rolam na horizontal, sem sobrepor salas, e o chefe aparece no fim", () => {
    for (const floors of [12, 14, 15]) {
      const sizes = Array.from({ length: floors }, (_, i) => (i === floors - 1 ? 1 : 4));
      expect(nodeCenter(1, 0, 4, floors).x).toBeLessThan(nodeCenter(floors, 0, 1, floors).x);
      definirRolagemDoMapa(rolagemAlvoDoMapa(floors, floors - 1));
      expect(nodeRect(floors, 0, 1, floors).x + nodeRect(floors, 0, 1, floors).w).toBeLessThanOrEqual(480);
      definirRolagemDoMapa(0);
      for (let f = 1; f <= floors; f++) {
        const r = nodeRect(f, 0, sizes[f - 1]!, floors);
        expect(r.y).toBeGreaterThanOrEqual(16);
        expect(r.y + r.h).toBeLessThanOrEqual(270);
        if (f > 1) expect(r.x - (nodeRect(f - 1, 0, sizes[f - 2]!, floors).x + nodeRect(f - 1, 0, sizes[f - 2]!, floors).w)).toBeGreaterThanOrEqual(1); // sem sobrepor a sala do andar anterior
      }
    }
  });

  it("clicar nas salas do ato 2 funciona com o espaçamento novo", () => {
    const app = newApp(4);
    const run = app.run;
    app.run = { ...run, act: 2, map: run.nextMaps[0]!, nextMaps: [run.nextMaps[1]!] };
    const sizes = app.run.map.floors.map((f) => f.length);
    expect(mapNodeAt(sizes, ...at(nodeRect(1, 0, sizes[0]!, 14)))).toEqual({ floor: 1, index: 0 });
    expect(mapNodeAt(sizes, ...at(nodeRect(14, 0, 1, 14)))).toEqual({ floor: 14, index: 0 });
    const c = nodeCenter(1, 0, sizes[0]!, 14);
    app.pointerDown(c.x, c.y);
    expect(app.screen).not.toBe("map");
    expect(app.run.position).toEqual({ floor: 1, index: 0 });
  });
});

describe("sala sob o mouse num mapa que mudou", () => {
  it("trocar de ato ou de run com o mouse parado num andar que não existe mais não quebra a tela", () => {
    const app = newApp();
    app.hoverRoom = { floor: 12, index: 3 }; // sala do mapa anterior que o novo mapa não tem
    expect(() => app.infoLines()).not.toThrow();
    expect(app.infoLines()[0]).toMatch(/Escolha a sala/);
    // Ao mudar de ato (ou começar outra run) o destaque some.
    app.hoverRoom = { floor: 12, index: 3 };
    (app as unknown as { afterChange(b: string): void }).afterChange("reward");
    expect(app.hoverRoom).toBeNull();
  });
});

describe("ver o baralho e quantas cartas já tem, na hora de escolher a recompensa", () => {
  it("o botão (ou a tecla D) abre a lista do baralho e fecha de novo, sem escolher nada", () => {
    const app = newApp();
    toReward(app);
    expect(app.viewingDeck).toBe(false);
    app.pointerMove(...at(REWARD_DECK));
    expect(app.hoverButton).toBe("deck");
    app.pointerDown(...at(REWARD_DECK));
    expect(app.viewingDeck).toBe(true);
    expect(app.screen).toBe("reward");
    app.pointerDown(...at(DECK_CLOSE));
    expect(app.viewingDeck).toBe(false);
    app.keyDown("d");
    expect(app.viewingDeck).toBe(true);
    app.keyDown("Escape"); // fecha a lista, não pula a carta
    expect(app.viewingDeck).toBe(false);
    expect(app.screen).toBe("reward");
    expect(app.run.reward!.resolved).toBe(false);
  });

  it("com a lista aberta, números e cliques nas cartas não escolhem a recompensa", () => {
    const app = newApp();
    toReward(app);
    const deck = app.run.deck.length;
    app.keyDown("d");
    app.keyDown("1");
    app.keyDown("s");
    app.pointerDown(...at(rewardCardRect(0, 3)));
    expect(app.screen).toBe("reward");
    expect(app.run.deck).toHaveLength(deck);
    app.keyDown("d");
    app.keyDown("1");
    expect(app.run.deck).toHaveLength(deck + 1); // depois de fechar, a escolha volta a valer
  });

  it("passar o mouse numa carta da lista mostra o texto dela; o título conta as cartas", () => {
    const app = newApp();
    toReward(app);
    app.keyDown("d");
    expect(app.infoLines()[0]).toContain(`${app.run.deck.length} cartas`);
    app.pointerMove(...at(gridRect(0)));
    expect(app.hoverCard).toBe(0);
    expect(app.infoLines()[0]).toContain(content.cards[app.run.deck[0]!.id]!.name);
  });

  it("a lista rola quando o baralho passa de 14 cartas", () => {
    const app = newApp();
    toReward(app);
    for (let i = 0; i < 8; i++) app.run.deck.push({ uid: 900 + i, id: "golpe" });
    app.keyDown("d");
    app.wheel(1);
    expect(app.scroll).toBe(1);
    app.keyDown("ArrowUp");
    expect(app.scroll).toBe(0);
  });

  it("ownedCount conta as cópias da carta no baralho (a base e a melhorada)", () => {
    const app = newApp();
    expect(app.ownedCount("golpe")).toBe(4);
    expect(app.ownedCount("defesa")).toBe(5);
    expect(app.ownedCount("pancada")).toBe(0);
    app.run.deck[0]!.id = "golpe+";
    expect(app.ownedCount("golpe")).toBe(4); // a melhorada também conta
    app.run.deck.push({ uid: 777, id: "pancada" });
    expect(app.ownedCount("pancada")).toBe(1);
  });

  it("ownedUpgraded conta só as cópias melhoradas (selo \"x N no baralho (M melhorada)\")", () => {
    const app = newApp();
    expect(app.ownedUpgraded("golpe")).toBe(0);
    app.run.deck[0]!.id = "golpe+";
    expect(app.ownedUpgraded("golpe")).toBe(1);
    expect(app.ownedCount("golpe")).toBe(4);
  });

  it("a informação da carta oferecida avisa quando você já tem cópias", () => {
    const app = newApp();
    toReward(app);
    app.run.reward!.cards = ["golpe", "pancada", "golpe-pesado"];
    app.pointerMove(...at(rewardCardRect(0, 3)));
    expect(app.infoLines()[0]).toContain("você tem 4");
    app.pointerMove(...at(rewardCardRect(1, 3)));
    expect(app.infoLines()[0]).not.toContain("você tem");
  });

  it("a lista fecha sozinha ao sair da recompensa (e na Herança também existe)", () => {
    const app = newApp();
    toReward(app);
    app.keyDown("d");
    app.viewingDeck = true;
    (app as unknown as { afterChange(b: string): void }).afterChange("reward");
    expect(app.viewingDeck).toBe(false);
  });
});
