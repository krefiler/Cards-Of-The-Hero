import { describe, expect, it } from "vitest";
import {
  cardCost, createCombat, endTurn, legalActions, playCard, type CombatEvent, type CombatState,
} from "../src/engine";
import { legacy as C } from "./fixtures/legacy";

/** Luta contra um Goblin de 100 PV com a mão escolhida (cartas do Guerreiro de verdade). */
function setup(
  hand: string[],
  o: {
    energy?: number; block?: number; hp?: number; enemyAction?: string; encounter?: string;
    statuses?: Record<string, number>; enemyStatuses?: Record<string, number>; draw?: string[];
  } = {},
): CombatState {
  const s = createCombat(C, { seed: 1, character: "guerreiro", encounter: o.encounter ?? "goblin-solo" }).state;
  s.hand = hand.map((id, i) => ({ uid: 9000 + i, id }));
  s.drawPile = (o.draw ?? Array(10).fill("golpe")).map((id, i) => ({ uid: 9500 + i, id }));
  s.discardPile = [];
  s.player.energy = o.energy ?? 5;
  s.player.block = o.block ?? 0;
  if (o.hp !== undefined) s.player.hp = o.hp;
  Object.assign(s.player.statuses, o.statuses);
  for (const e of s.enemies) {
    e.hp = e.maxHp = 100;
    e.nextAction = o.enemyAction ?? "facada";
    Object.assign(e.statuses, o.enemyStatuses);
  }
  return s;
}

const play = (s: CombatState, i = 0, target = 0) => playCard(C, s, i, target);
const hits = (evs: CombatEvent[]) => evs.filter((e) => e.type === "damage");
const both = (id: string) => [id, `${id}+`];
const hpOf = (s: CombatState, i = 0) => s.enemies[i]!.hp;

describe("as 30 cartas do Guerreiro existem, com melhoria e custo conforme o documento", () => {
  const bases = Object.values(C.cards).filter((c) => !c.upgradeOf && c.type !== "status" && c.type !== "curse");
  it("são 30 cartas: 3 iniciais, 27 de recompensa, 5 poderes", () => {
    expect(bases).toHaveLength(30);
    const count = (r: string) => bases.filter((c) => c.rarity === r).length;
    expect(count("basic")).toBe(3);
    expect(count("common") + count("uncommon") + count("rare")).toBe(27);
    expect(bases.filter((c) => c.type === "power").map((c) => c.id).sort()).toEqual(
      ["baluarte", "couraca-de-espinhos", "dor-fortalece", "foco-tatico", "lamina-sedenta"],
    );
  });

  it("custos base e melhorados da tabela", () => {
    const cost = (id: string) => [C.cards[id]!.cost, C.cards[`${id}+`]!.cost];
    expect(cost("golpe")).toEqual([1, 1]);
    expect(cost("estocada")).toEqual([0, 0]);
    expect(cost("pancada")).toEqual([2, 2]);
    expect(cost("foco-tatico")).toEqual([1, 0]);
    expect(cost("dobrar-defesa")).toEqual([2, 1]);
    expect(cost("baluarte")).toEqual([2, 1]);
    expect(cost("esmagar-bastiao")).toEqual([3, 2]);
    expect(cost("dor-fortalece")).toEqual([1, 0]);
    expect(cost("lamina-sedenta")).toEqual([2, 1]);
    expect(cost("furia-final")).toEqual([2, 2]);
  });
});

describe("cartas iniciais", () => {
  it.each([["golpe", 6], ["golpe+", 9]])("%s causa %i de dano", (id, dmg) => {
    expect(hpOf(play(setup([id!])).state)).toBe(100 - (dmg as number));
  });
  it.each([["defesa", 5], ["defesa+", 8]])("%s dá %i de bloqueio", (id, b) => {
    expect(play(setup([id!]), 0).state.player.block).toBe(b);
  });
  it.each([["provocacao", 2], ["provocacao+", 3]])("%s aplica %i de Vulnerável", (id, n) => {
    expect(play(setup([id!])).state.enemies[0]!.statuses).toEqual({ vulnerable: n });
  });
});

