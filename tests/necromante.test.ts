// Necromante (8ª classe): Almas, Sacrifício, Sangue, aliados temporários, campo de 5/7, Imortalidade, save e hash.
import { describe, expect, it } from "vitest";
import {
  EngineError, createCombat, createProfile, createRun, endTurn, estadoHash, legalActions, playCard, restoreRun, serializeRun, type CombatState, type Modifier,
} from "../src/engine";
import { content as C } from "../src/data";
import { withHand, withStatus } from "./helpers";
const amt = (id: string, i = 0) => (C.cards[id]!.effects[i] as { amount: number }).amount;
const BONUS_CEIFAR = (C.cards["ceifar"]!.effects[0] as { bonus: { amount: number } }).bonus.amount;
const POR_ALMA = (C.cards["apocalipse"]!.effects[0] as { perSoul: number }).perSoul;

const NC = "necromante";
type Ally = CombatState["allies"][number];
const ally = (uid: number, defId: string, over: Partial<Ally> = {}): Ally => {
  const d = C.allies[defId]!;
  return {
    uid, defId, name: d.name, hp: d.maxHp, maxHp: d.maxHp, attack: d.attack, stage: 0, taunt: false, thorns: 0, statuses: {}, noGrowth: true,
    ...(d.temporary !== undefined ? { turns: d.temporary } : {}), ...(d.ignoresBlock ? { ignoresBlock: true } : {}), ...over,
  };
};
function fresh(opts: { allies?: Ally[]; almas?: number; modifiers?: Modifier[]; relics?: string[]; encounter?: string; hp?: number } = {}): CombatState {
  const s = createCombat(C, {
    seed: 5, character: NC, encounter: opts.encounter ?? "dupla-de-goblins", relics: opts.relics ?? [], modifiers: opts.modifiers ?? [], ...(opts.hp ? { hp: opts.hp } : {}),
  }).state;
  s.enemies.forEach((e) => { e.hp = e.maxHp = 999; e.nextAction = "defender"; });
  s.allies.push(...(opts.allies ?? []));
  s.almas = opts.almas ?? 0;
  return s;
}
const play = (s: CombatState, ids: string[], energy = 10, target?: number, sacrificeUid?: number) => playCard(C, withHand(s, ids, energy), 0, target, sacrificeUid);
const esq = (uid: number) => ally(uid, "esqueleto");

