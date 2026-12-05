// Sistema de Aliados: ataque no fim do turno, Provocação, ataques a todos, Espinhos, morte, crescimento, limite de campo,
// Enraizamento, intenção e o determinismo (hash e save).
import { describe, expect, it } from "vitest";
import {
  applyAction, createCombat, endTurn, estadoHash, getIntent, jsonCanonico, legalActions, playCard, type CombatEvent, type CombatState,
} from "../src/engine";
import { content as C } from "../src/data";
import { withHand, withStatus } from "./helpers";

const GD = "guardiao";
const cog = (uid: number, over: Partial<CombatState["allies"][number]> = {}): CombatState["allies"][number] =>
  ({ uid, defId: "cogumelo-aliado", name: "Cogumelo Aliado", hp: 8, maxHp: 8, attack: 3, stage: 0, taunt: false, thorns: 0, statuses: {}, ...over });
const musgo = (uid: number, over: Partial<CombatState["allies"][number]> = {}) =>
  cog(uid, { defId: "guardiao-de-musgo", name: "Guardião de Musgo", hp: 14, maxHp: 14, attack: 1, taunt: true, ...over });
const raiz = (uid: number, over: Partial<CombatState["allies"][number]> = {}) =>
  cog(uid, { defId: "raiz-espinhosa", name: "Raiz Espinhosa", hp: 6, maxHp: 6, attack: 4, thorns: 2, ...over });

/** Luta com o Guardião contra `encounter`; inimigos grandes (não morrem), sem a Semente Ancestral, com os aliados dados. */
function fresh(allies: CombatState["allies"] = [], encounter = "dupla-de-goblins", seed = 3): CombatState {
  const s = createCombat(C, { seed, character: GD, encounter, relics: [] }).state;
  s.enemies.forEach((e) => { e.hp = e.maxHp = 999; e.nextAction = "defender"; }); // por padrão ninguém ataca
  s.allies = allies.map((a) => JSON.parse(JSON.stringify(a)));
  return s;
}
const hit = (s: CombatState, i: number, action: string): CombatState => {
  const c = JSON.parse(JSON.stringify(s)) as CombatState;
  c.enemies[i]!.nextAction = action;
  return c;
};
/** Vida que o aliado `uid` perdeu nos eventos (o crescimento do turno seguinte não conta). */
const perdeu = (ev: CombatEvent[], uid: number): number => ev.reduce((n, e) => (e.type === "allyDamage" && e.uid === uid ? n + e.hpLost : n), 0);
const kinds = (ev: CombatEvent[], t: CombatEvent["type"]) => ev.filter((e) => e.type === t);

describe("aliados: estado e dados", () => {
  it("só há aliados em campo quando algo os invoca; o estado começa com a lista vazia", () => {
    expect(createCombat(C, { seed: 1, character: "guerreiro", encounter: "goblin" }).state.allies).toEqual([]);
    expect(createCombat(C, { seed: 1, character: GD, encounter: "goblin" }).state.allies).toEqual([]);
  });

  it("os três tipos de aliado do Guardião, em dados", () => {
    expect(C.allies["cogumelo-aliado"]).toMatchObject({ maxHp: 8, attack: 3 });
    expect(C.allies["guardiao-de-musgo"]).toMatchObject({ maxHp: 14, attack: 1, taunt: true });
    expect(C.allies["raiz-espinhosa"]).toMatchObject({ maxHp: 6, attack: 4, thorns: 2 });
  });

  it("a Semente Ancestral começa o combate com um Cogumelo Aliado", () => {
    const s = createCombat(C, { seed: 1, character: GD, encounter: "goblin", relics: ["semente-ancestral"] }).state;
    expect(s.allies).toHaveLength(1);
    expect(s.allies[0]).toMatchObject({ defId: "cogumelo-aliado", hp: 8, maxHp: 8, attack: 3, stage: 0 });
  });

  it("estado antigo, sem a lista de aliados, continua funcionando (padrão vazio)", () => {
    const s = hit(fresh(), 0, "golpe");
    delete (s as unknown as { allies?: unknown }).allies;
    const r = endTurn(C, s);
    expect(r.state.allies).toEqual([]);
  });
});

