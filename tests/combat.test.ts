import { describe, expect, it } from "vitest";
import {
  EngineError, applyAction, endTurn, getIntent, legalActions, playCard, type CombatEvent, type CombatState,
} from "../src/engine";
import { start, testContent as C, withHand } from "./helpers";

const types = (evs: CombatEvent[]) => evs.map((e) => e.type);

describe("início do combate", () => {
  it("jogador começa com 3 de energia, 5 cartas na mão e 5 na compra", () => {
    const { state } = start();
    expect(state.turn).toBe(1);
    expect(state.player.energy).toBe(3);
    expect(state.hand).toHaveLength(5);
    expect(state.drawPile).toHaveLength(5);
    expect(state.discardPile).toHaveLength(0);
  });

  it("todo inimigo já mostra a intenção do primeiro turno", () => {
    const { state } = start("two");
    expect(state.enemies).toHaveLength(2);
    state.enemies.forEach((_, i) => expect(getIntent(C, state, i)).toMatchObject({ action: "hit7", kind: "attack", damage: 7, hits: 1 }));
  });

  it("rejeita personagem e encontro desconhecidos", () => {
    expect(() => start("nope")).toThrow(EngineError);
  });
});

describe("jogar cartas", () => {
  it("ataque gasta energia, causa dano e vai para o descarte", () => {
    const s0 = withHand(start().state, ["hit", "def"]);
    const { state, events } = playCard(C, s0, 0, 0);
    expect(state.player.energy).toBe(2);
    expect(state.enemies[0]!.hp).toBe(24);
    expect(state.hand.map((c) => c.id)).toEqual(["def"]);
    expect(state.discardPile.map((c) => c.id)).toEqual(["hit"]);
    expect(types(events)).toEqual(["cardPlayed", "energy", "combo", "damage"]); // jogar uma carta sobe o Combo
  });

  it("não altera o estado recebido", () => {
    const s0 = withHand(start().state, ["hit"]);
    const snapshot = JSON.stringify(s0);
    playCard(C, s0, 0, 0);
    expect(JSON.stringify(s0)).toBe(snapshot);
  });

  it("bloqueio absorve o dano antes da vida", () => {
    // Inimigo com bloqueio 8 recebe 6: nada passa.
    const s0 = withHand(start().state, ["hit"]);
    s0.enemies[0]!.block = 8;
    const { state, events } = playCard(C, s0, 0, 0);
    expect(state.enemies[0]!.block).toBe(2);
    expect(state.enemies[0]!.hp).toBe(30);
    expect(events.find((e) => e.type === "damage")).toMatchObject({ blocked: 6, hpLost: 0 });
  });

  it("dano maior que o bloqueio tira só o excedente da vida", () => {
    const s0 = withHand(start().state, ["big"]);
    s0.enemies[0]!.block = 4;
    const { state } = playCard(C, s0, 0, 0);
    expect(state.enemies[0]!.block).toBe(0);
    expect(state.enemies[0]!.hp).toBe(24);
  });

  it("defesa dá bloqueio ao jogador", () => {
    const { state } = playCard(C, withHand(start().state, ["def"]), 0);
    expect(state.player.block).toBe(5);
  });

  it("múltiplos golpes aplicam o dano várias vezes", () => {
    const { state, events } = playCard(C, withHand(start().state, ["multi"]), 0, 0);
    expect(state.enemies[0]!.hp).toBe(18);
    expect(events.filter((e) => e.type === "damage")).toHaveLength(3);
  });

  it("dano em área atinge todos os inimigos vivos", () => {
    const s0 = withHand(start("two").state, ["sweep"]);
    s0.enemies[0]!.hp = 0;
    const { state } = playCard(C, s0, 0);
    expect(state.enemies[0]!.hp).toBe(0);
    expect(state.enemies[1]!.hp).toBe(25);
  });

  it("comprar cartas e ganhar energia funcionam", () => {
    const s0 = withHand(start().state, ["draw2", "energy"]);
    const a = playCard(C, s0, 0);
    expect(a.state.hand).toHaveLength(3);
    expect(a.state.player.energy).toBe(3);
    const b = playCard(C, s0, 1);
    expect(b.state.player.energy).toBe(5);
  });

  it("energia não é negativa: custo acima da energia é rejeitado", () => {
    expect(() => playCard(C, withHand(start().state, ["big"], 1), 0, 0)).toThrow(/Energia/);
  });

  it("exige alvo válido e vivo para cartas de alvo único", () => {
    const s0 = withHand(start("two").state, ["hit"]);
    expect(() => playCard(C, s0, 0)).toThrow(/alvo/);
    expect(() => playCard(C, s0, 0, 5)).toThrow(/alvo/);
    s0.enemies[1]!.hp = 0;
    expect(() => playCard(C, s0, 0, 1)).toThrow(/morto/);
  });

  it("rejeita posição de mão inexistente", () => {
    expect(() => playCard(C, start().state, 9, 0)).toThrow(/mão/);
  });

  it("limite de mão: cartas que excedem 10 vão para o descarte", () => {
    const s0 = withHand(start().state, [...Array(9).fill("hit"), "draw2"] as string[]);
    s0.drawPile = [{ uid: 1, id: "def" }, { uid: 2, id: "def" }];
    const { state, events } = playCard(C, s0, 9);
    expect(state.hand).toHaveLength(10); // 9 + 1 comprada; a segunda estourou o limite
    expect(types(events).filter((t) => t === "handOverflow")).toHaveLength(1);
    expect(state.discardPile.map((c) => c.id).sort()).toEqual(["def", "draw2"]);
  });
});

