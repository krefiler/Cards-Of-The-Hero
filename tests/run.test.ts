import { describe, expect, it } from "vitest";
import {
  EngineError, availableRooms, buildContent, campfireHealAmount, claimCard, claimPotion, combatOptions, createCombat,
  chooseEventOption, createRun, currentRoom, discardPotion, enterRoom, finishCombat, leaveEvent, leaveShop, leaveTreasure, openChest, removeCard, restCampfire, skipCard, upgradeCard,
  upgradedId, type CombatState, type MapNode, type RunState,
} from "../src/engine";
import { content, rawContent } from "../src/data";
import { runBotRun } from "../src/tools/bot";
const HP_GUERREIRO = content.characters["guerreiro"]!.maxHp;

const newRun = (seed = 1) => createRun(content, { seed, character: "guerreiro" });

/** Primeira sala de um tipo no mapa. */
const roomOfType = (run: RunState, type: MapNode["type"]) => run.map.floors.flat().find((n) => n.type === type)!;

/** A run já dentro de uma sala (sem passar pelo mapa), para testar cada tipo de sala. */
function inRoom(run: RunState, type: MapNode["type"]): RunState {
  const room = roomOfType(run, type);
  const pos = { floor: room.floor, index: room.index };
  return { ...run, position: pos, path: [pos], phase: type === "rest" ? "campfire" : "combat" };
}

const fakeEnd = (hp: number, phase: "won" | "lost", encounter = "slime-verde"): CombatState => {
  const s = createCombat(content, { seed: 1, character: "guerreiro", encounter }).state;
  return { ...s, phase, player: { ...s.player, hp } };
};

const won = (run: RunState, hp = run.hp) => finishCombat(content, run, fakeEnd(hp, "won"));

describe("início da run", () => {
  it("começa no mapa, sem sala, com o baralho inicial, 92 de vida e 99 de ouro", () => {
    const run = newRun();
    expect(run.deck).toHaveLength(10);
    expect(new Set(run.deck.map((c) => c.uid)).size).toBe(10);
    expect([run.hp, run.maxHp, run.gold, run.phase, run.fights, run.position]).toEqual([HP_GUERREIRO, HP_GUERREIRO, 99, "map", 0, null]);
    expect(run.potions).toEqual([]);
    expect(run.map.floors).toHaveLength(12);
  });

  it("a mesma semente dá a mesma run (mapa incluído); semente diferente dá outro mapa", () => {
    expect(newRun(5)).toEqual(newRun(5));
    expect(newRun(5).map).not.toEqual(newRun(6).map);
  });

  it("personagem desconhecido é recusado", () => {
    expect(() => createRun(content, { seed: 1, character: "x" })).toThrow(EngineError);
  });

  it("o estado da run é JSON puro", () => {
    const run = newRun();
    expect(JSON.parse(JSON.stringify(run))).toEqual(run);
  });
});

