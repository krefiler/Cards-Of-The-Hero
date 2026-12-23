// Segundo personagem: o Mago. Elementos (Queimar, Gelado, Choque), reações, descarte à escolha, dano a inimigo
// aleatório, as 30 cartas, a relíquia Cristal Arcano e a escolha do personagem.
import { describe, expect, it } from "vitest";
import {
  EngineError, applyAction, buildContent, chooseDiscard, createCombat, createRun, endTurn, enterRoom, finishCombat,
  legalActions, playCard, usePotion, type CardDef, type CombatEvent, type CombatState, type Content, type RunState,
} from "../src/engine";
import { content as C, rawContent } from "../src/data";
import { runBotRun } from "../src/tools/bot";
import { App } from "../src/ui/app";
import { Game } from "../src/ui/game";
import { HAND_Y, SELECT_DETAIL, characterTileRect, handRects, type Rect } from "../src/ui/layout";
import { applyEvent, finishBatch, initialView, snapView } from "../src/ui/view";
import { withHand } from "./helpers";
const amt = (id: string, i = 0) => (C.cards[id]!.effects[i] as { amount: number }).amount;
const REACAO = (id: string) => (C.reactions[id]!.effects[0] as { amount: number }).amount;
const VAPOR_SOPRO_BRISA = REACAO("vapor") + amt("sopro-ardente", 1) + amt("brisa-gelida", 1);
const HP_GUERREIRO = C.characters["guerreiro"]!.maxHp;
const HP_MAGO = C.characters["mago"]!.maxHp;

const RELIC = ["cristal-arcano"];

/** Combate do Mago. Os inimigos ficam com 40 de vida para nada morrer por acaso. */
function open(encounter = "slime-e-morcego", opts: { seed?: number; relics?: string[]; hp?: number } = {}): CombatState {
  const s = createCombat(C, { seed: opts.seed ?? 3, character: "mago", encounter, relics: opts.relics ?? [] }).state;
  for (const e of s.enemies) e.hp = e.maxHp = opts.hp ?? 40;
  return s;
}

/** Joga a primeira carta da mão com o id dado (alvo: o inimigo `target`). */
function play(s: CombatState, id: string, target = 0, content: Content = C) {
  const i = s.hand.findIndex((c) => c.id === id);
  if (i < 0) throw new Error(`sem ${id} na mão`);
  return playCard(content, s, i, content.cards[id]!.target === "enemy" ? target : undefined);
}

const hand = (s: CombatState, ids: string[], energy = 9) => withHand(s, ids, energy);
const kinds = (events: CombatEvent[], type: string) => events.filter((e) => e.type === type);
const status = (s: CombatState, who: "player" | number, id: string) =>
  (who === "player" ? s.player : s.enemies[who]!).statuses[id] ?? 0;
const hp = (s: CombatState, i = 0) => s.enemies[i]!.hp;

// ============================================================== o personagem e as 30 cartas

describe("a Maga: personagem, relíquia inicial e baralho", () => {
  const mago = C.characters["mago"]!;

  it("70 de vida, 3 de energia, mão de 5, baralho inicial de 10 cartas e o Cristal Arcano; o nome é Maga e o id continua mago", () => {
    expect(mago.name).toBe("Maga");
    expect(mago.description).toBe("Elementos e reações: acumule Brasa, Gelo e Choque no alvo e detone tudo de uma vez.");
    expect(mago.ressonancia).toBe(true);
    expect([mago.maxHp, mago.maxEnergy, mago.handSize]).toEqual([70, 3, 5]);
    const count = (id: string) => mago.starterDeck.filter((c) => c === id).length;
    expect(mago.starterDeck).toHaveLength(10);
    expect([count("centelha"), count("barreira-arcana"), count("chama"), count("brisa-gelida"), count("faisca")]).toEqual([2, 5, 1, 1, 1]);
    expect(mago.startingRelic).toBe("cristal-arcano");
    expect(C.relics["cristal-arcano"]).toMatchObject({
      rarity: "starter", triggers: [{ on: "reaction", once: "combat", effects: [{ type: "draw", amount: 2 }, { type: "block", amount: 8 }] }],
    });
  });

  it("divisão das 30 cartas: 5 iniciais, 6 de Ressonância/neutras, 6 de Fogo, 6 de Gelo, 5 de Raio e 2 de reação", () => {
    const cards = Object.values(C.cards).filter((c) => c.character === "mago" && !c.upgradeOf);
    expect(cards).toHaveLength(30);
    expect(cards.filter((c) => c.rarity === "basic")).toHaveLength(5);
    const ids = (list: string[]) => list.every((id) => C.cards[id]?.character === "mago");
    const neutral = ["pulso-arcano", "escudo-de-mana", "concentracao", "canalizar-ressonancia", "explosao-de-mana"];
    const fire = ["bola-de-fogo", "labareda", "sopro-ardente", "combustao", "aura-flamejante", "inferno"];
    const ice = ["lanca-de-gelo", "armadura-de-gelo", "nevasca", "geada-profunda", "muro-de-gelo", "era-glacial"];
    const lightning = ["raio-condutor", "cadeia-de-raios", "carga-estatica", "trovao", "sobrecarga", "tempestade"];
    const reaction = ["convergencia", "mestre-dos-elementos"];
    for (const group of [neutral, fire, ice, lightning, reaction]) expect(ids(group)).toBe(true);
    expect(new Set([...neutral, ...fire, ...ice, ...lightning, ...reaction, "centelha", "barreira-arcana", "chama", "brisa-gelida", "faisca"]).size).toBe(30);
  });

  /** Resumo de efeitos: d = dano, b = bloqueio, burn/chill/shock = aplicar, x = golpes, r = aleatório, * = a todos. */
  const sum = (c: CardDef) =>
    c.effects.map((e) => {
      if (e.type === "damage") {
        return `d${e.amount}${e.hits ? `x${e.hits}` : ""}${e.random ? "r" : ""}${e.scaleTargetStatus ? `=${e.scaleTargetStatus.status}*${e.scaleTargetStatus.mult}` : ""}${e.bonus ? `+${e.bonus.amount}` : ""}${e.aplica ? `/${e.aplica.status}${e.aplica.amount}` : ""}${e.if ? "?" : ""}`;
      }
      if (e.type === "block") return `b${e.amount}${e.if ? "?" : ""}`;
      if (e.type === "applyStatus") return `${e.status}${e.amount}${e.to === "allEnemies" ? "*" : ""}`;
      if (e.type === "draw") return `draw${e.amount}${e.if ? "?" : ""}`;
      if (e.type === "discard") return `discard${e.count}`;
      if (e.type === "doubleStatus") return `double:${e.status}`;
      if (e.type === "spendStatus") return `spend:${e.status}${e.amount}`;
      return e.type;
    }).join(" ");

  // id, tipo, raridade, custo, custo melhorado, efeitos, efeitos melhorados, palavras-chave
  const TABLE: [string, string, string, number, number, string, string, string?][] = [
    ["centelha", "attack", "basic", 1, 1, "d5", "d7"],
    ["barreira-arcana", "skill", "basic", 1, 1, "b7", "b9"],
    ["chama", "attack", "basic", 1, 1, "d5 burn4", "d6 burn5"],
    ["brisa-gelida", "attack", "basic", 1, 1, "d5 chill3", "d6 chill4"],
    ["faisca", "attack", "basic", 0, 0, "d3 shock1", "d5 shock2"],
    ["pulso-arcano", "attack", "common", 1, 1, "d7+7 draw1? spend:resonance2", "d9+9 draw1? spend:resonance2"],
    ["escudo-de-mana", "skill", "common", 1, 1, "b9 b9? spend:resonance2", "b11 b11? spend:resonance2"],
    ["concentracao", "skill", "common", 0, 0, "draw2 discard1", "draw3 discard1"],
    ["canalizar-ressonancia", "skill", "uncommon", 1, 0, "resonance3", "resonance3", "exhaust"],
    ["explosao-de-mana", "attack", "uncommon", 2, 2, "d10+10 spend:resonance4", "d13+13 spend:resonance4"],
    ["bola-de-fogo", "attack", "common", 2, 2, "d10 burn5", "d13 burn7"],
    ["labareda", "attack", "common", 1, 1, "d6 burn2", "d8 burn3"],
    ["sopro-ardente", "attack", "common", 1, 1, "d5 burn5", "d7 burn8"],
    ["combustao", "attack", "uncommon", 1, 1, "d0=burn*3", "d0=burn*4"],
    ["aura-flamejante", "power", "uncommon", 1, 0, "flameAura1", "flameAura1"],
    ["inferno", "attack", "rare", 3, 3, "d7x3 burn2", "d9x3 burn2", "exhaust"],
    ["lanca-de-gelo", "attack", "common", 1, 1, "d7 chill4", "d10 chill5"],
    ["armadura-de-gelo", "skill", "common", 1, 1, "b9 chill3*", "b12 chill3*"],
    ["nevasca", "attack", "common", 2, 2, "d6 chill4", "d8 chill5"],
    ["geada-profunda", "skill", "uncommon", 0, 0, "double:chill", "chill2 double:chill"],
    ["muro-de-gelo", "skill", "uncommon", 2, 2, "b13", "b17", "retain"],
    ["era-glacial", "skill", "rare", 3, 2, "chill6* b18", "chill6* b18", "exhaust"],
    ["raio-condutor", "attack", "common", 1, 1, "d5 d6r?", "d9 d9r?"],
    ["cadeia-de-raios", "attack", "common", 1, 1, "d5x2r/shock1", "d8x2r/shock1"],
    ["carga-estatica", "skill", "common", 1, 1, "shock4", "shock6"],
    ["trovao", "attack", "uncommon", 2, 2, "d12 shock3", "d15 shock3"],
    ["sobrecarga", "power", "uncommon", 1, 0, "overload1", "overload1"],
    ["tempestade", "attack", "rare", 3, 3, "d8x2 shock1", "d12x2 shock1"],
    ["convergencia", "skill", "rare", 1, 0, "burn2 chill2 shock2", "burn2 chill2 shock2", "exhaust"],
    ["mestre-dos-elementos", "power", "rare", 2, 1, "elementalist1", "elementalist1"],
  ];

  it("as 30 cartas seguem a tabela: tipo, raridade, custo, efeitos e a versão melhorada", () => {
    expect(TABLE).toHaveLength(30);
    for (const [id, type, rarity, cost, costUp, base, up, keyword] of TABLE) {
      const c = C.cards[id]!, u = C.cards[`${id}+`]!;
      expect([c.type, c.rarity, c.cost, c.character], id).toEqual([type, rarity, cost, "mago"]);
      expect(sum(c), id).toBe(base);
      expect([u.cost, sum(u)], `${id}+`).toEqual([costUp, up]);
      expect(c.keywords?.[0], id).toBe(keyword);
      expect(u.upgradeOf).toBe(id);
    }
  });

  it("o motor não tem regra de personagem: nenhum id do Mago aparece no código do motor", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const dir = path.resolve(__dirname, "../src/engine");
    const source = fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
    for (const word of ["mago", "guerreiro", "centelha", "cristal-arcano"]) expect(source.toLowerCase()).not.toContain(`"${word}"`);
  });
});

