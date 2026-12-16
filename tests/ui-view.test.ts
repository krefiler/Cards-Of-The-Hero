import { describe, expect, it } from "vitest";
import { applyAction, createCombat, endTurn, type CombatEvent, type CombatState } from "../src/engine";
import { legacy as content } from "./fixtures/legacy";
import { content as realContent } from "../src/data";
import { chooseAction } from "../src/tools/bot";
import { applyEvent, finishBatch, initialView, snapView, type View } from "../src/ui/view";
import { avisoDeFimDeTurno, cardSummary, intentInfo } from "../src/ui/text";
import { semDificuldadeBase, start, testContent as TC, withHand } from "./helpers";

/** Toca os eventos de uma ação no modelo de visão, como a animação faz. */
function play(view: View, events: CombatEvent[], c = content): void {
  for (const ev of events) applyEvent(view, ev, c);
  finishBatch(view);
}

function expectSame(view: View, s: CombatState): void {
  expect(view.turn).toBe(s.turn);
  expect(view.energy).toBe(s.player.energy);
  expect(view.player).toEqual({ hp: s.player.hp, maxHp: s.player.maxHp, block: s.player.block, statuses: s.player.statuses });
  expect(view.hand.map((c) => c.uid)).toEqual(s.hand.map((c) => c.uid));
  expect([view.drawCount, view.discardCount, view.exhaustCount, view.powerCount]).toEqual(
    [s.drawPile.length, s.discardPile.length, s.exhaustPile.length, s.powerPile.length],
  );
  if (!s.pending) expect(view.limbo).toEqual([]);
  expect(view.potions).toEqual(s.potions);
  s.enemies.forEach((e, i) => {
    const v = view.enemies[i]!;
    expect(v.hp).toBe(e.hp);
    expect(v.statuses).toEqual(e.statuses);
    expect(v.dead).toBe(e.hp <= 0);
    if (e.hp > 0) expect(v.block).toBe(e.block);
  });
}

describe("o modelo de visão reconstrói o estado só com os eventos", () => {
  it("o início do combate: mão comprada, energia e pilhas", () => {
    const first = createCombat(content, { seed: 3, character: "guerreiro", encounter: "duo-inicial" });
    const view = initialView(first.state);
    expect(view.hand).toEqual([]);
    expect(view.drawCount).toBe(10);
    play(view, first.events);
    expectSame(view, first.state);
  });

  // Baralho com todas as cartas do jogo (veneno, Força, Exaurir, Etérea, Reter, Inata...) e todos os encontros.
  const deck = [...Object.keys(content.cards), ...Object.keys(content.cards)];
  for (const encounter of ["duo-inicial", "goblin-solo"]) {
    it(`combates inteiros do robô, ação por ação (${encounter})`, () => {
      let checked = 0;
      for (let seed = 1; seed <= 25; seed++) {
        const first = createCombat(content, { seed, character: "guerreiro", encounter, deck });
        let state = first.state;
        const view = initialView(state);
        play(view, first.events);
        expectSame(view, state);
        for (let guard = 0; state.phase === "player" && guard < 400; guard++) {
          const r = applyAction(content, state, chooseAction(content, state));
          play(view, r.events);
          state = r.state;
          if (state.phase !== "player") break; // no fim do combate a tela faz snap
          expectSame(view, state);
          checked++;
        }
        snapView(view, state);
        expectSame(view, state);
      }
      expect(checked).toBeGreaterThan(50);
    });
  }

  it("cobre veneno em inimigo, retenção e exaustão (cenário determinístico)", () => {
    let s = start("one", 1).state;
    s = withHand(s, ["poison", "ex", "ret", "eth"], 3);
    const view = initialView(s);
    snapView(view, s);
    const a = applyAction(TC, s, { type: "playCard", handIndex: 0, targetIndex: 0 });
    play(view, a.events, TC);
    expect(view.enemies[0]!.statuses).toEqual({ poison: 5 });
    const b = applyAction(TC, a.state, { type: "playCard", handIndex: 0 }); // ex: exaure
    play(view, b.events, TC);
    expect(view.exhaustCount).toBe(1);
    const c = endTurn(TC, b.state); // ret fica; eth é exaurida; veneno age
    play(view, c.events, TC);
    expectSame(view, c.state);
    expect(view.exhaustCount).toBe(2);
    expect(view.hand.some((card) => card.id === "ret")).toBe(true);
    expect(view.enemies[0]!.hp).toBe(30); // Sublimação não causa dano
  });
});

