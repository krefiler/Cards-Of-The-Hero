// Etapa 10: a Elfa arqueira — Marca, cartas condicionais (Caçada, Detonar Marca, Execução), contadores de ataques e de
// cartas com Reter, "não descartar a mão" e o desbloqueio por vencer o chefe do ato 2.
import { afterEach, describe, expect, it } from "vitest";
import { liberacao } from "../src/ui/liberacao";

afterEach(() => { liberacao.personagens = true; });
import {
  applyAction, buildContent, createCombat, createProfile, createRun, endTurn, evaluateCombatEnd, finishCombat, isCharacterUnlocked,
  lockedIds, playCard, usePotion, type CombatEvent, type CombatState, type Content,
} from "../src/engine";
import { content as C, rawContent } from "../src/data";
import { cardPool } from "../src/engine/runutil";
import { runBotRun } from "../src/tools/bot";
import { App } from "../src/ui/app";
import { MemoryStore } from "../src/ui/storage";
import { characterPanelRect, titleButtonRect } from "../src/ui/layout";
import { withHand, withStatus } from "./helpers";

const ELFA = "elfa";
const RELICS = ["aljava-antiga"];

/** Combate da Elfa contra dois goblins gordos (para ninguém morrer no meio do teste). */
function fresh(opts: { relics?: string[]; content?: Content } = {}): CombatState {
  const content = opts.content ?? C;
  const s = createCombat(content, { seed: 3, character: ELFA, encounter: "dupla-de-goblins", relics: opts.relics ?? [] }).state;
  s.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
  return s;
}
const hand = (s: CombatState, ids: string[], energy = 10) => withHand(s, ids, energy);
const play = (s: CombatState, index: number, target?: number, content: Content = C) => playCard(content, s, index, target);
const marks = (s: CombatState) => s.enemies.map((e) => e.statuses["mark"] ?? 0);
const damages = (events: CombatEvent[]) => events.flatMap((e) => (e.type === "damage" ? [e] : []));
/** Garante que o teste não passou por acaso: a mão precisa ter a carta na posição. */
const withMarks = (s: CombatState, ...n: number[]) => n.reduce((acc, v, i) => (v > 0 ? withStatus(acc, i, "mark", v) : acc), s);

// ---------------------------------------------------------------- A personagem

describe("a Elfa arqueira (dados)", () => {
  it("70 de vida, 3 de energia, Aljava Antiga e o baralho inicial de 10 cartas", () => {
    const ch = C.characters[ELFA]!;
    expect(ch).toMatchObject({ name: "Elfa", maxHp: 70, maxEnergy: 3, handSize: 5, startingRelic: "aljava-antiga" });
    expect(ch.starterDeck).toHaveLength(10);
    const count = (id: string) => ch.starterDeck.filter((c) => c === id).length;
    expect([count("flecha"), count("esquiva"), count("marcar-alvo"), count("tiro-rapido")]).toEqual([4, 4, 1, 1]);
    expect(C.relics["aljava-antiga"]!.rarity).toBe("starter");
  });

  it("30 cartas, cada uma com versão melhorada diferente, todas só dela", () => {
    const cards = Object.values(C.cards).filter((c) => c.character === ELFA && !c.upgradeOf);
    expect(cards).toHaveLength(30);
    const by = (r: string) => cards.filter((c) => c.rarity === r).length;
    expect(by("basic")).toBe(4);
    for (const c of cards) {
      const up = C.cards[`${c.id}+`]!;
      expect(up, c.id).toBeDefined();
      expect(up.character).toBe(ELFA);
      expect(JSON.stringify([up.cost, up.effects, up.keywords])).not.toBe(JSON.stringify([c.cost, c.effects, c.keywords]));
      expect(c.description!.length).toBeGreaterThan(5);
    }
  });

  it("o pool de recompensas e da loja é por personagem: a Elfa só vê as dela", () => {
    const elf = createRun(C, { seed: 1, character: ELFA });
    const pool = cardPool(C, elf);
    expect(pool.length).toBeGreaterThan(20);
    expect(pool.every((c) => c.character === ELFA)).toBe(true);
    expect(pool.map((c) => c.id)).not.toContain("flecha"); // inicial não entra
    for (const other of ["guerreiro", "mago"]) {
      const p = cardPool(C, createRun(C, { seed: 1, character: other }));
      expect(p.some((c) => c.character === ELFA)).toBe(false);
    }
  });

  it("numa run inteira da Elfa, recompensas e lojas só têm cartas dela", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const { run } = runBotRun(C, seed, ELFA);
      expect(run.deck.every((c) => C.cards[c.id]!.character === ELFA || C.cards[c.id]!.type === "curse" || !C.cards[c.id]!.character)).toBe(true);
    }
  });

  it("o robô joga runs inteiras com a Elfa sem erro", () => {
    for (let seed = 1; seed <= 8; seed++) {
      const r = runBotRun(C, seed, ELFA);
      expect(["won", "dead", "map"]).toContain(r.run.phase);
      expect(r.run.character).toBe(ELFA);
    }
  });

  it("toda carta da Elfa, base e melhorada, é jogável sem erro", () => {
    for (const id of Object.keys(C.cards).filter((k) => C.cards[k]!.character === ELFA)) {
      const def = C.cards[id]!;
      let s = hand(fresh(), [id, "flecha", "esquiva", "flecha", "esquiva"], 9);
      s = withMarks(s, 2, 1);
      const r = play(s, 0, def.target === "enemy" ? 0 : undefined);
      expect(r.state.phase, id).toBe("player");
    }
  });
});

