// Relíquias (passivas, descritas em JSON, com gatilhos nos ganchos do motor) e poções (uso único em combate).
import { describe, expect, it } from "vitest";
import {
  EngineError, applyAction, buildContent, campfireHealAmount, createCombat, createRun, endTurn, finishCombat, legalActions,
  playCard, restCampfire, usePotion, type CombatEvent, type CombatState, type Content, type RelicDef, type RunState,
} from "../src/engine";
import { content as real } from "../src/data";
import { testRaw, withHand } from "./helpers";

const relic = (id: string, triggers: RelicDef["triggers"], rarity: RelicDef["rarity"] = "common"): RelicDef =>
  ({ id, name: id, rarity, triggers });

/** Conteúdo mínimo + as relíquias do teste. Prova de que uma relíquia nova é só dado. */
const withRelics = (...relics: RelicDef[]): Content => buildContent({ ...testRaw, relics });

const open = (c: Content, relics: string[], opts: { encounter?: string; potions?: string[]; seed?: number } = {}) =>
  createCombat(c, { seed: opts.seed ?? 1, character: "hero", encounter: opts.encounter ?? "one", relics, potions: opts.potions ?? [] });

const count = (events: CombatEvent[], type: CombatEvent["type"]) => events.filter((e) => e.type === type).length;

/** Joga a primeira carta da mão com o id dado (alvo: o inimigo `target`, se a carta pede alvo). */
const play = (c: Content, s: CombatState, id: string, target = 0) => {
  const i = s.hand.findIndex((x) => x.id === id);
  return playCard(c, s, i, c.cards[id]!.target === "enemy" ? target : undefined);
};

describe("relíquia: início do combate (Amuleto de Bronze)", () => {
  const C = withRelics(relic("amuleto", [{ on: "combatStart", effects: [{ type: "block", amount: 6 }] }]));

  it("começa o combate com 6 de bloqueio, que ainda vale no primeiro turno", () => {
    const { state, events } = open(C, ["amuleto"]);
    expect(state.player.block).toBe(6);
    expect(state.turn).toBe(1);
    expect(events).toContainEqual({ type: "relic", relic: "amuleto" });
    expect(open(C, []).state.player.block).toBe(0);
  });

  it("dispara só no começo: no turno seguinte o bloqueio zera como sempre", () => {
    const { state } = open(C, ["amuleto"]);
    const next = endTurn(C, state);
    expect(next.state.turn).toBe(2);
    expect(next.state.player.block).toBe(0);
    expect(count(next.events, "relic")).toBe(0);
  });
});

describe("relíquia: primeiro turno (Lanterna do Viajante)", () => {
  const C = withRelics(relic("lanterna", [{ on: "turnStart", turn: 1, effects: [{ type: "draw", amount: 1 }] }]));

  it("compra 1 carta extra só no turno 1", () => {
    const { state } = open(C, ["lanterna"]);
    expect(state.hand).toHaveLength(6);
    const next = endTurn(C, state).state;
    expect(next.turn).toBe(2);
    expect(next.hand).toHaveLength(5);
  });
});

describe("relíquia: início de cada turno (energia)", () => {
  const C = withRelics(relic("pilha", [{ on: "turnStart", effects: [{ type: "gainEnergy", amount: 1 }] }], "rare"));

  it("ganha 1 de energia em todo turno, depois de a energia encher", () => {
    const { state } = open(C, ["pilha"]);
    expect(state.player.energy).toBe(4);
    const next = endTurn(C, state).state;
    expect(next.turn).toBe(2);
    expect(next.player.energy).toBe(4);
  });

  it("duas relíquias com o mesmo gancho somam", () => {
    const two = withRelics(
      relic("a", [{ on: "turnStart", effects: [{ type: "gainEnergy", amount: 1 }] }]),
      relic("b", [{ on: "turnStart", effects: [{ type: "gainEnergy", amount: 1 }] }]),
      relic("c", [{ on: "turnStart", effects: [{ type: "gainEnergy", amount: 2 }] }]),
    );
    expect(open(two, ["a", "b"]).state.player.energy).toBe(5);
    // Somadas, as relíquias dão no máximo +2 de energia por turno (trava contra combos).
    expect(open(two, ["a", "b", "c"]).state.player.energy).toBe(5);
  });
});