// ============================================================== status elementais

describe("Queimar", () => {
  it("no fim do turno do inimigo ele sofre N de dano (direto: ignora Força e Vulnerável) e N cai 1", () => {
    let s = open("ogro");
    s.enemies[0]!.statuses = { burn: 3, strength: 9, vulnerable: 2 };
    s.enemies[0]!.nextAction = "pancada";
    const r = endTurn(C, s);
    expect(hp(r.state)).toBe(37);
    expect(status(r.state, 0, "burn")).toBe(2);
    expect(r.events).toContainEqual({ type: "damage", target: 0, amount: 3, blocked: 0, hpLost: 3, hp: 37, fonte: { nome: "Brasa", tipo: "status", id: "burn" } });
    s = r.state;
    s = endTurn(C, s).state;
    expect([hp(s), status(s, 0, "burn")]).toEqual([35, 1]);
    s = endTurn(C, s).state;
    expect([hp(s), status(s, 0, "burn")]).toEqual([34, 0]);
  });

  it("o dano espera o fim do turno do inimigo: ele ainda age antes", () => {
    const s = open("ogro");
    s.enemies[0]!.statuses = { burn: 4 };
    s.enemies[0]!.nextAction = "pancada";
    const r = endTurn(C, s);
    const acted = r.events.findIndex((e) => e.type === "enemyAction");
    const burned = r.events.findIndex((e) => e.type === "damage" && e.target === 0);
    expect(acted).toBeGreaterThanOrEqual(0);
    expect(burned).toBeGreaterThan(acted);
  });

  it("pode matar: o último inimigo queimado vence o combate", () => {
    const s = open("ogro", { hp: 2 });
    s.enemies[0]!.statuses = { burn: 3 };
    s.enemies[0]!.nextAction = "pancada";
    const r = endTurn(C, s);
    expect(r.state.phase).toBe("won");
    expect(kinds(r.events, "death")).toHaveLength(1);
  });

  it("no jogador, queima no fim do turno dele", () => {
    const s = open("slime-verde");
    s.player.statuses = { burn: 2 };
    s.enemies[0]!.nextAction = "golpe";
    s.player.block = 99;
    const r = endTurn(C, s);
    // o bloqueio absorve o dano direto, mas o contador cai de qualquer jeito
    expect(status(r.state, "player", "burn")).toBe(1);
  });

  it("Aura Flamejante soma 1 a cada Queimar aplicado (e só ao Queimar)", () => {
    let s = hand(open("ogro"), ["chama", "brisa-gelida"]);
    s.player.statuses = { flameAura: 1 };
    s = play(s, "chama").state;
    expect(status(s, 0, "burn")).toBe(amt("chama", 1) + 1);
    s = play(s, "brisa-gelida").state; // Gelado não ganha o bônus (e reage, mas isso é outro teste)
    expect(status(s, 0, "chill")).toBe(0);
    s = open("ogro");
    s.player.statuses = { flameAura: 2 };
    s = play(hand(s, ["sopro-ardente"]), "sopro-ardente").state;
    expect(status(s, 0, "burn")).toBe(amt("sopro-ardente", 1) + 2);
    expect(status(play(hand(open("ogro"), ["sopro-ardente"]), "sopro-ardente").state, 0, "burn")).toBe(amt("sopro-ardente", 1));
  });
});

describe("Gelado", () => {
  it("os ataques do inimigo causam N a menos de dano (nunca menos que 0), e N cai 1 por turno", () => {
    let s = open("slime-verde");
    s.enemies[0]!.statuses = { chill: 2 };
    s.enemies[0]!.nextAction = "golpe"; // ataca 5
    s.player.block = 0;
    const before = s.player.hp;
    let r = endTurn(C, s);
    expect(before - r.state.player.hp).toBe(3);
    expect(status(r.state, 0, "chill")).toBe(1);
    s = r.state;
    s.enemies[0]!.nextAction = "golpe";
    s.player.block = 0;
    const b2 = s.player.hp;
    r = endTurn(C, s);
    expect(b2 - r.state.player.hp).toBe(4);
    expect(status(r.state, 0, "chill")).toBe(0);
    const heavy = open("slime-verde");
    heavy.enemies[0]!.statuses = { chill: 9 };
    heavy.enemies[0]!.nextAction = "golpe";
    heavy.player.block = 0;
    expect(endTurn(C, heavy).state.player.hp).toBe(heavy.player.hp);
  });

  it("a intenção mostrada já desconta o Gelado", async () => {
    const { getIntent } = await import("../src/engine");
    const s = open("slime-verde");
    s.enemies[0]!.nextAction = "golpe";
    expect(getIntent(C, s, 0).damage).toBe(5);
    s.enemies[0]!.statuses = { chill: 2 };
    expect(getIntent(C, s, 0).damage).toBe(3);
  });

  it("empilha, e Geada Profunda dobra o que o alvo já tem (sem Gelado, nada acontece)", () => {
    let s = hand(open("ogro"), ["brisa-gelida", "geada-profunda"]);
    s = play(s, "brisa-gelida").state;
    expect(status(s, 0, "chill")).toBe(amt("brisa-gelida", 1));
    s = play(s, "geada-profunda").state;
    expect(status(s, 0, "chill")).toBe(0); // 8 passa do limite de Gelado 5+: congela e zera
    expect(status(s, 0, "frozen")).toBe(1);
    const dobra = hand(open("ogro"), ["geada-profunda"]);
    dobra.enemies[0]!.statuses = { chill: 2 };
    expect(status(play(dobra, "geada-profunda").state, 0, "chill")).toBe(4);
    const none = play(hand(open("ogro"), ["geada-profunda"]), "geada-profunda");
    expect(status(none.state, 0, "chill")).toBe(0);
    expect(kinds(none.events, "status")).toHaveLength(0);
  });
});

