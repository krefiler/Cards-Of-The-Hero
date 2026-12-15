import { describe, expect, it } from "vitest";
import {
  EngineError, buildContent, createCombat, endTurn, getIntent, legalActions, playCard,
  type CombatEvent, type CombatState, type RawContent,
} from "../src/engine";
import { content as real, rawContent } from "../src/data";
import { semDificuldadeBase } from "./helpers";

/** Os números dos inimigos como estão nos dados (sem a dificuldade base). */
const C = semDificuldadeBase(real);

/** Herói com vida de sobra (para só observar o que o inimigo faz). */
function fight(encounter: string, hp = 9999): CombatState {
  return createCombat(C, { seed: 1, character: "guerreiro", encounter, hp, maxHp: hp }).state;
}

/** Encerra `n` turnos e devolve o estado final e todos os eventos. */
function turns(s: CombatState, n: number): { state: CombatState; events: CombatEvent[] } {
  const events: CombatEvent[] = [];
  let state = s;
  for (let i = 0; i < n && state.phase === "player"; i++) {
    const r = endTurn(C, state);
    state = r.state;
    events.push(...r.events);
  }
  return { state, events };
}

const acts = (events: CombatEvent[], enemy = 0) =>
  events.filter((e) => e.type === "enemyAction" && e.enemy === enemy).map((e) => (e as { action: string }).action);
const hpLostByPlayer = (events: CombatEvent[]) =>
  events.filter((e) => e.type === "damage" && e.target === "player").map((e) => (e as { hpLost: number }).hpLost);

describe("dados do Ato 1 conforme o documento", () => {
  const hp = (id: string) => C.enemies[id]!.maxHp;

  it("vida de cada inimigo, elite e chefe", () => {
    expect(["slime-verde", "goblin", "morcego", "esqueleto", "cultista", "goblin-menor", "ogro"].map(hp))
      .toEqual([12, 14, 10, 20, 24, 10, 40]);
    expect(["capitao-esqueleto", "ogro-brutamontes", "mago-sombrio", "rei-ogro"].map(hp)).toEqual([48, 62, 40, 120]);
  });

  it("composição dos encontros e dos grupos fácil e difícil", () => {
    const enemies = (id: string) => C.encounters[id]!.enemies;
    expect(enemies("dupla-de-goblins")).toEqual(["goblin-menor", "goblin-menor"]);
    expect(enemies("morcegos")).toEqual(["morcego", "morcego"]);
    expect(enemies("rei-ogro")).toEqual(["rei-ogro"]);
    expect(C.acts[0]!.easy.flatMap(enemies).sort()).toEqual(["goblin", "morcego", "morcego", "morcego", "slime-verde", "slime-verde"]);
    expect(C.acts[0]!.hard.flatMap(enemies).sort()).toEqual(["cultista", "esqueleto", "goblin-menor", "goblin-menor", "ogro"]);
    expect(C.acts[0]!.elites).toEqual(["capitao-esqueleto", "ogro-brutamontes", "mago-sombrio"]);
    expect(C.acts[0]!.boss).toBe("rei-ogro");
  });

  it("o Guerreiro tem 79 de vida", () => {
    expect(C.characters["guerreiro"]!.maxHp).toBe(79);
  });

  it("recompensas: ouro por tipo de sala e 30% de poção nas lutas comuns", () => {
    expect(C.acts[0]!.gold).toEqual({ normal: [10, 20], elite: [25, 35], boss: [60, 80] });
    expect(C.run.potionChance).toEqual({ normal: 0.3, elite: 0.3, boss: 0 });
    expect(C.run.rarityWeights.boss).toEqual({ common: 0, uncommon: 0, rare: 100 });
    expect(C.run.rarityWeights.elite.rare).toBeGreaterThan(C.run.rarityWeights.normal.rare);
  });
});