describe("relíquia: primeiro ataque do combate (Pedra de Amolar)", () => {
  const pedra = relic("pedra", [{ on: "cardPlayed", cardType: "attack", once: "combat", effects: [{ type: "damage", amount: 4 }] }]);
  const C = withRelics(pedra);

  it("o primeiro ataque causa 4 de dano a mais; o segundo não", () => {
    let s = withHand(open(C, ["pedra"]).state, ["hit", "hit", "def"]);
    s = play(C, s, "hit").state;
    expect(s.enemies[0]!.hp).toBe(30 - 6 - 4);
    s = play(C, s, "hit").state;
    expect(s.enemies[0]!.hp).toBe(30 - 6 - 4 - 6);
    expect(s.relicUsed).toEqual(["pedra:0"]);
  });

  it("jogar uma habilidade antes não gasta o bônus", () => {
    let s = withHand(open(C, ["pedra"]).state, ["def", "hit"]);
    s = play(C, s, "def").state;
    expect(s.relicUsed).toEqual([]);
    s = play(C, s, "hit").state;
    expect(s.enemies[0]!.hp).toBe(30 - 10);
  });

  it("o dano extra vai para o alvo da carta, não para outro inimigo", () => {
    const s = withHand(open(C, ["pedra"], { encounter: "two" }).state, ["hit"]);
    const after = play(C, s, "hit", 1).state;
    expect(after.enemies.map((e) => e.hp)).toEqual([30, 20]);
  });

  it("é dano de ataque: Vulnerável aumenta o dano extra também", () => {
    let s = withHand(open(C, ["pedra"]).state, ["hit"]);
    s.enemies[0]!.statuses.vulnerable = 2;
    s = play(C, s, "hit").state;
    expect(s.enemies[0]!.hp).toBe(30 - 9 - 6); // 4 → 6 e 6 → 9
  });

  it("o contador reinicia em um combate novo", () => {
    const first = withHand(open(C, ["pedra"]).state, ["hit"]);
    expect(play(C, first, "hit").state.relicUsed).toHaveLength(1);
    expect(open(C, ["pedra"]).state.relicUsed).toEqual([]);
  });

  it("poção não é carta jogada: não dispara nem gasta o bônus", () => {
    const s = open(C, ["pedra"], { potions: ["p-block"] }).state;
    const after = usePotion(C, s, 0).state;
    expect(after.relicUsed).toEqual([]);
    expect(after.player.block).toBe(10);
  });
});

describe("relíquia: derrotar um inimigo (Dente de Ogro)", () => {
  const C = withRelics(relic("dente", [{ on: "enemyDefeated", effects: [{ type: "gainGold", amount: 5 }] }], "uncommon"));

  it("cada inimigo derrotado dá 5 de ouro, inclusive o último", () => {
    const s = withHand(open(C, ["dente"], { encounter: "two" }).state, ["hit", "hit"]);
    s.enemies[0]!.hp = 1;
    s.enemies[1]!.hp = 1;
    let r = play(C, s, "hit", 0);
    expect(r.state.goldGained).toBe(5);
    expect(r.events).toContainEqual({ type: "gold", amount: 5, total: 5 });
    r = play(C, r.state, "hit", 1);
    expect(r.state.phase).toBe("won");
    expect(r.state.goldGained).toBe(10);
  });

  it("morte por veneno também conta", () => {
    let s = withHand(open(C, ["dente"]).state, ["poison"]);
    s.enemies[0]!.hp = 5;
    s = play(C, s, "poison").state;
    const end = endTurn(C, s);
    expect(end.state.phase).toBe("won");
    expect(end.state.goldGained).toBe(5);
  });

  it("não dispara sem derrotar ninguém", () => {
    const s = withHand(open(C, ["dente"]).state, ["hit"]);
    expect(play(C, s, "hit").state.goldGained).toBe(0);
  });

  it("o ouro chega à run quando a luta termina", () => {
    const run = inCombat(createRun(real, { seed: 1, character: "guerreiro" }));
    const next = finishCombat(real, run, { ...fakeWon(run), goldGained: 15 });
    expect(next.gold).toBe(run.gold + 15 + next.reward!.gold);
  });
});