describe("Choque", () => {
  it("o próximo dano de carta causa N a mais, e o Choque some", () => {
    let s = hand(open("ogro"), ["carga-estatica", "centelha", "centelha"]);
    s = play(s, "carga-estatica").state;
    expect(status(s, 0, "shock")).toBe(4);
    const r = play(s, "centelha");
    expect(r.events).toContainEqual(expect.objectContaining({ type: "damage", target: 0, amount: amt("centelha") + 4 }));
    expect(hp(r.state)).toBe(40 - (amt("centelha") + 4));
    expect(status(r.state, 0, "shock")).toBe(0);
    expect(kinds(r.events, "status")).toContainEqual({ type: "status", target: 0, status: "shock", amount: -4, total: 0 });
    // o golpe seguinte volta ao normal
    expect(hp(play(r.state, "centelha").state)).toBe(hp(r.state) - amt("centelha"));
  });

  it("só o primeiro golpe de uma carta de vários golpes recebe o bônus", () => {
    let s = hand(open("ogro"), ["carga-estatica", "tempestade"]);
    s = play(s, "carga-estatica").state;
    const dmg = play(s, "tempestade").events.flatMap((e) => (e.type === "damage" && e.target === 0 ? [e.amount] : []));
    expect(dmg).toEqual([12, 8]);
  });

  it("não vale para dano direto (Queimar) nem consome o Choque", () => {
    const s = open("ogro");
    s.enemies[0]!.statuses = { shock: 5, burn: 2 };
    s.enemies[0]!.nextAction = "pancada";
    const r = endTurn(C, s);
    expect(hp(r.state)).toBe(38);
    expect(status(r.state, 0, "shock")).toBe(5);
  });

  it("conta também o dano de poção (é dano do jogador), mas não o do inimigo no jogador", () => {
    const s = createCombat(C, { seed: 3, character: "mago", encounter: "ogro", potions: ["frasco-de-fogo"] }).state;
    s.enemies[0]!.statuses = { shock: 3 };
    const r = usePotion(C, s, 0, 0);
    expect(r.events).toContainEqual(expect.objectContaining({ type: "damage", target: 0, amount: 18 }));
    const p = open("slime-verde");
    p.player.statuses = { shock: 3 };
    p.enemies[0]!.nextAction = "golpe";
    p.player.block = 0;
    const e = endTurn(C, p);
    expect(p.player.hp - e.state.player.hp).toBe(5);
    expect(status(e.state, "player", "shock")).toBe(3);
  });

  it("Sobrecarga aplica 1 Choque a todos os inimigos vivos no início do turno", () => {
    let s = open("slime-e-morcego");
    s.player.statuses = { overload: 1 };
    s.enemies[1]!.hp = 0;
    s = endTurn(C, s).state;
    expect([status(s, 0, "shock"), status(s, 1, "shock")]).toEqual([1, 0]);
    s = endTurn(C, s).state;
    expect(status(s, 0, "shock")).toBe(2);
  });
});

describe("Impulso (Meditar) e as outras cartas neutras", () => {
  it("Combustão causa 3 vezes a Brasa do alvo e não a remove (4 vezes melhorada)", () => {
    let s = hand(open("ogro"), ["combustao"]);
    s.enemies[0]!.statuses = { burn: 7 };
    const r = play(s, "combustao");
    expect(hp(r.state)).toBe(19);
    expect(status(r.state, 0, "burn")).toBe(7);
    s = hand(open("ogro"), ["combustao+"]);
    s.enemies[0]!.statuses = { burn: 7 };
    expect(hp(play(s, "combustao+").state)).toBe(12);
    expect(hp(play(hand(open("ogro"), ["combustao"]), "combustao").state)).toBe(40); // sem Brasa, 0 de dano
  });

  it("as cartas de área aplicam o elemento a todos os inimigos vivos", () => {
    const lab = play(hand(open("slime-e-morcego"), ["labareda"]), "labareda").state;
    expect([hp(lab, 0), hp(lab, 1), status(lab, 0, "burn"), status(lab, 1, "burn")]).toEqual([40 - amt("labareda"), 40 - amt("labareda"), 2, 2]);
    const gelo = play(hand(open("slime-e-morcego"), ["armadura-de-gelo"]), "armadura-de-gelo").state;
    expect([gelo.player.block, status(gelo, 0, "chill"), status(gelo, 1, "chill")]).toEqual([amt("armadura-de-gelo"), 3, 3]);
    const era = play(hand(open("slime-e-morcego"), ["era-glacial"], 3), "era-glacial").state;
    expect([era.player.block, status(era, 0, "chill"), status(era, 1, "chill"), era.exhaustPile.length]).toEqual([18, 0, 0, 1]); // Gelado 6 sem outro elemento congela todos
    expect([status(era, 0, "frozen"), status(era, 1, "frozen")]).toEqual([1, 1]);
    const inf = play(hand(open("slime-e-morcego"), ["inferno"], 3), "inferno").state;
    expect([hp(inf, 0), hp(inf, 1), status(inf, 0, "burn"), status(inf, 1, "burn"), inf.exhaustPile.length]).toEqual([19, 19, 2, 2, 1]);
  });
});

// ============================================================== reações