describe("dados do Necromante", () => {
  it("94 PV, 3 de energia, 5 cartas, baralho inicial, Lanterna Fantasma, função e dificuldade", () => {
    expect(C.characters[NC]).toMatchObject({ maxHp: 94, maxEnergy: 3, handSize: 5, startingRelic: "lanterna-fantasma", funcao: "Controle e invocação", dificuldade: 2, almas: true });
    const deck = C.characters[NC]!.starterDeck;
    const n = (id: string) => deck.filter((c) => c === id).length;
    expect([deck.length, n("toque-sombrio"), n("manto-de-ossos"), n("erguer-esqueleto"), n("sacrificio")]).toEqual([10, 3, 4, 2, 1]);
  });

  it("é liberado ao chegar ao Ato 2 (vencer o chefe do Ato 1)", () => {
    expect(C.unlocks.find((u) => u.reward.type === "character" && u.reward.ids.includes(NC))).toMatchObject({ id: "chegar-ao-ato-2", condition: { type: "bossDefeated", act: 1 } });
  });

  it("30 cartas (4 iniciais), todas com descrição e versão melhorada com descrição", () => {
    const cards = Object.values(C.cards).filter((c) => c.character === NC && !c.upgradeOf);
    expect(cards).toHaveLength(30);
    expect(cards.filter((c) => c.rarity === "basic")).toHaveLength(4);
    for (const c of cards) {
      expect(c.description, c.id).toBeTruthy();
      expect(C.cards[`${c.id}+`]?.description, c.id).toBeTruthy();
    }
  });

  it("os aliados: Esqueleto 14/5, Cavaleiro Ossudo 24/8 e Espírito do Véu 4/5 (temporário, ignora bloqueio) não crescem; Toque Sombrio causa 8", () => {
    expect(C.allies["esqueleto"]).toMatchObject({ maxHp: 14, attack: 5, noGrowth: true });
    expect(C.allies["cavaleiro-ossudo"]).toMatchObject({ maxHp: 24, attack: 8, noGrowth: true });
    expect(C.allies["espirito-do-veu"]).toMatchObject({ maxHp: 4, attack: 5, temporary: 3, ignoresBlock: true, noGrowth: true });
    expect(C.cards["toque-sombrio"]!.effects[0]).toMatchObject({ type: "damage", amount: 8 });
    expect(C.cards["toque-sombrio+"]!.effects[0]).toMatchObject({ type: "damage", amount: 10 });
  });

  it("os aliados do Necromante não crescem no início do turno (só as plantas do Guardião crescem)", () => {
    let s = play(play(fresh(), ["erguer-esqueleto"], 3).state, ["erguer-esqueleto"], 3).state;
    const antes = s.allies.map((a) => ({ hp: a.maxHp, atk: a.attack, stage: a.stage }));
    expect(antes.length).toBe(2);
    s = endTurn(C, s).state;
    expect(s.allies.map((a) => ({ hp: a.maxHp, atk: a.attack, stage: a.stage }))).toEqual(antes);
  });

  it("tem árvore nova: tronco com 2 talentos e 3 ramos de 7 andares", () => {
    const t = C.progression.talents.filter((x) => x.character === NC);
    expect(t.filter((x) => x.branch === "tronco").map((x) => x.id)).toEqual(["pele-palida", "heranca-sombria"]);
    expect(C.progression.talents.find((x) => x.id === "pele-palida")!.costs).toEqual([1, 1, 1]);
    for (const b of ["ossario", "ceifador", "sangue"]) {
      for (let f = 1; f <= 7; f++) expect(t.filter((x) => x.branch === b && x.floor === f).length, `${b} ${f}`).toBe(f === 1 || f === 7 ? 1 : 2);
    }
  });

  it("começa o combate com 1 Esqueleto e 2 Almas (Lanterna Fantasma)", () => {
    const s = createCombat(C, { seed: 1, character: NC, encounter: "dupla-de-goblins", relics: ["lanterna-fantasma"] }).state;
    expect(s.allies.map((a) => a.defId)).toEqual(["esqueleto"]);
    expect(s.almas).toBe(2);
  });

  it("outras classes não têm Almas", () => {
    const s = createCombat(C, { seed: 1, character: "guardiao", encounter: "dupla-de-goblins" }).state;
    expect(s.almas).toBeUndefined();
    expect("almas" in s).toBe(false);
  });
});