describe("cartas comuns neutras", () => {
  it.each([["estocada", 4], ["estocada+", 6]])("%s: %i de dano e não gasta energia", (id, dmg) => {
    const s = play(setup([id!])).state;
    expect(hpOf(s)).toBe(100 - (dmg as number));
    expect(s.player.energy).toBe(5);
  });

  it.each([["golpe-duplo", 4], ["golpe-duplo+", 5]])("%s: dois golpes de %i", (id, d) => {
    const { state, events } = play(setup([id!]));
    expect(hits(events)).toHaveLength(2);
    expect(hpOf(state)).toBe(100 - 2 * (d as number));
  });

  it.each([["postura-firme", 7], ["postura-firme+", 10]])("%s: %i de bloqueio e Reter", (id, b) => {
    expect(play(setup([id!])).state.player.block).toBe(b);
    const s = endTurn(C, setup([id!, "golpe"], { enemyAction: "escudo-improvisado" })).state;
    expect(s.hand.map((c) => c.id)).toContain(id);
  });

  it("respirar compra 2 e é exaurida; a melhorada compra 2 e vai ao descarte", () => {
    const a = play(setup(["respirar"], { draw: ["golpe", "defesa", "golpe"] })).state;
    expect(a.hand).toHaveLength(2);
    expect(a.exhaustPile.map((c) => c.id)).toEqual(["respirar"]);
    const b = play(setup(["respirar+"], { draw: ["golpe", "defesa", "golpe"] })).state;
    expect(b.hand).toHaveLength(2);
    expect(b.exhaustPile).toHaveLength(0);
    expect(b.discardPile.map((c) => c.id)).toEqual(["respirar+"]);
  });

  it.each([["pancada", 14], ["pancada+", 18]])("%s: %i de dano por 2 de energia", (id, d) => {
    const s = play(setup([id!])).state;
    expect(hpOf(s)).toBe(100 - (d as number));
    expect(s.player.energy).toBe(3);
  });

  it.each([["muralha-de-ferro", 12], ["muralha-de-ferro+", 16]])("%s: %i de bloqueio", (id, b) => {
    expect(play(setup([id!])).state.player.block).toBe(b);
  });

  it.each([["aparar", 6], ["aparar+", 9]])("%s: %i de bloqueio e compra 1", (id, b) => {
    const s = play(setup([id!, "golpe"])).state;
    expect(s.player.block).toBe(b);
    expect(s.hand).toHaveLength(2);
  });

  it.each([["escudo-vivo", 2], ["escudo-vivo+", 3]])("%s: %i de bloqueio por carta na mão (sem contar ela mesma)", (id, per) => {
    const s = play(setup([id!, "golpe", "golpe", "golpe", "defesa"])).state;
    expect(s.player.block).toBe((per as number) * 4);
  });

  it("escudo vivo com a mão vazia não dá nada", () => {
    expect(play(setup(["escudo-vivo"])).state.player.block).toBe(0);
  });
});