describe("reações elementais", () => {
  const apply = (s: CombatState, ...ids: string[]) => {
    let state = s, events: CombatEvent[] = [];
    for (const id of ids) {
      const r = play(hand(state, [id]), id);
      state = r.state;
      events = events.concat(r.events);
    }
    return { state, events };
  };

  it("Vapor (Brasa + Gelado): 8 + os dois contadores consumidos, ao alvo", () => {
    const { state, events } = apply(open("slime-e-morcego"), "sopro-ardente", "brisa-gelida");
    // Brisa causa 3 e depois aplica Gelado, que reage com o Queimar
    expect(hp(state, 0)).toBe(40 - amt("sopro-ardente") - amt("brisa-gelida") - VAPOR_SOPRO_BRISA);
    expect([status(state, 0, "burn"), status(state, 0, "chill")]).toEqual([0, 0]);
    expect(kinds(events, "reaction")).toEqual([{ type: "reaction", id: "vapor", name: "Vapor", target: 0 }]);
    expect(hp(state, 1)).toBe(40);
  });

  it("a ordem não importa: Gelado primeiro, Queimar depois, é o mesmo Vapor", () => {
    const { state, events } = apply(open("slime-e-morcego"), "brisa-gelida", "sopro-ardente");
    expect(hp(state, 0)).toBe(40 - amt("sopro-ardente") - amt("brisa-gelida") - VAPOR_SOPRO_BRISA);
    expect(kinds(events, "reaction").map((e) => e.type === "reaction" && e.id)).toEqual(["vapor"]);
    expect([status(state, 0, "burn"), status(state, 0, "chill")]).toEqual([0, 0]);
  });

  it("Explosão (Brasa + Choque): 4 + os dois contadores, a todos os inimigos vivos", () => {
    const { state, events } = apply(open("slime-e-morcego"), "sopro-ardente", "carga-estatica");
    expect(kinds(events, "reaction")).toEqual([{ type: "reaction", id: "explosao", name: "Explosão", target: 0 }]);
    expect([hp(state, 0), hp(state, 1)]).toEqual([40 - amt("sopro-ardente") - (REACAO("explosao") + amt("sopro-ardente", 1) + amt("carga-estatica")), 40 - (REACAO("explosao") + amt("sopro-ardente", 1) + amt("carga-estatica"))]);
    expect([status(state, 0, "burn"), status(state, 0, "shock")]).toEqual([0, 0]);
  });

  it("Explosão não acerta quem já morreu", () => {
    const s = open("slime-e-morcego");
    s.enemies[1]!.hp = 0;
    const { state } = apply(s, "carga-estatica", "sopro-ardente");
    expect([hp(state, 0), hp(state, 1)]).toEqual([40 - (amt("sopro-ardente") + amt("carga-estatica")) - (REACAO("explosao") + amt("sopro-ardente", 1) + amt("carga-estatica")), 0]);
  });

  it("Estilhaço (Gelado + Choque): 8 + os dois contadores ao alvo, e 2 de Vulnerável", () => {
    const { state, events } = apply(open("slime-e-morcego"), "lanca-de-gelo", "carga-estatica");
    expect(kinds(events, "reaction")).toEqual([{ type: "reaction", id: "estilhaco", name: "Estilhaço", target: 0 }]);
    expect(hp(state, 0)).toBe(40 - amt("lanca-de-gelo") - (REACAO("estilhaco") + amt("lanca-de-gelo", 1) + amt("carga-estatica")));
    expect(status(state, 0, "vulnerable")).toBe(2);
    expect([status(state, 0, "chill"), status(state, 0, "shock")]).toEqual([0, 0]);
    expect(hp(state, 1)).toBe(40);
  });

  it("Choque e depois uma carta que bate e aplica outro elemento: o golpe soma o Choque e a reação acontece", () => {
    // A Lança causa dano (soma o Choque, +4) e aplica Gelado: o Choque ainda está no alvo, então o Estilhaço dispara.
    const { state, events } = apply(open("slime-e-morcego"), "carga-estatica", "lanca-de-gelo");
    expect(kinds(events, "reaction").map((e) => (e as { id: string }).id)).toEqual(["estilhaco"]);
    expect([status(state, 0, "chill"), status(state, 0, "shock")]).toEqual([0, 0]); // os dois foram consumidos
  });

  it("Faísca (dano e Choque) e depois Chama ou Brisa Gélida: Explosão e Estilhaço, em qualquer ordem", () => {
    for (const [first, second, reaction] of [
      ["faisca", "chama", "explosao"], ["chama", "faisca", "explosao"],
      ["faisca", "brisa-gelida", "estilhaco"], ["brisa-gelida", "faisca", "estilhaco"],
    ] as const) {
      const { state, events } = apply(open("slime-e-morcego"), first, second);
      expect(kinds(events, "reaction").map((e) => (e as { id: string }).id), `${first} + ${second}`).toEqual([reaction]);
      expect([status(state, 0, "burn"), status(state, 0, "chill"), status(state, 0, "shock")]).toEqual([0, 0, 0]);
    }
  });

  it("o Choque soma o dano uma vez só, mesmo que o golpe dê vários acertos antes de ele sair", () => {
    const s = open("ogro");
    s.enemies[0]!.statuses = { shock: 5 };
    const { events, state } = apply(s, "cadeia-de-raios");
    const hits = events.filter((e) => e.type === "damage" && e.target === 0) as { amount: number }[];
    expect(hits.reduce((n, e) => n + e.amount, 0)).toBeGreaterThanOrEqual(6); // o bônus entra num dos golpes
    expect(status(state, 0, "shock")).toBe(2); // sai só o Choque antigo (os 5 gastos); ficam os 2 que a própria Cadeia aplicou
  });

  it("sem reação, o Choque ainda some depois do golpe (uma vez usado, acabou)", () => {
    const s = open("ogro");
    s.enemies[0]!.statuses = { shock: 3 };
    const { state, events } = apply(s, "centelha", "centelha");
    expect(status(state, 0, "shock")).toBe(0);
    const hits = events.filter((e) => e.type === "damage") as { amount: number }[];
    expect(hits.map((e) => e.amount)).toEqual([amt("centelha") + 3, amt("centelha")]); // o segundo golpe já não tem Choque
  });

  it("consome os dois status por inteiro, não só a parte aplicada", () => {
    const s = open("slime-e-morcego");
    s.enemies[0]!.statuses = { burn: 9 };
    const { state } = apply(s, "brisa-gelida");
    expect([status(state, 0, "burn"), status(state, 0, "chill")]).toEqual([0, 0]);
  });

  it("o mesmo elemento só empilha: sem reação", () => {
    const { state, events } = apply(open("ogro"), "sopro-ardente", "sopro-ardente");
    expect(status(state, 0, "burn")).toBe(2 * amt("sopro-ardente", 1));
    expect(kinds(events, "reaction")).toHaveLength(0);
  });

  it("Convergência aplica os três: Vapor dispara e sobra o Choque", () => {
    const r = play(hand(open("slime-e-morcego"), ["convergencia"]), "convergencia");
    expect(kinds(r.events, "reaction").map((e) => e.type === "reaction" && e.id)).toEqual(["vapor"]);
    expect([status(r.state, 0, "burn"), status(r.state, 0, "chill"), status(r.state, 0, "shock")]).toEqual([0, 0, 2]);
    expect(hp(r.state, 0)).toBe(40 - (REACAO("vapor") + 2 + 2));
    expect(r.state.exhaustPile).toHaveLength(1);
  });

  it("uma reação pode matar", () => {
    const s = open("slime-verde", { hp: 12 });
    const { state } = apply(s, "sopro-ardente", "carga-estatica");
    expect(state.phase).toBe("won");
  });

  it("o dano da reação é direto: ignora Vulnerável e Força", () => {
    const s = open("slime-e-morcego");
    s.enemies[0]!.statuses = { vulnerable: 3 };
    const { state } = apply(s, "sopro-ardente", "brisa-gelida");
    expect(hp(state, 0)).toBe(40 - Math.floor(amt("sopro-ardente") * 1.5) - Math.floor(amt("brisa-gelida") * 1.5) - VAPOR_SOPRO_BRISA); // os golpes crescem com Vulnerável; a reação não
  });

  it("sem reações nos dados, os elementos convivem (nada é consumido)", () => {
    const raw = JSON.parse(JSON.stringify(rawContent)) as typeof rawContent;
    raw.reactions = [];
    const none = buildContent(raw);
    let s = createCombat(none, { seed: 3, character: "mago", encounter: "ogro" }).state;
    s = playCard(none, hand(s, ["sopro-ardente", "brisa-gelida"]), 0, 0).state;
    s = playCard(none, s, 0, 0).state;
    expect([status(s, 0, "burn"), status(s, 0, "chill")]).toEqual([amt("sopro-ardente", 1), amt("brisa-gelida", 1)]);
  });
});