describe("Almas", () => {
  it("inimigo derrotado dá 2 Almas", () => {
    const s = fresh();
    s.enemies[0]!.hp = 5;
    const r = play(s, ["toque-sombrio"], 3, 0);
    expect(r.state.almas).toBe(2);
    expect(r.events.some((e) => e.type === "souls" && e.amount === 2)).toBe(true);
  });

  it("aliado morto por um golpe inimigo dá 1 Alma", () => {
    const s = fresh({ allies: [esq(50)] });
    s.enemies[0]!.nextAction = "golpe";
    s.enemies[0]!.alvoAliado = 50;
    s.enemies[1]!.hp = 0;
    s.allies[0]!.hp = 1; // ferido: o golpe mata
    const r = endTurn(C, s);
    expect(r.state.allies.some((a) => a.uid === 50)).toBe(false);
    expect(r.state.almas).toBeGreaterThanOrEqual(1);
  });

  it("aliado temporário que acaba o tempo não dá Alma", () => {
    let s = fresh({ allies: [ally(50, "espirito-do-veu", { turns: 1 })] });
    s.enemies.forEach((e) => { e.hp = 0; });
    s = JSON.parse(JSON.stringify(s)) as CombatState;
    s.enemies[0]!.hp = 999;
    const r = endTurn(C, s);
    expect(r.state.allies).toHaveLength(0);
    expect(r.state.almas).toBe(0);
    expect(r.events.some((e) => e.type === "allyDeath" && e.cause === "expire")).toBe(true);
  });

  it("Dreno de Vida: com Almas gasta 1 e cura 4; sem Almas faz só o dano", () => {
    const base = fresh({ almas: 3, hp: 40 });
    const com = play(base, ["dreno-de-vida"], 3, 0).state;
    expect(com.almas).toBe(2);
    expect(com.player.hp).toBe(40 + 4);
    const sem = play(fresh({ almas: 0, hp: 40 }), ["dreno-de-vida"], 3, 0).state;
    expect(sem.almas).toBe(0);
    expect(sem.player.hp).toBe(40);
    expect(sem.enemies[0]!.hp).toBe(990);
  });

  it("Ceifar: dano a todos; com 2 Almas gasta 2 e soma o bônus", () => {
    const sem = play(fresh({ almas: 1 }), ["ceifar"], 3).state;
    expect(sem.enemies.map((e) => e.hp)).toEqual([999 - amt("ceifar"), 999 - amt("ceifar")]);
    expect(sem.almas).toBe(1);
    const com = play(fresh({ almas: 2 }), ["ceifar"], 3).state;
    expect(com.enemies.map((e) => e.hp)).toEqual([999 - amt("ceifar") - BONUS_CEIFAR, 999 - amt("ceifar") - BONUS_CEIFAR]);
    expect(com.almas).toBe(0);
  });

  it("Colher Alma: se o alvo morrer, ganha 2 Almas extras (além das 2 do inimigo)", () => {
    const s = fresh();
    s.enemies[0]!.hp = 5;
    expect(play(s, ["colher-alma"], 3, 0).state.almas).toBe(4);
    expect(play(fresh(), ["colher-alma"], 3, 0).state.almas).toBe(0);
  });

  it("Devorar Alma gasta todas as Almas e cura 3 por Alma; Apocalipse causa 4 por Alma a todos", () => {
    const d = play(fresh({ almas: 4, hp: 20 }), ["devorar-alma"], 3).state;
    expect([d.almas, d.player.hp]).toEqual([0, 32]);
    const a = play(fresh({ almas: 3 }), ["apocalipse"], 3).state;
    expect([a.almas, a.enemies[0]!.hp, a.enemies[1]!.hp]).toEqual([0, 999 - 3 * POR_ALMA, 999 - 3 * POR_ALMA]);
    expect(play(fresh({ almas: 0 }), ["apocalipse"], 3).state.enemies[0]!.hp).toBe(999);
  });

  it("Ritual Proibido: perde 3 de vida, ganha 2 Almas, compra 1", () => {
    const s = fresh({ hp: 30 });
    const antes = s.hand.length;
    const r = playCard(C, { ...withHand(s, ["ritual-proibido"], 0), drawPile: s.drawPile }, 0);
    expect([r.state.player.hp, r.state.almas]).toEqual([27, 2]);
    expect(r.state.hand.length).toBe(Math.min(1, s.drawPile.length) + (antes > 0 ? 0 : 0));
  });

  it("Chamar Espírito: só invoca com 2 Almas (e gasta as 2)", () => {
    const sem = play(fresh({ almas: 1 }), ["chamar-espirito"], 3).state;
    expect(sem.allies.some((a) => a.defId === "espirito-do-veu")).toBe(false);
    const com = play(fresh({ almas: 2 }), ["chamar-espirito"], 3).state;
    expect(com.allies.some((a) => a.defId === "espirito-do-veu")).toBe(true);
    expect(com.almas).toBe(0);
  });
});