// ---------------------------------------------------------------- Marca

describe("status Marca", () => {
  it("um ataque que atinge o alvo marcado consome 1 Marca e causa 4 de dano a mais", () => {
    let s = withMarks(hand(fresh(), ["flecha", "flecha", "flecha"]), 3);
    const first = play(s, 0, 0);
    expect(damages(first.events)[0]).toMatchObject({ target: 0, amount: 10, hpLost: 10 }); // 6 + 4
    expect(first.events).toContainEqual({ type: "status", target: 0, status: "mark", amount: -1, total: 2 });
    expect(marks(first.state)).toEqual([2, 0]);
    s = first.state;
    const second = play(s, 0, 0);
    expect(damages(second.events)[0]!.amount).toBe(10);
    expect(marks(second.state)).toEqual([1, 0]);
    expect(damages(play(second.state, 0, 0).events)[0]!.amount).toBe(10);
  });

  it("sem Marca o dano é o de sempre; e a Marca de um inimigo não conta para o outro", () => {
    const s = withMarks(hand(fresh(), ["flecha"]), 0, 3);
    const r = play(s, 0, 0);
    expect(damages(r.events)[0]!.amount).toBe(6);
    expect(marks(r.state)).toEqual([0, 3]);
  });

  it("cada golpe de um ataque de vários golpes consome uma Marca", () => {
    const s = withMarks(hand(fresh(), ["tempestade-de-flechas"], 3), 2);
    const r = play(s, 0);
    const hits = damages(r.events).filter((e) => e.target === 0).map((e) => e.amount);
    expect(hits).toEqual([9, 9, 5, 5]); // as duas primeiras Marcas somam 4 cada
    expect(marks(r.state)).toEqual([0, 0]);
  });

  it("ataque em todos os inimigos consome a Marca de cada um", () => {
    const s = withMarks(hand(fresh(), ["chuva-de-flechas"]), 2, 1);
    const r = play(s, 0);
    expect(damages(r.events).map((e) => e.amount)).toEqual([9, 9]);
    expect(marks(r.state)).toEqual([1, 0]);
  });

  it("o bloqueio absorve o dano, mas a Marca é consumida do mesmo jeito", () => {
    let s = withMarks(hand(fresh(), ["flecha"]), 2);
    s.enemies[0]!.block = 50;
    const r = play(s, 0, 0);
    expect(damages(r.events)[0]).toMatchObject({ amount: 10, blocked: 10, hpLost: 0 });
    expect(marks(r.state)[0]).toBe(1);
  });

  it("o bônus entra depois dos multiplicadores (Vulnerável) e soma com o Choque", () => {
    let s = withMarks(hand(fresh(), ["flecha"]), 1);
    s = withStatus(s, 0, "vulnerable", 2);
    expect(damages(play(s, 0, 0).events)[0]!.amount).toBe(Math.floor(6 * 1.5) + 4);
    let t = withMarks(hand(fresh(), ["flecha"]), 1);
    t = withStatus(t, 0, "shock", 3);
    const r = play(t, 0, 0);
    expect(damages(r.events)[0]!.amount).toBe(6 + 4 + 3);
    expect(r.state.enemies[0]!.statuses).toEqual({});
  });

  it("não some com o tempo: passa turnos inteiros e continua lá", () => {
    let s = withMarks(fresh(), 3, 2);
    for (let i = 0; i < 3; i++) s = endTurn(C, s).state;
    expect(marks(s)).toEqual([3, 2]);
  });

  it("dano direto (Queimar) e golpes de inimigo não consomem Marca", () => {
    let s = withMarks(fresh(), 2);
    s = withStatus(s, 0, "burn", 3);
    const r = endTurn(C, s);
    expect(marks(r.state)[0]).toBe(2);
    expect(r.state.enemies[0]!.hp).toBeLessThan(999); // o Queimar causou dano
    expect(r.state.player.statuses["mark"]).toBeUndefined();
  });

  it("uma carta que só aplica status não consome Marca", () => {
    const s = withMarks(hand(fresh(), ["marcar-alvo"]), 1);
    const r = play(s, 0, 0);
    expect(marks(r.state)[0]).toBe(3);
  });

  it("Marcar Alvo, Marca Mortal e Tiro Rápido aplicam a Marca dos dados", () => {
    expect(marks(play(hand(fresh(), ["marcar-alvo"]), 0, 0).state)[0]).toBe(2);
    expect(marks(play(hand(fresh(), ["marcar-alvo+"]), 0, 0).state)[0]).toBe(3);
    expect(marks(play(hand(fresh(), ["marca-mortal"]), 0, 0).state)[0]).toBe(3);
    expect(marks(play(hand(fresh(), ["marca-mortal+"]), 0, 0).state)[0]).toBe(4);
    const quick = play(hand(fresh(), ["tiro-rapido"], 0), 0, 0);
    expect(damages(quick.events)[0]!.amount).toBe(4); // o dano vem antes de a Marca entrar
    expect(marks(quick.state)[0]).toBe(1);
  });
});

// ---------------------------------------------------------------- Aljava Antiga

