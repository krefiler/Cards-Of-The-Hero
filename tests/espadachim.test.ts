// Etapa 12: o Espadachim Arcano — Combo, Carga Arcana, custos especiais, as 30 cartas, a Bússola Arcana, a escolha de herói
// e a parte visual.
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  applyAction, buildContent, cardCostFor, createCombat, createProfile, createRun, endTurn, fullProfile, legalActions, playCard,
  type CombatEvent, type CombatState, type Content,
} from "../src/engine";
import { cardPool } from "../src/engine/runutil";
import { content as C, rawContent } from "../src/data";
import { tipoDeJogada } from "../src/render/animacao";
import { SPRITES } from "../src/render/catalogo";
import { carregarEfeitos, limparCacheDeEfeitos } from "../src/render/efeitos";
import { carregarSprite, limparCacheDeSprites, type DepsDeCarregamento, type Fonte } from "../src/render/sprites";
import { runBotRun } from "../src/tools/bot";
import { App } from "../src/ui/app";
import { characterTileRect } from "../src/ui/layout";
import { Renderer, QUADRO_GOLPE_HABILIDADE } from "../src/ui/render";
import { statusStyle } from "../src/ui/statusicons";
import { fillTextJuntando, withHand, withStatus } from "./helpers";
const amt = (id: string, i = 0) => (C.cards[id]!.effects[i] as { amount: number }).amount;

const ESP = "espadachim";
const RELICS = ["bussola-arcana"];

function fresh(opts: { relics?: string[]; content?: Content } = {}): CombatState {
  const content = opts.content ?? C;
  const s = createCombat(content, { seed: 3, character: ESP, encounter: "dupla-de-goblins", relics: opts.relics ?? [] }).state;
  s.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
  return s;
}
const hand = (s: CombatState, ids: string[], energy = 10) => withHand(s, ids, energy);
const play = (s: CombatState, i: number, target?: number, content: Content = C) => playCard(content, s, i, target);
const dmg = (events: CombatEvent[]) => events.flatMap((e) => (e.type === "damage" ? [e] : []));
const charge = (s: CombatState) => s.player.statuses["arcaneCharge"] ?? 0;
const comboEvents = (events: CombatEvent[]) => events.flatMap((e) => (e.type === "combo" ? [e] : []));
/** Joga as cartas da mão, da primeira à última (cada uma na posição 0), no inimigo 0. */
function sequence(s: CombatState, ids: string[], energy = 20): { state: CombatState; events: CombatEvent[] } {
  let state = hand(s, ids, energy);
  const events: CombatEvent[] = [];
  for (let i = 0; i < ids.length; i++) {
    const r = play(state, 0, C.cards[ids[i]!]!.target === "enemy" ? 0 : undefined);
    state = r.state;
    events.push(...r.events);
  }
  return { state, events };
}

// ---------------------------------------------------------------- A classe

describe("o Espadachim Arcano (dados)", () => {
  it("100 PV, 3 de energia, 5 cartas por turno e o baralho inicial de 10 cartas", () => {
    expect(C.characters[ESP]).toMatchObject({ name: "Espadachim Arcano", maxHp: 100, maxEnergy: 3, handSize: 5, startingRelic: "bussola-arcana" });
    const deck = C.characters[ESP]!.starterDeck;
    expect(deck).toHaveLength(10);
    const n = (id: string) => deck.filter((c) => c === id).length;
    expect([n("golpe-de-espada"), n("guarda"), n("corte-arcano"), n("postura-arcana")]).toEqual([4, 4, 1, 1]);
  });

  it("as 30 cartas da tabela: 4 iniciais, 10 comuns, 10 incomuns e 6 raras, cada uma com melhoria diferente", () => {
    const cards = Object.values(C.cards).filter((c) => c.character === ESP && !c.upgradeOf);
    expect(cards).toHaveLength(30);
    const by = (r: string) => cards.filter((c) => c.rarity === r).length;
    expect([by("basic"), by("common"), by("uncommon"), by("rare")]).toEqual([4, 10, 10, 6]);
    expect(cards.filter((c) => c.type === "power").map((c) => c.name).sort()).toEqual(["Aura Turquesa", "Espada Viva", "Mestre de Combos", "Ritmo Perfeito"]);
    for (const c of cards) {
      const up = C.cards[`${c.id}+`]!;
      expect(up, c.id).toBeDefined();
      expect(JSON.stringify([up.cost, up.effects, up.keywords])).not.toBe(JSON.stringify([c.cost, c.effects, c.keywords]));
      expect(c.description!.length).toBeGreaterThan(5);
      expect(up.character).toBe(ESP);
    }
  });

  it("os custos e valores da tabela", () => {
    const eff = (id: string) => JSON.stringify(C.cards[id]!.effects);
    expect(C.cards["golpe-de-espada"]).toMatchObject({ cost: 1, rarity: "basic" });
    expect(C.cards["estocada-rapida"]!.cost).toBe(0);
    expect(C.cards["passo-lateral-esp"]!.cost).toBe(0);
    expect(C.cards["folego"]!.cost).toBe(0);
    expect(C.cards["combo-fluido"]).toMatchObject({ cost: 2, effects: [{ type: "damage", amount: 6, hits: 2 }] });
    expect(C.cards["sequencia-perfeita"]).toMatchObject({ cost: 2, effects: [{ type: "damage", amount: 4, hits: 4 }] });
    expect(C.cards["eclipse"]).toMatchObject({ cost: 3, keywords: ["exhaust"] });
    expect(eff("eclipse")).toContain('"amount":20');
    expect(C.cards["corte-dimensional"]!.costIf).toEqual({ if: { type: "hasStatus", who: "self", status: "arcaneCharge", min: 3 }, cost: 1 });
  });

  it("a Bússola Arcana é só dados: combatStart com 1 de Combo e 1 de Carga Arcana", () => {
    expect(C.relics["bussola-arcana"]).toMatchObject({ rarity: "starter" });
    expect(C.relics["bussola-arcana"]!.triggers).toEqual([
      { on: "combatStart", effects: [{ type: "gainCombo", amount: 1 }, { type: "applyStatus", status: "arcaneCharge", amount: 1, to: "self" }] },
    ]);
  });

  it("o pool de recompensas e da loja é por personagem: as cartas dele só aparecem para ele", () => {
    const run = createRun(C, { seed: 1, character: ESP });
    const pool = cardPool(C, run);
    expect(pool.length).toBe(26);
    expect(pool.every((c) => c.character === ESP)).toBe(true);
    for (const other of ["guerreiro", "mago", "elfa"]) {
      expect(cardPool(C, createRun(C, { seed: 1, character: other, locked: [] })).some((c) => c.character === ESP)).toBe(false);
    }
    for (let seed = 1; seed <= 6; seed++) {
      const { run: end } = runBotRun(C, seed, ESP);
      expect(end.deck.every((c) => !C.cards[c.id]!.character || C.cards[c.id]!.character === ESP)).toBe(true);
    }
  });

  it("toda carta, base e melhorada, é jogável sem erro", () => {
    for (const id of Object.keys(C.cards).filter((k) => C.cards[k]!.character === ESP)) {
      const def = C.cards[id]!;
      let s = withStatus(hand(fresh(), [id, "golpe-de-espada", "guarda"], 9), "player", "arcaneCharge", 3);
      s = withStatus(s, 0, "poison", 1);
      const r = play(s, 0, def.target === "enemy" ? 0 : undefined);
      expect(r.state.phase, id).toBe("player");
    }
  });
});