describe("Sacrifício", () => {
  it("o jogador escolhe o aliado: ele sai do campo, vira 1 Alma e o efeito acontece", () => {
    const s = fresh({ allies: [esq(50), ally(51, "cavaleiro-ossudo")] });
    const r = play(s, ["sacrificio"], 0, undefined, 51);
    expect(r.state.allies.map((a) => a.uid)).toEqual([50]);
    expect(r.state.almas).toBe(1);
    expect(r.state.player.energy).toBe(2);
    expect(r.events.some((e) => e.type === "sacrifice" && e.uid === 51)).toBe(true);
  });

  it("com mais de um aliado, jogar sem escolher o sacrificado é recusado; com um só, vale ele", () => {
    const dois = withHand(fresh({ allies: [esq(50), esq(51)] }), ["sacrificio"], 3);
    expect(() => playCard(C, dois, 0)).toThrow(EngineError);
    const um = playCard(C, withHand(fresh({ allies: [esq(50)] }), ["sacrificio"], 3), 0).state;
    expect(um.allies).toHaveLength(0);
  });

  it("sem aliado em campo, a carta de Sacrifício não pode ser jogada (nem aparece nas jogadas legais)", () => {
    const s = withHand(fresh(), ["sacrificio", "explosao-de-ossos", "corrente-sombria", "toque-sombrio"], 3);
    expect(() => playCard(C, s, 0)).toThrow(/aliado/);
    expect(() => playCard(C, s, 1)).toThrow(/aliado/);
    expect(() => playCard(C, s, 2)).toThrow(/aliado/);
    const legais = legalActions(C, s).filter((a) => a.type === "playCard").map((a) => (a.type === "playCard" ? a.handIndex : -1));
    expect([...new Set(legais)]).toEqual([3]);
  });

  it("as jogadas legais listam um sacrifício para cada aliado", () => {
    const s = withHand(fresh({ allies: [esq(50), esq(51), esq(52)] }), ["sacrificio"], 3);
    const jogadas = legalActions(C, s).filter((a) => a.type === "playCard");
    expect(jogadas.map((a) => (a.type === "playCard" ? a.sacrificeUid : -1))).toEqual([50, 51, 52]);
    for (const a of jogadas) expect(() => playCard(C, s, 0, undefined, a.type === "playCard" ? a.sacrificeUid : undefined)).not.toThrow();
  });

  it("Explosão de Ossos: sacrifica um e causa 11 a todos; Corrente Sombria: todos, 6 de bloqueio por aliado", () => {
    const e = play(fresh({ allies: [esq(50), esq(51)] }), ["explosao-de-ossos"], 3, undefined, 50).state;
    expect(e.enemies.map((x) => x.hp)).toEqual([988, 988]);
    expect(e.allies.map((a) => a.uid)).toEqual([51]);
    const c = play(fresh({ allies: [esq(50), esq(51), esq(52)] }), ["corrente-sombria"], 3).state;
    expect(c.allies).toHaveLength(0);
    expect(c.player.block).toBe(18);
    expect(c.almas).toBe(3);
  });

  it("Coroa Ceifadora: cada sacrifício causa 5 de dano a todos os inimigos", () => {
    const s = withStatus(fresh({ allies: [esq(50), esq(51)] }), "player", "reaperCrown", 1);
    const r = play(s, ["corrente-sombria"], 3).state;
    expect(r.enemies.map((x) => x.hp)).toEqual([989, 989]); // dois sacrifícios
  });

  it("Coleta de Almas: o aliado sacrificado dá 1 Alma extra", () => {
    const s = withStatus(fresh({ allies: [esq(50)] }), "player", "soulCollector", 1);
    expect(play(s, ["sacrificio"], 0, undefined, 50).state.almas).toBe(2);
  });

  it("Primeiro Ritual: o primeiro sacrifício do combate compra 1 carta (só o primeiro)", () => {
    const mods: Modifier[] = [{ type: "firstSacrificeDraw", amount: 1 }];
    const s = fresh({ allies: [esq(50), esq(51)], modifiers: mods });
    s.drawPile = Array.from({ length: 6 }, (_, i) => ({ uid: 700 + i, id: "toque-sombrio" }));
    const a = playCard(C, withHand(s, ["sacrificio", "sacrificio"], 3), 0, undefined, 50);
    expect(a.state.hand.map((c) => c.id)).toEqual(["sacrificio", "toque-sombrio"]);
    const b = playCard(C, a.state, 0, undefined, 51);
    expect(b.state.hand.map((c) => c.id)).toEqual(["toque-sombrio"]);
  });
});