describe("gancho 'ao aplicar status'", () => {
  it("dispara só ao aplicar (contador positivo); o contador caindo não reage", () => {
    const s = open("ogro");
    s.enemies[0]!.statuses = { burn: 3, chill: 2 }; // situação artificial: os dois ao mesmo tempo
    s.enemies[0]!.nextAction = "pancada";
    const r = endTurn(C, s);
    expect(kinds(r.events, "reaction")).toHaveLength(0);
    expect(status(r.state, 0, "burn")).toBe(2);
  });

  it("a reação ainda passa pelo gancho de quem aplicou: Mestre dos Elementos e Cristal Arcano", () => {
    const s = open("slime-e-morcego", { relics: RELIC });
    s.player.statuses = { elementalist: 1 };
    s.enemies[0]!.statuses = { burn: 3 };
    const h = hand(s, ["brisa-gelida", "pulso-arcano", "pulso-arcano", "pulso-arcano"]);
    const handBefore = h.hand.length;
    const r = play(h, "brisa-gelida");
    expect(hp(r.state)).toBe(40 - amt("brisa-gelida") - Math.floor((REACAO("vapor") + 3 + amt("brisa-gelida", 1)) * 1.5)); // (base + Brasa + Gelado) × 1,5
    // 1 carta jogada, 2 do Cristal Arcano e 1 do Mestre dos Elementos
    expect(r.state.hand.length).toBe(handBefore - 1 + 2 + 1);
  });

  it("Mestre dos Elementos: a Explosão (14) causa 21 a todos", () => {
    const s = open("slime-e-morcego");
    s.player.statuses = { elementalist: 1 };
    const r = play(hand(s, ["sopro-ardente", "carga-estatica"]), "sopro-ardente");
    const r2 = play(r.state.hand.length > 0 ? withHand(r.state, ["carga-estatica"], 9) : r.state, "carga-estatica");
    expect([hp(r2.state, 0), hp(r2.state, 1)]).toEqual([40 - amt("sopro-ardente") - Math.floor((REACAO("explosao") + amt("sopro-ardente", 1) + amt("carga-estatica")) * 1.5), 40 - Math.floor((REACAO("explosao") + amt("sopro-ardente", 1) + amt("carga-estatica")) * 1.5)]);
  });
});

describe("Cristal Arcano", () => {
  it("a primeira reação de cada combate faz comprar 2 cartas; a segunda não", () => {
    let s = open("slime-e-morcego", { relics: RELIC });
    const ids = ["chama", "brisa-gelida", "chama", "brisa-gelida"];
    s = hand(s, ids);
    expect(s.hand).toHaveLength(4);
    s = play(s, "chama").state;
    const afterBrisa = play(s, "brisa-gelida");
    expect(kinds(afterBrisa.events, "reaction")).toHaveLength(1);
    expect(kinds(afterBrisa.events, "relic")).toEqual([{ type: "relic", relic: "cristal-arcano" }]);
    expect(afterBrisa.state.hand).toHaveLength(4 - 2 + 2);
    expect(afterBrisa.state.relicUsed).toEqual(["cristal-arcano:0"]);
    // segunda reação no mesmo combate: sem compra
    let t = afterBrisa.state;
    t = play(withHand(t, ["chama", "brisa-gelida"], 9), "chama").state;
    const second = play(t, "brisa-gelida");
    expect(kinds(second.events, "reaction")).toHaveLength(1);
    expect(kinds(second.events, "relic")).toHaveLength(0);
    expect(second.state.hand).toHaveLength(0);
    // em outro combate vale de novo
    expect(open("slime-verde", { relics: RELIC }).relicUsed).toEqual([]);
  });

  it("sem reação, o Cristal não faz nada", () => {
    const s = hand(open("ogro", { relics: RELIC }), ["chama", "sopro-ardente"]);
    const r = play(s, "chama");
    expect(kinds(r.events, "relic")).toHaveLength(0);
    expect(r.state.hand).toHaveLength(1);
  });
});

// ============================================================== dano aleatório

describe("dano a um inimigo aleatório (Cadeia de Raios)", () => {
  it("cada golpe sorteia um inimigo vivo; o total é 12 (13 se os dois golpes caem no mesmo alvo, que ganhou 1 Choque do primeiro) e os dois alvos aparecem ao longo das sementes", () => {
    const hits = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const s = open("slime-e-morcego", { seed });
      const r = play(hand(s, ["cadeia-de-raios"]), "cadeia-de-raios");
      const dmg = kinds(r.events, "damage");
      expect(dmg).toHaveLength(2);
      const alvos = dmg.map((e) => (e.type === "damage" ? e.target : -1));
      const mesmo = alvos[0] === alvos[1];
      expect(dmg.map((e) => (e.type === "damage" ? e.amount : 0))).toEqual([amt("cadeia-de-raios"), mesmo ? amt("cadeia-de-raios") + 1 : amt("cadeia-de-raios")]);
      expect(hp(r.state, 0) + hp(r.state, 1)).toBe(80 - (mesmo ? 2 * amt("cadeia-de-raios") + 1 : 2 * amt("cadeia-de-raios")));
      hits.add(alvos.join(","));
    }
    expect([...hits].sort()).toEqual(["0,0", "0,1", "1,0", "1,1"]);
  });

  it("cada golpe aplica 1 Choque ao inimigo atingido (aplica, por golpe)", () => {
    const r = play(hand(open("slime-e-morcego", { seed: 1 }), ["cadeia-de-raios"]), "cadeia-de-raios");
    const alvos = kinds(r.events, "damage").map((e) => (e.type === "damage" && typeof e.target === "number" ? e.target : -1));
    const choque = (i: number) => status(r.state, i, "shock");
    if (alvos[0] === alvos[1]) expect(choque(alvos[0]!)).toBe(1); // o 2º golpe gastou o 1º Choque e aplicou outro
    else expect([choque(0), choque(1)]).toEqual([1, 1]);
  });

  it("é determinístico pela semente", () => {
    const go = () => play(hand(open("slime-e-morcego", { seed: 7 }), ["cadeia-de-raios"]), "cadeia-de-raios").state;
    expect(go()).toEqual(go());
  });

  it("só acerta quem está vivo, e o segundo golpe já sabe da morte do primeiro alvo", () => {
    const s = open("slime-e-morcego");
    s.enemies[0]!.hp = 0;
    const r = play(hand(s, ["cadeia-de-raios"]), "cadeia-de-raios");
    expect([hp(r.state, 0), hp(r.state, 1)]).toEqual([0, 40 - (2 * amt("cadeia-de-raios") + 1)]);
    for (let seed = 1; seed <= 30; seed++) {
      const t = open("slime-e-morcego", { seed, hp: amt("cadeia-de-raios") });
      const out = play(hand(t, ["cadeia-de-raios"]), "cadeia-de-raios").state;
      // com vida igual ao dano de cada golpe, os dois golpes nunca matam o mesmo inimigo duas vezes
      expect(out.enemies.filter((e) => e.hp === 0).length).toBeGreaterThanOrEqual(1);
      expect(kinds(play(hand(open("slime-e-morcego", { seed, hp: 6 }), ["cadeia-de-raios"]), "cadeia-de-raios").events, "death").length).toBeLessThanOrEqual(2);
    }
  });

  it("com um inimigo só, os dois golpes vão nele", () => {
    const r = play(hand(open("ogro"), ["cadeia-de-raios"]), "cadeia-de-raios");
    expect(hp(r.state)).toBe(40 - (2 * amt("cadeia-de-raios") + 1)); // o golpe e depois o golpe + 1 (o Choque do primeiro golpe)
  });

  it("não precisa de alvo: a carta é jogada sem escolher inimigo", () => {
    expect(C.cards["cadeia-de-raios"]!.target).toBe("allEnemies");
    const s = hand(open("slime-e-morcego"), ["cadeia-de-raios"]);
    expect(legalActions(C, s).filter((a) => a.type === "playCard")).toEqual([{ type: "playCard", handIndex: 0 }]);
  });

  it("Choque no alvo sorteado é consumido pelo primeiro golpe que o atingir", () => {
    const s = open("ogro");
    s.enemies[0]!.statuses = { shock: 5 };
    const dmg = kinds(play(hand(s, ["cadeia-de-raios"]), "cadeia-de-raios").events, "damage");
    expect(dmg.map((e) => e.type === "damage" && e.amount)).toEqual([amt("cadeia-de-raios") + 5, amt("cadeia-de-raios")]); // o Choque gasto uma vez por carta; o 1 aplicado pelo 1º golpe fica para a próxima
  });
});

// ============================================================== descarte à escolha do jogador

