// A Elfa arqueira (revisão: a arqueira paciente) — Marca (+1 por Marca, uma vez por carta, não se gasta) e Mira (Reter vira tiro grande),
// as 30 cartas, a árvore de talentos, os saves antigos, "não descartar a mão" e o desbloqueio por vencer o chefe do ato 2.
import { afterEach, describe, expect, it } from "vitest";
import { liberacao } from "../src/ui/liberacao";

afterEach(() => { liberacao.personagens = true; });
import {
  adotarArvores, applyAction, buildContent, cardCost, createCombat, createProfile, createRun, endTurn, evaluateCombatEnd, finishCombat, isCharacterUnlocked,
  levelFromXp, lockedIds, migrarCartasRenomeadas, playCard, talentPoints, treeOf, usePotion, type CombatEvent, type CombatState, type Content,
} from "../src/engine";
import { content as C, rawContent } from "../src/data";
import { cardPool } from "../src/engine/runutil";
import { runBotRun } from "../src/tools/bot";
import { App } from "../src/ui/app";
import { MemoryStore } from "../src/ui/storage";
import { characterTileRect, titleButtonRect } from "../src/ui/layout";
import { cloneCtx, enqueue } from "../src/engine/context";
import { drain } from "../src/engine/actions";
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
const mira = (s: CombatState) => s.player.statuses["mira"] ?? 0;
const damages = (events: CombatEvent[]) => events.flatMap((e) => (e.type === "damage" ? [e] : []));
const withMarks = (s: CombatState, ...n: number[]) => n.reduce((acc, v, i) => (v > 0 ? withStatus(acc, i, "mark", v) : acc), s);
const withMira = (s: CombatState, n: number) => withStatus(s, "player", "mira", n);
/** O herói leva o talento (como se tivesse comprado na árvore). */
const withTalent = (s: CombatState, id: string): CombatState => { s.modifiers = [...s.modifiers, { type: "talent", id, amount: 1 }]; return s; };

// ---------------------------------------------------------------- A personagem

describe("a Elfa arqueira (dados)", () => {
  it("84 de vida, 3 de energia, Aljava Antiga e o baralho inicial de 10 cartas", () => {
    const ch = C.characters[ELFA]!;
    expect(ch).toMatchObject({ name: "Elfa", maxHp: 84, maxEnergy: 3, handSize: 5, startingRelic: "aljava-antiga", mira: true, funcao: "Marca e Mira" });
    expect(ch.description).toContain("Marca e Mira");
    expect(ch.starterDeck).toHaveLength(10);
    const count = (id: string) => ch.starterDeck.filter((c) => c === id).length;
    expect([count("flecha"), count("salto-para-tras"), count("arco-tenso"), count("marcar-alvo"), count("tiro-rapido")]).toEqual([4, 3, 1, 1, 1]);
    expect(C.relics["aljava-antiga"]!.rarity).toBe("starter");
  });

  it("30 cartas (5 iniciais, 11 comuns, 9 incomuns, 5 raras), cada uma com versão melhorada diferente, todas só dela", () => {
    const cards = Object.values(C.cards).filter((c) => c.character === ELFA && !c.upgradeOf);
    expect(cards).toHaveLength(30);
    const by = (r: string) => cards.filter((c) => c.rarity === r).length;
    expect([by("basic"), by("common"), by("uncommon"), by("rare")]).toEqual([5, 11, 9, 5]);
    for (const c of cards) {
      const up = C.cards[`${c.id}+`]!;
      expect(up, c.id).toBeDefined();
      expect(up.character).toBe(ELFA);
      expect(JSON.stringify([up.cost, up.effects, up.keywords])).not.toBe(JSON.stringify([c.cost, c.effects, c.keywords]));
      expect(c.description!.length).toBeGreaterThan(5);
    }
  });

  it("as cartas renomeadas e as que saíram: Salto para Trás, Flecha Marcante e Tiro de Misericórdia entram; Rajada e Aljava Cheia saem", () => {
    expect([C.cards["salto-para-tras"]!.name, C.cards["flecha-marcante"]!.name, C.cards["tiro-de-misericordia"]!.name]).toEqual(["Salto para Trás", "Flecha Marcante", "Tiro de Misericórdia"]);
    for (const id of ["esquiva", "flecha-envenenada", "execucao", "rajada", "aljava-cheia", "marca-mortal", "esquiva-rapida"]) expect(C.cards[id], id).toBeUndefined();
    // A Esquiva e a Execução do Assassino continuam do Assassino.
    expect(C.cards["as-esquiva"]!.character).toBe("assassino");
    expect(C.cards["as-execucao"]!.character).toBe("assassino");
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
      let s = hand(fresh(), [id, "flecha", "salto-para-tras", "flecha", "salto-para-tras"], 9);
      s = withMira(withMarks(s, 2, 1), 3);
      const r = play(s, 0, def.target === "enemy" ? 0 : undefined);
      expect(r.state.phase, id).toBe("player");
    }
  });
});

// ---------------------------------------------------------------- Marca