describe("Bastião: bloqueio vira dano", () => {
  it("Escudada: dano igual ao bloqueio atual", () => {
    expect(hpOf(play(setup(["escudada"], { block: 9 })).state)).toBe(91);
    expect(hpOf(play(setup(["escudada"], { block: 0 })).state)).toBe(100);
  });

  it("Escudada melhorada ganha 4 de bloqueio ANTES de causar o dano", () => {
    const s = play(setup(["escudada+"], { block: 9 })).state;
    expect(s.player.block).toBe(13);
    expect(hpOf(s)).toBe(87);
  });

  it("Escudada soma Força e sofre Vulnerável como qualquer ataque", () => {
    expect(hpOf(play(setup(["escudada"], { block: 6, statuses: { strength: 2 } })).state)).toBe(92);
    expect(hpOf(play(setup(["escudada"], { block: 6, enemyStatuses: { vulnerable: 1 } })).state)).toBe(91);
  });

  it.each([["dobrar-defesa", 2], ["dobrar-defesa+", 1]])("%s: dobra o bloqueio, custa %i e é exaurida", (id, cost) => {
    const s = play(setup([id!], { block: 7 })).state;
    expect(s.player.block).toBe(14);
    expect(s.player.energy).toBe(5 - (cost as number));
    expect(s.exhaustPile).toHaveLength(1);
  });

  it.each([["esmagar-bastiao", 3], ["esmagar-bastiao+", 2]])("%s: dano = 2 × bloqueio, custa %i, exaure", (id, cost) => {
    const s = play(setup([id!], { block: 10 })).state;
    expect(hpOf(s)).toBe(80);
    expect(s.player.energy).toBe(5 - (cost as number));
    expect(s.exhaustPile).toHaveLength(1);
  });

  it("Dobrar Defesa seguida de Esmagar Bastião: 5 → 10 → 20", () => {
    let s = setup(["defesa", "dobrar-defesa", "esmagar-bastiao"], { energy: 9 });
    s = play(s, 0).state;
    s = play(s, 0).state;
    s = play(s, 0).state;
    expect(hpOf(s)).toBe(100 - 20);
  });

  it("Retaliar: 8 de dano; ganha 4 de bloqueio só se o alvo pretende atacar", () => {
    const a = play(setup(["retaliar"], { enemyAction: "facada" })).state;
    expect([hpOf(a), a.player.block]).toEqual([92, 4]);
    const b = play(setup(["retaliar"], { enemyAction: "escudo-improvisado" })).state;
    expect([hpOf(b), b.player.block]).toEqual([92, 0]);
    const c = play(setup(["retaliar"], { enemyAction: "provocar" })).state; // buff, não ataque
    expect(c.player.block).toBe(0);
  });

  it("Retaliar melhorada: 11 de dano e 6 de bloqueio", () => {
    const s = play(setup(["retaliar+"], { enemyAction: "golpes-rapidos" })).state;
    expect([hpOf(s), s.player.block]).toEqual([89, 6]);
  });
});

describe("Espinhos", () => {
  it.each([["couraca-de-espinhos", 3], ["couraca-de-espinhos+", 4]])("%s: ganha %i de Espinhos e a carta sai do jogo", (id, n) => {
    const s = play(setup([id!])).state;
    expect(s.player.statuses).toEqual({ thorns: n });
    expect(s.powerPile.map((c) => c.id)).toEqual([id]);
    expect(s.discardPile).toHaveLength(0);
    expect(s.exhaustPile).toHaveLength(0);
  });

  it("quem ataca o jogador recebe o dano dos Espinhos", () => {
    const s = endTurn(C, setup([], { statuses: { thorns: 3 } })).state;
    expect(hpOf(s)).toBe(97); // facada
    expect(s.player.hp).toBe(75);
  });

  it("vale para cada golpe de um ataque múltiplo e mesmo se o bloqueio absorver tudo", () => {
    const s = endTurn(C, setup([], { statuses: { thorns: 2 }, block: 99, enemyAction: "golpes-rapidos" })).state;
    expect(hpOf(s)).toBe(96); // 2 golpes × 2
    expect(s.player.hp).toBe(80);
  });

  it("ignora Força, Fraco e Vulnerável do dono (é dano direto)", () => {
    const s = endTurn(C, setup([], { statuses: { thorns: 3, strength: 5, weak: 3 }, enemyStatuses: { vulnerable: 2 } })).state;
    expect(hpOf(s)).toBe(97);
  });

  it("não reage ao dano de outros Espinhos: sem loop quando os dois lados têm", () => {
    const s = endTurn(C, setup([], { statuses: { thorns: 3 }, enemyStatuses: { thorns: 4 } })).state;
    // O jogador leva só a facada; os Espinhos dele ferem o atacante, e o dano de Espinhos
    // nunca dispara outros Espinhos (nem entra em loop).
    expect(s.player.hp).toBe(80 - 5);
    expect(hpOf(s)).toBe(100 - 3);
  });

  it("mata o atacante se o dano for suficiente", () => {
    const s = setup([], { statuses: { thorns: 50 } });
    s.enemies[0]!.hp = 10;
    const r = endTurn(C, s);
    expect(r.state.phase).toBe("won");
  });

  it("não dispara com o dano que o próprio jogador causa", () => {
    const s = play(setup(["golpe"], { statuses: { thorns: 5 } })).state;
    expect(hpOf(s)).toBe(94);
    expect(s.player.hp).toBe(80);
  });
});