describe("relíquia Aljava Antiga (ao atingir um alvo marcado)", () => {
  const drawn = (before: CombatState, after: CombatState, played = 1) => after.hand.length - (before.hand.length - played);

  it("a primeira vez por combate que um ataque atinge um alvo marcado, compra 1 carta", () => {
    let s = withMarks(hand(fresh({ relics: RELICS }), ["flecha", "flecha", "flecha"]), 3);
    const first = play(s, 0, 0);
    expect(drawn(s, first.state)).toBe(1);
    expect(first.events).toContainEqual({ type: "relic", relic: "aljava-antiga" });
    s = first.state;
    const second = play(s, 0, 0); // ainda marcado, mas já foi usada neste combate
    expect(drawn(s, second.state)).toBe(0);
    expect(second.events.filter((e) => e.type === "relic")).toHaveLength(0);
  });

  it("não dispara em alvo sem Marca nem em carta que não ataca", () => {
    const s = withMarks(hand(fresh({ relics: RELICS }), ["flecha", "marcar-alvo", "flecha"]), 0, 2);
    const miss = play(s, 0, 0);
    expect(drawn(s, miss.state)).toBe(0);
    const skill = play(miss.state, 0, 1); // Marcar Alvo no outro: não é ataque
    expect(skill.events.filter((e) => e.type === "relic")).toHaveLength(0);
    expect(play(skill.state, 0, 0).events.filter((e) => e.type === "relic")).toHaveLength(0); // o alvo 0 segue sem Marca
  });

  it("vale também quando o golpe gasta a última Marca", () => {
    const s = withMarks(hand(fresh({ relics: RELICS }), ["flecha", "flecha"]), 1);
    const r = play(s, 0, 0);
    expect(marks(r.state)[0]).toBe(0);
    expect(drawn(s, r.state)).toBe(1);
  });

  it("sem a relíquia, nada é comprado; combate novo, relíquia de novo", () => {
    const s = withMarks(hand(fresh(), ["flecha", "flecha"]), 3);
    expect(drawn(s, play(s, 0, 0).state)).toBe(0);
    const again = withMarks(hand(fresh({ relics: RELICS }), ["flecha"]), 1);
    expect(drawn(again, play(again, 0, 0).state)).toBe(1);
  });

  it("é uma relíquia só de dados: gancho attackHit, status Marca, uma vez por combate", () => {
    expect(C.relics["aljava-antiga"]!.triggers).toEqual([
      { on: "attackHit", targetStatus: "mark", once: "combat", effects: [{ type: "draw", amount: 1 }] },
    ]);
  });
});

// ---------------------------------------------------------------- Aplicar Marca a um inimigo aleatório e em grupo

describe("aplicar Marca a um inimigo aleatório (Instinto Caçador) e a vários", () => {
  const startOfTurn = (s: CombatState, seed = 3) => {
    const t = withStatus(s, "player", "hunter", 1);
    t.rng = { state: seed };
    return endTurn(C, t).state;
  };

  it("no início do turno, 1 Marca vai para exatamente um inimigo vivo", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const r = startOfTurn(fresh(), seed);
      expect(marks(r).reduce((a, b) => a + b, 0), `semente ${seed}`).toBe(1);
    }
  });

  it("o sorteio usa o aleatório da luta: mesma semente, mesmo alvo; e os dois alvos aparecem", () => {
    const pick = (seed: number) => marks(startOfTurn(fresh(), seed)).findIndex((m) => m === 1);
    expect(pick(5)).toBe(pick(5));
    const seen = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(pick));
    expect(seen).toEqual(new Set([0, 1]));
  });

  it("nunca marca um inimigo morto, e sem inimigos vivos não faz nada", () => {
    const s = fresh();
    s.enemies[0]!.hp = 0;
    for (let seed = 1; seed <= 10; seed++) expect(marks(startOfTurn(s, seed))).toEqual([0, 1]);
  });

  it("mais cópias do poder somam: 2 cópias aplicam 2 Marca no mesmo sorteado", () => {
    const t = withStatus(fresh(), "player", "hunter", 2);
    t.rng = { state: 9 };
    const r = endTurn(C, t).state;
    expect(marks(r).sort()).toEqual([0, 2]);
  });

  it("Instinto Caçador (poder) põe o status em jogo; melhorado custa 0", () => {
    const r = play(hand(fresh(), ["instinto-cacador"]), 0);
    expect(r.state.player.statuses["hunter"]).toBe(1);
    expect(C.cards["instinto-cacador+"]!.cost).toBe(0);
  });

  it("Olhos da Águia marca todos e exaure; Flecha do Destino marca todos os outros, não o alvo", () => {
    const eyes = play(hand(fresh(), ["olhos-da-aguia"]), 0);
    expect(marks(eyes.state)).toEqual([2, 2]);
    expect(eyes.state.exhaustPile.map((c) => c.id)).toEqual(["olhos-da-aguia"]);
    const fate = play(hand(fresh(), ["flecha-do-destino"]), 0, 0);
    expect(damages(fate.events)[0]).toMatchObject({ target: 0, amount: 20 });
    expect(marks(fate.state)).toEqual([0, 3]);
    expect(damages(play(hand(fresh(), ["flecha-do-destino+"]), 0, 0).events)[0]!.amount).toBe(25);
  });

  it("a Marca aplicada a todos os outros inclui vários inimigos (3 na luta)", () => {
    const s = hand(fresh(), ["flecha-do-destino"]);
    s.enemies.push({ ...JSON.parse(JSON.stringify(s.enemies[1]!)), uid: 99 });
    const r = play(s, 0, 1);
    expect(marks(r.state)).toEqual([3, 0, 3]);
  });
});

// ---------------------------------------------------------------- Contador de ataques