describe("navegação no mapa", () => {
  it("o primeiro passo é uma das salas do andar 1; depois só as ligações da sala atual", () => {
    const run = newRun(3);
    expect(availableRooms(run)).toEqual(run.map.floors[0]);
    const next = enterRoom(content, run, 1);
    expect(next.position).toEqual({ floor: 1, index: 1 });
    expect(next.path).toEqual([{ floor: 1, index: 1 }]);
    expect(next.phase).toBe("combat");
    expect(availableRooms(next)).toEqual([]); // em combate não se escolhe sala
    const back = skipCard(won(next));
    const here = currentRoom(back)!;
    expect(availableRooms(back).map((n) => n.index)).toEqual(here.next);
    expect(availableRooms(back).every((n) => n.floor === 2)).toBe(true);
  });

  it("recusa sala fora de alcance e escolha fora da fase do mapa", () => {
    const run = newRun(3);
    expect(() => enterRoom(content, run, 9)).toThrow(/não é alcançável/);
    expect(() => enterRoom(content, enterRoom(content, run, 0), 0)).toThrow(/fase/);
  });

  it("não dá para pular andares: a sala seguinte tem de estar ligada à atual", () => {
    let run = skipCard(won(enterRoom(content, newRun(3), 0)));
    const here = currentRoom(run)!;
    const unreachable = run.map.floors[here.floor]!.find((n) => !here.next.includes(n.index));
    if (unreachable) expect(() => enterRoom(content, run, unreachable.index)).toThrow(/não é alcançável/);
    run = enterRoom(content, run, here.next[0]!);
    expect(run.position!.floor).toBe(2);
  });

  it("entrar numa fogueira abre o descanso; combate e elite abrem uma luta", () => {
    const base = newRun(7);
    const rest = roomOfType(base, "rest");
    expect(inRoom(base, "rest").phase).toBe("campfire");
    expect(inRoom(base, "elite").phase).toBe("combat");
    expect(rest.encounter).toBeNull();
  });

  it("a luta usa o encontro da sala, a vida e o baralho atuais, e a semente muda a cada luta", () => {
    const run = { ...enterRoom(content, newRun(7), 0), hp: 33 };
    const room = currentRoom(run)!;
    const opts = combatOptions(content, run);
    expect(opts).toMatchObject({ encounter: room.encounter, hp: 33, maxHp: HP_GUERREIRO, character: "guerreiro" });
    expect(opts.deck).toEqual(run.deck.map((c) => c.id));
    expect(combatOptions(content, run).seed).toBe(opts.seed);
    expect(combatOptions(content, { ...run, fights: 1 }).seed).not.toBe(opts.seed);
    const { state } = createCombat(content, opts);
    expect([state.player.hp, state.player.maxHp]).toEqual([33, HP_GUERREIRO]);
    expect(() => combatOptions(content, newRun())).toThrow(/fase/);
  });
});

describe("fim da luta", () => {
  it("a vida perdida persiste e a vitória abre a recompensa", () => {
    const run = won(inRoom(newRun(), "combat"), 52);
    expect(run.hp).toBe(52);
    expect(run.phase).toBe("reward");
    expect(run.fights).toBe(1);
  });

  it("derrota termina a run, sem recompensa", () => {
    const run = finishCombat(content, inRoom(newRun(), "combat"), fakeEnd(0, "lost"));
    expect(run.phase).toBe("dead");
    expect(run.reward).toBeNull();
    expect(run.gold).toBe(99);
    expect(() => enterRoom(content, run, 0)).toThrow(/fase/);
    expect(() => combatOptions(content, run)).toThrow(/fase/);
  });

  it("não fecha um combate em andamento nem fora de uma luta", () => {
    const s = createCombat(content, { seed: 1, character: "guerreiro", encounter: "slime-verde" }).state;
    expect(() => finishCombat(content, inRoom(newRun(), "combat"), s)).toThrow(/terminou/);
    expect(() => finishCombat(content, newRun(), fakeEnd(70, "won"))).toThrow(/fase/);
  });

  it("não altera a run recebida", () => {
    const run = inRoom(newRun(), "combat");
    const snapshot = JSON.stringify(run);
    won(run);
    expect(JSON.stringify(run)).toBe(snapshot);
  });
});