describe("efeitos e tempos dos eventos", () => {
  it("dano gera número flutuante e tremor; bloqueio total gera 0 e sem tremor", () => {
    const s = withHand(start().state, ["hit"], 3);
    const view = initialView(s);
    snapView(view, s);
    const r = applyAction(TC, s, { type: "playCard", handIndex: 0, targetIndex: 0 });
    const dmg = r.events.find((e) => e.type === "damage")!;
    const step = applyEvent(view, dmg, TC);
    expect(step.fx).toContainEqual({ type: "float", target: 0, text: "-6", color: "damage" });
    expect(step.fx).toContainEqual(expect.objectContaining({ type: "shake", target: 0 }));
    expect(step.delay).toBeGreaterThan(0);

    const blocked = applyEvent(view, { type: "damage", target: 0, amount: 6, blocked: 6, hpLost: 0, hp: 24 }, TC);
    expect(blocked.fx.some((f) => f.type === "shake")).toBe(false);
  });

  it("a intenção some enquanto o inimigo age e volta quando o motor anuncia a próxima", () => {
    const s = start().state;
    const view = initialView(s);
    snapView(view, s);
    applyEvent(view, { type: "enemyAction", enemy: 0, action: "hit7" }, TC);
    expect(view.enemies[0]!.intentHidden).toBe(true);
    applyEvent(view, { type: "intent", enemy: 0, action: "wall" }, TC);
    expect(view.enemies[0]!.intentHidden).toBe(false);
  });

  it("a carta jogada espera em 'limbo' e vai ao descarte só no fim do lote", () => {
    const s = withHand(start().state, ["hit"], 3);
    const view = initialView(s);
    snapView(view, s);
    const r = applyAction(TC, s, { type: "playCard", handIndex: 0, targetIndex: 0 });
    for (const ev of r.events) applyEvent(view, ev, TC);
    expect(view.limbo).toHaveLength(1);
    expect(view.discardCount).toBe(0);
    const end = finishBatch(view);
    expect(view.discardCount).toBe(1);
    expect(end.fx).toEqual([{ type: "cardGone", card: expect.objectContaining({ id: "hit" }), to: "discard" }]);
  });
});

describe("textos derivados dos dados", () => {
  it("resumo da carta lista efeitos e palavras-chave", () => {
    expect(cardSummary(content.cards["desarmar"]!)).toEqual(["7 dano", "Fraco 2"]);
    expect(cardSummary(content.cards["golpe"]!)).toEqual(["5 dano"]);
    expect(cardSummary(content.cards["grito-de-guerra"]!)).toEqual(["Fúria 2", "Exaurir"]);
  });

  it("efeitos escalados ou condicionais são marcados", () => {
    expect(cardSummary(content.cards["escudada"]!)).toEqual(["dano=bloq"]);
    expect(cardSummary(content.cards["esmagar-bastiao"]!)).toEqual(["dano=bloq x2", "Exaurir"]);
    expect(cardSummary(content.cards["golpe-de-furia"]!)).toEqual(["5 dano*", "Fúria 2: +3"]);
    expect(cardSummary(content.cards["contragolpe"]!)).toEqual(["2 dano/Fúria"]);
    expect(cardSummary(content.cards["explosao-de-furia"]!)).toEqual(["6 dano/Fúria", "gasta Fúria"]);
  });

  it("intenção usa o dano final calculado pelo motor (com Força/Fraco)", () => {
    const s = createCombat(content, { seed: 1, character: "guerreiro", encounter: "goblin-solo", deck: ["golpe"] }).state;
    const i = s.enemies[0]!;
    const base = intentInfo(content, s, 0);
    expect(base.kind).toBe("attack");
    s.enemies[0] = { ...i, statuses: { strength: 2 } };
    const buffed = intentInfo(content, s, 0);
    expect(buffed.label).not.toBe(base.label);
  });
});


