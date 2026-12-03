import { describe, expect, it } from "vitest";
import { EngineError, endTurn, playCard, registerStatus, type CombatEvent } from "../src/engine";
import { start, testContent as C, withHand, withStatus } from "./helpers";

// Status de teste: cada um usa um gancho diferente.
registerStatus({
  id: "test-echo", name: "Eco", debuff: false, description: "",
  onCardPlayed: ({ owner }) => [{ type: "gainBlock", target: owner, amount: 1 }],
});
registerStatus({
  id: "test-thorns", name: "Espinhos", debuff: false, description: "",
  onDamageTaken: ({ owner, source, stacks }) => [{ type: "damage", source: owner, target: source, amount: stacks }],
});
registerStatus({
  id: "test-start", name: "Início", debuff: false, description: "",
  onTurnStart: ({ owner, stacks }) => [{ type: "gainBlock", target: owner, amount: stacks }],
});
registerStatus({
  id: "test-end", name: "Fim", debuff: false, description: "",
  onTurnEnd: ({ owner }) => [{ type: "applyStatus", target: owner, status: "strength", amount: 1 }],
});
registerStatus({
  id: "test-loop", name: "Loop", debuff: false, description: "",
  onDamageTaken: ({ owner }) => [{ type: "damage", source: owner, target: owner, amount: 0 }],
});

const kinds = (evs: CombatEvent[]) => evs.map((e) => e.type);
const hand = (ids: string[], energy = 3) => withHand(start().state, ids, energy);

describe("gancho: carta jogada", () => {
  it("dispara antes dos efeitos da carta", () => {
    const s = withStatus(hand(["hit"]), "player", "test-echo", 1);
    const { state, events } = playCard(C, s, 0, 0);
    expect(kinds(events)).toEqual(["cardPlayed", "energy", "combo", "block", "damage"]);
    expect(state.player.block).toBe(1);
  });

  it("dispara a cada carta jogada", () => {
    const s = withStatus(hand(["def", "def"]), "player", "test-echo", 1);
    const a = playCard(C, playCard(C, s, 0).state, 0).state;
    expect(a.player.block).toBe(12); // (5 + 1 de eco) × 2 cartas
  });
});

describe("gancho: dano recebido", () => {
  it("o status reage ao ataque e devolve dano ao atacante, logo depois do golpe", () => {
    const s = withStatus(hand(["hit"]), 0, "test-thorns", 3);
    const { state, events } = playCard(C, s, 0, 0);
    expect(state.enemies[0]!.hp).toBe(24);
    expect(state.player.hp).toBe(47);
    const dmg = events.filter((e) => e.type === "damage");
    expect(dmg.map((d) => (d as { target: unknown }).target)).toEqual([0, "player"]);
  });

  it("múltiplos golpes: o gancho roda entre um golpe e outro", () => {
    const s = withStatus(hand(["multi"]), 0, "test-thorns", 1);
    const { events, state } = playCard(C, s, 0, 0);
    const targets = events.filter((e) => e.type === "damage").map((e) => (e as { target: unknown }).target);
    expect(targets).toEqual([0, "player", 0, "player", 0, "player"]);
    expect(state.player.hp).toBe(47);
  });

  it("dispara mesmo que o bloqueio absorva tudo", () => {
    const s = withStatus(hand(["hit"]), 0, "test-thorns", 3);
    s.enemies[0]!.block = 10;
    const { state } = playCard(C, s, 0, 0);
    expect(state.enemies[0]!.hp).toBe(30);
    expect(state.player.hp).toBe(47);
  });

  it("só dispara no dono: Espinhos no jogador não reagem ao dano no inimigo", () => {
    const s = withStatus(hand(["hit"]), "player", "test-thorns", 3);
    const { state } = playCard(C, s, 0, 0);
    expect(state.enemies[0]!.hp).toBe(24);
    expect(state.player.hp).toBe(50);
  });

  it("também reage a ataques dos inimigos", () => {
    const s = withStatus(start().state, "player", "test-thorns", 4);
    const { state } = endTurn(C, s);
    expect(state.player.hp).toBe(43);
    expect(state.enemies[0]!.hp).toBe(26);
  });

  it("não dispara em quem morreu com o golpe", () => {
    const s = withStatus(hand(["hit"]), 0, "test-thorns", 3);
    s.enemies[0]!.hp = 5;
    const { state } = playCard(C, s, 0, 0);
    expect(state.phase).toBe("won");
    expect(state.player.hp).toBe(50);
  });

  it("perda de vida direta (veneno) não conta como dano de ataque", () => {
    const s = withStatus(withStatus(start().state, 0, "test-thorns", 3), 0, "poison", 2);
    expect(endTurn(C, s).state.player.hp).toBe(43); // só o ataque de 7 do inimigo
  });
});

describe("gancho: início e fim do turno", () => {
  it("início do turno do jogador roda depois do reset do bloqueio", () => {
    const s = withStatus(start().state, "player", "test-start", 4);
    s.player.block = 99;
    const { state, events } = endTurn(C, s);
    expect(state.player.block).toBe(4);
    const k = kinds(events);
    expect(k.lastIndexOf("turnStart")).toBeLessThan(k.lastIndexOf("block"));
  });

  it("início do turno do inimigo roda antes da ação dele", () => {
    const s = withStatus(start().state, 0, "test-start", 2);
    const { events } = endTurn(C, s);
    const k = kinds(events);
    expect(k.indexOf("block")).toBeLessThan(k.indexOf("enemyAction"));
  });

  it("fim do turno do jogador dispara uma vez por turno", () => {
    let s = withStatus(start().state, "player", "test-end", 1);
    s = endTurn(C, s).state;
    expect(s.player.statuses["strength"]).toBe(1);
    s = endTurn(C, s).state;
    expect(s.player.statuses["strength"]).toBe(2);
  });

  it("fim do turno do jogador roda antes dos inimigos agirem", () => {
    const s = withStatus(start().state, "player", "test-end", 1);
    const { events } = endTurn(C, s);
    const k = kinds(events);
    expect(k.indexOf("status")).toBeLessThan(k.indexOf("enemyAction"));
  });

  it("fim do turno do inimigo dispara depois da ação dele", () => {
    const s = withStatus(start().state, 0, "test-end", 1);
    const { events, state } = endTurn(C, s);
    const k = kinds(events);
    expect(k.indexOf("enemyAction")).toBeLessThan(k.indexOf("status"));
    expect(state.enemies[0]!.statuses["strength"]).toBe(1);
  });
});

describe("fila de ações", () => {
  it("um loop infinito entre ganchos é interrompido com erro claro", () => {
    const s = withStatus(hand(["hit"]), 0, "test-loop", 1);
    expect(() => playCard(C, s, 0, 0)).toThrow(EngineError);
    expect(() => playCard(C, s, 0, 0)).toThrow(/fila/);
  });

  it("quando o combate termina no meio, as ações restantes são descartadas", () => {
    const s = hand(["multi"]);
    s.enemies[0]!.hp = 4; // o primeiro golpe mata; os outros dois não acontecem
    const { state, events } = playCard(C, s, 0, 0);
    expect(events.filter((e) => e.type === "damage")).toHaveLength(1);
    expect(state.phase).toBe("won");
  });
});