describe("contador de ataques jogados no turno (Aljava Cheia)", () => {
  const six = ["flecha", "flecha", "flecha", "flecha", "esquiva", "flecha"];

  it("o contador conta só ataques, e zera a cada turno", () => {
    let s = hand(fresh(), six);
    expect(s.stats.attacksThisTurn).toBe(0);
    s = play(s, 4).state; // Esquiva: habilidade
    expect(s.stats.attacksThisTurn).toBe(0);
    s = play(s, 0, 0).state;
    s = play(s, 0, 0).state;
    expect(s.stats.attacksThisTurn).toBe(2);
    s = endTurn(C, s).state;
    expect(s.stats.attacksThisTurn).toBe(0);
  });

  it("ao jogar o 3º ataque compra 1 carta (e só nele)", () => {
    let s = withStatus(hand(fresh(), six), "player", "quiver", 1);
    const sizes: number[] = [];
    for (const id of ["esquiva", "flecha", "flecha", "flecha", "flecha"]) {
      const i = s.hand.findIndex((c) => c.id === id);
      s = play(s, i, id === "esquiva" ? undefined : 0).state;
      sizes.push(s.hand.length);
    }
    // 6 na mão. Esquiva→5, 1º→4, 2º→3, 3º→3 (comprou 1), 4º→2.
    expect(sizes).toEqual([5, 4, 3, 3, 2]);
  });

  it("depois de virar o turno vale de novo; 2 cópias compram 2", () => {
    let s = withStatus(hand(fresh(), ["flecha", "flecha", "flecha"]), "player", "quiver", 2);
    s = play(s, 0, 0).state;
    s = play(s, 0, 0).state;
    const before = s.hand.length;
    s = play(s, 0, 0).state;
    expect(s.hand.length).toBe(before - 1 + 2);
  });

  it("Aljava Cheia (poder) põe o status em jogo; melhorada custa 0", () => {
    expect(play(hand(fresh(), ["aljava-cheia"]), 0).state.player.statuses["quiver"]).toBe(1);
    expect(C.cards["aljava-cheia+"]!.cost).toBe(0);
  });
});

// ---------------------------------------------------------------- Reter

describe("cartas com Reter na mão (Paciência e Mira Calma)", () => {
  it("Paciência dá 3 de bloqueio por carta com Reter na mão (4 melhorada)", () => {
    const s = hand(fresh(), ["paciencia", "retirada", "esquiva-rapida", "flecha", "esquiva"]);
    expect(play(s, 0).state.player.block).toBe(6);
    const up = hand(fresh(), ["paciencia+", "retirada", "esquiva-rapida", "retirada"]);
    expect(play(up, 0).state.player.block).toBe(12);
  });

  it("sem cartas com Reter, não dá nada", () => {
    const r = play(hand(fresh(), ["paciencia", "flecha", "esquiva"]), 0);
    expect(r.state.player.block).toBe(0);
    expect(r.events.filter((e) => e.type === "block")).toHaveLength(0);
  });

  it("a própria Paciência, já jogada, não conta; só as que ficaram na mão", () => {
    const r = play(hand(fresh(), ["retirada", "paciencia"]), 1);
    expect(r.state.player.block).toBe(3);
  });

  it("Mira Calma: no fim do turno, cada carta retida dá 2 de bloqueio", () => {
    const s = withStatus(hand(fresh(), ["retirada", "esquiva-rapida", "flecha", "esquiva"]), "player", "calmAim", 1);
    const blockEvent = endTurn(C, s).events.find((e) => e.type === "block" && e.target === "player");
    expect(blockEvent).toMatchObject({ amount: 4 }); // 2 retidas × 2
    const two = withStatus(hand(fresh(), ["retirada", "esquiva-rapida"]), "player", "calmAim", 2);
    expect(endTurn(C, two).events.find((e) => e.type === "block" && e.target === "player")).toMatchObject({ amount: 8 });
  });

  it("Mira Calma sem cartas retidas não dá nada", () => {
    const s = withStatus(hand(fresh(), ["flecha", "esquiva"]), "player", "calmAim", 1);
    expect(endTurn(C, s).events.filter((e) => e.type === "block" && e.target === "player")).toHaveLength(0);
  });

  it("Retirada e Esquiva Rápida têm Reter; as cartas retidas ficam na mão", () => {
    for (const id of ["retirada", "esquiva-rapida", "retirada+", "esquiva-rapida+"]) expect(C.cards[id]!.keywords).toContain("retain");
    const s = hand(fresh(), ["retirada", "flecha", "esquiva-rapida"]);
    const after = endTurn(C, s).state;
    expect(after.hand.slice(0, 2).map((c) => c.id)).toEqual(["retirada", "esquiva-rapida"]);
  });
});

// ---------------------------------------------------------------- Não descartar a mão

