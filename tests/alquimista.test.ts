// Alquimista Errante (6ª classe): Instabilidade, Detonação, Volátil, Veneno, poderes e o robô.
import { describe, expect, it } from "vitest";
import { createCombat, endTurn, playCard, type CombatEvent, type CombatState } from "../src/engine";
import { content as C } from "../src/data";
import { estadoHash, jsonCanonico } from "../src/engine";
import { runBotCombat } from "../src/tools/bot";
import { withHand, withStatus } from "./helpers";
const amt = (id: string, i = 0) => (C.cards[id]!.effects[i] as { amount: number }).amount;

const AL = "alquimista";

function fresh(opts: { relics?: string[]; seed?: number; encounter?: string } = {}): CombatState {
  const s = createCombat(C, { seed: opts.seed ?? 3, character: AL, encounter: opts.encounter ?? "dupla-de-goblins", relics: opts.relics ?? [] }).state;
  s.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
  return s;
}
const hand = (s: CombatState, ids: string[], energy = 10) => withHand(s, ids, energy);
const withInst = (s: CombatState, n: number): CombatState => { const c = JSON.parse(JSON.stringify(s)) as CombatState; c.instabilidade = n; return c; };
const play = (s: CombatState, i: number, t?: number) => playCard(C, s, i, t);
const det = (ev: CombatEvent[]) => ev.filter((e) => e.type === "detonation");

describe("o Alquimista Errante (dados)", () => {
  it("94 PV, 3 de energia, baralho inicial, relíquia e 30 cartas com versão melhorada", () => {
    expect(C.characters[AL]).toMatchObject({ maxHp: 94, maxEnergy: 3, handSize: 5, startingRelic: "cinto-de-frascos" });
    const deck = C.characters[AL]!.starterDeck;
    const n = (id: string) => deck.filter((c) => c === id).length;
    expect([deck.length, n("frasco-arremessado"), n("capa-de-viajante"), n("gota-acida"), n("estabilizar")]).toEqual([10, 4, 4, 1, 1]);
    const cards = Object.values(C.cards).filter((c) => c.character === AL && !c.upgradeOf);
    expect(cards).toHaveLength(30);
    for (const c of cards) expect(C.cards[`${c.id}+`], c.id).toBeDefined();
  });

  it("só o Alquimista tem Instabilidade", () => {
    expect(fresh().instabilidade).toBe(0);
    expect(createCombat(C, { seed: 1, character: "guerreiro", encounter: "goblin" }).state.instabilidade).toBeNull();
  });

  it("o Cinto de Frascos começa o combate com 2 de Instabilidade", () => {
    expect(fresh({ relics: ["cinto-de-frascos"] }).instabilidade).toBe(2);
  });
});