describe("recompensa por tipo de sala", () => {
  const rewardOf = (seed: number, type: MapNode["type"]) => won(inRoom(newRun(seed), type)).reward!;
  const seeds = Array.from({ length: 300 }, (_, i) => i + 1);

  it("combate normal: 10 a 15 de ouro e 3 cartas distintas, nunca básicas, de estado ou melhoradas", () => {
    for (const seed of seeds.slice(0, 100)) {
      const { gold, cards } = rewardOf(seed, "combat");
      expect(gold).toBeGreaterThanOrEqual(10);
      expect(gold).toBeLessThanOrEqual(15);
      expect(cards).toHaveLength(3);
      expect(new Set(cards).size).toBe(3);
      for (const id of cards) {
        const def = content.cards[id]!;
        expect(def.rarity).not.toBe("basic");
        expect(def.type).not.toBe("status");
        expect(def.upgradeOf).toBeUndefined();
      }
    }
  });

  it("elite: 22 a 32 de ouro e mais chance de carta rara que o combate normal", () => {
    let eliteRares = 0, normalRares = 0;
    for (const seed of seeds) {
      const e = rewardOf(seed, "elite");
      expect(e.gold).toBeGreaterThanOrEqual(22);
      expect(e.gold).toBeLessThanOrEqual(32);
      eliteRares += e.cards.filter((id) => content.cards[id]!.rarity === "rare").length;
      normalRares += rewardOf(seed, "combat").cards.filter((id) => content.cards[id]!.rarity === "rare").length;
    }
    expect(eliteRares).toBeGreaterThan(normalRares * 2);
  });

  it("chefe: 55 a 75 de ouro, 3 cartas raras e nenhuma poção", () => {
    for (const seed of seeds.slice(0, 100)) {
      const { gold, cards, potion } = rewardOf(seed, "boss");
      expect(gold).toBeGreaterThanOrEqual(55);
      expect(gold).toBeLessThanOrEqual(75);
      expect(cards).toHaveLength(3);
      expect(new Set(cards).size).toBe(3);
      expect(cards.every((id) => content.cards[id]!.rarity === "rare")).toBe(true);
      expect(potion).toBeNull();
    }
  });

  it("a raridade das cartas normais segue os pesos: comuns > incomuns > raras", () => {
    const count: Record<string, number> = { common: 0, uncommon: 0, rare: 0 };
    for (const seed of seeds) for (const id of rewardOf(seed, "combat").cards) count[content.cards[id]!.rarity]!++;
    expect(count["common"]!).toBeGreaterThan(count["uncommon"]!);
    expect(count["uncommon"]!).toBeGreaterThan(count["rare"]!);
    expect(count["rare"]!).toBeGreaterThan(0);
  });

  it("o ouro soma ao total e a recompensa é reproduzível pela semente da run", () => {
    for (const seed of seeds.slice(0, 40)) {
      const run = won(inRoom(newRun(seed), "combat"));
      expect(run.gold).toBe(99 + run.reward!.gold);
      expect(won(inRoom(newRun(seed), "combat"))).toEqual(run);
    }
    const variety = new Set(seeds.slice(0, 40).map((s) => rewardOf(s, "combat").cards.join()));
    expect(variety.size).toBeGreaterThan(15);
  });
});

describe("escolher ou pular a carta", () => {
  const atReward = () => won(inRoom(newRun(3), "combat"));

  it("escolher leva a carta ao baralho (com uid novo) e volta ao mapa", () => {
    const run = atReward();
    const id = run.reward!.cards[1]!;
    const next = claimCard(run, 1);
    expect(next.deck).toHaveLength(11);
    expect(next.deck.at(-1)).toEqual({ uid: 11, id });
    expect(next.reward).toMatchObject({ resolved: true, picked: id });
    expect(next.phase).toBe("map");
    expect(run.deck).toHaveLength(10);
  });

  it("pular não muda o baralho e também volta ao mapa", () => {
    const next = skipCard(atReward());
    expect(next.deck).toHaveLength(10);
    expect(next.reward!.picked).toBeNull();
    expect(next.phase).toBe("map");
  });

  it("não dá para escolher duas vezes, nem uma carta que não existe", () => {
    const run = atReward();
    expect(() => claimCard(run, 3)).toThrow(/Não há carta/);
    expect(() => claimCard(run, -1)).toThrow(EngineError);
    expect(() => claimCard(claimCard(run, 0), 0)).toThrow(/fase/);
    expect(() => skipCard(skipCard(run))).toThrow(/fase/);
    expect(() => claimCard(newRun(), 0)).toThrow(/fase/);
  });

  it("escolher a carta e entrar na sala seguinte descarta a recompensa antiga", () => {
    const run = skipCard(atReward());
    const next = enterRoom(content, run, availableRooms(run)[0]!.index);
    expect(next.reward).toBeNull();
  });
});