describe("não descartar a mão no fim do turno (Sombra da Floresta)", () => {
  it("sem o poder a mão é descartada; com ele, fica", () => {
    const ids = ["flecha", "esquiva", "tiro-certeiro"];
    const normal = endTurn(C, hand(fresh(), ids)).state;
    expect(normal.hand.map((c) => c.id)).not.toEqual(expect.arrayContaining(ids)); // só as 5 novas
    const s = withStatus(hand(fresh(), ids), "player", "shadow", 1);
    const kept = s.hand.map((c) => c.uid);
    const r = endTurn(C, s);
    expect(r.state.hand.slice(0, 3).map((c) => c.uid)).toEqual(kept);
    expect(r.state.hand).toHaveLength(8); // 3 guardadas + 5 compradas
    expect(r.events).toContainEqual({ type: "discardHand", count: 0 });
    expect(r.state.discardPile.map((c) => c.uid)).not.toContain(kept[0]);
  });

  it("as cartas etéreas ainda são exauridas", () => {
    const raw = { ...rawContent, cards: [...rawContent.cards, {
      id: "fantasma", name: "Fantasma", type: "skill" as const, rarity: "common" as const, cost: 1, target: "self" as const,
      effects: [{ type: "block" as const, amount: 1 }], keywords: ["ethereal" as const], character: ELFA,
    }] };
    const content = buildContent(raw);
    let s = fresh({ content });
    s = withStatus(hand(s, ["fantasma", "flecha"]), "player", "shadow", 1);
    const r = endTurn(content, s);
    expect(r.events).toContainEqual({ type: "exhaust", card: expect.objectContaining({ id: "fantasma" }), reason: "ethereal" });
    expect(r.state.hand.map((c) => c.id)).toContain("flecha");
    expect(r.state.hand.map((c) => c.id)).not.toContain("fantasma");
  });

  it("os efeitos de fim de turno das cartas na mão continuam valendo", () => {
    const s = withStatus(hand(fresh(), ["corrosao"]), "player", "shadow", 1);
    const before = s.player.hp;
    expect(endTurn(C, s).state.player.hp).toBeLessThan(before);
  });

  it("Sombra da Floresta (poder): põe o status em jogo; melhorada custa 1", () => {
    expect(C.cards["sombra-da-floresta"]!).toMatchObject({ type: "power", cost: 2 });
    expect(C.cards["sombra-da-floresta+"]!.cost).toBe(1);
    expect(play(hand(fresh(), ["sombra-da-floresta"]), 0).state.player.statuses["shadow"]).toBe(1);
  });

  it("a mão guardada respeita o limite de cartas", () => {
    let s = withStatus(hand(fresh(), Array(9).fill("flecha")), "player", "shadow", 1);
    s = endTurn(C, s).state;
    expect(s.hand.length).toBeLessThanOrEqual(10);
  });
});

// ---------------------------------------------------------------- Cartas condicionais

describe("Caçada (compra se o alvo tem Marca)", () => {
  it("alvo marcado: causa 5 de dano e compra 1 carta", () => {
    const s = withMarks(hand(fresh(), ["cacada", "flecha"]), 3);
    const r = play(s, 0, 0);
    expect(damages(r.events)[0]!.amount).toBe(9); // 5 + 4 da Marca
    expect(r.state.hand).toHaveLength(2); // 1 que sobrou + 1 comprada
  });

  it("alvo sem Marca: só o dano, sem comprar", () => {
    const s = withMarks(hand(fresh(), ["cacada", "flecha"]), 0, 3);
    const r = play(s, 0, 0);
    expect(damages(r.events)[0]!.amount).toBe(5);
    expect(r.state.hand).toHaveLength(1);
  });

  it("a condição olha o alvo ao jogar: gastar a última Marca no próprio golpe ainda compra", () => {
    const s = withMarks(hand(fresh(), ["cacada"]), 1);
    const r = play(s, 0, 0);
    expect(marks(r.state)[0]).toBe(0);
    expect(r.state.hand).toHaveLength(1);
  });

  it("melhorada causa 8 de dano", () => {
    expect(damages(play(hand(fresh(), ["cacada+"]), 0, 0).events)[0]!.amount).toBe(8);
  });
});

describe("Detonar Marca (3 de dano por Marca e remove todas)", () => {
  it("dano de 3 por Marca do alvo (mais os 4 do próprio golpe) e remove todas", () => {
    const s = withMarks(hand(fresh(), ["detonar-marca"]), 4);
    const r = play(s, 0, 0);
    expect(damages(r.events)[0]!.amount).toBe(4 * 3 + 4);
    expect(marks(r.state)[0]).toBe(0);
    expect(r.events).toContainEqual({ type: "status", target: 0, status: "mark", amount: -3, total: 0 });
  });

  it("melhorada causa 4 por Marca", () => {
    const r = play(withMarks(hand(fresh(), ["detonar-marca+"]), 3), 0, 0);
    expect(damages(r.events)[0]!.amount).toBe(3 * 4 + 4);
    expect(marks(r.state)[0]).toBe(0);
  });

  it("sem Marca não causa dano", () => {
    const r = play(hand(fresh(), ["detonar-marca"]), 0, 0);
    expect(damages(r.events)[0]!.amount).toBe(0);
    expect(marks(r.state)).toEqual([0, 0]);
  });

  it("só mexe nas Marca do alvo", () => {
    const r = play(withMarks(hand(fresh(), ["detonar-marca"]), 2, 5), 0, 0);
    expect(marks(r.state)).toEqual([0, 5]);
  });

  it("a Força do Guerreiro-style soma ao dano por Marca (é um ataque como os outros)", () => {
    let s = withMarks(hand(fresh(), ["detonar-marca"]), 2);
    s = withStatus(s, "player", "strength", 2);
    expect(damages(play(s, 0, 0).events)[0]!.amount).toBe(2 * 3 + 2 + 4);
  });
});