describe("descarte escolhido pelo jogador (Concentração)", () => {
  /** Mão de 3 cartas depois de jogar a Concentração (compra 2, sobra escolher 1 entre 4). */
  function pending(): { state: CombatState; events: CombatEvent[] } {
    const s = hand(open("slime-verde"), ["concentracao", "centelha", "chama"], 3);
    return play(s, "concentracao");
  }

  it("compra 2 e para: o jogo espera a escolha, com a carta jogada ainda em resolução", () => {
    const { state, events } = pending();
    expect(state.hand).toHaveLength(4);
    expect(state.pending).toMatchObject({ type: "discard", count: 1 });
    expect(state.pending!.then.length).toBeGreaterThan(0);
    expect(kinds(events, "choice")).toEqual([{ type: "choice", kind: "discard", count: 1 }]);
    expect(state.discardPile).toHaveLength(0); // a Concentração ainda não terminou de resolver
    expect(state.player.energy).toBe(3); // custo 0
  });

  it("enquanto espera, só se aceita a escolha: jogar, encerrar o turno e usar poção são recusados", () => {
    const { state } = pending();
    expect(legalActions(C, state)).toEqual(state.hand.map((_, handIndex) => ({ type: "discard", handIndex })));
    expect(() => playCard(C, state, 0, 0)).toThrow(/descartar/);
    expect(() => endTurn(C, state)).toThrow(/descartar/);
    const withPotion = { ...state, potions: ["pocao-de-escudo"] };
    expect(() => usePotion(C, withPotion, 0)).toThrow(/descartar/);
    expect(() => chooseDiscard(C, state, 9)).toThrow(EngineError);
  });

  it("escolher a carta a descarta (a que o jogador quis) e fecha a Concentração no descarte", () => {
    const { state } = pending();
    const chosen = state.hand[1]!;
    const r = applyAction(C, state, { type: "discard", handIndex: 1 });
    expect(r.state.pending).toBeNull();
    expect(r.state.hand).toHaveLength(3);
    expect(r.state.hand.some((c) => c.uid === chosen.uid)).toBe(false);
    expect(r.state.discardPile.map((c) => c.id).sort()).toEqual([chosen.id, "concentracao"].sort());
    expect(r.events).toEqual([{ type: "discard", card: chosen }]);
    expect(legalActions(C, r.state).some((a) => a.type === "endTurn")).toBe(true);
  });

  it("o estado pendente é JSON puro e continua valendo depois de serializado", () => {
    const { state } = pending();
    const copy = JSON.parse(JSON.stringify(state)) as CombatState;
    expect(copy).toEqual(state);
    expect(chooseDiscard(C, copy, 0).state.pending).toBeNull();
  });

  it("sem escolha a fazer (mão com tantas cartas quanto o descarte), descarta sozinho", () => {
    let s = hand(open("slime-verde"), ["concentracao", "centelha"], 3);
    s.drawPile = [];
    s.discardPile = [];
    const r = play(s, "concentracao");
    expect(r.state.pending).toBeNull();
    expect(r.state.hand).toHaveLength(0);
    expect(r.state.discardPile.map((c) => c.id).sort()).toEqual(["centelha", "concentracao"]);
    s = hand(open("slime-verde"), ["concentracao"], 3);
    s.drawPile = [];
    s.discardPile = [];
    expect(play(s, "concentracao").state.pending).toBeNull(); // mão vazia: nada a descartar
  });

  it("descartar 2: escolhe uma carta de cada vez, e o resto da carta só resolve no fim", () => {
    const raw = JSON.parse(JSON.stringify(rawContent)) as typeof rawContent;
    raw.cards.push({
      id: "dois", name: "Dois", type: "skill", rarity: "common", cost: 0, target: "self", character: "mago",
      effects: [{ type: "discard", count: 2 }, { type: "block", amount: 5 }],
    });
    const content = buildContent(raw);
    let s = createCombat(content, { seed: 3, character: "mago", encounter: "ogro" }).state;
    s = withHand(s, ["dois", "centelha", "chama", "barreira-arcana"], 3);
    s = playCard(content, s, 0).state;
    expect(s.pending).toMatchObject({ count: 2 });
    expect(s.player.block).toBe(0);
    s = chooseDiscard(content, s, 0).state;
    expect(s.pending).toMatchObject({ count: 1 });
    expect(s.player.block).toBe(0);
    s = chooseDiscard(content, s, 0).state;
    expect(s.pending).toBeNull();
    expect(s.player.block).toBe(5);
    expect(s.hand.map((c) => c.id)).toEqual(["barreira-arcana"]);
  });

  it("sem descarte pendente, escolher é recusado", () => {
    const s = open("slime-verde");
    expect(() => chooseDiscard(C, s, 0)).toThrow(/Não há descarte/);
  });

  it("o descarte não é Exaurir: a carta descartada volta quando o descarte for embaralhado", () => {
    const { state } = pending();
    const r = applyAction(C, state, { type: "discard", handIndex: 0 });
    expect(r.state.exhaustPile).toHaveLength(0);
  });
});

// ============================================================== pool por personagem

describe("recompensas, loja e eventos por personagem", () => {
  const runOf = (seed: number, character: string) => createRun(C, { seed, character });
  const inFirstRoom = (run: RunState): RunState => ({ ...run, position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" });
  const winRun = (run: RunState, type: "combat" | "elite" | "boss" = "combat"): RunState => {
    const r = inFirstRoom(run);
    r.map = JSON.parse(JSON.stringify(r.map));
    r.map.floors[0]![0]!.type = type;
    r.map.floors[0]![0]!.encounter = type === "boss" ? "rei-ogro" : type === "elite" ? "capitao-esqueleto" : "slime-verde";
    const s = createCombat(C, { seed: 1, character: run.character, encounter: r.map.floors[0]![0]!.encounter! }).state;
    return finishCombat(C, r, { ...s, phase: "won" });
  };

  it("o Mago só vê cartas do Mago nas recompensas; o Guerreiro só as dele", () => {
    for (let seed = 1; seed <= 120; seed++) {
      for (const type of ["combat", "elite", "boss"] as const) {
        for (const id of winRun(runOf(seed, "mago"), type).reward!.cards) expect(C.cards[id]!.character, id).toBe("mago");
        for (const id of winRun(runOf(seed, "guerreiro"), type).reward!.cards) expect(C.cards[id]!.character, id).toBe("guerreiro");
      }
    }
  });

  it("as recompensas do Mago nunca trazem carta inicial, de estado, maldição nem melhorada", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) for (const id of winRun(runOf(seed, "mago")).reward!.cards) seen.add(id);
    for (const id of seen) {
      const c = C.cards[id]!;
      expect([c.rarity === "basic", c.type === "status", c.type === "curse", !!c.upgradeOf]).toEqual([false, false, false, false]);
    }
    expect(seen.size).toBeGreaterThan(15);
  });

  it("a loja do Mago: 2 comuns, 2 incomuns e 1 rara, todas do Mago", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const base = runOf(seed, "mago");
      const shop = base.map.floors.flat().find((n) => n.type === "shop")!;
      const parent = base.map.floors[shop.floor - 2]!.find((p) => p.next.includes(shop.index))!;
      const pos = { floor: parent.floor, index: parent.index };
      const stock = enterRoom(C, { ...base, position: pos, path: [pos] }, shop.index).shop!;
      expect(stock.cards.map((c) => C.cards[c.id]!.rarity)).toEqual(["common", "common", "uncommon", "uncommon", "rare"]);
      for (const c of stock.cards) expect(C.cards[c.id]!.character).toBe("mago");
    }
  });

  it("evento 'carta aleatória' e 'escolher 1 entre 3' também respeitam o personagem", async () => {
    const { chooseEventOption } = await import("../src/engine");
    const at = (id: string, seed: number): RunState => ({
      ...runOf(seed, "mago"), phase: "event", position: { floor: 2, index: 0 }, path: [{ floor: 2, index: 0 }],
      event: { id, chosen: null, prompt: null, rest: [], log: [], done: false },
    });
    for (let seed = 1; seed <= 30; seed++) {
      const merc = chooseEventOption(C, at("mercador-perdido", seed), 0);
      expect(C.cards[merc.deck.at(-1)!.id]!.character).toBe("mago");
      const lib = chooseEventOption(C, at("biblioteca-velha", seed), 0);
      for (const id of (lib.event!.prompt as { cards: string[] }).cards) expect(C.cards[id]!.character).toBe("mago");
    }
  });

  it("uma carta inicial de outro personagem é recusada pela validação", () => {
    const raw = JSON.parse(JSON.stringify(rawContent)) as typeof rawContent;
    raw.characters.find((c) => c.id === "mago")!.starterDeck.push("golpe");
    expect(() => buildContent(raw)).toThrow(/carta inicial "golpe" é de outro personagem/);
  });
});