describe("Baluarte", () => {
  it.each([["baluarte", 2], ["baluarte+", 1]])("%s: poder de custo %i", (id, cost) => {
    const s = play(setup([id!])).state;
    expect(s.player.energy).toBe(5 - (cost as number));
    expect(s.player.statuses).toEqual({ barricade: 1 });
    expect(s.powerPile).toHaveLength(1);
  });

  it("o bloqueio sobrevive ao início do turno; sem Baluarte ele some", () => {
    const keep = endTurn(C, setup([], { block: 9, statuses: { barricade: 1 }, enemyAction: "escudo-improvisado" })).state;
    expect(keep.player.block).toBe(9);
    const lose = endTurn(C, setup([], { block: 9, enemyAction: "escudo-improvisado" })).state;
    expect(lose.player.block).toBe(0);
  });

  it("os ataques ainda gastam o bloqueio guardado", () => {
    const s = endTurn(C, setup([], { block: 9, statuses: { barricade: 1 }, enemyAction: "facada" })).state;
    expect(s.player.block).toBe(4);
    expect(s.player.hp).toBe(80);
  });

  it("vale também para um inimigo que tenha o status", () => {
    const s = setup([], { enemyStatuses: { barricade: 1 }, enemyAction: "escudo-improvisado" });
    const a = endTurn(C, s).state; // ganha 4
    s.enemies[0]!.nextAction = "escudo-improvisado";
    expect(a.enemies[0]!.block).toBe(4);
    a.enemies[0]!.nextAction = "escudo-improvisado";
    expect(endTurn(C, a).state.enemies[0]!.block).toBe(8); // somou: não zerou
  });
});

describe("Fúria: vida, Força e golpes fortes", () => {
  it.each([["rugido", 1], ["rugido+", 2]])("%s: ganha %i de Força e exaure", (id, n) => {
    const s = play(setup([id!])).state;
    expect(s.player.statuses).toEqual({ strength: n });
    expect(s.exhaustPile).toHaveLength(1);
  });

  it.each([["frenesi", 3], ["frenesi+", 5]])("%s: %i de dano; só compra se você tem Força", (id, d) => {
    const without = play(setup([id!, "golpe"])).state;
    expect(hpOf(without)).toBe(100 - (d as number));
    expect(without.hand).toHaveLength(1);
    const withStr = play(setup([id!], { statuses: { strength: 2 } })).state;
    expect(hpOf(withStr)).toBe(100 - (d as number) - 2);
    expect(withStr.hand).toHaveLength(1); // comprou 1
  });

  it("Frenesi não conta Força negativa nem zerada", () => {
    expect(play(setup(["frenesi"], { statuses: { strength: -2 } })).state.hand).toHaveLength(0);
  });

  it.each([["machadada", 9], ["machadada+", 12]])("%s: %i de dano e perde 2 de vida, ignorando bloqueio", (id, d) => {
    const s = play(setup([id!], { block: 10 })).state;
    expect(hpOf(s)).toBe(100 - (d as number));
    expect(s.player.hp).toBe(78);
    expect(s.player.block).toBe(10);
  });

  it.each([["sede-de-sangue", 7, 18], ["sede-de-sangue+", 9, 21]])("%s: %i, e com Vulnerável no alvo vira (base+5)×1,5 = %i", (id, d, withVuln) => {
    expect(hpOf(play(setup([id!])).state)).toBe(100 - (d as number));
    expect(hpOf(play(setup([id!], { enemyStatuses: { vulnerable: 2 } })).state)).toBe(100 - (withVuln as number));
  });

  it("Sede de Sangue: o bônus é por alvo (só vale no alvo escolhido)", () => {
    const s = setup(["sede-de-sangue"], { encounter: "duo-inicial" });
    s.enemies[1]!.statuses["vulnerable"] = 2;
    const a = play(s, 0, 0).state; // alvo 0 não tem Vulnerável
    expect(a.enemies[0]!.hp).toBe(100 - 7);
    s.enemies[0]!.statuses["vulnerable"] = 2;
    expect(play(s, 0, 0).state.enemies[0]!.hp).toBe(100 - 18);
  });

  it.each([["ira", 5], ["ira+", 7]])("%s: 3 golpes de %i", (id, d) => {
    const { state, events } = play(setup([id!]));
    expect(hits(events)).toHaveLength(3);
    expect(hpOf(state)).toBe(100 - 3 * (d as number));
  });

  it("Ira com Força: a Força vale em cada golpe", () => {
    expect(hpOf(play(setup(["ira"], { statuses: { strength: 2 } })).state)).toBe(100 - 21);
  });

  it.each([["berserker", 3], ["berserker+", 2]])("%s: perde %i de vida, ganha 2 de energia (líquido +1) e exaure", (id, lose) => {
    const s = play(setup([id!], { energy: 3 })).state;
    expect(s.player.hp).toBe(80 - (lose as number));
    expect(s.player.energy).toBe(3 - 1 + 2);
    expect(s.exhaustPile).toHaveLength(1);
  });

  it("Berserker ignora bloqueio ao perder vida", () => {
    const s = play(setup(["berserker"], { block: 20 })).state;
    expect(s.player.hp).toBe(77);
    expect(s.player.block).toBe(20);
  });

  it.each([["massacre", 6], ["massacre+", 9]])("%s: %i de dano e 1 de Vulnerável em todos", (id, d) => {
    const s = play(setup([id!], { encounter: "duo-inicial" })).state;
    for (const e of s.enemies) {
      expect(e.hp).toBe(100 - (d as number));
      expect(e.statuses).toEqual({ vulnerable: 1 });
    }
  });

  it("Massacre pula inimigos mortos", () => {
    const s = setup(["massacre"], { encounter: "duo-inicial" });
    s.enemies[0]!.hp = 0;
    const r = play(s).state;
    expect(r.enemies[0]!.statuses).toEqual({});
    expect(r.enemies[1]!.hp).toBe(94);
  });

  it.each([["desarmar", 7, 2], ["desarmar+", 9, 3]])("%s: %i de dano e %i de Fraco", (id, d, w) => {
    const s = play(setup([id!])).state;
    expect(hpOf(s)).toBe(100 - (d as number));
    expect(s.enemies[0]!.statuses).toEqual({ weak: w });
  });
});