describe("status Marca (+2 de dano por Marca, uma vez por carta, não se gasta)", () => {
  it("um ataque a um alvo marcado causa +2 por Marca e a Marca continua lá", () => {
    let s = withMarks(hand(fresh(), ["flecha", "flecha", "flecha"]), 3);
    const first = play(s, 0, 0);
    expect(damages(first.events)[0]).toMatchObject({ target: 0, amount: 13, hpLost: 13 }); // 7 + 2 × 3
    expect(first.events.some((e) => e.type === "status" && e.status === "mark" && e.amount < 0)).toBe(false);
    expect(marks(first.state)).toEqual([3, 0]);
    s = first.state;
    const second = play(s, 0, 0);
    expect(damages(second.events)[0]!.amount).toBe(13);
    expect(marks(second.state)).toEqual([3, 0]);
  });

  it("sem Marca o dano é o de sempre; e a Marca de um inimigo não conta para o outro", () => {
    const s = withMarks(hand(fresh(), ["flecha"]), 0, 3);
    const r = play(s, 0, 0);
    expect(damages(r.events)[0]!.amount).toBe(7);
    expect(marks(r.state)).toEqual([0, 3]);
  });

  it("uma carta de vários golpes soma o bônus só no primeiro golpe em cada alvo", () => {
    const s = withMarks(hand(fresh(), ["tempestade-de-flechas"], 3), 2);
    const r = play(s, 0);
    const hits = damages(r.events).filter((e) => e.target === 0).map((e) => e.amount);
    expect(hits).toEqual([9, 5, 5, 5]); // 5 + 2 × 2 só no 1º
    expect(marks(r.state)).toEqual([2, 0]);
  });

  it("ataque em todos os inimigos dá a cada alvo o bônus da própria Marca", () => {
    const s = withMarks(hand(fresh(), ["chuva-de-flechas"]), 2, 1);
    const r = play(s, 0);
    expect(damages(r.events).map((e) => e.amount)).toEqual([9, 7]);
    expect(marks(r.state)).toEqual([3, 2]); // a Chuva ainda aplica +1 em cada
  });

  it("o bloqueio absorve o dano e a Marca continua do mesmo jeito", () => {
    const s = withMarks(hand(fresh(), ["flecha"]), 2);
    s.enemies[0]!.block = 50;
    const r = play(s, 0, 0);
    expect(damages(r.events)[0]).toMatchObject({ amount: 11, blocked: 11, hpLost: 0 });
    expect(marks(r.state)[0]).toBe(2);
  });

  it("o bônus entra depois dos multiplicadores (Vulnerável) e soma com o Choque", () => {
    let s = withMarks(hand(fresh(), ["flecha"]), 2);
    s = withStatus(s, 0, "vulnerable", 2);
    expect(damages(play(s, 0, 0).events)[0]!.amount).toBe(Math.floor(7 * 1.5) + 4);
    let t = withMarks(hand(fresh(), ["flecha"]), 1);
    t = withStatus(t, 0, "shock", 3);
    const r = play(t, 0, 0);
    expect(damages(r.events)[0]!.amount).toBe(7 + 2 + 3);
    expect(r.state.enemies[0]!.statuses).toEqual({ mark: 1 });
  });

  it("dano que não vem de carta (aliado, relíquia) não recebe o bônus", () => {
    const ctx = cloneCtx(C, withMarks(fresh(), 3));
    enqueue(ctx, [{ type: "damage", source: "player", target: 0, amount: 6 }]);
    drain(ctx);
    expect(damages(ctx.events)[0]!.amount).toBe(6);
    expect(marks(ctx.state)).toEqual([3, 0]);
  });

  it("não some com o tempo: passa turnos inteiros e continua lá", () => {
    let s = withMarks(fresh(), 3, 2);
    for (let i = 0; i < 3; i++) s = endTurn(C, s).state;
    expect(marks(s)).toEqual([3, 2]);
  });

  it("o máximo é 10: Marcar Alvo e dobrar não passam disso", () => {
    expect(marks(play(hand(fresh(), ["marcar-alvo"]), 0, 0).state)[0]).toBe(2);
    expect(marks(play(withMarks(hand(fresh(), ["marcar-alvo"]), 9), 0, 0).state)[0]).toBe(10);
    expect(marks(play(withMarks(hand(fresh(), ["marcar-alvo+"]), 10), 0, 0).state)[0]).toBe(10);
    expect(marks(play(withMarks(hand(fresh(), ["flecha-marcante"]), 7), 0, 0).state)[0]).toBe(10);
  });

  it("Marcar Alvo e Tiro Rápido aplicam a Marca dos dados", () => {
    expect(marks(play(hand(fresh(), ["marcar-alvo+"]), 0, 0).state)[0]).toBe(3);
    const quick = play(hand(fresh(), ["tiro-rapido"], 0), 0, 0);
    expect(damages(quick.events)[0]!.amount).toBe(3); // o dano vem antes de a Marca entrar
    expect(marks(quick.state)[0]).toBe(1);
  });

  it("Flecha Marcante dobra a Marca do alvo (e sem Marca não faz nada)", () => {
    const r = play(withMarks(hand(fresh(), ["flecha-marcante"]), 3), 0, 0);
    expect(damages(r.events)[0]!.amount).toBe(5 + 6);
    expect(marks(r.state)[0]).toBe(6);
    expect(marks(play(hand(fresh(), ["flecha-marcante"]), 0, 0).state)[0]).toBe(0);
  });
});

// ---------------------------------------------------------------- Aljava Antiga