// ---------------------------------------------------------------- Combo

describe("Combo", () => {
  it("sobe 1 a cada carta jogada (de qualquer tipo) e anota o evento", () => {
    const { state, events } = sequence(fresh(), ["golpe-de-espada", "guarda", "lamina-encantada"]);
    expect(state.combo).toBe(3);
    expect(comboEvents(events).map((e) => e.total)).toEqual([1, 2, 3]);
  });

  it("zera no fim do turno e não passa para o seguinte", () => {
    let s = sequence(fresh(), ["golpe-de-espada", "guarda"]).state;
    expect(s.combo).toBe(2);
    const r = endTurn(C, s);
    expect(r.state.combo).toBe(0);
    expect(comboEvents(r.events).some((e) => e.amount < 0 && e.total === 0)).toBe(true);
    s = r.state;
    expect(s.combo).toBe(0);
  });

  it("não se perde ao receber dano durante o turno", () => {
    let s = sequence(fresh(), ["golpe-de-espada", "golpe-de-espada"]).state;
    s = { ...s, player: { ...s.player, hp: s.player.hp - 10 } };
    s = play(hand(s, ["guarda"]), 0).state;
    expect(s.combo).toBe(3);
  });

  it("'Combo N+' usa o valor ANTES da carta que está sendo jogada", () => {
    // Reflexo (Combo 3+: compra 1): com 2 cartas já jogadas o Combo é 2, mesmo sendo a 3ª carta do turno.
    const sem = sequence(fresh(), ["golpe-de-espada", "guarda"]).state;
    const antes = hand(sem, ["reflexo"]);
    const r1 = play(antes, 0);
    expect(r1.state.hand).toHaveLength(0); // nada comprado
    const com = sequence(fresh(), ["golpe-de-espada", "guarda", "golpe-de-espada"]).state; // Combo 3
    const r2 = play(hand(com, ["reflexo"]), 0);
    expect(r2.state.hand).toHaveLength(1); // comprou 1
  });

  it("golpes múltiplos de uma carta contam como UMA carta jogada", () => {
    const { state } = sequence(fresh(), ["sequencia-perfeita"]);
    expect(state.combo).toBe(1);
    expect(state.stats.cardsThisTurn).toBe(1);
    const r = play(hand(fresh(), ["combo-fluido"]), 0, 0);
    expect(dmg(r.events)).toHaveLength(2);
    expect(r.state.combo).toBe(1);
  });

  it("Ritmo e Fôlego dão +1 de Combo além do da própria carta", () => {
    const ritmo = play(hand(fresh(), ["ritmo"]), 0, 0);
    expect(ritmo.state.combo).toBe(2);
    const folego = play(hand(fresh(), ["folego"], 0), 0);
    expect(folego.state.combo).toBe(2);
    expect(folego.state.player.energy).toBe(1);
    expect(folego.state.exhaustPile.map((c) => c.id)).toEqual(["folego"]);
    expect(play(hand(fresh(), ["folego+"], 0), 0).state.combo).toBe(3); // melhorado: +2
  });

  it("Finalizador: 3 de dano por ponto de Combo (o de antes dele); melhorado 4", () => {
    const base = sequence(fresh(), ["golpe-de-espada", "guarda", "golpe-de-espada", "guarda"]).state; // Combo 4
    expect(dmg(play(hand(base, ["finalizador"]), 0, 1).events)[0]!.amount).toBe(12);
    expect(dmg(play(hand(base, ["finalizador+"]), 0, 1).events)[0]!.amount).toBe(16);
    expect(dmg(play(hand(fresh(), ["finalizador"]), 0, 0).events)[0]!.amount).toBe(0); // Combo 0
  });

  it("Tempestade de Aço: 2 de dano por carta jogada neste turno, inclusive ela (3 na melhorada), contando no máximo 10 cartas", () => {
    expect(dmg(play(hand(fresh(), ["tempestade-de-aco"]), 0, 0).events)[0]!.amount).toBe(2); // 1 carta
    const tres = sequence(fresh(), ["guarda", "guarda"]).state;
    expect(dmg(play(hand(tres, ["tempestade-de-aco"]), 0, 0).events)[0]!.amount).toBe(6); // 3 cartas
    expect(dmg(play(hand(tres, ["tempestade-de-aco+"]), 0, 0).events)[0]!.amount).toBe(9);
    // O teto: a partir da 10ª carta o dano não cresce mais.
    const muitas = hand(fresh(), ["tempestade-de-aco", "tempestade-de-aco+"]);
    muitas.stats.cardsThisTurn = 14;
    expect(dmg(play(muitas, 0, 0).events)[0]!.amount).toBe(20); // 2 x 10
    expect(dmg(play(muitas, 1, 0).events)[0]!.amount).toBe(30); // 3 x 10
    const nove = hand(fresh(), ["tempestade-de-aco"]);
    nove.stats.cardsThisTurn = 9;
    expect(dmg(play(nove, 0, 0).events)[0]!.amount).toBe(20); // esta é a 10ª carta
  });

  it("a contagem de cartas da Tempestade zera a cada turno (e não é o Combo: Ritmo soma ao Combo, não às cartas)", () => {
    const s = sequence(fresh(), ["ritmo", "ritmo"]).state;
    expect(s.combo).toBe(4);
    expect(s.stats.cardsThisTurn).toBe(2);
    const t = hand(s, ["tempestade-de-aco"]);
    expect(dmg(play(t, 0, 0).events)[0]!.amount).toBe(6);
    const novo = endTurn(C, s).state;
    expect(novo.stats.cardsThisTurn).toBe(0);
  });

  it("Dança das Lâminas: com Combo 3+ causa o dano de novo", () => {
    const baixo = play(hand(fresh(), ["danca-das-laminas"]), 0);
    expect(dmg(baixo.events).map((e) => [e.target, e.amount])).toEqual([[0, 5], [1, 5]]);
    const alto = sequence(fresh(), ["guarda", "guarda", "guarda"]).state;
    const r = play(hand(alto, ["danca-das-laminas"]), 0);
    expect(dmg(r.events).map((e) => [e.target, e.amount])).toEqual([[0, 5], [1, 5], [0, 5], [1, 5]]);
  });

  it("Ritmo Perfeito: começa cada turno com 2 de Combo (soma com cópias)", () => {
    const s = withStatus(fresh(), "player", "rhythm", 1);
    const novo = endTurn(C, s).state;
    expect(novo.combo).toBe(2);
    expect(endTurn(C, withStatus(fresh(), "player", "rhythm", 2)).state.combo).toBe(4);
    const poder = play(hand(fresh(), ["ritmo-perfeito"]), 0);
    expect(poder.state.player.statuses["rhythm"]).toBe(1);
    expect(C.cards["ritmo-perfeito+"]!.cost).toBe(0);
  });

  it("Mestre de Combos: ao chegar a 5 de Combo, +1 de energia, uma vez por turno", () => {
    // Cartas de custo 0 (Estocada Rápida): a energia só muda pelo poder.
    const cinco = ["estocada-rapida", "estocada-rapida", "estocada-rapida", "estocada-rapida", "estocada-rapida"];
    const quatro = sequence(withStatus(fresh(), "player", "comboMaster", 1), cinco.slice(0, 4), 0).state;
    expect([quatro.combo, quatro.player.energy]).toEqual([4, 0]); // ainda não
    const chegou = play(hand(quatro, ["estocada-rapida", "estocada-rapida"], 0), 0, 0);
    expect([chegou.state.combo, chegou.state.player.energy]).toEqual([5, 1]); // chegou a 5
    const depois = play(chegou.state, 0, 0);
    expect([depois.state.combo, depois.state.player.energy]).toEqual([6, 1]); // não repete no mesmo turno
    // Vale também quando o Combo sobe por efeito (Ritmo soma 2: de 3 para 5).
    const tres = sequence(withStatus(fresh(), "player", "comboMaster", 1), cinco.slice(0, 3), 0).state;
    const salto = play(hand(tres, ["ritmo"], 1), 0, 0); // custa 1: 1 - 1 + 1 do Mestre
    expect([salto.state.combo, salto.state.player.energy]).toEqual([5, 1]);
    // No turno seguinte, vale de novo.
    const novo = withStatus(endTurn(C, depois.state).state, "player", "comboMaster", 1);
    const outra = sequence(novo, cinco, 0).state;
    expect(outra.player.energy).toBe(1);
    expect(C.cards["mestre-de-combos"]).toMatchObject({ type: "power", cost: 2 });
  });
});