describe("Sangue", () => {
  it("perda de vida ignora o bloqueio e não é dano (não dispara 'dano recebido')", () => {
    const s = withStatus(fresh({ hp: 30 }), "player", "thorns", 3);
    s.player.block = 20;
    const r = play(s, ["lamina-de-sangue"], 3, 0);
    expect(r.state.player.hp).toBe(28);
    expect(r.state.player.block).toBe(20);
    expect(r.state.enemies[0]!.hp).toBe(999 - 15); // Espinhos não dispararam de volta no herói: nada a verificar além do dano da carta
    expect(r.events.some((e) => e.type === "hpLoss" && e.target === "player" && e.amount === 2)).toBe(true);
    expect(r.events.some((e) => e.type === "damage" && e.target === "player")).toBe(false);
  });

  it("só joga se o herói ficar com pelo menos 1 de vida", () => {
    const s = withHand(fresh({ hp: 2 }), ["lamina-de-sangue"], 3);
    expect(() => playCard(C, s, 0, 0)).toThrow(/Vida insuficiente/);
    expect(legalActions(C, s).some((a) => a.type === "playCard")).toBe(false);
    const ok = withHand(fresh({ hp: 3 }), ["lamina-de-sangue"], 3);
    expect(playCard(C, ok, 0, 0).state.player.hp).toBe(1);
    expect(legalActions(C, ok).some((a) => a.type === "playCard")).toBe(true);
  });

  it("a conta soma as perdas de vida da carta (Pacto de Sangue, 6)", () => {
    expect(() => playCard(C, withHand(fresh({ hp: 6 }), ["pacto-de-sangue"], 3), 0)).toThrow(EngineError);
    expect(playCard(C, withHand(fresh({ hp: 7 }), ["pacto-de-sangue"], 3), 0).state.player.hp).toBe(1);
  });

  it("a melhorada cobra 1 de vida a menos", () => {
    for (const id of ["lamina-de-sangue", "ritual-proibido", "pacto-funerario", "pacto-de-sangue"]) {
      const perda = (x: string) => C.cards[x]!.effects.filter((e) => e.type === "loseHp").reduce((n, e) => n + (e as { amount: number }).amount, 0);
      expect(perda(`${id}+`), id).toBe(perda(id) - 1);
    }
  });
});