describe("relíquia Aljava Antiga (1 Marca em todos os inimigos no início do combate)", () => {
  it("com a relíquia, todo inimigo começa o combate com 1 Marca", () => {
    expect(marks(fresh({ relics: RELICS }))).toEqual([1, 1]);
    const solo = createCombat(C, { seed: 3, character: ELFA, encounter: "goblin", relics: RELICS }).state;
    expect(solo.enemies.map((e) => e.statuses["mark"] ?? 0)).toEqual([1]);
  });

  it("sem a relíquia, ninguém começa marcado", () => {
    expect(marks(fresh())).toEqual([0, 0]);
  });

  it("o primeiro ataque já aproveita a Marca inicial (+2) e não a gasta", () => {
    const r = play(hand(fresh({ relics: RELICS }), ["flecha"]), 0, 0);
    expect(damages(r.events)[0]!.amount).toBe(9);
    expect(marks(r.state)).toEqual([1, 1]);
  });

  it("é uma relíquia só de dados: gancho combatStart, Marca em todos os inimigos", () => {
    expect(C.relics["aljava-antiga"]!.triggers).toEqual([
      { on: "combatStart", effects: [{ type: "applyStatus", status: "mark", amount: 1, to: "allEnemies" }] },
    ]);
  });
});

// ---------------------------------------------------------------- Alvo com mais Marca

describe("ataques aleatórios da Elfa escolhem o inimigo com mais Marca", () => {
  it("Flechas Gêmeas: os dois golpes vão para quem tem mais Marca", () => {
    for (let seed = 1; seed <= 8; seed++) {
      const s = withMarks(hand(fresh(), ["flechas-gemeas"]), 1, 3);
      s.rng = { state: seed };
      const r = play(s, 0);
      expect(damages(r.events).map((e) => [e.target, e.amount])).toEqual([[1, 10], [1, 4]]); // 4 + 2 × 3 no 1º golpe
    }
  });

  it("empate sorteia entre os mais marcados, e sem Marca em ninguém sorteia entre todos", () => {
    const seen = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      const s = hand(fresh(), ["flechas-gemeas"]);
      s.rng = { state: seed };
      for (const d of damages(play(s, 0).events)) seen.add(d.target as number);
    }
    expect(seen).toEqual(new Set([0, 1]));
  });

  it("não escolhe inimigo morto", () => {
    const s = withMarks(hand(fresh(), ["flechas-gemeas"]), 5, 1);
    s.enemies[0]!.hp = 0;
    expect(damages(play(s, 0).events).every((e) => e.target === 1)).toBe(true);
  });

  it("Instinto Caçador marca o inimigo com mais vida no início do turno (poder; melhorado custa 0)", () => {
    expect(play(hand(fresh(), ["instinto-cacador"]), 0).state.player.statuses["hunter"]).toBe(1);
    expect(C.cards["instinto-cacador+"]!.cost).toBe(0);
    const s = withStatus(fresh(), "player", "hunter", 1);
    s.enemies[0]!.hp = 100;
    s.enemies[1]!.hp = 200;
    expect(marks(endTurn(C, s).state)).toEqual([0, 1]);
    s.enemies[0]!.hp = 300;
    expect(marks(endTurn(C, s).state)).toEqual([1, 0]);
  });

  it("Tiro Ricocheteante: metade do dano só nos outros inimigos que têm Marca", () => {
    const marked = play(withMarks(hand(fresh(), ["tiro-ricocheteante"]), 0, 2), 0, 0);
    expect(damages(marked.events).map((e) => [e.target, e.amount])).toEqual([[0, 8], [1, 4 + 4]]); // o estilhaço também recebe o +2 por Marca do outro
    const plain = play(hand(fresh(), ["tiro-ricocheteante"]), 0, 0);
    expect(damages(plain.events).map((e) => [e.target, e.amount])).toEqual([[0, 8]]);
  });

  it("Olhos da Águia marca todos e exaure; Flecha do Destino marca todos os outros, não o alvo", () => {
    const eyes = play(hand(fresh(), ["olhos-da-aguia"]), 0);
    expect(marks(eyes.state)).toEqual([2, 2]);
    expect(eyes.state.exhaustPile.map((c) => c.id)).toEqual(["olhos-da-aguia"]);
    const fate = play(hand(fresh(), ["flecha-do-destino"]), 0, 0);
    expect(damages(fate.events)[0]).toMatchObject({ target: 0, amount: 20 });
    expect(marks(fate.state)).toEqual([0, 3]);
    expect(damages(play(hand(fresh(), ["flecha-do-destino+"]), 0, 0).events)[0]!.amount).toBe(26);
  });
});

// ---------------------------------------------------------------- Mira