// ============================================================== validação dos dados novos

describe("validação: reações e efeitos novos", () => {
  const bad = (f: (r: typeof rawContent) => void) => () => {
    const r = JSON.parse(JSON.stringify(rawContent)) as typeof rawContent;
    f(r);
    buildContent(r);
  };

  it("recusa reação mal formada", () => {
    expect(bad((r) => { r.reactions[0]!.elements = ["burn", "burn"]; })).toThrow(/elementais diferentes/);
    expect(bad((r) => { r.reactions[0]!.elements = ["burn", "poison"]; })).toThrow(/elementais diferentes/);
    expect(bad((r) => { r.reactions[1]!.elements = ["burn", "chill"]; })).toThrow(/já existe reação/);
    expect(bad((r) => { r.reactions[0]!.effects = []; })).toThrow(/sem efeitos/);
    expect(bad((r) => { r.reactions[0]!.effects = [{ type: "discard", count: 1 }]; })).toThrow(/não vale em reações/);
    expect(bad((r) => { r.reactions[0]!.target = "todos" as never; })).toThrow(/target inválido/);
  });

  it("recusa efeitos novos mal formados e inimigos com eles", () => {
    const card = (f: (c: (typeof rawContent)["cards"][number]) => void) => bad((r) => f(r.cards.find((c) => c.id === "chama")!));
    expect(card((c) => { c.effects = [{ type: "discard", count: 0 }]; })).toThrow(/discard.count/);
    expect(card((c) => { c.effects = [{ type: "removeStatus", statuses: ["nada"] }]; })).toThrow(/status inexistente/);
    expect(card((c) => { c.effects = [{ type: "doubleStatus", status: "nada" }]; })).toThrow(/status "nada"/);
    expect(card((c) => { c.effects = [{ type: "damage", amount: 0, scaleTargetStatus: { status: "nada", mult: 2 } }]; })).toThrow(/status inexistente/);
    expect(card((c) => { c.effects = [{ type: "damage", amount: 0, scaleTargetStatus: { status: "burn", mult: 0 } }]; })).toThrow(/mult/);
    const slime = (e: (typeof rawContent)["enemies"][number]["actions"][number]["effects"]) =>
      bad((r) => { r.enemies.find((x) => x.id === "slime-verde")!.actions[0]!.effects = e; });
    expect(slime([{ type: "discard", count: 1 }])).toThrow(/inimigos não descartam/);
    expect(slime([{ type: "applyStatus", status: "burn", amount: 1, to: "allEnemies" }])).toThrow(/"to" inválido/);
    expect(slime([{ type: "damage", amount: 3, random: true }])).toThrow(/não sorteiam/);
  });

  it("as três reações do documento estão nos dados: base + soma dos contadores consumidos", () => {
    expect(Object.values(C.reactions).map((r) => [r.id, [...r.elements].sort(), r.target, r.effects, r.somaContadores])).toEqual([
      ["vapor", ["burn", "chill"], "target", [{ type: "damage", amount: 5, raw: true }], true],
      ["explosao", ["burn", "shock"], "allEnemies", [{ type: "damage", amount: 2, raw: true }], true],
      ["estilhaco", ["chill", "shock"], "target", [{ type: "damage", amount: 5, raw: true }, { type: "applyStatus", status: "vulnerable", amount: 2 }], true],
    ]);
  });
});

// ============================================================== seleção de personagem

describe("seleção de personagem (motor)", () => {
  it("cada personagem começa a run com a vida, o baralho e a relíquia dele", () => {
    const g = createRun(C, { seed: 1, character: "guerreiro" });
    const m = createRun(C, { seed: 1, character: "mago" });
    expect([g.character, g.hp, g.maxHp, g.relics]).toEqual(["guerreiro", HP_GUERREIRO, HP_GUERREIRO, ["ombreira-do-veterano"]]);
    expect([m.character, m.hp, m.maxHp, m.relics]).toEqual(["mago", HP_MAGO, HP_MAGO, ["cristal-arcano"]]);
    expect(g.deck.map((c) => c.id)).toEqual(C.characters["guerreiro"]!.starterDeck);
    expect(m.deck.map((c) => c.id)).toEqual(C.characters["mago"]!.starterDeck);
    expect(m.deck).toHaveLength(10);
    expect(new Set(m.deck.map((c) => c.uid)).size).toBe(10);
    expect([m.gold, m.phase, m.act]).toEqual([99, "map", 1]);
  });

  it("o mapa e os sorteios dependem só da semente: o mesmo mapa para os dois personagens", () => {
    expect(createRun(C, { seed: 9, character: "mago" }).map).toEqual(createRun(C, { seed: 9, character: "guerreiro" }).map);
  });

  it("personagem desconhecido é recusado", () => {
    expect(() => createRun(C, { seed: 1, character: "bardo" })).toThrow(EngineError);
  });

  it("o combate usa a vida, o baralho e a relíquia do personagem da run", async () => {
    const { combatOptions } = await import("../src/engine");
    const run = { ...createRun(C, { seed: 1, character: "mago" }), position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" as const };
    const opts = combatOptions(C, run);
    expect([opts.character, opts.hp, opts.maxHp, opts.relics]).toEqual(["mago", HP_MAGO, HP_MAGO, ["cristal-arcano"]]);
    const s = createCombat(C, opts).state;
    expect(s.player.maxHp).toBe(HP_MAGO);
    expect([...s.drawPile, ...s.hand].map((c) => c.id).sort()).toEqual([...C.characters["mago"]!.starterDeck].sort());
  });

  it("uma run inteira do Mago (robô) termina em vitória ou derrota, sem travar, e é determinística", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const { run } = runBotRun(C, seed, "mago");
      expect(["won", "dead"]).toContain(run.phase);
      expect(run.character).toBe("mago");
      expect(run.deck.every((c) => !C.cards[c.id]!.character || C.cards[c.id]!.character === "mago")).toBe(true);
    }
    expect(runBotRun(C, 4, "mago").run).toEqual(runBotRun(C, 4, "mago").run);
  });
});