describe("Fúria Final (custo condicional)", () => {
  it.each([["furia-final", 18], ["furia-final+", 24]])("%s: %i de dano", (id, d) => {
    expect(hpOf(play(setup([id!], { hp: 20 })).state)).toBe(100 - (d as number));
  });

  it("custa 2 com vida a partir de 50% e 0 abaixo disso", () => {
    const at = (hp: number) => {
      const s = setup(["furia-final"], { hp });
      return cardCost(C, s, s.hand[0]!);
    };
    expect(at(80)).toBe(2);
    expect(at(40)).toBe(2); // exatamente metade ainda não é "abaixo"
    expect(at(39)).toBe(0);
    expect(at(1)).toBe(0);
  });

  it("de graça, não gasta energia e pode ser jogada com 0 de energia", () => {
    const s = setup(["furia-final"], { hp: 30, energy: 0 });
    expect(legalActions(C, s).some((a) => a.type === "playCard")).toBe(true);
    const r = play(s).state;
    expect(r.player.energy).toBe(0);
    expect(hpOf(r)).toBe(82);
  });

  it("sem a condição, com pouca energia, a carta é recusada", () => {
    expect(() => play(setup(["furia-final"], { hp: 80, energy: 1 }))).toThrow(/Energia/);
  });

  it("acompanha a vida em tempo real: Machadada derruba a vida e barateia a carta seguinte", () => {
    let s = setup(["machadada", "furia-final"], { hp: 41, energy: 3 });
    expect(cardCost(C, s, s.hand[1]!)).toBe(2);
    s = play(s, 0).state; // 41 → 39
    expect(cardCost(C, s, s.hand[0]!)).toBe(0);
  });
});