describe("Execução (triplo contra 3 ou mais Marca)", () => {
  const hit = (id: string, markCount: number) => {
    const r = play(withMarks(hand(fresh(), [id]), markCount), 0, 0);
    return { amount: damages(r.events)[0]!.amount, left: marks(r.state)[0]! };
  };

  it("sem Marca: 12 de dano", () => {
    expect(hit("execucao", 0)).toEqual({ amount: 12, left: 0 });
  });

  it("com 1 ou 2 Marca: 12 de dano, mais os 4 da Marca consumida", () => {
    expect(hit("execucao", 1)).toEqual({ amount: 16, left: 0 });
    expect(hit("execucao", 2)).toEqual({ amount: 16, left: 1 });
  });

  it("com 3 ou mais Marca: o triplo (36), mais os 4 da Marca consumida", () => {
    expect(hit("execucao", 3)).toEqual({ amount: 36 + 4, left: 2 });
    expect(hit("execucao", 7)).toEqual({ amount: 40, left: 6 });
  });

  it("melhorada: 16 de dano e o triplo (48) com 3 ou mais Marca", () => {
    expect(hit("execucao+", 0).amount).toBe(16);
    expect(hit("execucao+", 2).amount).toBe(20);
    expect(hit("execucao+", 3).amount).toBe(48 + 4);
  });

  it("o triplo vale só para o alvo da carta, não para o outro inimigo", () => {
    const r = play(withMarks(hand(fresh(), ["execucao"]), 0, 5), 0, 0);
    expect(damages(r.events)[0]!.amount).toBe(12);
  });

  it("a condição é parte dos dados: bonus + hasStatus com min", () => {
    expect(C.cards["execucao"]!.effects).toEqual([
      { type: "damage", amount: 12, bonus: { amount: 24, if: { type: "hasStatus", who: "target", status: "mark", min: 3 } } },
    ]);
  });
});

// ---------------------------------------------------------------- Outras cartas

describe("as demais cartas da Elfa fazem o que a tabela diz", () => {
  it("Flecha, Esquiva, Tiro Certeiro, Disparo Pesado, Chuva de Flechas", () => {
    expect(damages(play(hand(fresh(), ["flecha"]), 0, 0).events)[0]!.amount).toBe(6);
    expect(damages(play(hand(fresh(), ["flecha+"]), 0, 0).events)[0]!.amount).toBe(9);
    expect(play(hand(fresh(), ["esquiva"]), 0).state.player.block).toBe(5);
    expect(damages(play(hand(fresh(), ["tiro-certeiro"]), 0, 0).events)[0]!.amount).toBe(9);
    expect(damages(play(hand(fresh(), ["disparo-pesado"]), 0, 0).events)[0]!.amount).toBe(15);
    expect(damages(play(hand(fresh(), ["chuva-de-flechas"]), 0).events).map((e) => e.amount)).toEqual([5, 5]);
  });

  it("Flechas Gêmeas e Rajada: golpes em inimigos aleatórios", () => {
    const twins = damages(play(hand(fresh(), ["flechas-gemeas"]), 0).events);
    expect(twins.map((e) => e.amount)).toEqual([4, 4]);
    const burst = damages(play(hand(fresh(), ["rajada"]), 0).events);
    expect(burst.map((e) => e.amount)).toEqual([3, 3, 3]);
    const targets = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      const s = hand(fresh(), ["rajada"]);
      s.rng = { state: seed };
      damages(play(s, 0).events).forEach((e) => targets.add(e.target as number));
    }
    expect(targets).toEqual(new Set([0, 1]));
  });

  it("Tiro Ricocheteante: o alvo leva o dano e os outros, a metade", () => {
    const r = play(hand(fresh(), ["tiro-ricocheteante"]), 0, 0);
    expect(damages(r.events).map((e) => [e.target, e.amount])).toEqual([[0, 8], [1, 4]]);
    const up = play(hand(fresh(), ["tiro-ricocheteante+"]), 0, 1);
    expect(damages(up.events).map((e) => [e.target, e.amount])).toEqual([[1, 11], [0, 5]]);
  });

  it("Tiro Ricocheteante: o dano dos outros também consome Marca, e inimigo morto não leva nada", () => {
    const marked = play(withMarks(hand(fresh(), ["tiro-ricocheteante"]), 0, 2), 0, 0);
    expect(damages(marked.events).map((e) => e.amount)).toEqual([8, 8]);
    expect(marks(marked.state)).toEqual([0, 1]);
    const lone = hand(fresh(), ["tiro-ricocheteante"]);
    lone.enemies[1]!.hp = 0;
    expect(damages(play(lone, 0, 0).events)).toHaveLength(1);
  });

  it("Tempestade de Flechas: 5 de dano a todos, 4 vezes, e exaure", () => {
    const r = play(hand(fresh(), ["tempestade-de-flechas"], 3), 0);
    expect(damages(r.events)).toHaveLength(8);
    expect(r.state.exhaustPile.map((c) => c.id)).toEqual(["tempestade-de-flechas"]);
    expect(r.state.enemies.map((e) => 999 - e.hp)).toEqual([20, 20]);
  });

  it("Respirar Fundo compra 2 e pede o descarte de 1; Foco dá energia e exaure; Passo Lateral e Camuflagem", () => {
    const breath = play(hand(fresh(), ["respirar-fundo", "flecha"]), 0);
    expect(breath.state.hand).toHaveLength(3);
    expect(breath.state.pending).toMatchObject({ type: "discard", count: 1 });
    const focus = play(hand(fresh(), ["foco"], 0), 0);
    expect(focus.state.player.energy).toBe(1);
    expect(focus.state.exhaustPile.map((c) => c.id)).toEqual(["foco"]);
    expect(play(hand(fresh(), ["foco+", "flecha"], 0), 0).state.hand).toHaveLength(2);
    const side = play(hand(fresh(), ["passo-lateral", "flecha"]), 0);
    expect([side.state.player.block, side.state.hand.length]).toEqual([7, 2]);
    const camo = play(hand(fresh(), ["camuflagem"]), 0);
    expect(camo.state.player.block).toBe(14);
    expect(camo.state.enemies.map((e) => e.statuses["weak"])).toEqual([1, 1]);
  });

  it("Flecha Envenenada, Flecha Perfurante", () => {
    const poison = play(hand(fresh(), ["flecha-envenenada"]), 0, 0);
    expect(poison.state.enemies[0]!.statuses["poison"]).toBe(3);
    expect(damages(poison.events)[0]!.amount).toBe(5);
    const pierce = play(hand(fresh(), ["flecha-perfurante+"]), 0, 0);
    expect(damages(pierce.events)[0]!.amount).toBe(8);
    expect(marks(pierce.state)[0]).toBe(2);
  });
});