// ---------------------------------------------------------------- Bússola Arcana

describe("Bússola Arcana", () => {
  it("o primeiro turno começa com 1 de Combo e 1 de Carga Arcana; os seguintes, não", () => {
    const s = fresh({ relics: RELICS });
    expect(s.combo).toBe(1);
    expect(charge(s)).toBe(1);
    const dois = endTurn(C, s).state;
    expect(dois.combo).toBe(0);
    expect(charge(dois)).toBe(1); // a Carga é permanente, mas a relíquia não dá outra
    expect(fresh().combo).toBe(0);
  });

  it("o Combo inicial conta: a primeira carta do primeiro turno já vê Combo 1", () => {
    const s = hand(fresh({ relics: RELICS }), ["reflexo"]);
    const r = play(s, 0); // Combo antes = 1 (<3): sem compra
    expect(r.state.combo).toBe(2);
  });
});

// ---------------------------------------------------------------- Carga Arcana

describe("Carga Arcana", () => {
  it("cada ponto dá +1 de dano nos ataques; dura os turnos todos e soma com a Força, cada um por si", () => {
    let s = withStatus(hand(fresh(), ["golpe-de-espada"]), "player", "arcaneCharge", 3);
    expect(dmg(play(s, 0, 0).events)[0]!.amount).toBe(amt("golpe-de-espada") + 3);
    s = withStatus(s, "player", "strength", 2);
    expect(dmg(play(s, 0, 0).events)[0]!.amount).toBe(amt("golpe-de-espada") + 5); // golpe + 2 de Força + 3 de Carga
    let t = withStatus(fresh(), "player", "arcaneCharge", 2);
    for (let i = 0; i < 4; i++) t = endTurn(C, t).state;
    expect(charge(t)).toBe(2);
  });

  it("ataques em vários alvos e em vários golpes: +1 em cada golpe", () => {
    const s = withStatus(hand(fresh(), ["combo-fluido"]), "player", "arcaneCharge", 2);
    expect(dmg(play(s, 0, 0).events).map((e) => e.amount)).toEqual([8, 8]);
    const t = withStatus(hand(fresh(), ["corte-em-arco"]), "player", "arcaneCharge", 2);
    expect(dmg(play(t, 0).events).map((e) => e.amount)).toEqual([6, 6]);
  });

  it("Lâmina Encantada (+2), Canalizar (dano e +1, sem contar a nova Carga) e Escudo de Energia (+1)", () => {
    expect(charge(play(hand(fresh(), ["lamina-encantada"]), 0).state)).toBe(2);
    expect(charge(play(hand(fresh(), ["lamina-encantada+"]), 0).state)).toBe(3);
    const canalizar = play(hand(fresh(), ["canalizar"]), 0, 0);
    expect(dmg(canalizar.events)[0]!.amount).toBe(6);
    expect(charge(canalizar.state)).toBe(1);
    const escudo = play(hand(fresh(), ["escudo-de-energia"]), 0);
    expect([escudo.state.player.block, charge(escudo.state)]).toEqual([7, 1]);
  });

  it("Descarga Arcana: 8 de dano mais 3 por Carga (mais o +1 de cada ponto) e perde toda a Carga", () => {
    const sem = play(hand(fresh(), ["descarga-arcana"]), 0, 0);
    expect(dmg(sem.events)[0]!.amount).toBe(8);
    const com = play(withStatus(hand(fresh(), ["descarga-arcana"]), "player", "arcaneCharge", 3), 0, 0);
    expect(dmg(com.events)[0]!.amount).toBe(8 + 3 * 3 + 3); // a Carga ainda estava lá quando o golpe saiu
    expect(charge(com.state)).toBe(0);
    expect(com.events).toContainEqual({ type: "status", target: "player", status: "arcaneCharge", amount: -3, total: 0 });
    expect(dmg(play(withStatus(hand(fresh(), ["descarga-arcana+"]), "player", "arcaneCharge", 3), 0, 0).events)[0]!.amount).toBe(10 + 4 * 3 + 3);
  });

  it("Eclipse: 20 de dano mais 2 por Carga, perde toda a Carga e exaure", () => {
    expect(dmg(play(hand(fresh(), ["eclipse"]), 0, 0).events)[0]!.amount).toBe(20);
    const r = play(withStatus(hand(fresh(), ["eclipse"]), "player", "arcaneCharge", 4), 0, 0);
    expect(dmg(r.events)[0]!.amount).toBe(20 + 2 * 4 + 4);
    expect(charge(r.state)).toBe(0);
    expect(r.state.exhaustPile.map((c) => c.id)).toEqual(["eclipse"]);
  });

  it("Ressonância dobra a Carga e exaure", () => {
    const r = play(withStatus(hand(fresh(), ["ressonancia-esp"]), "player", "arcaneCharge", 3), 0);
    expect(charge(r.state)).toBe(6);
    expect(r.state.exhaustPile.map((c) => c.id)).toEqual(["ressonancia-esp"]);
    expect(charge(play(hand(fresh(), ["ressonancia-esp"]), 0).state)).toBe(0); // sem Carga, nada a dobrar
  });

  it("Aura Turquesa: +1 de Carga no fim de cada turno", () => {
    const s = play(hand(fresh(), ["aura-turquesa"]), 0).state;
    expect(charge(s)).toBe(0);
    const t = endTurn(C, endTurn(C, s).state).state;
    expect(charge(t)).toBe(2);
  });

  it("Espada Viva: cada ataque jogado dá 1 de Carga (e já conta no próprio golpe)", () => {
    const s = withStatus(hand(fresh(), ["golpe-de-espada", "guarda"]), "player", "livingBlade", 1);
    const r = play(s, 0, 0);
    expect(charge(r.state)).toBe(1);
    expect(dmg(r.events)[0]!.amount).toBe(amt("golpe-de-espada") + 1);
    expect(charge(play(r.state, 0).state)).toBe(1); // habilidade não dá Carga
  });

  it("Foco de Batalha: com Combo 3+, +2 de Carga", () => {
    expect(charge(play(hand(fresh(), ["foco-de-batalha"]), 0).state)).toBe(0);
    const alto = sequence(fresh(), ["guarda", "guarda", "guarda"]).state;
    alto.player.block = 0;
    const r = play(hand(alto, ["foco-de-batalha"]), 0);
    expect([r.state.player.block, charge(r.state)]).toEqual([14, 2]);
  });
});