describe("aliados do Necromante", () => {
  it("campo de 5; com o Senhor dos Mortos, 7; invocar além disso não põe ninguém a mais", () => {
    let s = fresh({ allies: [esq(50), esq(51), esq(52), esq(53)] });
    s = play(s, ["horda"], 3).state; // cabe 1 dos 2
    expect(s.allies).toHaveLength(5);
    const antes = s.allies.map((a) => a.uid);
    s = play(s, ["erguer-esqueleto"], 3).state;
    expect(s.allies.map((a) => a.uid)).toEqual(antes);
    const lord = withStatus(fresh({ allies: [esq(50), esq(51), esq(52), esq(53), esq(54), esq(55)] }), "player", "lordOfDead", 1);
    expect(play(lord, ["horda"], 3).state.allies).toHaveLength(7);
  });

  it("Senhor dos Mortos: +1 de ataque nos aliados em campo e nos novos", () => {
    const r = play(fresh({ allies: [esq(50)] }), ["senhor-dos-mortos"], 3).state;
    expect(r.allies[0]!.attack).toBe(C.allies["esqueleto"]!.attack + 1);
    const novo = play(withStatus(fresh(), "player", "lordOfDead", 1), ["erguer-esqueleto"], 3).state;
    expect(novo.allies.at(-1)!.attack).toBe(C.allies["esqueleto"]!.attack + 1);
  });

  it("Ossos Endurecidos: os novos aliados surgem com +3 de vida", () => {
    const r = play(withStatus(fresh(), "player", "hardenedBones", 1), ["erguer-esqueleto"], 3).state;
    expect(r.allies.at(-1)!.maxHp).toBe(C.allies["esqueleto"]!.maxHp + 3);
  });

  it("não crescem sozinhos no início do turno", () => {
    const s = fresh({ allies: [esq(50)] });
    const r = endTurn(C, s).state;
    const a = r.allies.find((x) => x.uid === 50)!;
    expect([a.maxHp, a.attack, a.stage]).toEqual([C.allies["esqueleto"]!.maxHp, C.allies["esqueleto"]!.attack, 0]);
  });

  it("Espírito do Véu: ataca ignorando o bloqueio e some depois de 3 turnos (sem dar Alma)", () => {
    let s = fresh();
    s.enemies[0]!.block = 50;
    s.enemies[1]!.hp = 0;
    s = play(s, ["legiao-do-veu"], 3).state;
    expect(s.allies.map((a) => a.turns)).toEqual([3, 3, 3]);
    s.enemies[0]!.nextAction = "defender";
    for (let i = 0; i < 3; i++) {
      const antes = s.enemies[0]!.hp;
      s = endTurn(C, s).state;
      expect(s.enemies[0]!.hp, `turno ${i + 1}`).toBe(antes - 3 * C.allies["espirito-do-veu"]!.attack); // 3 espíritos, o bloqueio de 50 não conta
      s.enemies[0]!.block = 50;
      s.enemies[0]!.nextAction = "defender";
      s.hand = [];
    }
    expect(s.allies).toHaveLength(0);
    expect(s.almas).toBe(0);
  });

  it("Exército Eterno: no fim do turno invoca 1 Esqueleto, se houver espaço", () => {
    const s = withStatus(fresh(), "player", "eternalArmy", 1);
    expect(endTurn(C, s).state.allies.filter((a) => a.defId === "esqueleto")).toHaveLength(1);
    const cheio = withStatus(fresh({ allies: [esq(50), esq(51), esq(52), esq(53), esq(54)] }), "player", "eternalArmy", 1);
    expect(endTurn(C, cheio).state.allies).toHaveLength(5);
  });

  it("Ossos Afiados: +2 de ataque neste turno (e some no início do seguinte)", () => {
    const s = play(fresh({ allies: [esq(50)] }), ["ossos-afiados"], 3).state;
    expect(s.player.statuses["sharpenedBones"]).toBe(2);
    s.enemies[1]!.hp = 0;
    const r = endTurn(C, s).state;
    expect(r.enemies[0]!.hp).toBe(999 - C.allies["esqueleto"]!.attack - 2);
    expect(r.player.statuses["sharpenedBones"]).toBeUndefined();
  });

  it("Ceifador: dano por aliado em campo", () => {
    expect(play(fresh({ allies: [esq(50), esq(51), esq(52)] }), ["ceifador"], 3, 0).state.enemies[0]!.hp).toBe(999 - 3 * (C.cards["ceifador"]!.effects[0] as { perAlly: number }).perAlly);
  });

  it("Ressurreição invoca um de cada tipo", () => {
    expect(play(fresh(), ["ressurreicao"], 3).state.allies.map((a) => a.defId)).toEqual(["esqueleto", "cavaleiro-ossudo", "espirito-do-veu"]);
  });

  it("os inimigos sorteiam o alvo entre herói e aliados do Necromante (a mesma regra do Guardião)", () => {
    const s = createCombat(C, { seed: 3, character: NC, encounter: "dupla-de-goblins", relics: ["lanterna-fantasma"] }).state;
    const alvos = new Set<number | undefined>();
    for (let seed = 1; seed <= 40; seed++) {
      const t = createCombat(C, { seed, character: NC, encounter: "dupla-de-goblins", relics: ["lanterna-fantasma"] }).state;
      t.enemies.forEach((e) => alvos.add(e.alvoAliado));
    }
    expect(alvos.has(undefined)).toBe(true);
    expect([...alvos].some((x) => x !== undefined)).toBe(true);
    expect(s.allies).toHaveLength(1);
  });
});