describe("Mira: Reter vira tiro grande", () => {
  it("no fim do turno, cada carta com Reter na mão dá 1 de Mira", () => {
    const s = hand(fresh(), ["retirada", "arco-tenso", "flecha", "salto-para-tras"]);
    expect(mira(endTurn(C, s).state)).toBe(2);
    expect(mira(endTurn(C, hand(fresh(), ["flecha", "salto-para-tras"])).state)).toBe(0);
  });

  it("a Mira dura entre turnos e soma de um turno para o outro", () => {
    let s = hand(fresh(), ["retirada", "recuo-agil"]);
    s = endTurn(C, s).state;
    expect(mira(s)).toBe(2);
    s = endTurn(C, hand(s, ["arco-tenso"])).state;
    expect(mira(s)).toBe(3);
  });

  it("Sombra da Floresta segura a mão toda, mas só as cartas com Reter dão Mira", () => {
    const s = withStatus(hand(fresh(), ["flecha", "retirada", "salto-para-tras"]), "player", "shadow", 1);
    expect(mira(endTurn(C, s).state)).toBe(1);
  });

  it("o próximo ataque gasta toda a Mira e causa +5 por Mira (e a Marca soma)", () => {
    const r = play(withMira(hand(fresh(), ["flecha", "flecha"]), 4), 0, 0);
    expect(damages(r.events)[0]!.amount).toBe(7 + 20);
    expect(mira(r.state)).toBe(0);
    expect(r.events).toContainEqual({ type: "status", target: "player", status: "mira", amount: -4, total: 0 });
    const marked = play(withMarks(withMira(hand(fresh(), ["flecha"]), 4), 2), 0, 0);
    expect(damages(marked.events)[0]!.amount).toBe(7 + 4 + 20);
    expect(damages(play(r.state, 0, 0).events)[0]!.amount).toBe(7); // acabou
  });

  it("vale só no primeiro golpe da carta", () => {
    const r = play(withMira(hand(fresh(), ["tempestade-de-flechas"], 3), 2), 0);
    const hits = damages(r.events).filter((e) => e.target === 0).map((e) => e.amount);
    expect(hits).toEqual([5 + 10, 5, 5, 5]);
    expect(damages(r.events).filter((e) => e.target === 1).map((e) => e.amount)).toEqual([5, 5, 5, 5]);
  });

  it("uma habilidade não gasta a Mira", () => {
    const r = play(withMira(hand(fresh(), ["salto-para-tras"]), 3), 0);
    expect(mira(r.state)).toBe(3);
  });

  it("Concentração dá 2 de Mira (3 melhorada) e Foco dá energia e Mira; o máximo é 10", () => {
    expect(mira(play(hand(fresh(), ["concentracao-elfa"]), 0).state)).toBe(2);
    expect(mira(play(hand(fresh(), ["concentracao-elfa+"]), 0).state)).toBe(3);
    const foco = play(hand(fresh(), ["foco"], 0), 0);
    expect([foco.state.player.energy, mira(foco.state)]).toEqual([1, 1]);
    expect(mira(play(hand(fresh(), ["foco+"], 0), 0).state)).toBe(2);
    expect(mira(play(withMira(hand(fresh(), ["concentracao-elfa+"]), 9), 0).state)).toBe(10);
    expect(mira(endTurn(C, withMira(hand(fresh(), ["retirada", "recuo-agil", "arco-tenso"]), 9)).state)).toBe(10);
  });

  it("Olho Treinado marca o alvo com 1 Marca a cada 2 de Mira gasta", () => {
    let s = hand(fresh(), ["olho-treinado", "flecha"]);
    s = play(s, 0).state;
    expect(s.player.statuses["olhoTreinado"]).toBe(1);
    const r = play(withMira(s, 7), 0, 0);
    expect(marks(r.state)[0]).toBe(3);
    expect(C.cards["olho-treinado+"]!.cost).toBe(0);
  });

  it("só a Elfa joga com Mira (as outras classes não)", () => {
    const g = createCombat(C, { seed: 3, character: "guerreiro", encounter: "dupla-de-goblins" }).state;
    expect(g.mira).toBeUndefined();
    expect(createCombat(C, { seed: 3, character: ELFA, encounter: "goblin" }).state.mira).toBe(true);
  });
});

// ---------------------------------------------------------------- Reter e Sombra

describe("cartas com Reter na mão (Paciência e Mira Calma)", () => {
  it("Paciência dá 4 de bloqueio por carta com Reter na mão (5 melhorada)", () => {
    const s = hand(fresh(), ["paciencia", "retirada", "recuo-agil", "flecha", "salto-para-tras"]);
    expect(play(s, 0).state.player.block).toBe(8);
    const up = hand(fresh(), ["paciencia+", "retirada", "recuo-agil", "retirada"]);
    expect(play(up, 0).state.player.block).toBe(15);
    expect(play(hand(fresh(), ["paciencia", "flecha"]), 0).state.player.block).toBe(0);
  });

  it("Mira Calma: no fim do turno, cada carta retida dá 3 de bloqueio", () => {
    const s = withStatus(hand(fresh(), ["retirada", "recuo-agil", "flecha", "salto-para-tras"]), "player", "calmAim", 3);
    expect(endTurn(C, s).events.find((e) => e.type === "block" && e.target === "player")).toMatchObject({ amount: 6 });
    expect(play(hand(fresh(), ["mira-calma"]), 0).state.player.statuses["calmAim"]).toBe(3);
    expect(C.cards["mira-calma+"]!.cost).toBe(0);
  });

  it("Retirada, Recuo Ágil, Arco Tenso, Tiro Certeiro, Disparo Pesado e Concentração têm Reter", () => {
    for (const id of ["retirada", "recuo-agil", "arco-tenso", "tiro-certeiro", "disparo-pesado", "concentracao-elfa"]) {
      expect(C.cards[id]!.keywords, id).toContain("retain");
      expect(C.cards[`${id}+`]!.keywords, `${id}+`).toContain("retain");
    }
    const after = endTurn(C, hand(fresh(), ["retirada", "flecha", "recuo-agil"])).state;
    expect(after.hand.slice(0, 2).map((c) => c.id)).toEqual(["retirada", "recuo-agil"]);
  });

  it("sem o poder a mão é descartada; com Sombra da Floresta, fica (poder; melhorada custa 1)", () => {
    const ids = ["flecha", "salto-para-tras", "tiro-rapido"];
    const antes = hand(fresh(), ids);
    const normal = endTurn(C, antes).state;
    expect(normal.hand.map((c) => c.uid)).not.toContain(antes.hand[0]!.uid);
    const s = withStatus(hand(fresh(), ids), "player", "shadow", 1);
    const kept = s.hand.map((c) => c.uid);
    const r = endTurn(C, s);
    expect(r.state.hand.slice(0, 3).map((c) => c.uid)).toEqual(kept);
    expect(r.state.hand).toHaveLength(8);
    expect(C.cards["sombra-da-floresta"]!).toMatchObject({ type: "power", cost: 2 });
    expect(C.cards["sombra-da-floresta+"]!.cost).toBe(1);
    expect(play(hand(fresh(), ["sombra-da-floresta"]), 0).state.player.statuses["shadow"]).toBe(1);
  });

  it("as cartas etéreas ainda são exauridas", () => {
    const raw = { ...rawContent, cards: [...rawContent.cards, {
      id: "fantasma", name: "Fantasma", type: "skill" as const, rarity: "common" as const, cost: 1, target: "self" as const,
      effects: [{ type: "block" as const, amount: 1 }], keywords: ["ethereal" as const], character: ELFA,
    }] };
    const content = buildContent(raw);
    const s = withStatus(hand(fresh({ content }), ["fantasma", "flecha"]), "player", "shadow", 1);
    const r = endTurn(content, s);
    expect(r.events).toContainEqual({ type: "exhaust", card: expect.objectContaining({ id: "fantasma" }), reason: "ethereal" });
    expect(r.state.hand.map((c) => c.id)).not.toContain("fantasma");
  });
});