// ---------------------------------------------------------------- Custos especiais

describe("custos especiais", () => {
  it("Investida Etérea: causa 11 e a PRÓXIMA carta custa 0 (só uma)", () => {
    let s = hand(fresh(), ["investida-etera", "combo-fluido", "combo-fluido"], 4);
    const r = play(s, 0, 0);
    expect(dmg(r.events)[0]!.amount).toBe(11);
    s = r.state;
    expect(s.player.energy).toBe(2);
    expect(s.player.statuses["freeNext"]).toBe(1);
    expect(cardCostFor(C.cards["combo-fluido"]!, s.player)).toBe(0); // a tela mostra o custo 0
    s = play(s, 0, 0).state; // custo 2, mas grátis
    expect(s.player.energy).toBe(2);
    expect(s.player.statuses["freeNext"]).toBeUndefined();
    expect(cardCostFor(C.cards["combo-fluido"]!, s.player)).toBe(2);
    expect(play(s, 0, 0).state.player.energy).toBe(0); // a seguinte paga
  });

  it("a carta grátis pode ser jogada mesmo sem energia, e a própria Investida não é a grátis", () => {
    let s = hand(fresh(), ["investida-etera", "eclipse"], 2);
    s = play(s, 0, 0).state; // gasta toda a energia
    expect(s.player.energy).toBe(0);
    const legais = legalActions(C, s).filter((a) => a.type === "playCard");
    expect(legais.length).toBeGreaterThan(0); // Eclipse (custo 3) é jogável de graça
    const r = applyAction(C, s, legais[0]!);
    expect(r.state.player.energy).toBe(0);
    expect(r.state.exhaustPile.map((c) => c.id)).toContain("eclipse");
  });

  it("o efeito de 'próxima carta custa 0' acaba no fim do turno? Não: espera a próxima carta", () => {
    const s = play(hand(fresh(), ["investida-etera"], 3), 0, 0).state;
    const novo = endTurn(C, s).state;
    expect(novo.player.statuses["freeNext"]).toBe(1);
  });

  it("Corte Dimensional: custa 1 a menos com 3+ de Carga Arcana", () => {
    const def = C.cards["corte-dimensional"]!;
    const mk = (n: number) => withStatus(fresh(), "player", "arcaneCharge", n);
    expect(cardCostFor(def, mk(2).player)).toBe(2);
    expect(cardCostFor(def, mk(3).player)).toBe(1);
    expect(cardCostFor(def, mk(9).player)).toBe(1);
    const r = play(hand(mk(3), ["corte-dimensional"], 5), 0);
    expect(r.state.player.energy).toBe(4);
    expect(dmg(r.events).map((e) => e.amount)).toEqual([15, 15]); // 12 + 3 de Carga, em cada inimigo
    expect(() => play(hand(mk(2), ["corte-dimensional"], 1), 0)).toThrow(/Energia insuficiente/);
    expect(dmg(play(hand(mk(0), ["corte-dimensional+"], 5), 0).events)[0]!.amount).toBe(16);
  });
});