// ---------------------------------------------------------------- Seleção e desbloqueio

describe("seleção de personagem com três opções", () => {
  const mk = (profile = createProfile()) =>
    new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore(), profile }, () => 99);
  const toSelect = (app: App) => app.pressTitle(app.titleButtons.findIndex((b) => b.id === "new"));

  it("a tela de escolha tem cinco painéis (Guerreiro, Mago, Elfa, Espadachim e Bruxa), lado a lado, dentro da tela", () => {
    const app = mk();
    toSelect(app);
    expect(app.characters.map((c) => c.id)).toEqual(["guerreiro", "mago", ELFA, "espadachim", "bruxa_astral"]);
    const rects = [0, 1, 2, 3, 4].map((i) => characterPanelRect(i, 5));
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(480);
    }
    expect(rects[1]!.x).toBeGreaterThanOrEqual(rects[0]!.x + rects[0]!.w);
    expect(rects[2]!.x).toBeGreaterThanOrEqual(rects[1]!.x + rects[1]!.w);
  });

  it("a Elfa começa bloqueada e a mensagem diz como liberar", () => {
    liberacao.personagens = false; // aqui valem as regras de desbloqueio (o interruptor temporário volta no afterEach)
    const app = mk();
    toSelect(app);
    app.pickCharacter(2);
    expect(app.screen).toBe("select");
    expect(app.notice).toMatch(/bloqueado/);
    expect(app.notice).toMatch(/chefe do ato 2/);
    app.keyDown("3");
    expect(app.screen).toBe("select");
    const r = characterPanelRect(2, 5);
    app.pointerDown(r.x + 5, r.y + 5);
    expect(app.screen).toBe("select");
    app.pointerMove(r.x + 5, r.y + 5);
    expect(app.infoLines()[0]).toMatch(/Elfa \(bloqueado\)/);
  });

  it("liberada, a Elfa começa a run com a vida, o baralho e a relíquia dela", () => {
    const app = mk({ ...createProfile(), unlocked: ["chefe-do-ato-2"] });
    toSelect(app);
    const panel = characterPanelRect(2, 5);
    app.pointerMove(panel.x + 5, panel.y + 5);
    expect(app.infoLines()[0]).toMatch(/^Elfa: 70 PV, 10 cartas/);
    expect(app.infoLines()[1]).toContain("Aljava Antiga");
    app.keyDown("3");
    expect(app.screen).toBe("map");
    expect(app.run).toMatchObject({ character: ELFA, hp: 70, maxHp: 70, relics: ["aljava-antiga"] });
    expect(app.run.deck.map((c) => c.id)).toEqual(C.characters[ELFA]!.starterDeck);
  });

  it("a mesma semente dá o mesmo mapa para os três personagens", () => {
    const full = { ...createProfile(), unlocked: ["chefe-do-ato-1", "chefe-do-ato-2"] };
    const maps = ["1", "2", "3"].map((k) => {
      const app = mk(full);
      toSelect(app);
      app.keyDown(k);
      return app.run.map;
    });
    expect(maps[1]).toEqual(maps[0]);
    expect(maps[2]).toEqual(maps[0]);
  });

  it("clicar no menu inicial continua levando à escolha (botões na mesma ordem)", () => {
    const app = mk();
    const b = titleButtonRect(1);
    app.pointerDown(b.x + 4, b.y + 4);
    expect(app.screen).toBe("select");
  });
});