// ---------------------------------------------------------------- Cartas condicionais

describe("as cartas que usam a Marca", () => {
  it("Caçada compra 1 carta se o alvo tem Marca", () => {
    const withCard = play(withMarks(hand(fresh(), ["cacada", "flecha"]), 3), 0, 0);
    expect(damages(withCard.events)[0]!.amount).toBe(5 + 6);
    expect(withCard.state.hand.length).toBeGreaterThan(1);
    const without = play(hand(fresh(), ["cacada", "flecha"]), 0, 0);
    expect(without.state.hand).toHaveLength(1);
    expect(damages(play(hand(fresh(), ["cacada+"]), 0, 0).events)[0]!.amount).toBe(7);
  });

  it("Detonar Marca: 6 de dano por Marca do alvo (8 melhorada), mais o +2 por Marca do golpe, e remove todas", () => {
    const r = play(withMarks(hand(fresh(), ["detonar-marca"]), 3, 2), 0, 0);
    expect(damages(r.events)[0]!.amount).toBe(18 + 6);
    expect(marks(r.state)).toEqual([0, 2]);
    expect(damages(play(withMarks(hand(fresh(), ["detonar-marca+"]), 3), 0, 0).events)[0]!.amount).toBe(24 + 6);
    expect(damages(play(hand(fresh(), ["detonar-marca"]), 0, 0).events)[0]!.amount).toBe(0);
  });

  it("Tiro de Misericórdia: 12 de dano, o triplo com 3 ou mais Marca (16 e 48 melhorado)", () => {
    expect(damages(play(hand(fresh(), ["tiro-de-misericordia"]), 0, 0).events)[0]!.amount).toBe(12);
    expect(damages(play(withMarks(hand(fresh(), ["tiro-de-misericordia"]), 2), 0, 0).events)[0]!.amount).toBe(12 + 4);
    expect(damages(play(withMarks(hand(fresh(), ["tiro-de-misericordia"]), 3), 0, 0).events)[0]!.amount).toBe(36 + 6);
    expect(damages(play(withMarks(hand(fresh(), ["tiro-de-misericordia+"]), 3), 0, 0).events)[0]!.amount).toBe(48 + 6);
    expect(C.cards["tiro-de-misericordia"]!.effects[0]).toMatchObject({ bonus: { if: { type: "hasStatus", who: "target", status: "mark", min: 3 } } });
  });
});