describe("ciclos de ações de cada inimigo", () => {
  it.each([
    ["slime-verde", ["golpe", "golpe-viscoso", "golpe", "golpe-viscoso"]],
    ["goblin", ["golpe", "golpe", "defender", "golpe", "golpe", "defender"]],
    ["esqueleto", ["golpe", "fortalecer", "golpe-forte", "golpe", "fortalecer"]],
    ["cultista", ["ritual", "golpe", "golpe", "golpe"]],
    ["ogro", ["pancada", "pancada", "grito", "pancada"]],
    ["capitao-esqueleto", ["guarda", "golpe", "golpe-duplo", "guarda"]],
    ["ogro-brutamontes", ["golpe-brutal", "grito", "golpe-pesado", "golpe-brutal"]],
    ["mago-sombrio", ["enfraquecer", "raio", "queimar", "enfraquecer"]],
    ["rei-ogro", ["golpe", "guarda", "golpe-vulneravel", "golpe"]],
    ["morcegos", ["mordida", "mordida", "mordida"]],
  ])("%s", (encounter, expected) => {
    const { events } = turns(fight(encounter as string), (expected as string[]).length);
    expect(acts(events)).toEqual(expected);
  });

  it("a ação anunciada é sempre a que o inimigo executa em seguida", () => {
    for (const enc of ["slime-verde", "goblin", "esqueleto", "cultista", "ogro", "mago-sombrio", "rei-ogro"]) {
      let s = fight(enc);
      for (let i = 0; i < 8; i++) {
        const announced = s.enemies[0]!.nextAction;
        const r = endTurn(C, s);
        expect(acts(r.events)[0], enc).toBe(announced);
        s = r.state;
      }
    }
  });
});

describe("efeitos de cada ação", () => {
  it("Slime Verde: ataca 5; depois ataca 5 e aplica 1 de Fraco", () => {
    const first = turns(fight("slime-verde"), 1);
    expect(hpLostByPlayer(first.events)).toEqual([5]);
    expect(first.state.player.statuses).toEqual({});
    const second = turns(first.state, 1);
    expect(hpLostByPlayer(second.events)).toEqual([5]);
    expect(second.state.player.statuses).toEqual({ weak: 1 });
  });

  it("Goblin: 6, 6, e depois ganha 5 de bloqueio", () => {
    const { events, state } = turns(fight("goblin"), 3);
    expect(hpLostByPlayer(events)).toEqual([6, 6]);
    expect(state.enemies[0]!.block).toBe(5);
  });

  it("Dupla de Goblins: cada um tem 10 de vida e age separadamente", () => {
    const s = fight("dupla-de-goblins");
    expect(s.enemies.map((e) => e.hp)).toEqual([10, 10]);
    const { events } = turns(s, 1);
    expect(acts(events, 0)).toEqual(["golpe"]);
    expect(acts(events, 1)).toEqual(["golpe"]);
    expect(hpLostByPlayer(events)).toEqual([6, 6]);
  });

  it("Morcego: ataca 3 duas vezes", () => {
    const { events } = turns(fight("morcegos"), 1);
    expect(hpLostByPlayer(events)).toEqual([3, 3, 3, 3]); // dois morcegos, dois golpes cada
  });

  it("Esqueleto: 7, ganha 2 de Força, depois 8 (+2 de Força)", () => {
    const { events, state } = turns(fight("esqueleto"), 3);
    expect(hpLostByPlayer(events)).toEqual([7, 10]);
    expect(state.enemies[0]!.statuses).toEqual({ strength: 2 });
  });

  it("Cultista: o 1º turno é o Ritual; depois ataca 5 e a Força cresce 1 por turno", () => {
    const first = turns(fight("cultista"), 1);
    expect(hpLostByPlayer(first.events)).toEqual([]);
    expect(first.state.enemies[0]!.statuses).toEqual({ ritual: 1, strength: 1 });
    expect(getIntent(C, first.state, 0).damage).toBe(6);
    const rest = turns(first.state, 3);
    expect(hpLostByPlayer(rest.events)).toEqual([6, 7, 8]);
    expect(rest.state.enemies[0]!.statuses).toEqual({ ritual: 1, strength: 4 });
  });

  it("Ogro: 12, 12 e o grito dá 2 de Força (o ataque seguinte é 14)", () => {
    const { events, state } = turns(fight("ogro"), 4);
    expect(hpLostByPlayer(events)).toEqual([12, 12, 14]);
    expect(state.enemies[0]!.statuses).toEqual({ strength: 2 });
  });

  it("Capitão Esqueleto: 12 de bloqueio, ataca 10, ataca 6 duas vezes", () => {
    const first = turns(fight("capitao-esqueleto"), 1);
    expect(first.state.enemies[0]!.block).toBe(12);
    const rest = turns(first.state, 2);
    expect(hpLostByPlayer(rest.events)).toEqual([10, 6, 6]);
  });

  it("Ogro Brutamontes: 16, ganha 3 de Força, depois 10 (+3) e aplica 2 de Vulnerável", () => {
    const { events, state } = turns(fight("ogro-brutamontes"), 3);
    expect(hpLostByPlayer(events)).toEqual([16, 13]);
    expect(state.player.statuses).toEqual({ vulnerable: 2 });
    expect(state.enemies[0]!.statuses).toEqual({ strength: 3 });
  });

  it("Mago Sombrio: aplica 2 de Fraco, ataca 8 e põe 2 Queimaduras na pilha de compra", () => {
    const s = fight("mago-sombrio");
    const a = turns(s, 1);
    expect(a.state.player.statuses).toEqual({ weak: 2 });
    const b = turns(a.state, 1);
    expect(hpLostByPlayer(b.events)).toEqual([8]);
    const drawBefore = b.state.drawPile.length;
    const c = turns(b.state, 1);
    expect(c.events.filter((e) => e.type === "addCard")).toHaveLength(2);
    // Os 5 da nova mão saíram da pilha; as 2 Queimaduras entraram nela (ou já foram compradas).
    const burns = [...c.state.drawPile, ...c.state.hand, ...c.state.discardPile].filter((x) => x.id === "queimadura");
    expect(burns).toHaveLength(2);
    expect(drawBefore).toBeGreaterThanOrEqual(0);
  });

  it("a intenção anunciada mostra o dano final (Força do inimigo e Fraco do jogador entram na conta)", () => {
    let s = turns(fight("esqueleto"), 2).state; // agora com 2 de Força, próximo: golpe-forte 8
    expect(getIntent(C, s, 0)).toMatchObject({ action: "golpe-forte", damage: 10, hits: 1, kind: "attack" });
    s = JSON.parse(JSON.stringify(s)) as CombatState;
    s.enemies[0]!.statuses["weak"] = 1;
    expect(getIntent(C, s, 0).damage).toBe(7); // (8+2) × 0,75
  });
});