describe("fim de turno e inimigos", () => {
  it("descarta a mão, o inimigo ataca e o jogador compra 5 e recupera energia", () => {
    const { state, events } = endTurn(C, start().state);
    expect(state.player.hp).toBe(43); // hit7
    expect(state.turn).toBe(2);
    expect(state.player.energy).toBe(3);
    expect(state.hand).toHaveLength(5);
    expect(types(events)).toContain("discardHand");
    expect(getIntent(C, state, 0).action).toBe("wall");
  });

  it("bloqueio do jogador absorve o ataque e some no início do próximo turno", () => {
    const s0 = withHand(start().state, ["def", "def"]);
    const s1 = playCard(C, playCard(C, s0, 0).state, 0).state; // 10 de bloqueio
    const s2 = endTurn(C, s1).state; // hit7 fica totalmente bloqueado
    expect(s2.player.hp).toBe(50);
    expect(s2.player.block).toBe(0);
  });

  it("bloqueio do inimigo vale durante o turno do jogador e some no turno dele", () => {
    let s = endTurn(C, start().state).state; // dummy anuncia "wall"
    s = endTurn(C, s).state; // dummy executa wall -> block 8
    expect(s.enemies[0]!.block).toBe(8);
    const s3 = endTurn(C, s).state; // próximo turno do dummy: zera o bloqueio antes de agir
    expect(s3.enemies[0]!.block).toBe(0);
  });

  it("o ciclo fixo repete na ordem", () => {
    let s = start().state;
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      seen.push(getIntent(C, s, 0).action);
      s = endTurn(C, s).state;
    }
    expect(seen).toEqual(["hit7", "wall", "hit7", "wall"]);
  });

  it("a compra acaba, o descarte é embaralhado e vira a nova compra", () => {
    const s1 = endTurn(C, start().state); // turno 2: compra os 5 restantes
    expect(s1.state.drawPile).toHaveLength(0);
    expect(types(s1.events)).not.toContain("shuffle");
    const s2 = endTurn(C, s1.state); // turno 3: precisa reembaralhar
    expect(types(s2.events)).toContain("shuffle");
    expect(s2.state.hand).toHaveLength(5);
    // Nenhuma carta se perde: 10 no total.
    const total = s2.state.hand.length + s2.state.drawPile.length + s2.state.discardPile.length;
    expect(total).toBe(10);
  });

  it("ação aleatória ponderada nunca passa de maxRepeat repetições", () => {
    let s = start("rand").state;
    s.player.hp = 100000;
    for (let i = 0; i < 200; i++) s = endTurn(C, s).state;
    const h = s.enemies[0]!.history;
    for (let i = 2; i < h.length; i++) expect(!(h[i] === h[i - 1] && h[i] === h[i - 2])).toBe(true);
    expect(new Set(h).size).toBe(2);
  });
});