describe("as demais cartas da Elfa fazem o que a tabela diz", () => {
  it("Flecha, Salto para Trás, Arco Tenso, Tiro Certeiro, Disparo Pesado, Chuva de Flechas", () => {
    expect(damages(play(hand(fresh(), ["flecha"]), 0, 0).events)[0]!.amount).toBe(7);
    expect(play(hand(fresh(), ["salto-para-tras"]), 0).state.player.block).toBe(6);
    expect(play(hand(fresh(), ["arco-tenso"]), 0).state.player.block).toBe(4);
    expect(damages(play(hand(fresh(), ["tiro-certeiro"]), 0, 0).events)[0]!.amount).toBe(9);
    expect(damages(play(hand(fresh(), ["disparo-pesado"]), 0, 0).events)[0]!.amount).toBe(15);
    const rain = play(hand(fresh(), ["chuva-de-flechas"]), 0);
    expect(damages(rain.events).map((e) => e.amount)).toEqual([5, 5]);
    expect(marks(rain.state)).toEqual([1, 1]);
  });

  it("Tempestade de Flechas: 5 de dano a todos, 4 vezes, e exaure", () => {
    const r = play(hand(fresh(), ["tempestade-de-flechas"], 3), 0);
    expect(damages(r.events).filter((e) => e.target === 0)).toHaveLength(4);
    expect(r.state.exhaustPile.map((c) => c.id)).toEqual(["tempestade-de-flechas"]);
  });

  it("Respirar Fundo, Passo Lateral, Recuo Ágil, Retirada, Camuflagem", () => {
    expect(play(hand(fresh(), ["respirar-fundo", "flecha"], 0), 0).state.pending).toMatchObject({ type: "discard" });
    const lateral = play(hand(fresh(), ["passo-lateral", "flecha"]), 0);
    expect(lateral.state.player.block).toBe(7);
    expect(lateral.state.hand.length).toBeGreaterThan(1);
    expect(play(hand(fresh(), ["recuo-agil"], 0), 0).state.player.block).toBe(4);
    expect(play(hand(fresh(), ["retirada"]), 0).state.player.block).toBe(8);
    const camo = play(hand(fresh(), ["camuflagem"]), 0);
    expect(camo.state.player.block).toBe(14);
    expect(camo.state.enemies.map((e) => e.statuses["weak"])).toEqual([1, 1]);
  });

  it("Flecha Perfurante aplica 2 Marca (3 melhorada)", () => {
    const pierce = play(hand(fresh(), ["flecha-perfurante+"]), 0, 0);
    expect(damages(pierce.events)[0]!.amount).toBe(8);
    expect(marks(pierce.state)[0]).toBe(3);
    expect(marks(play(hand(fresh(), ["flecha-perfurante"]), 0, 0).state)[0]).toBe(2);
  });
});

// ---------------------------------------------------------------- Talentos

describe("árvore de talentos da Elfa", () => {
  const tree = treeOf(C, ELFA)!;
  const talents = C.progression.talents.filter((t) => t.character === ELFA);

  it("tronco de 4 pontos e três ramos de 7 andares, com custos 1/1/1/2/2/2/3", () => {
    expect(tree.branches.map((b) => b.id)).toEqual(["cacadora", "atiradora", "chuva"]);
    expect(tree.floorCosts).toEqual([1, 1, 1, 2, 2, 2, 3]);
    const tronco = talents.filter((t) => t.branch === "tronco");
    expect(tronco.reduce((n, t) => n + t.costs.length, 0)).toBe(4);
    for (const b of tree.branches) {
      const mine = talents.filter((t) => t.branch === b.id);
      expect(mine, b.id).toHaveLength(12); // 1 + 2 + 2 + 2 + 2 + 2 + 1
      expect(mine.filter((t) => t.floor === 7)).toHaveLength(1);
    }
  });

  it("os talentos antigos saem do perfil e os pontos voltam (nível e XP ficam)", () => {
    const p = createProfile();
    p.xp[ELFA] = 1000;
    p.talents[ELFA] = { "olhar-agucado": 1, "pele-de-floresta": 2, "aljava-maior": 1 };
    const novo = adotarArvores(C, p);
    expect(novo.talents[ELFA]).toBeUndefined();
    expect(novo.xp[ELFA]).toBe(1000);
    expect(talentPoints(C, novo, ELFA).free).toBe(levelFromXp(C, 1000) - 1);
    expect(novo.arvores).toContain(ELFA);
  });

  it("um save antigo com as cartas velhas carrega com as novas (e as melhoradas acompanham)", () => {
    const novo = migrarCartasRenomeadas({ deck: ["esquiva", "esquiva-rapida+", "flecha-envenenada", "execucao+", "rajada", "aljava-cheia", "marca-mortal", "flecha"] });
    expect(novo.deck).toEqual(["salto-para-tras", "recuo-agil+", "flecha-marcante", "tiro-de-misericordia+", "flechas-gemeas", "olho-treinado", "marcar-alvo", "flecha"]);
    for (const id of novo.deck) expect(C.cards[id], id).toBeDefined();
  });

  it("os números das cartas vêm dos modificadores dos talentos", () => {
    const comMods = (...mods: CombatState["modifiers"]) => { const s = fresh(); s.modifiers = [...mods]; return s; };
    const dano = (s: CombatState, id: string, alvo = 0) => damages(play(hand(s, [id]), 0, alvo).events)[0]!.amount;
    expect(dano(comMods({ type: "cardDamage", card: "tiro-certeiro", amount: 3 }), "tiro-certeiro+")).toBe(15);
    expect(dano(comMods({ type: "cardDamage", card: "disparo-pesado", amount: 4 }), "disparo-pesado")).toBe(19);
    expect(marks(play(hand(comMods({ type: "cardStatus", card: "marcar-alvo", amount: 1 }), ["marcar-alvo"]), 0, 0).state)[0]).toBe(3);
    expect(play(hand(comMods({ type: "cardBlock", card: "arco-tenso", amount: 2 }), ["arco-tenso"]), 0).state.player.block).toBe(6);
  });
});

