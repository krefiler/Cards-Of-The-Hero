// O Choque gasto por um golpe sai só na quantidade gasta: o que a própria carta aplica depois do golpe fica no alvo.
import { describe, expect, it } from "vitest";
import { activeModifiers, createCombat, createProfile, playCard, type CombatEvent, type CombatState, type Profile } from "../src/engine";
import { content as C } from "../src/data";
import { withHand } from "./helpers";

const amt = (id: string, i = 0) => (C.cards[id]!.effects[i] as { amount: number }).amount;
function open(talentos: Record<string, number> = {}): CombatState {
  const p: Profile = { ...createProfile(), xp: { mago: 1e6 }, talents: { mago: talentos }, arvores: ["mago"] };
  const s = createCombat(C, { seed: 3, character: "mago", encounter: "ogro", relics: [], modifiers: activeModifiers(C, p, "mago") }).state;
  for (const e of s.enemies) e.hp = e.maxHp = 200;
  return s;
}
const jogar = (s: CombatState, id: string) => playCard(C, withHand(s, [id], 9), 0, 0);
const choque = (s: CombatState) => s.enemies[0]!.statuses["shock"] ?? 0;
const danos = (ev: CombatEvent[]) => (ev.filter((e) => e.type === "damage" && e.target === 0) as { amount: number }[]).map((e) => e.amount);

describe("Choque gasto: só a quantidade gasta sai", () => {
  it("Faísca 2x seguidas: a 2ª causa +1 e sobra 1", () => {
    const a = jogar(open(), "faisca");
    expect(choque(a.state)).toBe(1);
    const b = jogar(a.state, "faisca");
    expect(danos(b.events)).toEqual([amt("faisca") + 1]);
    expect(choque(b.state)).toBe(1);
  });

  it("Trovão em alvo com 4 de Choque: +4 e sobram 3 (os que a carta aplicou)", () => {
    const s = open();
    s.enemies[0]!.statuses = { shock: 4 };
    const r = jogar(s, "trovao");
    expect(danos(r.events)).toEqual([amt("trovao") + 4]);
    expect(choque(r.state)).toBe(3);
  });

  it("Tempestade em alvo com 4: +4 só no 1º golpe e sobra 1", () => {
    const s = open();
    s.enemies[0]!.statuses = { shock: 4 };
    const r = jogar(s, "tempestade");
    expect(danos(r.events)).toEqual([amt("tempestade") + 4, amt("tempestade")]);
    expect(choque(r.state)).toBe(1);
  });

  it("Cadeia de Raios: sem Choque no alvo sobra 1; jogada de novo no mesmo alvo, sobram 2", () => {
    // Os dois golpes aplicam 1 de Choque cada; o 2º gasta o que o 1º aplicou, então sobra 1.
    const a = jogar(open(), "cadeia-de-raios");
    expect(choque(a.state)).toBe(1);
    // De novo: o 1º golpe gasta o 1 que sobrou, a carta aplica mais 2 e o fim da ação tira só o gasto: ficam 2.
    const b = jogar(a.state, "cadeia-de-raios");
    expect(choque(b.state)).toBe(2);
  });

  it("Tempestade Viva: o Choque gasto volta e permanece", () => {
    const s = open({ "mg-tempestade-viva": 1 });
    s.enemies[0]!.statuses = { shock: 4 };
    const r = jogar(s, "centelha");
    expect(choque(r.state)).toBe(4);
  });

  it("Choque + Lança de Gelo: o Estilhaço continua disparando", () => {
    const s = open();
    s.enemies[0]!.statuses = { shock: 2 };
    const r = jogar(s, "lanca-de-gelo");
    expect(r.events.filter((e) => e.type === "reaction").map((e) => (e as { id: string }).id)).toEqual(["estilhaco"]);
    expect(choque(r.state)).toBe(0);
  });

  it("combate salvo com spent sem amount: sai tudo, como antes", () => {
    const s = open();
    s.enemies[0]!.statuses = { shock: 3 };
    s.spent.push({ target: 0, status: "shock" });
    const r = jogar(s, "centelha");
    expect(choque(r.state)).toBe(0);
  });
});