describe("relíquia: embaralhar o descarte (Ampulheta)", () => {
  const C = withRelics(relic("ampulheta", [{ on: "shuffle", effects: [{ type: "block", amount: 3 }] }], "uncommon"));

  it("ganha 3 de bloqueio quando o descarte volta para a pilha de compra", () => {
    // 10 cartas: a mão de 5 do turno 1 e a do turno 2 esvaziam a pilha; no turno 3 ela é reembaralhada.
    let s = open(C, ["ampulheta"]).state;
    expect(s.player.block).toBe(0);
    s = endTurn(C, s).state;
    expect(s.drawPile).toHaveLength(0);
    const third = endTurn(C, s);
    expect(count(third.events, "shuffle")).toBe(1);
    expect(third.state.player.block).toBe(3);
  });

  it("o embaralhar inicial do baralho não conta", () => {
    expect(count(open(C, ["ampulheta"]).events, "relic")).toBe(0);
  });
});

describe("relíquia: fim do combate (Medalha de Ferro)", () => {
  const C = withRelics(relic("medalha", [{ on: "combatEnd", effects: [{ type: "heal", amount: 6 }] }], "starter"));

  const wonFrom = (hp: number) => {
    const s = withHand(open(C, ["medalha"]).state, ["hit"]);
    s.player.hp = hp;
    s.enemies[0]!.hp = 1;
    return play(C, s, "hit");
  };

  it("cura 6 de vida ao vencer", () => {
    const { state, events } = wonFrom(20);
    expect(state.phase).toBe("won");
    expect(state.player.hp).toBe(26);
    expect(events).toContainEqual({ type: "heal", target: "player", amount: 6, hp: 26 });
    expect(events.at(-1)).toEqual({ type: "combatEnd", result: "won" }); // a cura vem antes do fim
  });

  it("não passa da vida máxima", () => {
    expect(wonFrom(47).state.player.hp).toBe(50);
    expect(count(wonFrom(50).events, "heal")).toBe(0);
  });

  it("não cura na derrota", () => {
    const s = withHand(open(C, ["medalha"]).state, ["def"]);
    s.player.hp = 3;
    s.enemies[0]!.nextAction = "hit7";
    const end = endTurn(C, s);
    expect(end.state.phase).toBe("lost");
    expect(count(end.events, "heal")).toBe(0);
  });

  it("a vida curada é a que a run guarda", () => {
    const run = { ...inCombat(createRun(real, { seed: 1, character: "guerreiro" })), relics: ["medalha-de-ferro"] };
    const s = createCombat(real, { seed: 1, character: "guerreiro", encounter: "slime-verde", hp: 40, maxHp: 80, relics: run.relics }).state;
    s.enemies[0]!.hp = 1;
    const i = s.hand.findIndex((c) => c.id === "golpe");
    const won = playCard(real, s, i, 0).state;
    expect(won.player.hp).toBe(46);
    expect(finishCombat(real, run, won).hp).toBe(46);
  });
});

describe("relíquia: descansar na fogueira (Botas de Couro)", () => {
  const botas = relic("botas", [{ on: "rest", effects: [{ type: "heal", amount: 5 }] }]);
  const C = buildContent({ ...testRaw, relics: [botas] });
  const atCampfire = (c: Content, hp: number, relics: string[]): RunState => {
    const run = createRun(c, { seed: 1, character: "hero" });
    const room = run.map.floors.flat().find((n) => n.type === "rest")!;
    const pos = { floor: room.floor, index: room.index };
    return { ...run, hp, relics, position: pos, path: [pos], phase: "campfire" };
  };

  it("cura 5 a mais que os 30% (15 + 5)", () => {
    const run = atCampfire(C, 10, ["botas"]);
    expect(campfireHealAmount(C, run)).toBe(20);
    expect(restCampfire(C, run).hp).toBe(30);
    expect(restCampfire(C, atCampfire(C, 10, [])).hp).toBe(25);
  });

  it("não passa da vida máxima", () => {
    expect(restCampfire(C, atCampfire(C, 48, ["botas"])).hp).toBe(50);
    expect(campfireHealAmount(C, atCampfire(C, 48, ["botas"]))).toBe(2);
  });

  it("uma relíquia 'ao descansar' também pode dar ouro", () => {
    const G = buildContent({ ...testRaw, relics: [relic("bolsa", [{ on: "rest", effects: [{ type: "gainGold", amount: 7 }] }])] });
    const camp = atCampfire(G, 10, ["bolsa"]);
    expect(restCampfire(G, camp).gold).toBe(camp.gold + 7);
  });
});