describe("Queimadura (carta de estado)", () => {
  const withBurns = (n: number, o: { block?: number; statuses?: Record<string, number> } = {}) => {
    const s = fight("goblin");
    s.hand = Array.from({ length: n }, (_, i) => ({ uid: 9000 + i, id: "queimadura" }));
    s.player.block = o.block ?? 0;
    Object.assign(s.player.statuses, o.statuses);
    s.enemies[0]!.nextAction = "defender"; // o goblin não ataca neste turno
    return s;
  };

  it("é injogável: o motor recusa e não aparece nas ações legais", () => {
    const s = withBurns(1);
    expect(() => playCard(C, s, 0)).toThrow(/injogável/);
    expect(legalActions(C, s).some((a) => a.type === "playCard")).toBe(false);
  });

  it("cada Queimadura na mão no fim do turno causa 2 de dano", () => {
    const { state } = turns(withBurns(3), 1);
    expect(state.player.hp).toBe(9999 - 6);
  });

  it("o bloqueio absorve o dano da Queimadura", () => {
    const { state } = turns(withBurns(2, { block: 3 }), 1);
    expect(state.player.hp).toBe(9999 - 1); // 4 de dano, 3 bloqueados
  });

  it("ignora Força e Vulnerável (dano direto): sempre 2", () => {
    const { state } = turns(withBurns(1, { statuses: { vulnerable: 3, strength: 9 } }), 1);
    expect(state.player.hp).toBe(9999 - 2);
  });

  it("queimadura no descarte ou na pilha de compra não causa dano", () => {
    const s = withBurns(0);
    s.discardPile.push({ uid: 9100, id: "queimadura" });
    s.drawPile.push({ uid: 9101, id: "queimadura" });
    const { events } = turns(s, 1);
    expect(events.some((e) => e.type === "damage" && e.target === "player")).toBe(false);
  });

  it("depois do dano, a Queimadura vai para o descarte (não some nem fica na mão)", () => {
    const { state } = turns(withBurns(2), 1);
    expect(state.discardPile.filter((c) => c.id === "queimadura")).toHaveLength(2);
    expect(state.hand.some((c) => c.id === "queimadura")).toBe(false);
  });

  it("perder vida pela Queimadura dispara 'ao perder vida' (Dor Fortalece)", () => {
    const { state } = turns(withBurns(2, { statuses: { pain: 1 } }), 1);
    expect(state.player.statuses["strength"]).toBe(2);
  });

  it("não suja o baralho da run: só existe dentro da luta", () => {
    const s = turns(fight("mago-sombrio"), 6).state;
    const deck = C.characters["guerreiro"]!.starterDeck;
    expect(deck.includes("queimadura")).toBe(false);
    expect([...s.hand, ...s.drawPile, ...s.discardPile].some((c) => c.id === "queimadura")).toBe(true);
  });

  it("nunca aparece como carta de recompensa", () => {
    const pool = Object.values(C.cards).filter((c) => c.rarity !== "basic" && c.type !== "status" && !c.upgradeOf);
    expect(pool.some((c) => c.id === "queimadura")).toBe(false);
  });
});