describe("eventos novos do Ato 1 no modelo de visão", () => {
  const real = realContent;
  // Baralho com todas as cartas e todos os encontros do ato: cobre Queimadura, fuga e as duas fases do chefe.
  const deck = [...Object.keys(real.cards).filter((id) => id !== "queimadura"), ...Object.keys(real.cards).filter((id) => id !== "queimadura")];
  const encounters = Object.keys(real.encounters);

  it("espelha o estado do motor em todos os combates do ato, ação por ação", () => {
    const seen = new Set<string>();
    let checked = 0;
    for (const encounter of encounters) {
      for (let seed = 1; seed <= 12; seed++) {
        const first = createCombat(real, { seed, character: "guerreiro", encounter, deck, hp: 400, maxHp: 400 });
        let state = first.state;
        const view = initialView(state);
        first.events.forEach((e) => seen.add(e.type));
        play(view, first.events, real);
        expectSame(view, state);
        for (let guard = 0; state.phase === "player" && guard < 600; guard++) {
          const r = applyAction(real, state, chooseAction(real, state));
          r.events.forEach((e) => seen.add(e.type));
          play(view, r.events, real);
          state = r.state;
          if (state.phase !== "player") break;
          expectSame(view, state);
          checked++;
        }
        snapView(view, state);
        expectSame(view, state);
      }
    }
    expect(checked).toBeGreaterThan(300);
    for (const type of ["addCard", "flee", "phase"]) expect(seen.has(type), type).toBe(true);
  });

  it("carta adicionada, fuga e fase têm efeito e tempo próprios", () => {
    const s = createCombat(real, { seed: 1, character: "guerreiro", encounter: "morcegos" }).state;
    const view = initialView(s);
    snapView(view, s);
    const draw0 = view.drawCount;
    const add = applyEvent(view, { type: "addCard", card: { uid: 99, id: "queimadura" }, pile: "drawPile" }, real);
    expect(view.drawCount).toBe(draw0 + 1);
    expect(add.fx).toContainEqual({ type: "float", target: "player", text: "+Queimadura", color: "debuff" });
    const flee = applyEvent(view, { type: "flee", enemy: 1 }, real);
    expect(view.enemies[1]!.dead).toBe(true);
    expect(view.enemies[1]!.hp).toBe(0);
    expect(flee.fx[0]).toMatchObject({ type: "banner" });
    const phase = applyEvent(view, { type: "phase", enemy: 0, phase: 1 }, real);
    expect(phase.delay).toBeGreaterThan(0);
    expect(phase.fx[0]).toMatchObject({ type: "banner", text: expect.stringContaining("fase 2") });
  });

  it("a intenção mostra a carta que será adicionada", () => {
    const s = createCombat(real, { seed: 1, character: "guerreiro", encounter: "mago-sombrio" }).state;
    s.enemies[0]!.nextAction = "queimar";
    const info = intentInfo(real, s, 0);
    expect(info.kind).toBe("debuff");
    expect(info.label).toContain("+2");
    expect(info.description).toContain("2 Queimadura na pilha de compra");
  });

  it("relíquias e poções: combates do Ato 1 com todas as relíquias e 3 poções, evento a evento", () => {
    // As 19 relíquias originais: com as 58 novas as lutas acabam cedo demais para a cobertura que o teste quer.
    const relics = Object.keys(real.relics).slice(0, 19);
    const potions = ["pocao-de-cura", "frasco-de-fogo", "pocao-de-fraqueza"];
    const seen = new Set<string>();
    let checked = 0;
    for (const encounter of [...real.acts[0]!.easy, ...real.acts[0]!.hard, ...real.acts[0]!.elites, real.acts[0]!.boss]) {
      for (let seed = 1; seed <= 3; seed++) {
        const first = createCombat(real, { seed, character: "guerreiro", encounter, relics, potions, hp: 30, maxHp: 75 });
        let state = first.state;
        const view = initialView(state, first.events);
        play(view, first.events, real);
        first.events.forEach((e) => seen.add(e.type));
        expectSame(view, state);
        for (let guard = 0; state.phase === "player" && guard < 600; guard++) {
          const r = applyAction(real, state, chooseAction(real, state));
          r.events.forEach((e) => seen.add(e.type));
          play(view, r.events, real);
          state = r.state;
          if (state.phase !== "player") break;
          expectSame(view, state);
          checked++;
        }
        snapView(view, state);
        expectSame(view, state);
      }
    }
    expect(checked).toBeGreaterThan(150); // o robô (que joga as lutas) bloqueia mais e termina antes: o que importa é a cobertura de eventos
    for (const type of ["heal", "relic", "potion", "gold"]) expect(seen.has(type), type).toBe(true);
  });

  it("cura, ouro, relíquia e poção têm efeito na tela e tempo próprios", () => {
    const s = createCombat(real, { seed: 1, character: "guerreiro", encounter: "slime-verde", potions: ["pocao-de-escudo", "pocao-de-cura"] }).state;
    const view = initialView(s);
    snapView(view, s);
    view.player.hp = 10;
    const heal = applyEvent(view, { type: "heal", target: "player", amount: 6, hp: 16 }, real);
    expect(view.player.hp).toBe(16);
    expect(heal.fx).toContainEqual({ type: "float", target: "player", text: "+6", color: "heal" });
    expect(applyEvent(view, { type: "gold", amount: 5, total: 5 }, real).fx).toContainEqual({ type: "float", target: "player", text: "+5 ouro", color: "buff" });
    expect(applyEvent(view, { type: "relic", relic: "ampulheta" }, real).fx).toContainEqual({ type: "float", target: "player", text: "Ampulheta", color: "buff" });
    const potion = applyEvent(view, { type: "potion", slot: 0, potion: "pocao-de-escudo" }, real);
    expect(view.potions).toEqual(["pocao-de-cura"]);
    expect(potion.fx[0]).toMatchObject({ type: "banner", text: "Poção de Escudo" });
    expect(potion.delay).toBeGreaterThan(0);
  });

  it("invocação: o espaço novo entra na tela (ou substitui o do invocado morto) e a intenção chega depois", () => {
    const real = semDificuldadeBase(realContent); // o Esqueleto com a vida dos dados (25)
    const first = createCombat(real, { seed: 3, character: "guerreiro", encounter: "necromante", act: 2 });
    const view = initialView(first.state, first.events);
    play(view, first.events, real);
    expect(view.enemies).toHaveLength(1);
    const r = endTurn(real, first.state);
    for (const ev of r.events) {
      const step = applyEvent(view, ev, real);
      if (ev.type === "summon") {
        expect(view.enemies).toHaveLength(2);
        expect(view.enemies[1]).toMatchObject({ defId: "esqueleto", name: "Esqueleto", hp: 25, maxHp: 25, dead: false });
        expect(step.fx).toContainEqual({ type: "float", target: 1, text: "+Esqueleto", color: "debuff" });
        expect(step.delay).toBeGreaterThan(0);
      }
    }
    finishBatch(view);
    expectSame(view, r.state);
    // Esqueleto morto no espaço 1 e nova invocação no mesmo espaço
    const s = JSON.parse(JSON.stringify(r.state)) as CombatState;
    s.enemies[1]!.hp = 0;
    s.enemies[0]!.nextAction = "invocar";
    snapView(view, s);
    const r2 = endTurn(real, s);
    play(view, r2.events, real);
    expect(view.enemies).toHaveLength(2);
    expectSame(view, r2.state);
  });

  it("combates inteiros dos atos 2 e 3 (com invocação, escala e maldições), evento a evento", () => {
    const seen = new Set<string>();
    let checked = 0;
    for (const act of [2, 3]) {
      for (const encounter of [...real.acts[act - 1]!.easy, ...real.acts[act - 1]!.hard, ...real.acts[act - 1]!.elites, real.acts[act - 1]!.boss]) {
        const deck = [...real.characters["guerreiro"]!.starterDeck, "fardo", "corrosao", "pavor"];
        const first = createCombat(real, { seed: 5, character: "guerreiro", encounter, act, deck });
        let state = first.state;
        const view = initialView(state, first.events);
        play(view, first.events, real);
        first.events.forEach((e) => seen.add(e.type));
        expectSame(view, state);
        for (let guard = 0; state.phase === "player" && guard < 300; guard++) {
          const r = applyAction(real, state, chooseAction(real, state));
          r.events.forEach((e) => seen.add(e.type));
          play(view, r.events, real);
          state = r.state;
          if (state.phase !== "player") break;
          expectSame(view, state);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(200);
    for (const t of ["summon", "hpLoss", "addCard"]) expect(seen.has(t), t).toBe(true);
  });

  it("a intenção de invocar e a de 'preparar' têm texto", () => {
    const s = createCombat(real, { seed: 1, character: "guerreiro", encounter: "necromante", act: 2 }).state;
    const info = intentInfo(real, s, 0);
    expect(info.kind).toBe("buff");
    expect(info.label).toContain("+1");
    expect(info.description).toBe("invoca 1 Esqueleto");
    const g = createCombat(real, { seed: 1, character: "guerreiro", encounter: "golem-de-pedra", act: 2 }).state;
    expect(intentInfo(real, g, 0).description).toBe("prepara um golpe");
    expect(intentInfo(real, g, 0).label).not.toBe("");
  });
});


describe("origem do dano que não vem de um ataque", () => {
  it("o número flutuante do herói leva o nome e a fonte; no inimigo e sem fonte fica como era", () => {
    const s = createCombat(realContent, { seed: 1, character: "guerreiro", encounter: "goblin" }).state;
    const v = initialView(s);
    const fonte = { nome: "Queimadura", tipo: "carta" as const, id: "queimadura" };
    const a = applyEvent(v, { type: "damage", target: "player", amount: 2, blocked: 0, hpLost: 2, hp: 70, fonte }, realContent);
    expect(a.fx[0]).toMatchObject({ type: "float", text: "Queimadura -2", fonte });
    const b = applyEvent(v, { type: "hpLoss", target: "player", amount: 3, hp: 67, fonte: { nome: "Veneno", tipo: "status", id: "poison" } }, realContent);
    expect(b.fx.find((f) => f.type === "float")).toMatchObject({ text: "Veneno -3" });
    const c = applyEvent(v, { type: "damage", target: 0, amount: 2, blocked: 0, hpLost: 2, hp: 5, fonte }, realContent);
    expect(c.fx[0]).toMatchObject({ text: "-2" });
  });

  it("a carta de status da mão faz o aviso de fim de turno e treme antes do dano", () => {
    const s = createCombat(realContent, { seed: 1, character: "guerreiro", encounter: "goblin" }).state;
    const v = initialView(s);
    const p = applyEvent(v, { type: "cartaDeFimDeTurno", card: { uid: 77, id: "queimadura" } }, realContent);
    expect(p.fx).toEqual([{ type: "cartaPisca", uid: 77 }]);
    expect(avisoDeFimDeTurno(realContent.cards["queimadura"]!)).toBe("Fim do turno: 2 de dano");
    expect(avisoDeFimDeTurno(realContent.cards["corrosao"]!)).toBe("Fim do turno: perde 1 vida");
    expect(avisoDeFimDeTurno(realContent.cards["golpe"]!)).toBeNull();
  });
});