describe("fogueira", () => {
  const camp = (hp: number) => ({ ...inRoom(newRun(2), "rest"), hp });

  it("descansar recupera 30% da vida máxima e volta ao mapa", () => {
    expect(campfireHealAmount(content, camp(40))).toBe(Math.floor(HP_GUERREIRO * 0.3));
    const next = restCampfire(content, camp(40));
    expect(next.hp).toBe(40 + Math.floor(HP_GUERREIRO * 0.3));
    expect(next.phase).toBe("map");
  });

  it("a cura não passa da vida máxima, e com a vida cheia não muda nada", () => {
    expect(restCampfire(content, camp(HP_GUERREIRO - 10)).hp).toBe(HP_GUERREIRO);
    expect(campfireHealAmount(content, camp(HP_GUERREIRO))).toBe(0);
    expect(restCampfire(content, camp(HP_GUERREIRO)).hp).toBe(HP_GUERREIRO);
  });

  it("melhorar troca a carta por `<id>+`, mantém o uid e volta ao mapa (sem curar)", () => {
    const run = camp(40);
    const uid = run.deck.find((c) => c.id === "golpe")!.uid;
    const next = upgradeCard(content, run, uid);
    expect(next.deck.find((c) => c.uid === uid)!.id).toBe("golpe+");
    expect(next.deck).toHaveLength(10);
    expect(next.hp).toBe(40);
    expect(next.phase).toBe("map");
    expect(run.deck.find((c) => c.uid === uid)!.id).toBe("golpe");
  });

  it("a carta melhorada é marcada com + e vale na luta seguinte", () => {
    expect(content.cards["golpe+"]!.name).toBe("Golpe+");
    const { state } = createCombat(content, { seed: 1, character: "guerreiro", encounter: "goblin", deck: ["golpe+"] });
    expect(state.hand[0]!.id).toBe("golpe+");
  });

  it("não melhora carta já melhorada, carta fora do baralho, nem fora da fogueira", () => {
    const run = camp(40);
    const uid = run.deck.find((c) => c.id === "golpe")!.uid;
    const up = { ...upgradeCard(content, run, uid), phase: "campfire" as const };
    expect(() => upgradeCard(content, up, uid)).toThrow(/não pode ser melhorada/);
    expect(() => upgradeCard(content, run, 999)).toThrow(/não está/);
    expect(() => upgradeCard(content, newRun(), uid)).toThrow(/fase/);
    expect(() => restCampfire(content, newRun())).toThrow(/fase/);
  });

  it("upgradedId só existe para cartas-base que têm melhoria", () => {
    expect(upgradedId(content, "golpe")).toBe("golpe+");
    expect(upgradedId(content, "golpe+")).toBeNull();
    expect(upgradedId(content, "nada")).toBeNull();
    expect(upgradedId(content, "queimadura")).toBeNull();
  });

  it("toda carta do Guerreiro tem melhoria diferente da base", () => {
    for (const b of Object.values(content.cards).filter((c) => !c.upgradeOf && c.type !== "status" && c.type !== "curse")) {
      const up = content.cards[`${b.id}+`];
      expect(up, b.id).toBeDefined();
      const sig = (c: typeof b) => JSON.stringify([c.effects, c.cost, c.keywords ?? []]);
      expect(sig(up!), b.id).not.toBe(sig(b));
    }
  });
});

describe("remover carta", () => {
  const atMap = () => skipCard(won(inRoom(newRun(3), "combat")));

  it("tira a carta do baralho (a loja da etapa 6 vai usar isto)", () => {
    const run = atMap();
    const next = removeCard(run, 1);
    expect(next.deck).toHaveLength(9);
    expect(next.deck.some((c) => c.uid === 1)).toBe(false);
    expect(run.deck).toHaveLength(10);
  });

  it("não deixa o baralho vazio, nem remove carta que não existe, nem durante a luta", () => {
    expect(() => removeCard({ ...atMap(), deck: [{ uid: 1, id: "golpe" }] }, 1)).toThrow(/vazio/);
    expect(() => removeCard(atMap(), 999)).toThrow(/não está/);
    expect(() => removeCard(inRoom(newRun(), "combat"), 1)).toThrow(/fase/);
  });
});