describe("adicionar cartas durante a luta (addCard)", () => {
  it("a pilha de compra recebe as cartas em posições sorteadas pela semente (reproduzível)", () => {
    const run = (seed: number) => {
      const s = createCombat(C, { seed, character: "guerreiro", encounter: "mago-sombrio" }).state;
      s.enemies[0]!.nextAction = "queimar";
      return endTurn(C, s).events.filter((e) => e.type === "addCard").length && JSON.stringify(endTurn(C, s).state.drawPile);
    };
    expect(run(3)).toBe(run(3));
    const positions = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) {
      const s = createCombat(C, { seed, character: "guerreiro", encounter: "mago-sombrio" }).state;
      s.enemies[0]!.nextAction = "queimar";
      s.drawPile = Array.from({ length: 20 }, (_, i) => ({ uid: 700 + i, id: "golpe" }));
      s.discardPile = [];
      s.hand = [];
      // o jogador já está com a mão vazia; a pilha só muda pelo addCard e pela compra do próximo turno
      const r = endTurn(C, s);
      const all = [...r.state.hand, ...r.state.drawPile];
      positions.add(all.findIndex((c) => c.id === "queimadura"));
    }
    expect(positions.size).toBeGreaterThan(3);
  });

  it("com a mão cheia (cartas retidas), o que iria para a mão vai para o descarte", () => {
    const raw = JSON.parse(JSON.stringify(rawContent)) as RawContent;
    raw.enemies.find((e) => e.id === "goblin")!.actions[0]!.effects = [{ type: "addCard", card: "queimadura", count: 1, to: "hand" }];
    const c2 = buildContent(raw);
    const s = createCombat(c2, { seed: 1, character: "guerreiro", encounter: "goblin", hp: 9999, maxHp: 9999 }).state;
    s.hand = Array.from({ length: 10 }, (_, i) => ({ uid: 9000 + i, id: "postura-firme" })); // Reter: a mão continua cheia
    s.enemies[0]!.nextAction = "golpe";
    const add = endTurn(c2, s).events.find((e) => e.type === "addCard");
    expect(add).toMatchObject({ type: "addCard", pile: "discardPile" });
  });
});

describe("Morcego foge", () => {
  const withHp = (encounter: string, hps: number[]) => {
    const s = fight(encounter);
    hps.forEach((h, i) => (s.enemies[i]!.hp = h));
    return s;
  };

  it("sozinho e com pouca vida (abaixo de 50%): foge no início do turno, sem atacar", () => {
    const s = withHp("morcegos", [0, 4]);
    const { state, events } = turns(s, 1);
    expect(events).toContainEqual({ type: "flee", enemy: 1 });
    expect(acts(events, 1)).toEqual([]);
    expect(state.player.hp).toBe(9999);
    expect(state.enemies[1]!.hp).toBe(0);
    expect(events.some((e) => e.type === "death")).toBe(false); // fugir não é morrer
    expect(state.phase).toBe("won");
  });

  it("com exatamente 50% da vida ainda não foge (é 'abaixo')", () => {
    const { events } = turns(withHp("morcegos", [0, 5]), 1);
    expect(events.some((e) => e.type === "flee")).toBe(false);
    expect(acts(events, 1)).toEqual(["mordida"]);
  });

  it("sozinho mas com a vida cheia, luta", () => {
    const { events } = turns(withHp("morcegos", [0, 10]), 1);
    expect(events.some((e) => e.type === "flee")).toBe(false);
  });

  it("acompanhado não foge, mesmo ferido", () => {
    const { events } = turns(withHp("morcegos", [3, 3]), 1);
    expect(events.some((e) => e.type === "flee")).toBe(false);
    expect(acts(events, 0)).toEqual(["mordida"]);
    expect(acts(events, 1)).toEqual(["mordida"]);
  });

  it("quando o outro morre, o morcego ferido foge no turno seguinte", () => {
    let s = withHp("slime-e-morcego", [12, 4]);
    s.hand = [{ uid: 9000, id: "pancada" }];
    s.player.energy = 5;
    s = playCard(C, s, 0, 0).state; // pancada (14) mata o slime
    expect(s.enemies[0]!.hp).toBe(0);
    const { events, state } = turns(s, 1);
    expect(events).toContainEqual({ type: "flee", enemy: 1 });
    expect(state.phase).toBe("won");
  });

  it("quem fugiu não pode mais ser alvo", () => {
    let s = withHp("slime-e-morcego", [12, 4]);
    s.hand = [{ uid: 9000, id: "pancada" }, { uid: 9001, id: "golpe" }];
    s.player.energy = 5;
    s = playCard(C, s, 0, 0).state;
    s = turns(s, 1).state; // o morcego fugiu e o combate acabou
    expect(() => playCard(C, s, 0, 1)).toThrow(EngineError);
  });
});