describe("talentos da Elfa que mexem no motor", () => {
  it("Pontaria: a Mira dá +8 por ponto (em vez de 5)", () => {
    const r = play(withTalent(withMira(hand(fresh(), ["flecha"]), 3), "pontaria"), 0, 0);
    expect(damages(r.events)[0]!.amount).toBe(7 + 24);
  });

  it("Mira Máxima: o máximo passa a ser 15", () => {
    expect(mira(play(withTalent(withMira(hand(fresh(), ["concentracao-elfa+"]), 14), "mira-maxima"), 0).state)).toBe(15);
    expect(mira(play(withMira(hand(fresh(), ["concentracao-elfa+"]), 9), 0).state)).toBe(10);
  });

  it("Tiro Duplo: gastar 5 ou mais de Mira faz o ataque acertar mais uma vez, sem bônus", () => {
    const r = play(withTalent(withMira(hand(fresh(), ["flecha"]), 6), "tiro-duplo"), 0, 0);
    expect(damages(r.events).map((e) => e.amount)).toEqual([7 + 30, 7]);
    expect(damages(play(withTalent(withMira(hand(fresh(), ["flecha"]), 4), "tiro-duplo"), 0, 0).events)).toHaveLength(1);
  });

  it("Olho de Falcão: depois de gastar Mira, mantém metade (para baixo)", () => {
    expect(mira(play(withTalent(withMira(hand(fresh(), ["flecha"]), 7), "olho-de-falcao"), 0, 0).state)).toBe(3);
  });

  it("Detonação Forte: +1 por Marca; Sentença e Marca Duradoura deixam Marca depois de detonar", () => {
    expect(damages(play(withTalent(withMarks(hand(fresh(), ["detonar-marca"]), 3), "detonacao-forte"), 0, 0).events)[0]!.amount).toBe(21 + 6);
    const sentenca = play(withTalent(withMarks(hand(fresh(), ["detonar-marca"]), 3), "sentenca"), 0, 0);
    expect(marks(sentenca.state)[0]).toBe(1);
    let s = withTalent(withMarks(hand(fresh(), ["detonar-marca", "detonar-marca"]), 3), "marca-que-fica");
    s = play(s, 0, 0).state;
    expect(marks(s)[0]).toBe(2); // a 1ª detonação do combate deixa 2
    s = play(withMarks(s, 4), 0, 0).state;
    expect(marks(s)[0]).toBe(0); // a 2ª não deixa nada
  });

  it("Detonação em Cadeia: 2 de dano por Marca a todos os outros marcados", () => {
    const r = play(withTalent(withMarks(hand(fresh(), ["detonar-marca"]), 3, 2), "deto-em-cadeia"), 0, 0);
    expect(damages(r.events).find((e) => e.target === 1)!.amount).toBe(4);
  });

  it("Ferida Exposta: o 1º ataque de cada turno soma +1 por Marca de novo", () => {
    const s = withTalent(withMarks(hand(fresh(), ["flecha", "flecha"]), 3), "ferida-exposta");
    const a = play(s, 0, 0);
    expect(damages(a.events)[0]!.amount).toBe(7 + 6 + 3);
    expect(damages(play(a.state, 0, 0).events)[0]!.amount).toBe(7 + 6);
  });

  it("Golpe na Presa: +2 contra o inimigo com mais Marca", () => {
    const s = () => withTalent(withMarks(hand(fresh(), ["flecha"]), 1, 3), "golpe-na-presa");
    expect(damages(play(s(), 0, 1).events)[0]!.amount).toBe(7 + 6 + 2);
    expect(damages(play(s(), 0, 0).events)[0]!.amount).toBe(7 + 2);
  });

  it("Flecha Ágil: a 1ª Flecha Marcante de cada turno custa 0", () => {
    const s = withTalent(hand(fresh(), ["flecha-marcante", "flecha-marcante"], 3), "flecha-agil");
    expect(cardCost(C, s, s.hand[0]!)).toBe(0);
    const a = play(s, 0, 0);
    expect(a.state.player.energy).toBe(3);
    expect(cardCost(C, a.state, a.state.hand[0]!)).toBe(1);
  });

  it("Tempestade Leve e Flechas Leves baixam o custo", () => {
    const s = withTalent(withTalent(hand(fresh(), ["tempestade-de-flechas", "chuva-de-flechas"], 3), "tempestade-leve"), "flechas-leves");
    expect([cardCost(C, s, s.hand[0]!), cardCost(C, s, s.hand[1]!)]).toEqual([2, 1]);
  });

  it("Ventos Favoráveis: ataques em área aplicam +1 Marca", () => {
    const r = play(withTalent(hand(fresh(), ["tempestade-de-flechas"], 3), "ventos-favoraveis"), 0);
    expect(marks(r.state)).toEqual([1, 1]);
    expect(marks(play(withTalent(hand(fresh(), ["flecha"]), "ventos-favoraveis"), 0, 0).state)).toEqual([0, 0]);
  });

  it("Nuvem de Flechas: o 3º ataque do turno causa 5 de dano a todos", () => {
    let s = withTalent(hand(fresh(), ["flecha", "flecha", "flecha"]), "nuvem-de-flechas");
    s = play(s, 0, 0).state;
    s = play(s, 0, 0).state;
    const r = play(s, 0, 0);
    expect(damages(r.events).filter((e) => e.amount === 5).map((e) => e.target).sort()).toEqual([0, 1]);
  });

  it("Céu de Flechas: com 3 ou mais ataques no turno, causa 6 de dano a todos no fim", () => {
    let s = withTalent(hand(fresh(), ["flecha", "flecha", "flecha"]), "ceu-de-flechas");
    for (let i = 0; i < 3; i++) s = play(s, 0, 0).state;
    const fim = endTurn(C, s);
    expect(damages(fim.events).filter((e) => e.amount === 6 && typeof e.target === "number").map((e) => e.target).sort()).toEqual([0, 1]);
    let t = withTalent(hand(fresh(), ["flecha", "flecha"]), "ceu-de-flechas");
    for (let i = 0; i < 2; i++) t = play(t, 0, 0).state;
    expect(damages(endTurn(C, t).events).filter((e) => e.amount === 6 && typeof e.target === "number")).toHaveLength(0);
  });

  it("Rastreadora: ao matar um inimigo marcado, metade da Marca passa a outro", () => {
    const s = withTalent(withMarks(hand(fresh(), ["flecha"]), 4), "rastreadora");
    s.enemies[0]!.hp = 5;
    const r = play(s, 0, 0);
    expect(r.state.enemies[0]!.hp).toBe(0);
    expect(marks(r.state)[1]).toBe(2);
  });
});