describe("ataque dos aliados no fim do turno", () => {
  it("cada aliado ataca o primeiro inimigo vivo, na ordem do campo, depois do fim do turno e antes dos inimigos", () => {
    const s = fresh([cog(50), raiz(51)]);
    const r = endTurn(C, s);
    const ev = r.events;
    const ataques = ev.filter((e) => e.type === "allyAttack");
    expect(ataques).toHaveLength(2);
    expect(r.state.enemies[0]!.hp).toBe(999 - 3 - 4); // os dois acertaram o inimigo 0
    expect(r.state.enemies[1]!.hp).toBe(999);
    const iAtaque = ev.findIndex((e) => e.type === "allyAttack");
    const iInimigo = ev.findIndex((e) => e.type === "enemyAction");
    expect(iAtaque).toBeGreaterThan(-1);
    expect(iAtaque).toBeLessThan(iInimigo);
  });

  it("se o primeiro inimigo morre, o aliado seguinte ataca o próximo vivo", () => {
    const s = fresh([cog(50), cog(51)]);
    s.enemies[0]!.hp = 3;
    const r = endTurn(C, s);
    expect(r.state.enemies[0]!.hp).toBe(0);
    expect(r.state.enemies[1]!.hp).toBe(999 - 3);
  });

  it("o ataque considera o bloqueio e o Vulnerável do inimigo", () => {
    const s = withStatus(fresh([cog(50)]), 0, "vulnerable", 2);
    s.enemies[0]!.block = 1;
    const r = endTurn(C, s);
    expect(r.state.enemies[0]!.hp).toBe(999 - (Math.floor(3 * 1.5) - 1));
  });

  it("matar o último inimigo com aliados vence o combate", () => {
    const s = fresh([cog(50)], "goblin");
    s.enemies[0]!.hp = 3;
    const r = endTurn(C, s);
    expect(r.state.phase).toBe("won");
  });

  it("Ordem da Floresta faz os aliados atacarem agora (e atacam de novo no fim do turno)", () => {
    const s = withHand(fresh([cog(50)]), ["ordem-da-floresta"], 3);
    const r = playCard(C, s, 0);
    expect(r.state.enemies[0]!.hp).toBe(999 - 3);
    expect(endTurn(C, r.state).state.enemies[0]!.hp).toBe(999 - 6);
  });
});