describe("desbloqueio da Elfa: vencer o chefe do ato 2 com qualquer personagem", () => {
  const bossWin = (character: string, act: number, kind: "boss" | "elite" | "normal" = "boss", phase: "won" | "lost" = "won") => {
    const run = createRun(C, { seed: 1, character });
    const combat = createCombat(C, { seed: 1, character, encounter: "goblin", kind, act }).state;
    combat.phase = phase;
    return { run, combat };
  };
  const ids = (r: { newly: { id: string }[] }) => r.newly.map((u) => u.id);

  it("é um marco em dados: gancho de fim de combate, chefe do ato 2, recompensa a Elfa", () => {
    const u = C.unlocks.find((x) => x.id === "chefe-do-ato-2")!;
    expect(u).toMatchObject({ hook: "combatEnd", condition: { type: "bossDefeated", act: 2 }, reward: { type: "character", ids: [ELFA] } });
    expect(u.character).toBeUndefined(); // vale para qualquer personagem
  });

  it("a Elfa e o Mago começam bloqueados; o Guerreiro, não", () => {
    const p = createProfile();
    expect(isCharacterUnlocked(C, p, "guerreiro")).toBe(true);
    expect(isCharacterUnlocked(C, p, "mago")).toBe(false);
    expect(isCharacterUnlocked(C, p, ELFA)).toBe(false);
    expect(lockedIds(C, p)).toEqual(expect.arrayContaining(["mago", ELFA]));
  });

  it("derrotar o chefe do ato 2 libera a Elfa — com o Guerreiro e com o Mago", () => {
    for (const character of ["guerreiro", "mago"]) {
      const r = evaluateCombatEnd(C, createProfile(), bossWin(character, 2));
      expect(ids(r), character).toEqual(["chefe-do-ato-2"]);
      expect(isCharacterUnlocked(C, r.profile, ELFA)).toBe(true);
      expect(isCharacterUnlocked(C, r.profile, "mago")).toBe(false); // o do ato 1 é outro marco
    }
  });

  it("não libera antes: chefe do ato 1 ou 3, elite, combate comum ou derrota", () => {
    const p = createProfile();
    expect(ids(evaluateCombatEnd(C, p, bossWin("guerreiro", 3)))).toEqual([]);
    expect(ids(evaluateCombatEnd(C, p, bossWin("guerreiro", 2, "elite")))).toEqual([]);
    expect(ids(evaluateCombatEnd(C, p, bossWin("guerreiro", 2, "normal")))).toEqual([]);
    expect(ids(evaluateCombatEnd(C, p, bossWin("guerreiro", 2, "boss", "lost")))).toEqual([]);
    expect(ids(evaluateCombatEnd(C, p, bossWin("guerreiro", 1)))).toEqual(["chefe-do-ato-1"]); // só o Mago
    expect(isCharacterUnlocked(C, evaluateCombatEnd(C, p, bossWin("guerreiro", 1)).profile, ELFA)).toBe(false);
  });

  it("pela tela: vencer o chefe do ato 2 libera a Elfa para a próxima run", () => {
    const app = new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore(), profile: createProfile() }, () => 99);
    app.pressTitle(1);
    app.pickCharacter(0);
    expect(app.run.locked).toContain(ELFA);
    app.run = { ...app.run, act: 2, phase: "combat", position: { floor: 12, index: 0 }, path: [{ floor: 12, index: 0 }] } as typeof app.run;
    (app as unknown as { afterChange(p: string): void }).afterChange("map");
    app.update(100_000);
    const g = app.game as unknown as { state: CombatState; dispatch(a: unknown): void };
    expect(g.state.kind).toBe("boss");
    expect(g.state.act).toBe(2);
    g.state.enemies.forEach((e) => { e.hp = 0; });
    g.state.phase = "won";
    (app.game as unknown as { result: string }).result = "won";
    app.pointerDown(5, 5);
    expect(app.profile.unlocked).toContain("chefe-do-ato-2");
    expect(app.lastUnlocked.map((u) => u.id)).toContain("chefe-do-ato-2");
    expect(isCharacterUnlocked(C, app.profile, ELFA)).toBe(true);
  });

  it("a run em andamento não ganha nada na hora; a seguinte, sim", () => {
    const p = createProfile();
    const run = createRun(C, { seed: 1, character: "guerreiro", locked: lockedIds(C, p) });
    const r = evaluateCombatEnd(C, p, bossWin("guerreiro", 2));
    expect(run.locked).toContain(ELFA);
    expect(createRun(C, { seed: 1, character: ELFA, locked: lockedIds(C, r.profile) }).character).toBe(ELFA);
    expect(() => createRun(C, { seed: 1, character: ELFA, locked: lockedIds(C, p) })).toThrow(/bloqueado/);
  });

  it("depois de liberada, finishCombat e o resto da run seguem normais com a Elfa", () => {
    const run = createRun(C, { seed: 2, character: ELFA });
    expect(run.relics).toEqual(["aljava-antiga"]);
    const done = runBotRun(C, 2, ELFA);
    expect(done.fights).toBeGreaterThanOrEqual(0);
    void finishCombat; void usePotion; void applyAction;
  });
});

// ---------------------------------------------------------------- O motor não sabe quem é a Elfa

describe("o motor não tem regra de personagem fora dos dados e dos ganchos", () => {
  it("nenhum arquivo do motor cita a Elfa nem as cartas dela", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const dir = new URL("../src/engine/", import.meta.url);
    const words = ["elfa", "aljava-antiga", "flecha", "cacada", "detonar-marca", "execucao", "instinto-cacador", "sombra-da-floresta"];
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".ts"))) {
      const src = readFileSync(new URL(f, dir), "utf8");
      for (const w of words) expect(src, `${f} cita "${w}"`).not.toContain(`"${w}"`);
    }
  });

  it("os novos efeitos funcionam com conteúdo de outro personagem (são genéricos)", () => {
    // Uma carta qualquer do Guerreiro com a mesma estrutura de Execução usa só dados.
    const raw = { ...rawContent, cards: [...rawContent.cards, {
      id: "teste-triplo", name: "Teste", type: "attack" as const, rarity: "common" as const, cost: 1, target: "enemy" as const,
      effects: [{ type: "damage" as const, amount: 5, bonus: { amount: 10, if: { type: "hasStatus" as const, who: "target" as const, status: "vulnerable", min: 2 } } }],
    }] };
    const content = buildContent(raw);
    const s = createCombat(content, { seed: 1, character: "guerreiro", encounter: "dupla-de-goblins" }).state;
    s.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
    const one = withStatus(withHand(s, ["teste-triplo"], 3), 0, "vulnerable", 1);
    const two = withStatus(withHand(s, ["teste-triplo"], 3), 0, "vulnerable", 2);
    expect(damages(playCard(content, one, 0, 0).events)[0]!.amount).toBe(Math.floor(5 * 1.5));
    expect(damages(playCard(content, two, 0, 0).events)[0]!.amount).toBe(Math.floor(15 * 1.5));
  });
});
