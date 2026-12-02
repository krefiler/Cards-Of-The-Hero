import { describe, expect, it } from "vitest";
import { buildContent, endTurn, playCard, type CombatState, type RawContent } from "../src/engine";
import { start, testContent as C, testRaw, withHand } from "./helpers";

const ids = (cards: { id: string }[]) => cards.map((c) => c.id);
const total = (s: CombatState) =>
  s.hand.length + s.drawPile.length + s.discardPile.length + s.exhaustPile.length;

describe("Exaurir", () => {
  it("a carta jogada vai para a pilha de exaustão, não para o descarte", () => {
    const { state, events } = playCard(C, withHand(start().state, ["ex"]), 0);
    expect(ids(state.exhaustPile)).toEqual(["ex"]);
    expect(state.discardPile).toHaveLength(0);
    expect(events).toContainEqual(expect.objectContaining({ type: "exhaust", reason: "played" }));
  });

  it("cartas sem Exaurir continuam indo para o descarte", () => {
    const { state } = playCard(C, withHand(start().state, ["def"]), 0);
    expect(state.exhaustPile).toHaveLength(0);
    expect(ids(state.discardPile)).toEqual(["def"]);
  });

  it("a carta exaurida não volta ao embaralhar o descarte", () => {
    let s = start("one", 1, Array(10).fill("ex") as string[]).state;
    for (let i = 0; i < 3; i++) s = playCard(C, s, 0).state; // 3 de energia
    expect(s.exhaustPile).toHaveLength(3);
    s = endTurn(C, s).state;
    for (let i = 0; i < 3; i++) s = playCard(C, s, 0).state;
    expect(s.exhaustPile).toHaveLength(6);
    const t = endTurn(C, s);
    expect(t.events.some((e) => e.type === "shuffle")).toBe(true);
    expect(t.state.exhaustPile).toHaveLength(6);
    expect(t.state.hand).toHaveLength(4); // só restavam 4 cartas no baralho
    expect(total(t.state)).toBe(10);
  });
});

describe("Etérea", () => {
  it("se ficar na mão no fim do turno, é exaurida (e as outras vão para o descarte)", () => {
    let s = start("one", 1, Array(10).fill("eth") as string[]).state;
    s = playCard(C, s, 0).state; // uma jogada → descarte normal
    const { state, events } = endTurn(C, s);
    expect(state.exhaustPile).toHaveLength(4);
    expect(state.discardPile).toHaveLength(1);
    expect(events.filter((e) => e.type === "exhaust" && e.reason === "ethereal")).toHaveLength(4);
    expect(state.hand).toHaveLength(5); // comprou a mão nova
  });

  it("quando é jogada, não é exaurida", () => {
    const s = withHand(start().state, ["eth"]);
    const { state } = playCard(C, s, 0);
    expect(ids(state.discardPile)).toEqual(["eth"]);
  });
});

describe("Inata", () => {
  it("começa a luta na mão, em qualquer semente", () => {
    const deck = ["inn", ...Array(9).fill("hit")] as string[];
    for (let seed = 1; seed <= 30; seed++) {
      expect(ids(start("one", seed, deck).state.hand)).toContain("inn");
    }
  });

  it("várias inatas além do tamanho da mão entram todas na mão inicial", () => {
    const deck = [...Array(6).fill("inn"), ...Array(4).fill("hit")] as string[];
    const { state } = start("one", 1, deck);
    expect(state.hand).toHaveLength(6);
    expect(ids(state.hand).every((id) => id === "inn")).toBe(true);
  });

  it("só vale no primeiro turno: os seguintes compram o tamanho normal da mão", () => {
    const deck = [...Array(6).fill("inn"), ...Array(4).fill("hit")] as string[];
    const s = endTurn(C, start("one", 1, deck).state).state;
    expect(s.hand).toHaveLength(5);
  });
});

describe("Reter", () => {
  it("a carta fica na mão no fim do turno; as outras vão para o descarte", () => {
    const s = withHand(start().state, ["ret", "hit"]);
    const { state, events } = endTurn(C, s);
    expect(ids(state.hand)).toContain("ret");
    expect(state.hand).toHaveLength(6); // retida + 5 novas
    expect(ids(state.discardPile)).toContain("hit");
    expect(ids(state.discardPile)).not.toContain("ret");
    expect(events).toContainEqual({ type: "discardHand", count: 1 });
  });

  it("pode continuar sendo retida por vários turnos", () => {
    let s = withHand(start().state, ["ret"]);
    s = endTurn(C, endTurn(C, s).state).state;
    expect(ids(s.hand)).toContain("ret");
  });

  it("Etérea vence Reter: a carta é exaurida mesmo assim", () => {
    const s = withHand(start().state, ["ethret"]);
    const { state } = endTurn(C, s);
    expect(ids(state.exhaustPile)).toEqual(["ethret"]);
    expect(ids(state.hand)).not.toContain("ethret");
  });
});

describe("validação das palavras-chave", () => {
  it("rejeita palavra-chave desconhecida", () => {
    const raw = JSON.parse(JSON.stringify(testRaw)) as RawContent;
    (raw.cards[0] as { keywords?: string[] }).keywords = ["voar"];
    expect(() => buildContent(raw)).toThrow(/voar/);
  });

  it("rejeita status inexistente em efeito de carta", () => {
    const raw = JSON.parse(JSON.stringify(testRaw)) as RawContent;
    raw.cards[0]!.effects.push({ type: "applyStatus", status: "inexistente", amount: 1 });
    expect(() => buildContent(raw)).toThrow(/inexistente/);
  });
});