describe("fim do combate", () => {
  it("vitória quando todos os inimigos morrem; depois disso, nenhuma ação é aceita", () => {
    const s0 = withHand(start().state, ["big"]);
    s0.enemies[0]!.hp = 10;
    const { state, events } = playCard(C, s0, 0, 0);
    expect(state.phase).toBe("won");
    expect(events.at(-1)).toEqual({ type: "combatEnd", result: "won" });
    expect(() => endTurn(C, state)).toThrow(/terminou/);
    expect(legalActions(C, state)).toEqual([]);
  });

  it("com dois inimigos, só vence ao matar o último", () => {
    const s0 = withHand(start("two").state, ["sweep"]);
    s0.enemies.forEach((e) => (e.hp = 5));
    expect(playCard(C, s0, 0).state.phase).toBe("won");
    s0.enemies[1]!.hp = 6;
    expect(playCard(C, s0, 0).state.phase).toBe("player");
  });

  it("derrota quando a vida do jogador chega a 0, e o resto dos inimigos não age", () => {
    const s0 = start("two").state;
    s0.player.hp = 7;
    const { state, events } = endTurn(C, s0);
    expect(state.phase).toBe("lost");
    expect(state.player.hp).toBe(0);
    expect(events.filter((e) => e.type === "enemyAction")).toHaveLength(1);
    expect(events.at(-1)).toEqual({ type: "combatEnd", result: "lost" });
  });

  it("vida nunca fica negativa", () => {
    const s0 = start().state;
    s0.player.hp = 3;
    expect(endTurn(C, s0).state.player.hp).toBe(0);
  });
});

describe("ações legais", () => {
  it("lista cada carta jogável por alvo e sempre inclui encerrar o turno", () => {
    const s0 = withHand(start("two").state, ["hit", "def", "big"], 1);
    const acts = legalActions(C, s0);
    expect(acts).toContainEqual({ type: "playCard", handIndex: 0, targetIndex: 0 });
    expect(acts).toContainEqual({ type: "playCard", handIndex: 0, targetIndex: 1 });
    expect(acts).toContainEqual({ type: "playCard", handIndex: 1 });
    expect(acts.some((a) => a.type === "playCard" && a.handIndex === 2)).toBe(false); // big custa 2
    expect(acts.at(-1)).toEqual({ type: "endTurn" });
  });

  it("toda ação legal é aceita pelo motor", () => {
    const s0 = start("two").state;
    for (const a of legalActions(C, s0)) expect(() => applyAction(C, s0, a)).not.toThrow();
  });
});

describe("determinismo e serialização", () => {
  const play = (seed: number): CombatState => {
    let s = start("two", seed).state;
    for (let i = 0; i < 6 && s.phase === "player"; i++) s = endTurn(C, s).state;
    return s;
  };

  it("mesma semente produz exatamente o mesmo estado", () => {
    expect(play(123)).toEqual(play(123));
  });

  it("sementes diferentes embaralham de forma diferente", () => {
    expect(start("one", 1).state.hand).not.toEqual(start("one", 2).state.hand);
  });

  it("o estado vira JSON e volta sem perder nada, e o jogo continua igual", () => {
    const s = endTurn(C, start("rand", 5).state).state;
    const restored = JSON.parse(JSON.stringify(s)) as CombatState;
    expect(restored).toEqual(s);
    expect(endTurn(C, restored).state).toEqual(endTurn(C, s).state);
  });
});