describe("relíquia com dois gatilhos (Núcleo Instável, dados reais)", () => {
  it("começa o combate com 1 Queimadura na pilha de compra e ganha 1 de energia por turno", () => {
    const { state } = createCombat(real, { seed: 3, character: "guerreiro", encounter: "slime-verde", relics: ["nucleo-instavel"] });
    const all = [...state.drawPile, ...state.hand];
    expect(all).toHaveLength(11);
    expect(all.filter((c) => c.id === "queimadura")).toHaveLength(1);
    expect(state.player.energy).toBe(4);
    expect(endTurn(real, state).state.player.energy).toBe(4);
  });
});

describe("relíquias: dados e validação", () => {
  const by = (id: string) => real.relics[id]!;

  it("as 8 relíquias do documento (mais o Cristal Arcano, do Mago), com raridade e gatilho", () => {
    expect(Object.keys(real.relics)).toHaveLength(19 + 58); // 58 novas (tests/reliquias-novas.test.ts) + + Ombreira do Veterano (Guerreiro), Capa da Meia-Noite (Assassino), Lanterna Fantasma (Necromante), Semente Ancestral (Guardião), Astrolábio de Prata (Bruxa), Bússola Arcana (Espadachim), Aljava Antiga (Elfa), Coração Teimoso e Bolsa Sem Fundo (desbloqueáveis)
    expect(by("medalha-de-ferro").rarity).toBe("common"); // virou relíquia comum com o rework do Guerreiro
    expect(by("medalha-de-ferro").triggers).toEqual([{ on: "combatEnd", effects: [{ type: "heal", amount: 6 }] }]);
    expect(by("pedra-de-amolar").triggers[0]).toMatchObject({ on: "cardPlayed", cardType: "attack", once: "combat", effects: [{ type: "damage", amount: 4 }] });
    expect(by("amuleto-de-bronze").triggers).toEqual([{ on: "combatStart", effects: [{ type: "block", amount: 6 }] }]);
    expect(by("lanterna-do-viajante").triggers).toEqual([{ on: "turnStart", turn: 1, effects: [{ type: "draw", amount: 1 }] }]);
    expect(by("botas-de-couro").triggers).toEqual([{ on: "rest", effects: [{ type: "heal", amount: 5 }] }]);
    expect(by("dente-de-ogro").triggers).toEqual([{ on: "enemyDefeated", effects: [{ type: "gainGold", amount: 5 }] }]);
    expect(by("ampulheta").triggers).toEqual([{ on: "shuffle", effects: [{ type: "block", amount: 3 }] }]);
    expect(by("nucleo-instavel").rarity).toBe("rare");
    expect(by("nucleo-instavel").triggers.map((t) => t.on)).toEqual(["turnStart", "combatStart"]);
    const countOf = (r: string) => Object.values(real.relics).filter((x) => x.rarity === r).length;
    expect([countOf("common"), countOf("uncommon"), countOf("rare"), countOf("boss")]).toEqual([5 + 16, 4 + 25, 1 + 12, 5]);
  });

  it("o Guerreiro começa com a Ombreira do Veterano", () => {
    expect(real.characters.guerreiro!.startingRelic).toBe("ombreira-do-veterano");
    expect(createRun(real, { seed: 1, character: "guerreiro" }).relics).toEqual(["ombreira-do-veterano"]);
  });

  const invalid = (relics: unknown, msg: RegExp) =>
    expect(() => buildContent({ ...testRaw, relics } as never)).toThrow(msg);

  it("recusa relíquia mal formada", () => {
    invalid([relic("x", [])], /sem gatilhos/);
    invalid([relic("x", [{ on: "turnStart", effects: [] }])], /sem efeitos/);
    invalid([relic("x", [{ on: "nunca" as never, effects: [{ type: "draw", amount: 1 }] }])], /gancho "nunca"/);
    invalid([relic("x", [{ on: "rest", effects: [{ type: "block", amount: 1 }] }])], /descansar só aceita heal e gainGold/);
    invalid([relic("x", [{ on: "turnStart", effects: [{ type: "damage", amount: 1 }] }])], /dano só vale em cardPlayed/);
    invalid([relic("x", [{ on: "combatStart", turn: 1, effects: [{ type: "draw", amount: 1 }] }])], /turn só vale em turnStart/);
    invalid([relic("x", [{ on: "turnStart", cardType: "attack", effects: [{ type: "draw", amount: 1 }] }])], /cardType só vale em cardPlayed/);
    invalid([relic("x", [{ on: "turnStart", effects: [{ type: "applyStatus", status: "nada", amount: 1 }] }])], /status "nada"/);
    invalid([relic("x", [{ on: "turnStart", effects: [{ type: "addCard", card: "fantasma", count: 1, to: "hand" }] }])], /carta "fantasma"/);
    invalid([relic("x", [{ on: "combatEnd", effects: [{ type: "heal", amount: 1, percent: 5 }] }])], /amount ou de percent/);
    invalid([relic("x", [{ on: "combatEnd", effects: [{ type: "gainGold", amount: 1 }] }]), relic("x", [{ on: "combatEnd", effects: [{ type: "gainGold", amount: 1 }] }])], /duplicado/);
  });

  it("a relíquia inicial do personagem precisa existir e ser 'starter'", () => {
    const withStart = (startingRelic: string, relics: RelicDef[]) =>
      buildContent({ ...testRaw, relics, characters: [{ ...testRaw.characters[0]!, startingRelic }] });
    const heal = [{ on: "combatEnd" as const, effects: [{ type: "heal" as const, amount: 1 }] }];
    expect(() => withStart("sumiu", [])).toThrow(/relíquia "sumiu" não existe/);
    expect(() => withStart("a", [relic("a", heal, "common")])).toThrow(/"starter"/);
    expect(() => withStart("a", [relic("a", heal, "starter")])).not.toThrow();
  });

  it("cartas e poções não ganham ouro (só relíquias)", () => {
    const raw = JSON.parse(JSON.stringify(testRaw));
    raw.potions[0].effects = [{ type: "gainGold", amount: 5 }];
    expect(() => buildContent(raw)).toThrow(/gainGold só vale em relíquias/);
  });

  it("combate recusa relíquia ou poção desconhecida", () => {
    expect(() => createCombat(real, { seed: 1, character: "guerreiro", encounter: "slime-verde", relics: ["fantasma"] })).toThrow(EngineError);
    expect(() => createCombat(real, { seed: 1, character: "guerreiro", encounter: "slime-verde", potions: ["fantasma"] })).toThrow(EngineError);
  });
});

