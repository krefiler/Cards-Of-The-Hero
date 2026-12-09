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

  it("o baralho inicial tem 10 cartas: 4 Golpe, 4 Defesa, Erguer Escudo e Golpe de Fúria", () => {
    const deck = content.characters["guerreiro"]!.starterDeck;
    expect(deck).toHaveLength(10);
    expect(deck.filter((c) => c === "golpe")).toHaveLength(4);
    expect(deck.filter((c) => c === "defesa")).toHaveLength(4);
    expect(deck.filter((c) => c === "erguer-escudo")).toHaveLength(1);
    expect(deck.filter((c) => c === "golpe-de-furia")).toHaveLength(1);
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

describe("validação dos efeitos novos", () => {
  const card = (raw: RawContent) => raw.cards[0]!;

  it("aceita condições, escalas e perda de vida válidas", () => {
    expect(mutate((r) => {
      card(r).effects = [
        { type: "damage", amount: 0, scaleBlock: 2 },
        { type: "block", amount: 2, per: "hand" },
        { type: "loseHp", amount: 2 },
        { type: "draw", amount: 1, if: { type: "hasStatus", who: "self", status: "strength" } },
        { type: "damage", amount: 3, bonus: { amount: 2, if: { type: "intendsAttack" } } },
      ];
    })).not.toThrow();
  });

  it("recusa condição desconhecida ou com status inexistente", () => {
    expect(mutate((r) => { card(r).effects[0]!.if = { type: "luaCheia" } as never; })).toThrow(/luaCheia/);
    expect(mutate((r) => { card(r).effects[0]!.if = { type: "hasStatus", who: "self", status: "nada" }; })).toThrow(/nada/);
    expect(mutate((r) => { card(r).effects[0]!.if = { type: "hasStatus", who: "eles" as never, status: "weak" }; })).toThrow(/who/);
  });

  it("recusa escala, bônus e per inválidos", () => {
    expect(mutate((r) => { card(r).effects = [{ type: "damage", amount: 0 }]; })).toThrow(/amount/);
    expect(mutate((r) => { card(r).effects = [{ type: "damage", amount: 1, scaleBlock: -1 }]; })).toThrow(/scaleBlock/);
    expect(mutate((r) => { card(r).effects = [{ type: "damage", amount: 1, bonus: { amount: 0, if: { type: "intendsAttack" } } }]; })).toThrow(/bonus/);
    expect(mutate((r) => { card(r).effects = [{ type: "block", amount: 1, per: "lua" as never }]; })).toThrow(/per/);
  });

  it("costIf só aceita condições sobre o próprio herói", () => {
    expect(mutate((r) => { card(r).costIf = { if: { type: "hpBelowHalf" }, cost: 0 }; })).not.toThrow();
    expect(mutate((r) => { card(r).costIf = { if: { type: "intendsAttack" }, cost: 0 }; })).toThrow(/próprio herói/);
    expect(mutate((r) => { card(r).costIf = { if: { type: "hasStatus", who: "target", status: "weak" }, cost: 0 }; })).toThrow(/próprio herói/);
    expect(mutate((r) => { card(r).costIf = { if: { type: "hpBelowHalf" }, cost: -1 }; })).toThrow(/costIf/);
  });

  it("aceita o tipo Poder e recusa tipos desconhecidos", () => {
    expect(mutate((r) => { card(r).type = "power"; })).not.toThrow();
    expect(mutate((r) => { card(r).type = "magia" as never; })).toThrow(/magia/);
  });

  it("inimigos não usam condições nem escalas", () => {
    expect(mutate((r) => { r.enemies[0]!.actions[0]!.effects = [{ type: "damage", amount: 5, scaleBlock: 1 }]; })).toThrow(/condições/);
    expect(mutate((r) => { r.enemies[0]!.actions[0]!.effects = [{ type: "damage", amount: 5, if: { type: "hpBelowHalf" } }]; })).toThrow(/condições/);
  });
});