describe("Instabilidade e Detonação", () => {
  it("carta Poção soma 1 depois do efeito; carta sem Poção não soma", () => {
    const a = play(hand(fresh(), ["frasco-arremessado"]), 0, 0);
    expect(a.state.instabilidade).toBe(1);
    const b = play(hand(fresh(), ["acido-corrosivo"]), 0, 0);
    expect(b.state.instabilidade).toBe(0);
  });

  it("ao chegar a 5 detona: 10 de dano em todos os inimigos e zera", () => {
    const s = hand(withInst(fresh(), 4), ["frasco-arremessado"]);
    const r = play(s, 0, 0);
    expect(r.state.instabilidade).toBe(0);
    expect(det(r.events)).toHaveLength(1);
    expect(r.state.enemies[0]!.hp).toBe(999 - amt("frasco-arremessado") - 10);
    expect(r.state.enemies[1]!.hp).toBe(999 - 10);
  });

  it("com a Pedra Filosofal detona em 4 e causa +5", () => {
    const s = withStatus(hand(withInst(fresh(), 3), ["frasco-arremessado"]), "player", "philosopherStone", 1);
    const r = play(s, 0, 0);
    expect(r.state.instabilidade).toBe(0);
    expect(r.state.enemies[1]!.hp).toBe(999 - 15);
  });

  it("o Detonador causa 3 por ponto (4 melhorado) a todos e zera a Instabilidade", () => {
    const r = play(hand(withInst(fresh(), 3), ["detonador"]), 0);
    expect(r.state.instabilidade).toBe(0);
    expect(r.state.enemies.map((e) => e.hp)).toEqual([999 - 9, 999 - 9]);
    const up = play(hand(withInst(fresh(), 3), ["detonador+"]), 0);
    expect(up.state.enemies[0]!.hp).toBe(999 - 12);
    const res = play(hand(fresh(), ["residuo"]), 0);
    expect([res.state.player.block, res.state.instabilidade]).toEqual([7, 1]);
    expect(play(hand(fresh(), ["residuo+"]), 0).state.player.block).toBe(9);
  });

  it("Estabilizar gasta tudo e dá o bloqueio da carta por ponto", () => {
    const r = play(hand(withInst(fresh(), 3), ["estabilizar"]), 0);
    expect(r.state.instabilidade).toBe(0);
    expect(r.state.player.block).toBe(3 * amt("estabilizar"));
  });

  it("Laboratório Ambulante dá 8 de bloqueio ao Detonar", () => {
    const s = withStatus(hand(withInst(fresh(), 4), ["frasco-arremessado"]), "player", "walkingLab", 1);
    expect(play(s, 0, 0).state.player.block).toBe(8);
  });
});

describe("Volátil", () => {
  it("Pó de Faísca só acerta o segundo inimigo com 3+ de Instabilidade", () => {
    const sem = play(hand(withInst(fresh(), 2), ["po-de-faisca"]), 0, 0);
    expect(sem.state.enemies[1]!.hp).toBe(999);
    const com = play(hand(withInst(fresh(), 3), ["po-de-faisca"]), 0, 0);
    expect(com.state.enemies[1]!.hp).toBe(999 - 3);
  });

  it("a condição é avaliada antes do efeito (Bancada Portátil compra com 3+)", () => {
    const s = hand(withInst(fresh(), 3), ["bancada-portatil"]);
    const r = play(s, 0);
    expect(r.state.hand.length).toBe(1);
    const nao = play(hand(withInst(fresh(), 2), ["bancada-portatil"]), 0);
    expect(nao.state.hand.length).toBe(0);
  });
});

describe("Veneno e poderes", () => {
  it("Gota Ácida aplica Sublimação; Ácido Corrosivo dá +7 se o alvo já tem Sublimação", () => {
    const a = play(hand(fresh(), ["gota-acida"]), 0, 0);
    expect(a.state.enemies[0]!.statuses["poison"]).toBe(amt("gota-acida", 1));
    const b = play(withStatus(hand(fresh(), ["acido-corrosivo"]), 0, "poison", 2), 0, 0);
    expect(b.state.enemies[0]!.statuses["poison"]).toBe(2 + amt("acido-corrosivo", 1));
  });

  it("Vapor Concentrado dobra", () => {
    const r = play(withStatus(hand(fresh(), ["veneno-concentrado"]), 0, "poison", 4), 0, 0);
    expect(r.state.enemies[0]!.statuses["poison"]).toBe(8);
  });

  it("Alquimia Proibida soma +1 a cada Sublimação aplicada", () => {
    const s = withStatus(hand(fresh(), ["gota-acida"]), "player", "forbiddenAlchemy", 1);
    expect(play(s, 0, 0).state.enemies[0]!.statuses["poison"]).toBe(amt("gota-acida", 1) + 1);
  });

  it("Toxina Lenta aplica Sublimação a todos no fim do turno, sem causar dano", () => {
    const s = withStatus(fresh(), "player", "slowToxin", 3);
    const r = endTurn(C, s).state;
    expect(r.enemies.every((e) => e.statuses["poison"] === 3)).toBe(true);
    expect(r.enemies.every((e) => e.hp === 999)).toBe(true);
  });

  it("Catalisador dobra só a primeira Poção do turno", () => {
    const s = withStatus(hand(fresh(), ["frasco-arremessado", "frasco-arremessado"]), "player", "catalyst", 1);
    const a = play(s, 0, 0);
    expect(a.state.enemies[0]!.hp).toBe(999 - 2 * amt("frasco-arremessado"));
    const b = play(a.state, 0, 0);
    expect(b.state.enemies[0]!.hp).toBe(999 - 3 * amt("frasco-arremessado"));
  });

  it("Reação em Cadeia: se o alvo morre, causa 10 aos outros", () => {
    const s = hand(fresh(), ["reacao-em-cadeia"]);
    s.enemies[0]!.hp = 5;
    const r = play(s, 0, 0);
    expect(r.state.enemies[0]!.hp).toBe(0);
    expect(r.state.enemies[1]!.hp).toBe(999 - 10);
    const vivo = play(hand(fresh(), ["reacao-em-cadeia"]), 0, 0);
    expect(vivo.state.enemies[1]!.hp).toBe(999);
  });
});