describe("efeito cura", () => {
  it("em porcentagem arredonda para baixo e respeita o máximo", () => {
    const C = buildContent({
      ...testRaw,
      potions: [
        { id: "p-heal", name: "P Heal", rarity: "common", target: "self", effects: [{ type: "heal", percent: 15 }] },
        { id: "p-big", name: "P Big", rarity: "common", target: "self", effects: [{ type: "heal", amount: 99 }] },
      ],
    });
    let s = open(C, [], { potions: ["p-heal", "p-big"] }).state;
    s.player.hp = 10;
    s = usePotion(C, s, 0).state;
    expect(s.player.hp).toBe(10 + 7); // 15% de 50 = 7,5 → 7
    s = usePotion(C, s, 0).state;
    expect(s.player.hp).toBe(50);
  });

  it("cartas também podem curar (uma carta nova é só dado)", () => {
    const C = buildContent({
      ...testRaw,
      cards: [...testRaw.cards, { id: "mend", name: "Mend", type: "skill", rarity: "basic", cost: 1, target: "self", effects: [{ type: "heal", amount: 8 }] }],
    });
    const s = withHand(open(C, []).state, ["mend"]);
    s.player.hp = 20;
    expect(play(C, s, "mend").state.player.hp).toBe(28);
  });

  it("inimigos não curam", () => {
    const raw = JSON.parse(JSON.stringify(testRaw));
    raw.enemies[0].actions[0].effects = [{ type: "heal", amount: 5 }];
    expect(() => buildContent(raw)).toThrow(/inimigos não curam/);
  });
});