// ---------------------------------------------------------------- Contra-Ataque

describe("Contra-Ataque", () => {
  it("ganha bloqueio e devolve 4 de dano a quem atacar neste turno, até o início do turno seguinte", () => {
    const s = play(hand(fresh(), ["contra-ataque"]), 0).state;
    expect([s.player.block, s.player.statuses["retaliate"]]).toEqual([8, 4]);
    const r = endTurn(C, s);
    const feridos = r.state.enemies.map((e) => 999 - e.hp);
    expect(feridos.some((d) => d >= 4)).toBe(true); // um goblin que atacou levou 4 de volta
    expect(r.state.player.statuses["retaliate"]).toBeUndefined(); // acabou ao começar o novo turno
    expect(C.cards["contra-ataque+"]!.effects).toContainEqual({ type: "applyStatus", status: "retaliate", amount: 6, to: "self" });
  });
});

// ---------------------------------------------------------------- Genérico, sem regra de personagem

describe("as mecânicas são genéricas", () => {
  it("o Combo, a dano por Combo e a condição de Combo funcionam em cartas de qualquer personagem", () => {
    const raw = { ...rawContent, cards: [...rawContent.cards, {
      id: "teste-combo", name: "Teste", type: "attack" as const, rarity: "common" as const, cost: 0, target: "enemy" as const,
      effects: [{ type: "damage" as const, amount: 1, perCombo: 2 }, { type: "block" as const, amount: 7, if: { type: "combo" as const, min: 2 } }],
    }] };
    const content = buildContent(raw);
    const s = createCombat(content, { seed: 1, character: "guerreiro", encounter: "dupla-de-goblins" }).state;
    s.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
    const a = withHand(s, ["teste-combo", "teste-combo", "teste-combo"], 3);
    const um = playCard(content, a, 0, 0);
    expect(dmg(um.events)[0]!.amount).toBe(1); // Combo 0
    expect(um.state.player.block).toBe(0);
    const dois = playCard(content, um.state, 0, 0);
    expect(dmg(dois.events)[0]!.amount).toBe(3); // Combo 1
    expect(dois.state.player.block).toBe(0);
    const tres = playCard(content, dois.state, 0, 0);
    expect(dmg(tres.events)[0]!.amount).toBe(5); // Combo 2
    expect(tres.state.player.block).toBe(7);
  });

  it("nenhum arquivo do motor cita a classe, as cartas ou a relíquia pelo id", () => {
    const dir = new URL("../src/engine/", import.meta.url);
    const words = ["espadachim", "bussola-arcana", "golpe-de-espada", "finalizador", "eclipse", "tempestade-de-aco", "contra-ataque", "investida-etera"];
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".ts"))) {
      const src = readFileSync(new URL(f, dir), "utf8");
      for (const w of words) expect(src, `${f} cita "${w}"`).not.toContain(`"${w}"`);
    }
  });

  it("dados inválidos dos efeitos novos são recusados", () => {
    const base = rawContent.cards.find((c) => c.id === "golpe")!;
    const com = (effects: unknown) => () => buildContent({ ...rawContent, cards: [...rawContent.cards, { ...base, id: "x-teste", effects: effects as never }] });
    expect(com([{ type: "gainCombo", amount: 0 }])).toThrow(/gainCombo/);
    expect(com([{ type: "damage", amount: 1, perCombo: -1 }])).toThrow(/perCombo/);
    expect(com([{ type: "damage", amount: 1, scaleSelfStatus: { status: "fantasma", mult: 1 } }])).toThrow(/scaleSelfStatus/);
    expect(com([{ type: "block", amount: 1, if: { type: "combo", min: 0 } }])).toThrow(/combo.min/);
    const inimigo = { ...rawContent.enemies[0]!, actions: [{ id: "a", intent: "buff" as const, effects: [{ type: "gainCombo" as const, amount: 1 }] }], behavior: { type: "cycle" as const, order: ["a"] } };
    expect(() => buildContent({ ...rawContent, enemies: [inimigo, ...rawContent.enemies.slice(1)] })).toThrow(/Combo|inimigos/);
  });
});