describe("chefe e fim da run", () => {
  const bossReward = () => won(inRoom(newRun(4), "boss"));

  it("vencer o chefe do ato 1 dá a recompensa e, ao resolvê-la, leva ao ato 2 (a run só termina no ato 3)", () => {
    const run = bossReward();
    expect(run.phase).toBe("reward");
    const done = claimCard(run, 0);
    expect(done.phase).toBe("map");
    expect(done.act).toBe(2);
    expect(skipCard(bossReward()).act).toBe(2);
    expect(() => enterRoom(content, done, 99)).toThrow(/não é alcançável/);
  });

  it("derrota para o chefe termina a run em derrota", () => {
    const run = finishCombat(content, inRoom(newRun(4), "boss"), fakeEnd(0, "lost", "rei-ogro"));
    expect(run.phase).toBe("dead");
  });

  it("do começo ao fim do ato 1, de sala em sala: andares crescentes até o chefe", () => {
    let run = newRun(21);
    let floor = 0;
    for (;;) {
      expect(run.phase).toBe("map");
      const room = availableRooms(run)[0]!;
      expect(room.floor).toBe(floor + 1);
      floor = room.floor;
      run = enterRoom(content, run, room.index);
      if (room.type === "boss") break;
      run = room.type === "rest" ? restCampfire(content, run)
        : room.type === "shop" ? leaveShop(run)
        : room.type === "treasure" ? leaveTreasure(openChest(content, run))
        : room.type === "event" ? leaveEvent(chooseEventOption(content, run, content.events[run.event!.id]!.options.length - 1))
        : skipCard(won(run));
    }
    expect(floor).toBe(12);
    expect(run.path.map((p) => p.floor)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const fought = (type: string) => type === "combat" || type === "elite";
    expect(run.fights).toBe(run.path.filter((p) => fought(run.map.floors[p.floor - 1]![p.index]!.type)).length);
    const next = skipCard(won(run));
    expect([next.act, next.phase, next.position, next.path]).toEqual([2, "map", null, []]);
    expect(next.map.floors).toHaveLength(14);
  });

});

describe("poção na recompensa", () => {
  const winAt = (seed: number, type: MapNode["type"] = "combat", c = content) =>
    finishCombat(c, inRoom(createRun(c, { seed, character: "guerreiro" }), type), fakeEnd(70, "won"));
  const withChance = (normal: number) =>
    buildContent({ ...rawContent, run: { ...content.run, potionChance: { normal, elite: normal, boss: normal } } });
  const withPotion = () => {
    for (let seed = 1; seed < 200; seed++) {
      const run = winAt(seed);
      if (run.reward!.potion) return run;
    }
    throw new Error("nenhuma semente soltou poção");
  };

  it("a poção sorteada é sempre uma poção que existe nos dados", () => {
    for (let seed = 1; seed <= 100; seed++) {
      const p = winAt(seed).reward!.potion;
      if (p) expect(content.potions[p]).toBeDefined();
    }
  });

  it("é reproduzível pela semente, e há variedade (inclusive 'nenhuma')", () => {
    for (let seed = 1; seed <= 30; seed++) expect(winAt(seed)).toEqual(winAt(seed));
    const variety = new Set(Array.from({ length: 200 }, (_, i) => winAt(i + 1).reward!.potion));
    expect(variety.size).toBeGreaterThan(3);
    expect(variety.has(null)).toBe(true);
  });

  it("a frequência segue a chance dos dados (30% nas lutas normais)", () => {
    let dropped = 0;
    const n = 800;
    for (let seed = 1; seed <= n; seed++) if (winAt(seed).reward!.potion) dropped++;
    expect(dropped / n).toBeGreaterThan(0.24);
    expect(dropped / n).toBeLessThan(0.36);
  });

  it("chance 0 nunca solta; chance 1 sempre solta", () => {
    const never = withChance(0), always = withChance(1);
    for (let seed = 1; seed <= 60; seed++) {
      expect(winAt(seed, "combat", never).reward!.potion).toBeNull();
      expect(winAt(seed, "combat", always).reward!.potion).not.toBeNull();
    }
  });

  it("a raridade segue os pesos: comuns > incomuns > raras", () => {
    const always = withChance(1);
    const count: Record<string, number> = { common: 0, uncommon: 0, rare: 0 };
    for (let seed = 1; seed <= 600; seed++) count[always.potions[winAt(seed, "combat", always).reward!.potion!]!.rarity]!++;
    expect(count["common"]!).toBeGreaterThan(count["uncommon"]!);
    expect(count["uncommon"]!).toBeGreaterThan(count["rare"]!);
    expect(count["rare"]!).toBeGreaterThan(0);
  });

  it("sortear a poção não muda ouro nem cartas (é o último sorteio)", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const a = winAt(seed, "combat", withChance(0)).reward!, b = winAt(seed, "combat", withChance(1)).reward!;
      expect([b.gold, b.cards]).toEqual([a.gold, a.cards]);
    }
  });

  it("pegar a poção a coloca nos espaços e só vale uma vez", () => {
    const run = withPotion();
    const next = claimPotion(content, run);
    expect(next.potions).toEqual([run.reward!.potion]);
    expect(next.reward!.potionTaken).toBe(true);
    expect(run.potions).toEqual([]);
    expect(() => claimPotion(content, next)).toThrow(/já foi pega/);
  });

  it("dá para pegar antes ou depois de escolher a carta, mas não depois de entrar na próxima sala", () => {
    const run = withPotion();
    const after = claimPotion(content, skipCard(run));
    expect(after.potions).toHaveLength(1);
    const left = enterRoom(content, skipCard(run), availableRooms(skipCard(run))[0]!.index);
    expect(() => claimPotion(content, left)).toThrow(/não tem poção|fase/);
    expect(left.potions).toEqual([]);
  });

  it("depois do chefe a poção também pode ser pega (a run já está ganha)", () => {
    const always = withChance(1);
    const boss = winAt(5, "boss", always); // com chance 1 até o chefe solta
    expect(boss.reward!.potion).not.toBeNull();
    expect(claimPotion(always, skipCard(boss)).potions).toHaveLength(1);
  });

  it("espaços cheios impedem de pegar, até descartar uma", () => {
    const run = withPotion();
    const full = { ...run, potions: ["pocao-de-bloqueio", "pocao-explosiva", "pocao-venenosa"] };
    expect(() => claimPotion(content, full)).toThrow(/cheios/);
    const freed = discardPotion(full, 1);
    expect(freed.potions).toEqual(["pocao-de-bloqueio", "pocao-venenosa"]);
    expect(claimPotion(content, freed).potions).toHaveLength(3);
    expect(() => discardPotion(full, 5)).toThrow(/Não há poção/);
  });

  it("as poções persistem de uma sala para a outra", () => {
    const run = skipCard(claimPotion(content, withPotion()));
    const next = enterRoom(content, run, availableRooms(run)[0]!.index);
    expect(next.potions).toHaveLength(1);
    expect(JSON.parse(JSON.stringify(next))).toEqual(next);
  });
});

describe("run inteira com o robô", () => {
  it("é reproduzível ponta a ponta (mesma semente, mesma run)", () => {
    const a = runBotRun(content, 11);
    expect(a.run).toEqual(runBotRun(content, 11).run);
    expect(JSON.parse(JSON.stringify(a.run))).toEqual(a.run);
  });

  it("toda run termina em vitória ou derrota; vitória só no chefe do último ato", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { run } = runBotRun(content, seed);
      expect(["won", "dead"]).toContain(run.phase);
      const last = run.path.at(-1)!;
      if (run.phase === "won") {
        expect(run.act).toBe(3);
        expect(last.floor).toBe(run.map.floors.length);
        expect(run.map.floors.at(-1)![0]!.type).toBe("boss");
        expect(run.hp).toBeGreaterThan(0);
      }
      // o caminho (do ato atual) sempre sobe um andar por vez
      run.path.forEach((p, i) => expect(p.floor).toBe(i + 1));
      expect(run.hp).toBeLessThanOrEqual(run.maxHp);
      expect(run.deck.length).toBeGreaterThanOrEqual(10);
    }
  });
});