describe("Rei Ogro: chefe em duas fases", () => {
  const boss = () => {
    const s = fight("rei-ogro");
    s.hand = [{ uid: 9000, id: "golpe" }, { uid: 9001, id: "golpe" }, { uid: 9002, id: "pancada" }];
    s.player.energy = 9;
    return s;
  };
  const hit = (s: CombatState, index = 0) => playCard(C, s, index, 0);

  it("fase 1: ataca 14, ganha 8 de bloqueio, ataca 10 e aplica 1 de Vulnerável", () => {
    const first = turns(boss(), 3);
    expect(hpLostByPlayer(first.events)).toEqual([14, 10]);
    expect(first.state.player.statuses).toEqual({ vulnerable: 1 });
    expect(first.state.enemies[0]!.phase).toBe(0);
  });

  it("não muda de fase com 50% da vida ou mais", () => {
    const s = boss();
    s.enemies[0]!.hp = 66;
    const r = hit(s); // golpe: 66 → 60 (exatamente 50%: ainda não)
    expect(r.events.some((e) => e.type === "phase")).toBe(false);
    expect(r.state.enemies[0]!.phase).toBe(0);
  });

  it("abaixo de 50%: a fase muda no meio do combate e a nova intenção é anunciada na hora", () => {
    const s = boss();
    s.enemies[0]!.hp = 64;
    expect(s.enemies[0]!.nextAction).toBe("golpe");
    const r = hit(s); // 64 → 59
    const kinds = r.events.map((e) => e.type);
    expect(kinds).toContain("phase");
    expect(kinds.indexOf("phase")).toBeGreaterThan(kinds.indexOf("damage"));
    expect(r.events).toContainEqual({ type: "phase", enemy: 0, phase: 1 });
    expect(r.events).toContainEqual({ type: "intent", enemy: 0, action: "furia" });
    expect(r.state.enemies[0]!.nextAction).toBe("furia");
    expect(getIntent(C, r.state, 0).kind).toBe("buff");
  });

  it("fase 2: ganha 3 de Força, depois 8 três vezes duas vezes e um golpe de 20, em ciclo de 3 turnos (com a Força)", () => {
    let s = boss();
    s.enemies[0]!.hp = 64;
    s = hit(s).state; // entra na fase 2
    const { events, state } = turns(s, 7);
    expect(acts(events)).toEqual(["furia", "rajada", "rajada", "golpe-demolidor", "rajada", "rajada", "golpe-demolidor"]);
    expect(state.enemies[0]!.statuses).toEqual({ strength: 3 });
    // rajada: 3 golpes de 8+3; golpe-demolidor: 20+3
    expect(hpLostByPlayer(events)).toEqual([11, 11, 11, 11, 11, 11, 23, 11, 11, 11, 11, 11, 11, 23]);
  });

  it("a fase só muda uma vez, mesmo com a vida cada vez mais baixa", () => {
    let s = boss();
    s.enemies[0]!.hp = 64;
    s = hit(s).state;
    s.enemies[0]!.hp = 10;
    const r = hit(s, 0);
    expect(r.events.some((e) => e.type === "phase")).toBe(false);
    expect(r.state.enemies[0]!.phase).toBe(1);
  });

  it("um golpe que mata o chefe não troca de fase", () => {
    const s = boss();
    s.enemies[0]!.hp = 10;
    s.hand = [{ uid: 9000, id: "pancada" }];
    const r = hit(s);
    expect(r.state.phase).toBe("won");
    expect(r.events.some((e) => e.type === "phase")).toBe(false);
  });

  it("a Sublimação não tira vida, então não muda a fase; com vida menor ou igual a ela, o chefe sublima no fim do turno", () => {
    const s = boss();
    s.enemies[0]!.hp = 70;
    s.enemies[0]!.statuses["poison"] = 20;
    const { events, state } = turns(s, 1);
    expect(events.some((e) => e.type === "phase")).toBe(false);
    expect(state.enemies[0]!.hp).toBe(70);
    const s2 = boss();
    s2.enemies[0]!.hp = 70;
    s2.enemies[0]!.statuses["poison"] = 70;
    expect(turns(s2, 1).state.phase).toBe("won");
  });

  it("depois do Rei Ogro cair, o combate termina em vitória", () => {
    const s = boss();
    s.enemies[0]!.hp = 5;
    s.hand = [{ uid: 9000, id: "pancada" }];
    expect(hit(s).state.phase).toBe("won");
  });
});

