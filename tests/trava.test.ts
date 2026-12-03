// Trava de segurança (no máximo 100 cartas por turno) e os ajustes de balanceamento do Espadachim.
import { describe, expect, it } from "vitest";
import { content as C } from "../src/data";
import { applyAction, createCombat, legalActions, MAX_CARDS_PER_TURN, type CombatEvent, type CombatState } from "../src/engine";
import { chooseAction, chooseRewardCard, staticCardValue } from "../src/tools/bot";
import { applyEvent, initialView } from "../src/ui/view";

function loop() {
  const first = createCombat(C, { seed: 3, character: "espadachim", encounter: "dupla-de-goblins", deck: Array(12).fill("passo-lateral-esp"), hp: 9999, maxHp: 9999 });
  first.state.enemies.forEach((e) => { e.hp = e.maxHp = 1_000_000; });
  return first.state;
}

describe("limite de cartas por turno", () => {
  it("o limite é 100", () => expect(MAX_CARDS_PER_TURN).toBe(100));

  it("um loop infinito de compra termina no turno: na 100ª carta o turno é encerrado, com o aviso", () => {
    let state: CombatState = loop();
    const eventos: CombatEvent[] = [];
    let jogadas = 0;
    while (state.turn === 1) {
      const a = legalActions(C, state).find((x) => x.type === "playCard")!;
      expect(a, "sempre há uma carta jogável no loop").toBeDefined();
      const r = applyAction(C, state, a);
      state = r.state;
      eventos.push(...r.events);
      jogadas++;
      expect(jogadas).toBeLessThanOrEqual(MAX_CARDS_PER_TURN);
    }
    expect(jogadas).toBe(MAX_CARDS_PER_TURN);
    expect(state.stats.maxCardsInTurn).toBe(MAX_CARDS_PER_TURN);
    expect(state.turn).toBe(2); // o turno dos inimigos rodou e o seguinte começou
    expect(state.phase).toBe("player");
    expect(state.stats.cardsThisTurn).toBe(0);
    const limite = eventos.findIndex((e) => e.type === "turnLimit");
    expect(limite).toBeGreaterThan(-1);
    expect(eventos[limite]).toEqual({ type: "turnLimit", limit: 100 });
    // O aviso vem depois da última carta e antes do turno seguinte.
    expect(eventos.slice(0, limite).filter((e) => e.type === "cardPlayed")).toHaveLength(100);
    expect(eventos.slice(limite).some((e) => e.type === "turnStart")).toBe(true);
    expect(eventos.filter((e) => e.type === "turnLimit")).toHaveLength(1);
  });

  it("quem joga menos de 100 cartas não é afetado", () => {
    let state = createCombat(C, { seed: 3, character: "espadachim", encounter: "dupla-de-goblins" }).state;
    for (let i = 0; i < 4; i++) {
      const a = legalActions(C, state).find((x) => x.type === "playCard");
      if (!a) break;
      const r = applyAction(C, state, a);
      expect(r.events.some((e) => e.type === "turnLimit")).toBe(false);
      state = r.state;
    }
    expect(state.turn).toBe(1);
  });

  it("a tela mostra o aviso e o robô nunca trava no loop", () => {
    const v = initialView(loop());
    const r = applyEvent(v, { type: "turnLimit", limit: 100 }, C);
    expect(r.fx).toEqual([{ type: "banner", text: "Limite de 100 cartas: fim do turno" }]);
    expect(r.delay).toBeGreaterThan(0);
    let state = loop();
    for (let i = 0; i < 300 && state.turn === 1; i++) state = applyAction(C, state, chooseAction(C, state)).state;
    expect(state.turn).toBe(2);
  });
});

describe("ajustes de cartas do Espadachim", () => {
  const dmg = (id: string) => (C.cards[id]!.effects.find((e) => e.type === "damage") as { amount: number }).amount;
  const bloqueio = (id: string) => (C.cards[id]!.effects.find((e) => e.type === "block") as { amount: number }).amount;

  it("Ritmo: 6 de dano e ainda ganha Combo", () => {
    expect(dmg("ritmo")).toBe(6);
    expect(C.cards["ritmo"]!.effects.some((e) => e.type === "gainCombo" && e.amount === 1)).toBe(true);
    expect(C.cards["ritmo"]!.description).toBe("Cause 6 de dano. Ganhe +1 de Combo.");
  });

  it("Foco de Batalha: 14 de bloqueio; Combo 3+: 2 de Carga Arcana (a melhoria continua melhor)", () => {
    expect(bloqueio("foco-de-batalha")).toBe(14);
    expect(C.cards["foco-de-batalha"]!.effects).toContainEqual({ type: "applyStatus", status: "arcaneCharge", amount: 2, to: "self", if: { type: "combo", min: 3 } });
    expect(C.cards["foco-de-batalha"]!.description).toBe("Ganhe 14 de bloqueio. Combo 3+: ganhe 2 de Carga Arcana.");
    expect(bloqueio("foco-de-batalha+")).toBeGreaterThan(14);
  });

  it("Escudo de Energia: 7 de bloqueio", () => {
    expect(bloqueio("escudo-de-energia")).toBe(7);
    expect(C.cards["escudo-de-energia"]!.description).toBe("Ganhe 7 de bloqueio. Ganhe 1 de Carga Arcana.");
  });
});

describe("robô: valor das cartas", () => {
  const v = (id: string, andar?: number) => staticCardValue(C.cards[id]!, andar);

  it("Carga Arcana vale por ponto: Lâmina Encantada e Ressonância passam do corte e deixam de ser ignoradas", () => {
    expect(v("lamina-encantada")).toBeGreaterThan(3);
    expect(v("ressonancia-esp")).toBeGreaterThan(3);
    expect(v("lamina-encantada+")).toBeGreaterThan(v("lamina-encantada"));
    expect(chooseRewardCard(C, ["lamina-encantada", "golpe"])).toBe(0);
  });

  it("poderes valem mais cedo na run", () => {
    expect(v("aura-turquesa", 1)).toBeGreaterThan(v("aura-turquesa", 12));
  });
});
