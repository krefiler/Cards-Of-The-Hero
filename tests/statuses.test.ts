import { describe, expect, it } from "vitest";
import { calcDamage, endTurn, getIntent, playCard } from "../src/engine";
import { start, testContent as C, withHand, withStatus } from "./helpers";

const hand = (ids: string[], energy = 3, encounter = "one") => withHand(start(encounter).state, ids, energy);

describe("Força", () => {
  it("a carta soma Força ao jogador, e os ataques passam a causar mais dano", () => {
    const a = playCard(C, hand(["flex", "hit"]), 0);
    expect(a.state.player.statuses).toEqual({ strength: 3 });
    expect(a.events).toContainEqual({ type: "status", target: "player", status: "strength", amount: 3, total: 3 });
    const b = playCard(C, a.state, 0, 0); // hit: 6 + 3
    expect(b.state.enemies[0]!.hp).toBe(21);
  });

  it("acumula, e Força negativa reduz o dano sem passar de 0", () => {
    const s = withStatus(hand(["hit"]), "player", "strength", -10);
    expect(playCard(C, s, 0, 0).state.enemies[0]!.hp).toBe(30);
    expect(calcDamage(6, { strength: 2 }, {})).toBe(8);
    expect(calcDamage(6, { strength: -2 }, {})).toBe(4);
  });

  it("Força do inimigo aumenta o ataque dele, e a intenção já mostra o valor", () => {
    const s = withStatus(start().state, 0, "strength", 3);
    expect(getIntent(C, s, 0).damage).toBe(10);
    expect(endTurn(C, s).state.player.hp).toBe(40);
  });

  it("um efeito com to: self dá o status a quem agiu (e não ao alvo)", () => {
    const { state } = playCard(C, hand(["rage"]), 0, 0);
    expect(state.player.statuses).toEqual({ strength: 1 });
    expect(state.enemies[0]!.statuses).toEqual({});
  });
});

describe("Fraco", () => {
  it("quem ataca Fraco causa 25% menos, arredondando para baixo (10 → 7)", () => {
    const s = withStatus(hand(["big"]), "player", "weak", 1);
    expect(playCard(C, s, 0, 0).state.enemies[0]!.hp).toBe(23);
  });

  it("inimigo Fraco ataca menos (7 → 5), e a intenção reflete isso", () => {
    const s = withStatus(start().state, 0, "weak", 2);
    expect(getIntent(C, s, 0).damage).toBe(5);
    expect(endTurn(C, s).state.player.hp).toBe(45);
  });

  it("a carta aplica Fraco ao inimigo e o contador cai 1 no fim do turno dele", () => {
    const a = playCard(C, hand(["weaken"]), 0, 0).state;
    expect(a.enemies[0]!.statuses).toEqual({ weak: 2 });
    const b = endTurn(C, a).state;
    expect(b.player.hp).toBe(45); // o ataque do turno já saiu enfraquecido
    expect(b.enemies[0]!.statuses).toEqual({ weak: 1 });
    expect(endTurn(C, b).state.enemies[0]!.statuses).toEqual({}); // some ao chegar a 0
  });

  it("o Fraco do jogador cai no fim do turno do jogador", () => {
    const s = withStatus(start().state, "player", "weak", 2);
    const a = endTurn(C, s).state;
    expect(a.player.statuses).toEqual({ weak: 1 });
    expect(endTurn(C, a).state.player.statuses).toEqual({});
  });
});

describe("Vulnerável", () => {
  it("o alvo Vulnerável recebe 50% mais dano (6 → 9)", () => {
    const s = withStatus(hand(["hit"]), 0, "vulnerable", 1);
    expect(playCard(C, s, 0, 0).state.enemies[0]!.hp).toBe(21);
  });

  it("Bash: dano e Vulnerável na mesma carta, e o dano seguinte já sai maior", () => {
    const a = playCard(C, hand(["bash", "hit"]), 0, 0).state;
    expect(a.enemies[0]!.hp).toBe(24); // o dano do próprio Bash saiu antes do status
    expect(a.enemies[0]!.statuses).toEqual({ vulnerable: 2 });
    expect(playCard(C, a, 0, 0).state.enemies[0]!.hp).toBe(15);
  });

  it("jogador Vulnerável recebe mais do inimigo (7 → 10)", () => {
    const s = withStatus(start().state, "player", "vulnerable", 2);
    expect(getIntent(C, s, 0).damage).toBe(10);
    expect(endTurn(C, s).state.player.hp).toBe(40);
  });

  it("não aumenta o bloqueio que se ganha", () => {
    const s = withStatus(hand(["def"]), "player", "vulnerable", 2);
    expect(playCard(C, s, 0).state.player.block).toBe(5);
  });

  it("dura 2 turnos do inimigo com 2 cargas", () => {
    const a = playCard(C, hand(["vuln"]), 0, 0).state;
    const b = endTurn(C, a).state;
    expect(b.enemies[0]!.statuses).toEqual({ vulnerable: 1 });
    expect(endTurn(C, b).state.enemies[0]!.statuses).toEqual({});
  });
});