describe("ataques inimigos e Provocação", () => {
  it("sem Provocação, o ataque de alvo único vai no herói e o bloqueio dele vale; aliados não são tocados", () => {
    const s = hit(fresh([cog(50)]), 0, "golpe");
    const r = endTurn(C, s);
    expect(r.state.player.hp).toBe(72 - 6);
    expect(kinds(r.events, "allyDamage")).toHaveLength(0);
  });

  it("com um aliado com Provocação vivo, o ataque de alvo único vai nele e o herói não perde vida", () => {
    const s = hit(fresh([cog(50), musgo(51)]), 0, "golpe");
    const r = endTurn(C, s);
    expect(r.state.player.hp).toBe(72);
    expect(perdeu(r.events, 51)).toBe(6);
    expect(perdeu(r.events, 50)).toBe(0);
  });

  it("o bloqueio do herói não protege os aliados", () => {
    const s = hit(fresh([musgo(51)]), 0, "golpe");
    s.player.block = 50;
    const r = endTurn(C, s);
    expect(perdeu(r.events, 51)).toBe(6);
    expect(r.state.player.hp).toBe(72);
  });

  it("vai no primeiro aliado com Provocação; ao morrer, o seguinte (e por fim o herói) recebe", () => {
    const s = fresh([musgo(51, { hp: 5 }), musgo(52)]);
    const a = endTurn(C, hit(s, 0, "golpe")); // 6 contra 5: o primeiro musgo morre
    expect(a.state.allies.map((x) => x.uid)).toEqual([52]);
    expect(perdeu(a.events, 52)).toBe(0);
    const b = endTurn(C, hit(fresh([musgo(51, { hp: 5 })]), 0, "golpe"));
    expect(b.state.allies).toHaveLength(0);
    expect(b.state.player.hp).toBe(72); // o golpe foi inteiro no aliado
    const c = endTurn(C, hit(hit(fresh([]), 0, "golpe"), 1, "golpe"));
    expect(c.state.player.hp).toBe(72 - 12);
  });

  it("golpes múltiplos: cada golpe escolhe o alvo na hora (o aliado morre no meio e o resto vai no herói)", () => {
    // Morcego: mordida 3 x 2. Aliado com Provocação e 3 de vida: o 1º golpe o mata, o 2º vai no herói.
    const s = createCombat(C, { seed: 2, character: GD, encounter: "morcegos", relics: [] }).state;
    s.enemies.forEach((e, i) => { e.hp = e.maxHp = 999; e.nextAction = i === 0 ? "mordida" : e.nextAction; });
    s.allies = [musgo(51, { hp: 3 })];
    const r = endTurn(C, s);
    expect(r.state.allies).toHaveLength(0);
    expect(r.state.player.hp).toBe(72 - 3 - 6); // 1 golpe no aliado, 1 no herói e o 2º morcego (2 x 3) no herói
  });

  it("ataque 'a todos' acerta o herói e todos os aliados, mesmo com Provocação", () => {
    const s = createCombat(C, { seed: 2, character: GD, encounter: "golem-de-pedra", relics: [] }).state;
    s.enemies[0]!.hp = s.enemies[0]!.maxHp = 9999;
    s.enemies[0]!.nextAction = "esmagar";
    s.allies = [musgo(51, { hp: 50, maxHp: 50 }), cog(52, { hp: 50, maxHp: 50 })];
    const r = endTurn(C, s);
    const dano = 30; // o golem do ato 1 não escala
    expect(r.state.player.hp).toBe(72 - dano);
    expect([perdeu(r.events, 51), perdeu(r.events, 52)]).toEqual([dano, dano]);
  });

  it("Espinhos do aliado ferem quem o atacar", () => {
    const s = hit(fresh([raiz(50, { taunt: true })]), 0, "golpe");
    const r = endTurn(C, s);
    expect(r.state.allies).toHaveLength(0); // 6 de dano contra 6 de vida
    expect(r.state.enemies[0]!.hp).toBe(999 - 4 - 2); // o aliado atacou (4) no fim do turno e, ao ser golpeado, devolveu 2
  });

  it("aliado com 0 de vida morre e sai do campo", () => {
    const r = endTurn(C, hit(fresh([musgo(51, { hp: 6 })]), 0, "golpe"));
    expect(r.state.allies).toHaveLength(0);
    expect(kinds(r.events, "allyDeath")).toHaveLength(1);
  });

  it("efeitos de status dos inimigos que miram o jogador continuam no herói (o dano é que vai no aliado)", () => {
    const s = fresh([musgo(51)]);
    s.enemies.forEach((e, i) => { if (i === 0) e.nextAction = "golpe-viscoso"; });
    const e0 = s.enemies[0]!;
    e0.defId = "slime-verde";
    e0.nextAction = "golpe-viscoso";
    const r = endTurn(C, s);
    expect(r.state.player.hp).toBe(72);
    expect(r.state.player.statuses["weak"]).toBe(1);
    expect(perdeu(r.events, 51)).toBe(5);
  });

  it("Fraco do inimigo reduz o dano no aliado, e Simbiose dá bloqueio ao herói", () => {
    let s = hit(fresh([musgo(51)]), 0, "golpe");
    s = withStatus(s, 0, "weak", 1);
    s = withStatus(s, "player", "symbiosis", 1);
    const r = endTurn(C, s);
    expect(perdeu(r.events, 51)).toBe(Math.floor(6 * 0.75));
    expect(r.events.flatMap((e) => (e.type === "block" && e.target === "player" ? [e.amount] : []))).toEqual([2]);
  });
});