describe("Ritual", () => {
  it("no fim do turno do dono, soma Força igual ao contador", () => {
    const s = fight("goblin");
    s.enemies[0]!.statuses["ritual"] = 2;
    s.enemies[0]!.nextAction = "defender";
    const a = turns(s, 1).state;
    expect(a.enemies[0]!.statuses["strength"]).toBe(2);
    a.enemies[0]!.nextAction = "defender";
    expect(turns(a, 1).state.enemies[0]!.statuses["strength"]).toBe(4);
  });

  it("no jogador também funciona (no fim do turno dele)", () => {
    const s = fight("goblin");
    s.player.statuses["ritual"] = 1;
    s.enemies[0]!.nextAction = "defender";
    expect(turns(s, 1).state.player.statuses["strength"]).toBe(1);
  });
});

describe("validação dos dados novos", () => {
  const bad = (fn: (r: RawContent) => void) => () => {
    const raw = JSON.parse(JSON.stringify(rawContent)) as RawContent;
    fn(raw);
    buildContent(raw);
  };
  const enemy = (r: RawContent, id: string) => r.enemies.find((e) => e.id === id)!;

  it("aceita os dados do jogo", () => {
    expect(bad(() => undefined)).not.toThrow();
  });

  it("fases: limite entre 0 e 1, decrescente, e ações que existam", () => {
    expect(bad((r) => { enemy(r, "rei-ogro").phases![0]!.whenHpBelow = 1.2; })).toThrow(/fase 2/);
    expect(bad((r) => { enemy(r, "rei-ogro").phases![0]!.whenHpBelow = 0; })).toThrow(/fase 2/);
    expect(bad((r) => {
      const e = enemy(r, "rei-ogro");
      e.phases!.push({ whenHpBelow: 0.7, behavior: e.phases![0]!.behavior });
    })).toThrow(/decrescentes/);
    expect(bad((r) => { (enemy(r, "rei-ogro").phases![0]!.behavior as { order: string[] }).order = ["nada"]; })).toThrow(/"nada"/);
  });

  it("intro do ciclo precisa de ações que existam", () => {
    expect(bad((r) => { (enemy(r, "cultista").behavior as { intro?: string[] }).intro = ["nada"]; })).toThrow(/"nada"/);
  });

  it("fuga: fração entre 0 e 1", () => {
    expect(bad((r) => { enemy(r, "morcego").flee = { hpBelow: 0 }; })).toThrow(/flee/);
    expect(bad((r) => { enemy(r, "morcego").flee = { hpBelow: 1.5 }; })).toThrow(/flee/);
  });

  it("addCard: a carta precisa existir e count/to precisam ser válidos", () => {
    const burn = (r: RawContent) => enemy(r, "mago-sombrio").actions.find((a) => a.id === "queimar")!.effects[0] as { card: string; count: number; to: string };
    expect(bad((r) => { burn(r).card = "nada"; })).toThrow(/nada/);
    expect(bad((r) => { burn(r).count = 0; })).toThrow(/count/);
    expect(bad((r) => { burn(r).to = "lua"; })).toThrow(/"to"/);
  });

  it("carta de estado precisa ser injogável; injogável pode não ter efeitos", () => {
    expect(bad((r) => {
      const c = r.cards.find((x) => x.id === "queimadura")!;
      c.keywords = [];
      c.effects = [{ type: "block", amount: 1 }];
    })).toThrow(/injogável/);
    expect(bad((r) => { r.cards.find((c) => c.id === "golpe")!.keywords = ["unplayable"]; r.cards.find((c) => c.id === "golpe")!.effects = []; })).not.toThrow();
  });
});