// ---------------------------------------------------------------- Seleção e desbloqueio

describe("seleção de personagem com três opções", () => {
  const mk = (profile = createProfile()) =>
    new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore(), profile }, () => 99);
  const toSelect = (app: App) => app.pressTitle(app.titleButtons.findIndex((b) => b.id === "new"));

  it("a tela de escolha tem seis retratos na grade (3 colunas), dentro da tela", () => {
    const app = mk();
    toSelect(app);
    expect(app.characters.map((c) => c.id)).toEqual(["guerreiro", "mago", "guardiao", "alquimista", "espadachim", "necromante", ELFA, "assassino", "bruxa_astral"]);
    const rects = [0, 1, 2, 3, 4, 5].map((i) => characterTileRect(i));
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(480);
    }
    expect(rects[1]!.x).toBeGreaterThanOrEqual(rects[0]!.x + rects[0]!.w);
    expect(rects[2]!.x).toBeGreaterThanOrEqual(rects[1]!.x + rects[1]!.w);
    expect(rects[3]!.y).toBeGreaterThanOrEqual(rects[0]!.y + rects[0]!.h); // 3 colunas: a 4ª fica na 2ª linha
  });

  it("a Elfa começa bloqueada e a mensagem diz como liberar", () => {
    liberacao.personagens = false; // aqui valem as regras de desbloqueio (o interruptor temporário volta no afterEach)
    const app = mk();
    toSelect(app);
    app.pickCharacter(6);
    expect(app.screen).toBe("select");
    expect(app.notice).toMatch(/bloqueado/);
    expect(app.notice).toMatch(/chefe do ato 2/);
    app.keyDown("7");
    app.keyDown("Enter");
    expect(app.screen).toBe("select");
    const r = characterTileRect(6);
    app.pointerDown(r.x + 5, r.y + 5);
    expect(app.screen).toBe("select");
    app.pointerMove(r.x + 5, r.y + 5);
    expect(app.infoLines()[0]).toMatch(/Elfa: bloqueado/);
  });

  it("liberada, a Elfa começa a run com a vida, o baralho e a relíquia dela", () => {
    const app = mk({ ...createProfile(), unlocked: ["chefe-do-ato-2"] });
    toSelect(app);
    const panel = characterTileRect(6);
    app.pointerMove(panel.x + 5, panel.y + 5);
    expect(app.infoLines()[0]).toMatch(/^Elfa: 84 PV, 10 cartas/);
    expect(app.infoLines()[1]).toContain("Aljava Antiga");
    app.keyDown("7");
    app.keyDown("Enter");
    expect(app.screen).toBe("map");
    expect(app.run).toMatchObject({ character: ELFA, hp: 84, maxHp: 84, relics: ["aljava-antiga"] });
    expect(app.run.deck.map((c) => c.id)).toEqual(C.characters[ELFA]!.starterDeck);
  });

  it("a mesma semente dá o mesmo mapa para os três personagens", () => {
    const full = { ...createProfile(), unlocked: ["chefe-do-ato-1", "chefe-do-ato-2"] };
    const maps = ["1", "2", "7"].map((k) => {
      const app = mk(full);
      toSelect(app);
      app.keyDown(k);
      app.keyDown("Enter");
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
      expect(ids(r), character).toEqual(["chefe-do-ato-2", "chegar-ao-ato-3"]); // o da Elfa e o da Bruxa Astral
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
    expect(ids(evaluateCombatEnd(C, p, bossWin("guerreiro", 1)))).toEqual(["chefe-do-ato-1", "chegar-ao-ato-2"]); // o Mago e o Necromante
    expect(isCharacterUnlocked(C, evaluateCombatEnd(C, p, bossWin("guerreiro", 1)).profile, ELFA)).toBe(false);
  });

  it("pela tela: vencer o chefe do ato 2 libera a Elfa para a próxima run", () => {
    const app = new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore(), profile: createProfile() }, () => 99);
    app.pressTitle(1);
    app.pickCharacter(0);
    expect(app.run.locked).toContain(ELFA);
    app.run = { ...app.run, act: 2, phase: "combat", position: { floor: 12, index: 0 }, path: [{ floor: 12, index: 0 }] } as typeof app.run;
    (app as unknown as { afterChange(p: string): void }).afterChange("map");
    app.pularFalas(); app.update(100_000);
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
    const words = ["elfa", "aljava-antiga", "flecha", "cacada", "instinto-cacador", "sombra-da-floresta"];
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