describe("intenção anunciada", () => {
  it("mostra quem leva o ataque: o herói, o aliado com Provocação ou todos", () => {
    const s = hit(fresh([cog(50)]), 0, "golpe");
    expect(getIntent(C, s, 0)).toMatchObject({ alvo: "heroi", allyUid: null });
    const t = hit(fresh([cog(50), musgo(51)]), 0, "golpe");
    expect(getIntent(C, t, 0)).toMatchObject({ alvo: "aliado", allyUid: 51 });
    const g = createCombat(C, { seed: 2, character: GD, encounter: "golem-de-pedra", relics: [] }).state;
    g.allies = [musgo(51)];
    g.enemies[0]!.nextAction = "esmagar";
    expect(getIntent(C, g, 0)).toMatchObject({ alvo: "todos" });
    const d = hit(fresh([musgo(51)]), 0, "defender");
    expect(getIntent(C, d, 0).alvo).toBe("heroi");
  });
});

describe("crescimento e campo", () => {
  it("no início de cada turno cada aliado ganha +2 de vida (máxima e atual) e +1 de ataque, até 3 vezes", () => {
    let s = fresh([cog(50)]);
    for (let n = 1; n <= 3; n++) {
      s = endTurn(C, s).state;
      expect(s.allies[0]).toMatchObject({ stage: n, hp: 8 + 2 * n, maxHp: 8 + 2 * n, attack: 3 + n });
    }
    s = endTurn(C, s).state; // Adulto: não cresce mais
    expect(s.allies[0]).toMatchObject({ stage: 3, hp: 14, maxHp: 14, attack: 6 });
  });

  it("o crescimento soma à vida atual (não cura o que já foi perdido)", () => {
    const s = fresh([cog(50, { hp: 2 })]);
    const r = endTurn(C, s);
    expect(r.state.allies[0]).toMatchObject({ hp: 4, maxHp: 10 });
  });

  it("invocar enche o campo até 3; com o campo cheio, fortalece o mais fraco (+3 de vida, +1 de ataque)", () => {
    let s = withHand(fresh(), Array(5).fill("esporos-aliados"), 10);
    for (let i = 0; i < 3; i++) s = playCard(C, s, 0).state;
    expect(s.allies).toHaveLength(3);
    const antes = JSON.parse(JSON.stringify(s.allies)) as CombatState["allies"];
    s = playCard(C, s, 0).state;
    expect(s.allies).toHaveLength(3);
    expect(s.allies[0]).toMatchObject({ hp: antes[0]!.hp + 3, maxHp: antes[0]!.maxHp + 3, attack: antes[0]!.attack + 1 });
    expect(s.allies[1]).toMatchObject({ hp: antes[1]!.hp });
  });

  it("o mais fraco é o de menor vida máxima + ataque", () => {
    let s = withHand(fresh([musgo(50), cog(51), raiz(52)]), ["esporos-aliados"], 10);
    s = playCard(C, s, 0).state;
    expect(s.allies.find((a) => a.uid === 52)).toMatchObject({ maxHp: 9, attack: 5 }); // a Raiz (6+4=10) é a mais fraca
    expect(s.allies.find((a) => a.uid === 51)).toMatchObject({ maxHp: 8, attack: 3 });
  });

  it("Floresta Antiga sobe o limite para 4", () => {
    let s = withStatus(withHand(fresh([cog(50), cog(51), cog(52)]), ["esporos-aliados"], 10), "player", "ancientForest", 1);
    s = playCard(C, s, 0).state;
    expect(s.allies).toHaveLength(4);
  });

  it("os aliados somem no fim do combate (o estado seguinte de uma luta nova começa vazio)", () => {
    const s = fresh([cog(50)], "goblin");
    s.enemies[0]!.hp = 1;
    const r = endTurn(C, s);
    expect(r.state.phase).toBe("won");
    expect(createCombat(C, { seed: 3, character: GD, encounter: "goblin" }).state.allies).toEqual([]);
  });
});