describe("combinação das fórmulas", () => {
  it("floor((base + Força) × 0,75 × 1,5): (6+3) → 10", () => {
    expect(calcDamage(6, { strength: 3, weak: 1 }, { vulnerable: 1 })).toBe(10);
    const s = withStatus(withStatus(withStatus(hand(["hit"]), "player", "strength", 3), "player", "weak", 1), 0, "vulnerable", 1);
    expect(playCard(C, s, 0, 0).state.enemies[0]!.hp).toBe(20);
  });

  it("o arredondamento é sempre para baixo", () => {
    expect(calcDamage(5, { weak: 1 }, {})).toBe(3); // 3,75
    expect(calcDamage(5, {}, { vulnerable: 1 })).toBe(7); // 7,5
  });
});

describe("Veneno", () => {
  it("aplicar não causa dano na hora; os efeitos se acumulam", () => {
    const a = playCard(C, hand(["poison", "poison"]), 0, 0).state;
    expect(a.enemies[0]!.hp).toBe(30);
    expect(playCard(C, a, 0, 0).state.enemies[0]!.statuses).toEqual({ poison: 10 });
  });

  it("Sublimação: o inimigo não perde vida e o contador não cai enquanto a vida for maior que a Sublimação", () => {
    const a = playCard(C, hand(["poison"]), 0, 0).state;
    const { state, events } = endTurn(C, a);
    expect(state.enemies[0]!.hp).toBe(30);
    expect(state.enemies[0]!.statuses).toEqual({ poison: 5 });
    expect(events.some((e) => e.type === "hpLoss" && e.target === 0)).toBe(false);
    const b = endTurn(C, state).state;
    expect(b.enemies[0]!.statuses).toEqual({ poison: 5 });
  });

  it("Sublimação: no fim do turno do inimigo, se a vida dele for menor ou igual à Sublimação, ele morre", () => {
    let s = withStatus(start().state, 0, "poison", 12);
    s = JSON.parse(JSON.stringify(s));
    s.enemies[0]!.hp = 12;
    const { state } = endTurn(C, s);
    expect(state.phase).toBe("won");
    expect(state.enemies[0]!.hp).toBe(0);
  });

  it("Sublimação: ignora bloqueio e Vulnerável não muda nada", () => {
    let s = withStatus(withStatus(start().state, 0, "vulnerable", 3), 0, "poison", 10);
    s = JSON.parse(JSON.stringify(s));
    s.enemies[0]!.hp = 10;
    s.enemies[0]!.block = 50;
    expect(endTurn(C, s).state.phase).toBe("won");
    const acima = withStatus(start().state, 0, "poison", 9);
    acima.enemies[0]!.hp = 10;
    const r = endTurn(C, acima).state;
    expect(r.enemies[0]!.hp).toBe(10);
    expect(r.enemies[0]!.statuses).toEqual({ poison: 9 });
  });

  it("Sublimação: o inimigo age antes de sublimar, no fim do turno dele", () => {
    let s = withStatus(start().state, 0, "poison", 5);
    s = JSON.parse(JSON.stringify(s));
    s.enemies[0]!.hp = 3;
    const { state, events } = endTurn(C, s);
    expect(state.phase).toBe("won");
    const types = events.map((e) => e.type);
    expect(types.indexOf("enemyAction")).toBeGreaterThanOrEqual(0);
    expect(types.indexOf("enemyAction")).toBeLessThan(types.lastIndexOf("hpLoss"));
  });

  it("no jogador: causa dano no início do turno dele, depois do ataque do inimigo", () => {
    const s = withStatus(start().state, "player", "poison", 3);
    const a = endTurn(C, s).state;
    expect(a.player.hp).toBe(40); // 7 do ataque + 3 do veneno
    expect(a.player.statuses).toEqual({ poison: 2 });
  });

  it("pode matar o jogador no início do turno", () => {
    const s = withStatus(start().state, "player", "poison", 3);
    s.player.hp = 10;
    const { state, events } = endTurn(C, s);
    expect(state.phase).toBe("lost");
    expect(state.player.hp).toBe(0);
    expect(events.at(-1)).toEqual({ type: "combatEnd", result: "lost" });
  });

  it("no inimigo, o status não diminui e não some sozinho", () => {
    const s = withStatus(start().state, 0, "poison", 1);
    expect(endTurn(C, s).state.enemies[0]!.statuses).toEqual({ poison: 1 });
  });
});

describe("status aplicados por inimigos (ações em dados)", () => {
  it("Fraco, Veneno e Força agem em sequência ao longo dos turnos", () => {
    let s = start("caster").state;
    expect(getIntent(C, s, 0).kind).toBe("debuff");

    s = endTurn(C, s).state; // weakp
    expect(s.player.statuses).toEqual({ weak: 2 });

    s = endTurn(C, s).state; // venomp (o Fraco cai para 1 no fim do turno do jogador)
    expect(s.player.statuses).toEqual({ weak: 1, poison: 2 });
    expect(s.player.hp).toBe(47);

    s = endTurn(C, s).state; // pump
    expect(s.enemies[0]!.statuses).toEqual({ strength: 2 });
    expect(s.player.statuses).toEqual({ poison: 1 });
    expect(s.player.hp).toBe(45);

    expect(getIntent(C, s, 0).damage).toBe(9);
    s = endTurn(C, s).state; // hit7 + 2 de Força
    expect(s.player.hp).toBe(35); // 9 do ataque + 1 de veneno
    expect(s.player.statuses).toEqual({});
  });
});
