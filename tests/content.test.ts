import { describe, expect, it } from "vitest";
import { buildContent, type RawContent } from "../src/engine";
import { content } from "../src/data";
import { testRaw } from "./helpers";

const mutate = (fn: (raw: RawContent) => void) => {
  const raw = JSON.parse(JSON.stringify(testRaw)) as RawContent;
  fn(raw);
  return () => buildContent(raw);
};

describe("conteúdo do jogo (JSON)", () => {
  it("os dados reais passam na validação", () => {
    expect(Object.keys(content.cards).length).toBeGreaterThanOrEqual(10);
    expect(Object.keys(content.enemies).length).toBeGreaterThanOrEqual(2);
  });

  it("o baralho inicial tem 10 cartas: 5 ataques, 4 defesas e 1 especial", () => {
    const deck = content.characters["guerreiro"]!.starterDeck;
    expect(deck).toHaveLength(10);
    expect(deck.filter((c) => c === "golpe")).toHaveLength(5);
    expect(deck.filter((c) => c === "guarda")).toHaveLength(4);
  });
});

describe("validação", () => {
  it("rejeita carta inexistente no baralho", () => {
    expect(mutate((r) => { r.characters[0]!.starterDeck.push("fantasma"); })).toThrow(/fantasma/);
  });
  it("rejeita inimigo inexistente no encontro", () => {
    expect(mutate((r) => { r.encounters[0]!.enemies.push("nada"); })).toThrow(/nada/);
  });
  it("rejeita ação inexistente no comportamento", () => {
    expect(mutate((r) => { (r.enemies[0]!.behavior as { order: string[] }).order.push("x"); })).toThrow(/"x"/);
  });
  it("rejeita ids duplicados", () => {
    expect(mutate((r) => { r.cards.push({ ...r.cards[0]! }); })).toThrow(/duplicado/);
  });
  it("rejeita custo negativo e dano em target self", () => {
    expect(mutate((r) => { r.cards[0]!.cost = -1; })).toThrow(/custo/);
    expect(mutate((r) => { r.cards[0]!.target = "self"; })).toThrow(/dano/);
  });
  it("rejeita efeito de inimigo que não seja damage/block", () => {
    expect(mutate((r) => { r.enemies[0]!.actions[0]!.effects = [{ type: "draw", amount: 1 }]; })).toThrow(/inimigos/);
  });
});