describe("Foco Tático, Dor Fortalece e Lâmina Sedenta", () => {
  it("Foco Tático: compra 1 carta a mais no início de cada turno (acumula)", () => {
    let s = setup(["foco-tatico"], { enemyAction: "escudo-improvisado" });
    s = play(s).state;
    expect(s.player.statuses).toEqual({ tactical: 1 });
    expect(s.powerPile).toHaveLength(1);
    s = endTurn(C, s).state;
    expect(s.hand).toHaveLength(6);
    s.hand = [];
    s.drawPile = Array.from({ length: 10 }, (_, i) => ({ uid: 7000 + i, id: "golpe" }));
    s.player.statuses["tactical"] = 2;
    expect(endTurn(C, s).state.hand).toHaveLength(7);
  });

  it("Foco Tático melhorado custa 0", () => {
    expect(play(setup(["foco-tatico+"])).state.player.energy).toBe(5);
  });

  it("Dor Fortalece: perder vida (dano que passa ou perda direta) dá Força", () => {
    let s = play(setup(["dor-fortalece", "machadada"]), 0).state;
    s = play(s, 0).state; // Machadada: perde 2 de vida → +1 Força
    expect(s.player.statuses["strength"]).toBe(1);
    s = endTurn(C, s).state; // facada de 5 passa do bloqueio → +1 Força
    expect(s.player.statuses["strength"]).toBe(2);
  });

  it("Dor Fortalece: ataque totalmente bloqueado não dá Força", () => {
    const s = endTurn(C, setup([], { statuses: { pain: 1 }, block: 99 })).state;
    expect(s.player.statuses["strength"]).toBeUndefined();
  });

  it("Dor Fortalece: cada ponto de gatilho conta uma vez por evento (2 golpes = 2 Forças)", () => {
    const s = endTurn(C, setup([], { statuses: { pain: 1 }, enemyAction: "golpes-rapidos" })).state;
    expect(s.player.statuses["strength"]).toBe(2);
  });

  it("Dor Fortalece também reage ao veneno", () => {
    const s = endTurn(C, setup([], { statuses: { pain: 1, poison: 3 }, enemyAction: "escudo-improvisado" })).state;
    expect(s.player.statuses["strength"]).toBe(1);
  });

  it("Lâmina Sedenta: a cada início de turno, +1 Força e -1 de vida", () => {
    let s = play(setup(["lamina-sedenta"], { enemyAction: "escudo-improvisado" })).state;
    expect(s.powerPile).toHaveLength(1);
    s = endTurn(C, s).state;
    expect([s.player.statuses["strength"], s.player.hp]).toEqual([1, 79]);
    s.enemies[0]!.nextAction = "escudo-improvisado";
    s = endTurn(C, s).state;
    expect([s.player.statuses["strength"], s.player.hp]).toEqual([2, 78]);
  });

  it("Lâmina Sedenta + Dor Fortalece: cada perda de vida rende mais Força", () => {
    const s = endTurn(C, setup([], { statuses: { bloodthirst: 1, pain: 1 }, enemyAction: "escudo-improvisado" })).state;
    expect(s.player.statuses["strength"]).toBe(2);
  });

  it("Lâmina Sedenta pode matar o jogador no início do turno", () => {
    const r = endTurn(C, setup([], { statuses: { bloodthirst: 1 }, hp: 1, enemyAction: "escudo-improvisado" }));
    expect(r.state.phase).toBe("lost");
  });

  it("os poderes não voltam ao reembaralhar", () => {
    let s = setup(["foco-tatico"], { draw: [] });
    s = play(s).state;
    s.discardPile = [];
    s = endTurn(C, s).state;
    expect([...s.hand, ...s.drawPile, ...s.discardPile].some((c) => c.id === "foco-tatico")).toBe(false);
  });
});

describe("Adrenalina", () => {
  it.each([["adrenalina", 0], ["adrenalina+", 1]])("%s: +1 de energia (e compra %i) e exaure", (id, drawn) => {
    const s = play(setup([id!, "golpe"], { energy: 2 })).state;
    expect(s.player.energy).toBe(3);
    expect(s.hand).toHaveLength(1 + (drawn as number));
    expect(s.exhaustPile).toHaveLength(1);
  });
});