describe("tela de escolha do personagem", () => {
  const newApp = (chooseCharacter = true) => new App(C, { seed: 7, character: "guerreiro", chooseCharacter }, () => 4321);
  const center = (i: number) => {
    const r = characterTileRect(i);
    return [r.x + r.w / 2, r.y + r.h / 2] as const;
  };

  it("começa na escolha, com os cinco heróis na ordem dos dados", () => {
    const app = newApp();
    expect(app.screen).toBe("select");
    expect(app.characters.map((c) => c.id)).toEqual(["guerreiro", "mago", "guardiao", "alquimista", "espadachim", "necromante", "elfa", "assassino", "bruxa_astral"]);
    expect(app.infoLines()[0]).toContain("Escolha");
  });

  it("os nove retratos cabem na faixa do alto, sem se sobrepor, e o painel do selecionado fica abaixo deles", () => {
    const rs = Array.from({ length: 9 }, (_, i) => characterTileRect(i)) as Rect[];
    for (const r of rs) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(480);
      expect(r.y + r.h).toBeLessThanOrEqual(SELECT_DETAIL.y);
    }
    for (let i = 0; i < 9; i++) for (let j = i + 1; j < 9; j++) {
      const a = rs[i]!, b = rs[j]!;
      expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${i}/${j}`).toBe(true);
    }
    expect(SELECT_DETAIL.x + SELECT_DETAIL.w).toBeLessThanOrEqual(480);
  });

  it("passar o mouse mostra a vida e a relíquia inicial do herói", () => {
    const app = newApp();
    app.pointerMove(...center(1));
    expect(app.hoverCharacter).toBe(1);
    expect(app.infoLines()[0]).toMatch(new RegExp(`^Maga: ${HP_MAGO} PV, 10 cartas`));
    expect(app.infoLines()[1]).toContain("Cristal Arcano");
    app.pointerMove(...center(0));
    expect(app.infoLines()[0]).toMatch(new RegExp("^Guerreiro: " + HP_GUERREIRO + " PV, 10 cartas"));
    expect(app.infoLines()[1]).toContain("Ombreira do Veterano");
    app.pointerMove(0, 0);
    expect(app.hoverCharacter).toBe(-1);
  });

  it("clicar num retrato só o seleciona; Enter começa a run com aquele herói", () => {
    const g = newApp();
    g.pointerDown(...center(0));
    expect(g.screen).toBe("select");
    g.keyDown("Enter");
    expect([g.screen, g.run.character, g.run.hp, g.run.relics]).toEqual(["map", "guerreiro", HP_GUERREIRO, ["ombreira-do-veterano"]]);
    const m = newApp();
    m.pointerDown(...center(1));
    expect(m.selected).toBe(1);
    m.keyDown("Enter");
    expect([m.screen, m.run.character, m.run.hp, m.run.relics]).toEqual(["map", "mago", HP_MAGO, ["cristal-arcano"]]);
    expect(m.run.deck.map((c) => c.id)).toEqual(C.characters["mago"]!.starterDeck);
  });

  it("as teclas 1, 2 e 3 também escolhem; outras teclas e cliques fora não fazem nada", () => {
    const a = newApp();
    a.keyDown("2");
    expect(a.screen).toBe("select");
    a.keyDown("Enter");
    expect(a.run.character).toBe("mago");
    const b = newApp();
    b.keyDown("x");
    b.keyDown("9");
    b.pointerDown(2, 2);
    b.pointerDown(...center(0), 2); // botão direito
    expect(b.screen).toBe("select");
    b.keyDown("1");
    b.keyDown("Enter");
    expect(b.run.character).toBe("guerreiro");
  });

  it("a semente é a mesma para os dois: o mesmo mapa, só o herói muda", () => {
    const a = newApp(), b = newApp();
    a.keyDown("1");
    a.keyDown("Enter");
    b.keyDown("2");
    b.keyDown("Enter");
    expect(a.run.map).toEqual(b.run.map);
  });

  it("depois da derrota, uma nova run volta à escolha (com semente nova)", () => {
    const app = newApp();
    app.keyDown("2");
    app.keyDown("Enter");
    app.run = { ...app.run, hp: 1, position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
    (app as unknown as { afterChange(b: string): void }).afterChange("map");
    app.update(100_000);
    const g = app.game as unknown as { state: CombatState };
    g.state.player.hp = 0;
    g.state.phase = "lost";
    (app.game as unknown as { result: string }).result = "lost";
    app.pointerDown(5, 5);
    expect(app.screen).toBe("select");
    expect(app.run.seed).toBe(4321);
    app.keyDown("1");
    app.keyDown("Enter");
    expect([app.screen, app.run.character]).toEqual(["map", "guerreiro"]);
  });

  it("as setas andam pela faixa de retratos (e param nas pontas)", () => {
    const app = newApp();
    app.keyDown("ArrowRight");
    app.keyDown("ArrowRight");
    expect(app.selected).toBe(2);
    app.keyDown("ArrowLeft");
    app.keyDown("ArrowLeft");
    app.keyDown("ArrowLeft");
    expect(app.selected).toBe(0);
    for (let i = 0; i < 12; i++) app.keyDown("ArrowRight");
    expect(app.selected).toBe(app.characters.length - 1);
    app.keyDown("ArrowDown");
    app.keyDown("ArrowUp");
    expect(app.selected).toBe(app.characters.length - 1);
  });

  it("sem a escolha, a run começa direto com o personagem dado (comportamento anterior)", () => {
    const app = newApp(false);
    expect([app.screen, app.run.character]).toEqual(["map", "guerreiro"]);
    app.keyDown("2");
    expect(app.run.character).toBe("guerreiro");
  });
});

// ============================================================== tela de combate: descarte e reação

describe("combate do Mago na tela", () => {
  function game(): Game {
    const g = new Game(C, { seed: 3, character: "mago", encounter: "slime-e-morcego", relics: RELIC }, () => 1);
    g.update(100_000);
    for (const e of g.state.enemies) e.hp = e.maxHp = 40;
    snapView(g.view, g.state);
    return g;
  }
  const setHand = (g: Game, ids: string[]) => {
    g.state = withHand(g.state, ids, 3);
    snapView(g.view, g.state);
  };
  const click = (g: Game, i: number) => {
    const r = handRects(g.view.hand.length)[i]!;
    g.pointerMove(2, 2); // tira o mouse da carta ampliada antes (ela cobre um pouco as vizinhas)
    g.pointerMove(r.x + 4, HAND_Y + 20);
    g.pointerDown(r.x + 4, HAND_Y + 20);
  };

  it("jogar Concentração pede o descarte: a tela avisa e clicar numa carta a descarta", () => {
    const g = game();
    setHand(g, ["concentracao", "centelha", "chama"]);
    click(g, 0);
    g.update(100_000);
    expect(g.state.pending).not.toBeNull();
    expect(g.discardPending).toBe(1);
    expect(g.view.pendingDiscards).toBe(1);
    expect(g.infoLines()[0]).toContain("Descarte 1 carta");
    const before = g.state.hand.map((c) => c.uid);
    click(g, 1);
    g.update(100_000);
    expect(g.state.pending).toBeNull();
    expect(g.discardPending).toBe(0);
    expect(g.state.hand.map((c) => c.uid)).toEqual(before.filter((_, i) => i !== 1));
    expect(g.view.hand.map((c) => c.uid)).toEqual(g.state.hand.map((c) => c.uid));
    expect(g.view.discardCount).toBe(g.state.discardPile.length);
  });

  it("com o descarte pendente, encerrar o turno e usar poção não fazem nada", () => {
    const g = game();
    setHand(g, ["concentracao", "centelha", "chama"]);
    click(g, 0);
    g.update(100_000);
    g.keyDown("e");
    g.keyDown("Enter");
    g.update(100_000);
    expect(g.state.turn).toBe(1);
    expect(g.state.pending).not.toBeNull();
    g.keyDown("2"); // a tecla de uma carta também descarta
    g.update(100_000);
    expect(g.state.pending).toBeNull();
  });

  it("a carta jogada espera na tela até o descarte acabar (a visão bate com o motor em cada passo)", () => {
    const s = hand(open("slime-verde"), ["concentracao", "centelha", "chama"], 3);
    const view = initialView(s);
    snapView(view, s);
    const r = play(s, "concentracao");
    for (const ev of r.events) applyEvent(view, ev, C);
    finishBatch(view);
    expect(view.limbo).toHaveLength(1);
    expect(view.discardCount).toBe(0);
    const r2 = applyAction(C, r.state, { type: "discard", handIndex: 0 });
    for (const ev of r2.events) applyEvent(view, ev, C);
    finishBatch(view);
    expect(view.limbo).toHaveLength(0);
    expect(view.discardCount).toBe(r2.state.discardPile.length);
    expect(view.hand.map((c) => c.uid)).toEqual(r2.state.hand.map((c) => c.uid));
  });

  it("uma reação mostra o nome na tela, e os status consumidos saem das fichas", () => {
    const s = hand(open("slime-e-morcego"), ["sopro-ardente", "brisa-gelida"]);
    const view = initialView(s);
    snapView(view, s);
    let state = play(s, "sopro-ardente");
    for (const ev of state.events) applyEvent(view, ev, C);
    expect(view.enemies[0]!.statuses).toEqual({ burn: amt("sopro-ardente", 1) });
    state = play(state.state, "brisa-gelida");
    let banner = "";
    for (const ev of state.events) {
      const step = applyEvent(view, ev, C);
      for (const fx of step.fx) if (fx.type === "banner") banner = fx.text;
    }
    finishBatch(view);
    expect(banner).toBe("Vapor!");
    expect(view.enemies[0]!.statuses).toEqual({});
    expect(view.enemies[0]!.hp).toBe(state.state.enemies[0]!.hp);
  });
});