describe("Imortalidade", () => {
  it("uma vez por combate, ao chegar a 0 volta com 1 e sacrifica todos os aliados (que viram Almas)", () => {
    const s = withStatus(fresh({ allies: [esq(50), esq(51)] }), "player", "immortality", 1);
    s.player.hp = 5;
    s.player.block = 0;
    s.enemies[0]!.nextAction = "golpe";
    s.enemies[0]!.alvoAliado = undefined;
    s.enemies[1]!.hp = 0;
    s.enemies[0]!.statuses["strength"] = 100;
    const r = endTurn(C, s);
    expect(r.state.phase).toBe("player");
    expect(r.state.player.hp).toBe(1);
    expect(r.state.allies).toHaveLength(0);
    expect(r.state.almas).toBe(2);
    expect(r.state.modsUsed).toContain("immortality");
  });

  it("na segunda vez que chega a 0, o herói morre", () => {
    const s = withStatus(fresh(), "player", "immortality", 1);
    s.modsUsed.push("immortality");
    s.player.hp = 1;
    s.enemies[0]!.nextAction = "golpe";
    s.enemies[0]!.statuses["strength"] = 100;
    s.enemies[1]!.hp = 0;
    expect(endTurn(C, s).state.phase).toBe("lost");
  });
});

describe("save e hash", () => {
  it("o estado do combate com Almas e aliados temporários vai e volta por JSON, com o mesmo hash", () => {
    const s = play(fresh({ almas: 3, allies: [esq(50)] }), ["legiao-do-veu"], 3).state;
    const volta = JSON.parse(JSON.stringify(s)) as CombatState;
    expect(estadoHash(volta)).toBe(estadoHash(s));
    expect(volta.almas).toBe(3);
    expect(volta.allies.some((a) => a.turns === 3)).toBe(true);
  });

  it("as Almas e os turnos dos aliados entram no hash", () => {
    const s = fresh({ almas: 2 });
    const t = JSON.parse(JSON.stringify(s)) as CombatState;
    t.almas = 3;
    expect(estadoHash(t)).not.toBe(estadoHash(s));
    const u = fresh({ allies: [ally(50, "espirito-do-veu")] });
    const v = JSON.parse(JSON.stringify(u)) as CombatState;
    v.allies[0]!.turns = 2;
    expect(estadoHash(v)).not.toBe(estadoHash(u));
  });

  it("a mesma semente e as mesmas jogadas dão o mesmo hash", () => {
    const a = play(fresh({ allies: [esq(50)] }), ["sacrificio"], 3, undefined, 50).state;
    const b = play(fresh({ allies: [esq(50)] }), ["sacrificio"], 3, undefined, 50).state;
    expect(estadoHash(a)).toBe(estadoHash(b));
  });

  it("a run do Necromante salva e restaura igual", () => {
    const run = createRun(C, { seed: 9, character: NC });
    expect(run.relics).toEqual(["lanterna-fantasma"]);
    expect(run.deck).toHaveLength(10);
    const r = restoreRun(C, serializeRun(run));
    expect(r.ok && r.run).toEqual(run);
  });
});

describe("cartas melhoradas e perfil", () => {
  it("as melhoradas de Poder custam 1 a menos", () => {
    for (const id of ["exercito-eterno", "senhor-dos-mortos", "coroa-ceifadora", "imortalidade"]) {
      expect(C.cards[`${id}+`]!.cost, id).toBe(C.cards[id]!.cost - 1);
    }
  });

  it("os talentos do Necromante valem na run (Toque Firme, Ossos Grossos, Lanterna Viva)", () => {
    const mods: Modifier[] = [
      { type: "cardDamage", card: "toque-sombrio", amount: 1 }, { type: "cardBlock", card: "manto-de-ossos", amount: 1 },
      { type: "relicAmount", relic: "lanterna-fantasma", effect: "gainSouls", amount: 1 },
    ];
    expect(play(fresh({ modifiers: mods }), ["toque-sombrio"], 3, 0).state.enemies[0]!.hp).toBe(999 - amt("toque-sombrio") - 1);
    expect(play(fresh({ modifiers: mods }), ["manto-de-ossos"], 3).state.player.block).toBe(amt("manto-de-ossos") + 1);
    expect(createCombat(C, { seed: 1, character: NC, encounter: "dupla-de-goblins", relics: ["lanterna-fantasma"], modifiers: mods }).state.almas).toBe(3);
    expect(createProfile().talents[NC]).toBeUndefined();
  });
});