// ---------------------------------------------------------------- Seleção, interface e visual

describe("seleção de herói e interface", () => {
  const mk = (profile = fullProfile(C)) =>
    new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: undefined, profile }, () => 9);

  it("a tela de escolha tem a grade de retratos, e o Espadachim começa liberado", () => {
    const app = mk();
    app.pressTitle(app.titleButtons.findIndex((b) => b.id === "new"));
    expect(app.characters.map((c) => c.id)).toEqual(["guerreiro", "mago", "guardiao", "alquimista", ESP, "necromante", "elfa", "assassino", "bruxa_astral"]);
    const rects = [0, 1, 2, 3, 4, 5].map((i) => characterTileRect(i));
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(480);
    }
    expect(rects[1]!.x).toBeGreaterThanOrEqual(rects[0]!.x + rects[0]!.w);
    app.keyDown("5");
    app.keyDown("Enter");
    expect(app.screen).toBe("map");
    expect(app.run).toMatchObject({ character: ESP, hp: C.characters[ESP]!.maxHp, maxHp: C.characters[ESP]!.maxHp, relics: ["bussola-arcana"] });
    expect(app.run.deck.map((c) => c.id)).toEqual(C.characters[ESP]!.starterDeck);
  });

  it("o Combo e a Carga Arcana têm ícone de status próprio (cor e símbolo)", () => {
    const combo = statusStyle("combo");
    const carga = statusStyle("arcaneCharge");
    expect(combo.color).not.toBe(carga.color);
    for (const id of ["combo", "arcaneCharge", "rhythm", "comboMaster", "turquoiseAura", "livingBlade", "freeNext", "retaliate"]) {
      expect(statusStyle(id).color, id).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("o HUD mostra o Combo só para quem joga com Combo (e a visão acompanha o contador do motor)", () => {
    const app = new App(C, { seed: 4, character: ESP, profile: fullProfile(C) }, () => 1);
    app.run = { ...app.run, position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
    (app as unknown as { afterChange(p: string): void }).afterChange("map");
    app.update(100_000);
    expect(app.game.usaCombo).toBe(true);
    const guerreiro = new App(C, { seed: 4, character: "guerreiro", profile: fullProfile(C) }, () => 1);
    guerreiro.run = { ...guerreiro.run, position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
    (guerreiro as unknown as { afterChange(p: string): void }).afterChange("map");
    expect(guerreiro.game.usaCombo).toBe(false);
    const g = app.game as unknown as { state: CombatState; view: { hand: unknown[]; combo: number }; dispatch(a: unknown): void };
    g.state.hand = [{ uid: 9000, id: "guarda" }, { uid: 9001, id: "guarda" }];
    g.view.hand = g.state.hand.map((c) => ({ ...c }));
    g.state.player.energy = 5;
    g.dispatch({ type: "playCard", handIndex: 0 });
    g.dispatch({ type: "playCard", handIndex: 0 });
    app.update(100_000);
    expect(g.view.combo).toBe(g.state.combo);
    expect(g.state.combo).toBeGreaterThanOrEqual(2);
  });

  it("o Combo aparece como ícone junto dos status do herói, com nome e texto na dica", () => {
    const app = new App(C, { seed: 4, character: ESP, profile: fullProfile(C) }, () => 1);
    app.run = { ...app.run, position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
    (app as unknown as { afterChange(p: string): void }).afterChange("map");
    app.update(100_000);
    const g = app.game as unknown as { view: { combo: number; player: { statuses: Record<string, number> } } };
    g.view.combo = 3;
    g.view.player.statuses = { arcaneCharge: 2 };
    const texts: string[] = [];
    const store: Record<string | symbol, unknown> = {};
    const ctx = new Proxy(store, {
      get(t, p) {
        if (p in t) return t[p];
        if (p === "measureText") return (s: string) => ({ width: s.length * 6 });
        if (p === "fillText") return fillTextJuntando(texts);
        return () => undefined;
      },
      set(t, p, v) { t[p] = v; return true; },
    }) as unknown as CanvasRenderingContext2D;
    const renderer = new Renderer(ctx, app, 1);
    for (let i = 0; i < 3; i++) { app.update(16); renderer.frame(); }
    expect(texts).toContain("3"); // o Combo
    expect(texts).toContain("2"); // a Carga Arcana
    const hot = (renderer as unknown as { hotspots: { key: string; title: string; body: string }[] }).hotspots;
    const combo = hot.find((h) => h.key === "s:p:combo")!;
    expect(combo.title).toBe("Combo 3");
    expect(combo.body).toMatch(/zera no fim do turno/);
    expect(hot.find((h) => h.key === "s:p:arcaneCharge")!.body).toMatch(/\+1 de dano/);
  });
});

describe("visual: animações e efeitos por carta", () => {
  it("cada carta usa a animação da tabela", () => {
    const t = (id: string) => tipoDeJogada(C.cards[id]!);
    for (const id of ["golpe-de-espada", "canalizar", "ritmo", "estocada-rapida", "combo-fluido", "finalizador", "corte-em-arco", "danca-das-laminas", "descarga-arcana"]) {
      expect(t(id), id).toBe("ataque");
    }
    expect(t("investida-etera")).toBe("investida");
    expect(t("eclipse")).toBe("investida");
    expect(t("corte-dimensional")).toBe("dimensional");
    for (const id of ["guarda", "postura-arcana", "escudo-de-energia", "passo-lateral-esp", "reflexo", "foco-de-batalha", "contra-ataque"]) {
      expect(t(id), id).toBe("defesa");
    }
    for (const id of ["ritmo-perfeito", "mestre-de-combos", "aura-turquesa", "espada-viva", "lamina-encantada", "ressonancia-esp"]) {
      expect(t(id), id).toBe("buff");
    }
    expect(t("folego")).toBeNull(); // só energia e Combo
  });

  const DIR = new URL("../public/assets/sprites/herois/espadachim_arcano/", import.meta.url);
  const lerJson = (rel: string) => JSON.parse(readFileSync(new URL(rel, DIR), "utf8"));
  const spriteDeps = (): DepsDeCarregamento => ({
    json: async () => lerJson(SPRITES["espadachim_arcano"]!.folha.split("/").pop()!),
    imagem: async (url) => ({ width: url.includes("escudo") ? 960 : 54 * 160, height: 160, nome: "x" } as unknown as Fonte),
    criarCanvas: () => ({ width: 1, height: 1, getContext: () => null }) as never,
  });
  const fxDeps = (): DepsDeCarregamento => ({
    json: async () => lerJson("efeitos/espadachim_efeitos.json"),
    imagem: async () => ({ width: 8 * 192, height: 192 } as unknown as Fonte),
  });

  async function combate() {
    limparCacheDeSprites();
    limparCacheDeEfeitos();
    const app = new App(C, { seed: 4, character: ESP, profile: fullProfile(C) }, () => 1);
    app.run = { ...app.run, relics: [], position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
    (app as unknown as { afterChange(p: string): void }).afterChange("map");
    app.update(100_000);
    const g = app.game as unknown as { state: CombatState; view: { hand: unknown[]; enemies: { hp: number }[] }; dispatch(a: unknown): void };
    // Dois inimigos, para ver um efeito por alvo.
    if (g.state.enemies.length < 2) {
      g.state.enemies.push(JSON.parse(JSON.stringify(g.state.enemies[0]!)));
      g.view.enemies.push(JSON.parse(JSON.stringify(g.view.enemies[0]!)));
    }
    g.state.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
    g.view.enemies.forEach((e) => { e.hp = 999; });
    const store: Record<string | symbol, unknown> = {};
    const ctx = new Proxy(store, {
      get(t, p) { return p in t ? t[p] : p === "measureText" ? (s: string) => ({ width: s.length * 6 }) : () => undefined; },
      set(t, p, v) { t[p] = v; return true; },
    }) as unknown as CanvasRenderingContext2D;
    const renderer = new Renderer(ctx, app, 1, (u) => carregarSprite(u, spriteDeps()), (u) => carregarEfeitos(u, fxDeps()));
    const frames = (n: number, ms = 16) => { for (let i = 0; i < n; i++) { app.update(ms); renderer.frame(); } };
    frames(1);
    await new Promise((r) => setTimeout(r, 20));
    frames(1);
    const r = renderer as unknown as { heroAnim: { nome: string; quadro: number }; bib: { ativos: { nome: string }[] } };
    const efeitos = () => r.bib.ativos.map((e) => e.nome);
    const joga = (id: string, alvo?: number) => {
      g.state.hand = [{ uid: 9000, id }];
      g.view.hand = [{ uid: 9000, id }];
      g.state.player.energy = 9;
      g.dispatch({ type: "playCard", handIndex: 0, ...(alvo !== undefined ? { targetIndex: alvo } : {}) });
    };
    const ate = (fn: () => boolean, max = 400) => { for (let i = 0; i < max && !fn(); i++) frames(1); return fn(); };
    return { r, efeitos, joga, ate, frames };
  }

  it("Investida Etérea e Eclipse: animação 'habilidade', a estocada sai do herói e depois vem o impacto", async () => {
    for (const id of ["investida-etera", "eclipse"]) {
      const c = await combate();
      c.joga(id, 0);
      expect(c.ate(() => c.efeitos().includes("estocada")), id).toBe(true);
      expect(c.r.heroAnim.nome).toBe("habilidade");
      expect(c.efeitos()).not.toContain("corte_arcano");
      expect(c.ate(() => c.efeitos().includes("impacto"))).toBe(true);
    }
    expect(QUADRO_GOLPE_HABILIDADE).toBe(4); // posição em "habilidade" (quadro 50 da v8)
  });

  it("Corte Dimensional: animação 'habilidade' e o corte dimensional sobre todos os alvos", async () => {
    const c = await combate();
    c.joga("corte-dimensional");
    expect(c.ate(() => c.efeitos().includes("corte_dimensional"))).toBe(true);
    expect(c.r.heroAnim.nome).toBe("habilidade");
    expect(c.efeitos().filter((n) => n === "corte_dimensional")).toHaveLength(2); // um por inimigo
    expect(c.efeitos()).not.toContain("corte_arcano");
  });

  it("ataque em todos (Corte em Arco): o corte em arco em cada alvo, no lugar do corte arcano", async () => {
    const c = await combate();
    c.joga("corte-em-arco");
    expect(c.ate(() => c.efeitos().includes("corte_em_arco"))).toBe(true);
    expect(c.efeitos().filter((n) => n === "corte_em_arco")).toHaveLength(2);
    expect(c.efeitos()).not.toContain("corte_arcano");
    expect(c.r.heroAnim.nome).toBe("atacar");
  });

  it("Finalizador e Combo Fluido: o golpe final e o combo sobre o alvo; um ataque sem efeito próprio segue com o corte arcano", async () => {
    for (const [carta, efeito] of [["finalizador", "golpe_final"], ["combo-fluido", "combo"], ["golpe-de-espada", "corte_arcano"]] as const) {
      const c = await combate();
      c.joga(carta, 0);
      expect(c.ate(() => c.efeitos().includes(efeito)), carta).toBe(true);
    }
  });

  it("Bloqueio: defesa; poder e Carga Arcana: habilidade com a aura", async () => {
    const guarda = await combate();
    guarda.joga("guarda");
    guarda.frames(3);
    expect(guarda.r.heroAnim.nome).toBe("defesa");
    const poder = await combate();
    poder.joga("espada-viva");
    poder.frames(3);
    expect(poder.r.heroAnim.nome).toBe("habilidade");
    expect(poder.efeitos()).toEqual(expect.arrayContaining(["aura_atras", "aura_frente"]));
    const carga = await combate();
    carga.joga("lamina-encantada");
    carga.frames(3);
    expect(carga.efeitos()).toEqual(expect.arrayContaining(["aura_atras", "aura_frente"]));
  });
});

// ---------------------------------------------------------------- Robô

describe("o robô joga o Espadachim", () => {
  it("runs inteiras sem erro, e as combinações de Combo não travam o combate", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const r = runBotRun(C, seed, ESP);
      expect(["won", "dead", "map"]).toContain(r.run.phase);
      expect(r.run.character).toBe(ESP);
    }
  });
});