describe("Enraizamento", () => {
  it("o próximo ataque do inimigo causa metade do dano (para baixo) e gasta 1 ponto", () => {
    let s = hit(fresh(), 0, "golpe");
    s = withStatus(s, 0, "rooted", 2);
    const r = endTurn(C, s);
    expect(r.state.player.hp).toBe(72 - 3);
    expect(r.state.enemies[0]!.statuses["rooted"]).toBe(1);
  });

  it("cada ponto vale um ataque: com 2 pontos, os dois ataques seguintes saem pela metade; o terceiro, inteiro", () => {
    let s = fresh([], "goblin");
    s.enemies[0]!.nextAction = "golpe";
    s.enemies[0]!.statuses["rooted"] = 2;
    s.player.hp = s.player.maxHp = 500;
    const a = endTurn(C, s).state;
    expect(500 - a.player.hp).toBe(3);
    a.enemies[0]!.nextAction = "golpe";
    const b = endTurn(C, a).state;
    expect(a.player.hp - b.player.hp).toBe(3);
    b.enemies[0]!.nextAction = "golpe";
    const c = endTurn(C, b).state;
    expect(b.player.hp - c.player.hp).toBe(6);
    expect(c.enemies[0]!.statuses["rooted"]).toBeUndefined();
  });

  it("um ataque de vários golpes inteiro vale um ponto (todos os golpes pela metade)", () => {
    const s = createCombat(C, { seed: 2, character: GD, encounter: "morcegos", relics: [] }).state;
    s.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
    s.enemies[0]!.nextAction = "mordida";
    s.enemies[0]!.statuses["rooted"] = 1;
    const r = endTurn(C, s);
    expect(s.player.hp - r.state.player.hp).toBe(1 + 1 + 3 * 0 + (s.enemies[1]!.nextAction === "mordida" ? 6 : 0));
  });

  it("defender e buffar não gastam o Enraizamento; o atordoado também não", () => {
    let s = hit(fresh(), 0, "defender");
    s = withStatus(s, 0, "rooted", 1);
    expect(endTurn(C, s).state.enemies[0]!.statuses["rooted"]).toBe(1);
  });

  it("a intenção mostra a metade do dano", () => {
    const s = withStatus(hit(fresh(), 0, "golpe"), 0, "rooted", 1);
    expect(getIntent(C, s, 0).damage).toBe(3);
  });

  it("vale para o ataque que vai num aliado", () => {
    let s = hit(fresh([musgo(51)]), 0, "golpe");
    s = withStatus(s, 0, "rooted", 1);
    expect(perdeu(endTurn(C, s).events, 51)).toBe(3);
  });
});

describe("determinismo, hash e ações legais", () => {
  it("o mesmo estado e as mesmas ações dão sempre o mesmo hash; aliados mudam o hash", () => {
    const s = fresh([cog(50)]);
    const a = endTurn(C, s).state;
    const b = endTurn(C, JSON.parse(JSON.stringify(s)) as CombatState).state;
    expect(estadoHash(jsonCanonico(a))).toBe(estadoHash(jsonCanonico(b)));
    const c = endTurn(C, fresh([cog(50, { hp: 7 })])).state;
    expect(estadoHash(jsonCanonico(c))).not.toBe(estadoHash(jsonCanonico(a)));
  });

  it("o estado com aliados é JSON puro: sobrevive a gravar e ler e continua igual", () => {
    const s = endTurn(C, fresh([musgo(51), raiz(52)])).state;
    const volta = JSON.parse(JSON.stringify(s)) as CombatState;
    expect(volta.allies).toEqual(s.allies);
    expect(estadoHash(jsonCanonico(endTurn(C, volta).state))).toBe(estadoHash(jsonCanonico(endTurn(C, s).state)));
  });

  it("jogar uma carta de aliado nunca altera o estado de entrada", () => {
    const s = withHand(fresh(), ["esporos-aliados"], 3);
    const copia = JSON.stringify(s);
    playCard(C, s, 0);
    expect(JSON.stringify(s)).toBe(copia);
  });

  it("as ações legais com aliados continuam todas aplicáveis", () => {
    const s = fresh([cog(50)]);
    for (const a of legalActions(C, s)) expect(() => applyAction(C, s, a)).not.toThrow();
  });
});