describe("determinismo e robô", () => {
  it("a mesma semente e as mesmas jogadas dão o mesmo estado (incluindo a Instabilidade)", () => {
    const run = () => {
      let s = hand(fresh({ seed: 11 }), ["frasco-arremessado", "gota-acida", "frasco-explosivo"]);
      for (let i = 0; i < 3; i++) s = play(s, 0, 0).state;
      return JSON.stringify(s);
    };
    expect(run()).toBe(run());
    expect(estadoHash(jsonCanonico(JSON.parse(run())))).toBe(estadoHash(jsonCanonico(JSON.parse(run()))));
    expect(JSON.parse(run()).instabilidade).toBe(4); // Poção +1, Poção +1, Poção +1 e o +1 extra do Frasco Explosivo
  });

  it("o robô vence um combate simples e usa a Instabilidade", () => {
    const r = runBotCombat(C, { seed: 5, character: AL, encounter: "dupla-de-goblins", relics: ["cinto-de-frascos"] });
    expect(r.result).toBe("won");
    expect(r.events.some((e) => e.type === "instability")).toBe(true);
  });
});

describe("morte pela Sublimação", () => {
  it("inimigo com vida <= Sublimação no fim do turno: o evento de morte vem marcado (evapora) e o view toca o efeito sublimar", async () => {
    const { applyEvent, finishBatch, initialView } = await import("../src/ui/view");
    let s = fresh({ encounter: "dupla-de-goblins" });
    s.enemies[0]!.hp = 4; s.enemies[0]!.maxHp = 20;
    s = withStatus(s, 0, "poison", 5);
    const first = createCombat(C, { seed: 3, character: AL, encounter: "dupla-de-goblins", relics: [] });
    const view = initialView(first.state, first.events);
    const r = endTurn(C, s);
    const mortes = r.events.filter((e): e is Extract<CombatEvent, { type: "death" }> => e.type === "death");
    expect(mortes).toEqual([{ type: "death", target: 0, sublimacao: true }]);
    const fx = r.events.flatMap((ev) => { const f = applyEvent(view, ev, C); return f ? f.fx : []; });
    finishBatch(view);
    expect(fx).toContainEqual({ type: "efeitoSobreInimigos", nome: "sublimar", alvos: [0] });
    expect(fx).toContainEqual({ type: "death", target: 0, sublimacao: true });
  });

  it("morte normal (dano) não leva a marca", () => {
    let s = fresh();
    s.enemies[0]!.hp = 1;
    s = hand(s, ["frasco-arremessado"]);
    const r = play(s, 0, 0);
    const mortes = r.events.filter((e) => e.type === "death");
    expect(mortes).toEqual([{ type: "death", target: 0 }]);
  });
});