describe("poções em combate", () => {
  const C = real;
  /** Slime e Morcego (dois alvos); a vida deles sobe para o Frasco de Fogo não matar de primeira. */
  const fight = (potions: string[], encounter = "slime-e-morcego") => {
    const s = createCombat(C, { seed: 4, character: "guerreiro", encounter, potions }).state;
    for (const e of s.enemies) e.hp = e.maxHp = 40;
    return s;
  };

  it("seis poções do documento, com os efeitos certos", () => {
    const p = real.potions;
    expect(Object.keys(p)).toHaveLength(6);
    expect(p["pocao-de-cura"]!.effects).toEqual([{ type: "heal", percent: 15 }]);
    expect(p["elixir-de-forca"]!.effects).toEqual([{ type: "applyStatus", status: "strength", amount: 2, to: "self" }]);
    expect(p["pocao-de-escudo"]!.effects).toEqual([{ type: "block", amount: 12 }]);
    expect(p["pocao-de-energia"]!.effects).toEqual([{ type: "gainEnergy", amount: 2 }]);
    expect(p["frasco-de-fogo"]).toMatchObject({ target: "enemy", effects: [{ type: "damage", amount: 15 }] });
    expect(p["pocao-de-fraqueza"]).toMatchObject({ target: "allEnemies", effects: [{ type: "applyStatus", status: "weak", amount: 3 }] });
  });

  it("não custa energia e some do espaço (uso único)", () => {
    const s = fight(["pocao-de-escudo", "pocao-de-energia"]);
    const r = usePotion(C, s, 0);
    expect(r.state.player.block).toBe(12);
    expect(r.state.player.energy).toBe(3);
    expect(r.state.potions).toEqual(["pocao-de-energia"]);
    expect(r.events[0]).toEqual({ type: "potion", slot: 0, potion: "pocao-de-escudo" });
    expect(s.potions).toEqual(["pocao-de-escudo", "pocao-de-energia"]); // o estado recebido não muda
  });

  it("cada poção faz o que diz", () => {
    let s = fight(["pocao-de-energia", "elixir-de-forca", "pocao-de-fraqueza", "pocao-de-cura"]);
    s.player.hp = 40;
    s = usePotion(C, s, 0).state;
    expect(s.player.energy).toBe(5);
    s = usePotion(C, s, 0).state;
    expect(s.player.statuses.strength).toBe(2);
    s = usePotion(C, s, 0).state;
    expect(s.enemies.map((e) => e.statuses.weak)).toEqual([3, 3]);
    s = usePotion(C, s, 0).state;
    expect(s.player.hp).toBe(40 + Math.floor(s.player.maxHp * 0.15)); // 15% da vida máxima
    expect(s.potions).toEqual([]);
  });

  it("Frasco de Fogo exige um alvo vivo e causa 15 de dano nele", () => {
    const s = fight(["frasco-de-fogo"]);
    expect(() => usePotion(C, s, 0)).toThrow(/alvo válido/);
    expect(() => usePotion(C, s, 0, 7)).toThrow(/alvo válido/);
    expect(usePotion(C, s, 0, 1).state.enemies.map((e) => e.hp)).toEqual([40, 25]);
    const dead = fight(["frasco-de-fogo"]);
    dead.enemies[1]!.hp = 0;
    expect(() => usePotion(C, dead, 0, 1)).toThrow(/já está morto/);
  });

  it("espaço vazio é recusado", () => {
    expect(() => usePotion(C, fight([]), 0)).toThrow(/Não há poção/);
  });

  it("matar o último inimigo com a poção vence o combate; a poção usada não volta para a run", () => {
    const s = fight(["frasco-de-fogo", "pocao-de-escudo"], "slime-verde");
    s.enemies[0]!.hp = 9;
    const r = usePotion(C, s, 0, 0);
    expect(r.state.phase).toBe("won");
    expect(r.state.potions).toEqual(["pocao-de-escudo"]);
    expect(() => usePotion(C, r.state, 0)).toThrow(/terminou/);
    const run = { ...inCombat(createRun(C, { seed: 2, character: "guerreiro" })), potions: ["frasco-de-fogo", "pocao-de-escudo"] };
    expect(finishCombat(C, run, r.state).potions).toEqual(["pocao-de-escudo"]);
  });

  it("legalActions lista cada poção (com cada alvo, se for de inimigo) e applyAction a usa", () => {
    const s = fight(["frasco-de-fogo", "pocao-de-escudo"]);
    expect(legalActions(C, s).filter((a) => a.type === "usePotion")).toEqual([
      { type: "usePotion", slot: 0, targetIndex: 0 },
      { type: "usePotion", slot: 0, targetIndex: 1 },
      { type: "usePotion", slot: 1 },
    ]);
    expect(applyAction(C, s, { type: "usePotion", slot: 1 }).state.player.block).toBe(12);
  });

  it("a mesma semente e a mesma sequência dão o mesmo resultado", () => {
    const go = () => usePotion(C, fight(["pocao-de-fraqueza"]), 0).state;
    expect(go()).toEqual(go());
  });
});

// ---------- apoio ----------

function inCombat(run: RunState): RunState {
  const pos = { floor: 1, index: 0 };
  return { ...run, position: pos, path: [pos], phase: "combat" };
}

function fakeWon(run: RunState): CombatState {
  const s = createCombat(real, { seed: 1, character: "guerreiro", encounter: "slime-verde", potions: run.potions }).state;
  return { ...s, phase: "won" };
}
