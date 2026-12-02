import { describe, expect, it } from "vitest";
import {
  EngineError, buildContent, claimCard, claimPotion, discardPotion, combatOptions, continueRun, createCombat, createRun, endTurn,
  finishCombat, nextEncounter, playCard, removeCard, skipCard, upgradeCard, upgradedId,
  type CombatState, type RawContent, type RunState,
} from "../src/engine";
import { content } from "../src/data";
import { runBotCombat, runBotRun } from "../src/tools/bot";
import { testRaw } from "./helpers";

const newRun = (seed = 1) => createRun(content, { seed, character: "guerreiro" });

/** Uma luta ganha de verdade pelo robô, devolvendo a run já na fase de recompensa. */
function winFight(run: RunState): RunState {
  const opts = combatOptions(content, run);
  const fight = runBotCombat(content, opts);
  expect(fight.result).toBe("won");
  return finishCombat(content, run, fight.state, opts.encounter);
}

const fakeEnd = (hp: number, phase: "won" | "lost"): CombatState => {
  const s = createCombat(content, { seed: 1, character: "guerreiro", encounter: "goblin-solo" }).state;
  return { ...s, phase, player: { ...s.player, hp } };
};

describe("início da run", () => {
  it("começa com o baralho inicial, vida cheia e 99 de ouro", () => {
    const run = newRun();
    expect(run.deck).toHaveLength(10);
    expect(new Set(run.deck.map((c) => c.uid)).size).toBe(10);
    expect([run.hp, run.maxHp, run.gold, run.phase, run.fights]).toEqual([80, 80, 99, "combat", 0]);
  });

  it("personagem desconhecido é recusado", () => {
    expect(() => createRun(content, { seed: 1, character: "x" })).toThrow(EngineError);
  });

  it("o estado da run é JSON puro", () => {
    const run = newRun();
    expect(JSON.parse(JSON.stringify(run))).toEqual(run);
  });
});

describe("combate dentro da run", () => {
  it("usa o baralho e a vida atuais, e a semente é estável por luta", () => {
    const run = { ...newRun(7), hp: 33, maxHp: 80 };
    const a = combatOptions(content, run);
    expect(a).toMatchObject({ hp: 33, maxHp: 80, character: "guerreiro", encounter: "goblin-solo" });
    expect(a.deck).toEqual(run.deck.map((c) => c.id));
    expect(combatOptions(content, run).seed).toBe(a.seed);
    expect(combatOptions(content, { ...run, fights: 1 }).seed).not.toBe(a.seed);
    const { state } = createCombat(content, a);
    expect([state.player.hp, state.player.maxHp]).toEqual([33, 80]);
  });

  it("a sequência de lutas vem dos dados", () => {
    const run = newRun();
    expect(nextEncounter(content, run)).toBe("goblin-solo");
    expect(nextEncounter(content, { ...run, fights: 1 })).toBe("duo-inicial");
    expect(nextEncounter(content, { ...run, fights: 2 })).toBe("goblin-solo");
  });

  it("a vida perdida na luta persiste na run", () => {
    const run = finishCombat(content, newRun(), fakeEnd(52, "won"), "goblin-solo");
    expect(run.hp).toBe(52);
    expect(run.phase).toBe("reward");
    expect(run.fights).toBe(1);
  });

  it("a derrota termina a run e não dá recompensa", () => {
    const run = finishCombat(content, newRun(), fakeEnd(0, "lost"), "goblin-solo");
    expect(run.phase).toBe("dead");
    expect(run.reward).toBeNull();
    expect(run.gold).toBe(99);
    expect(() => combatOptions(content, run)).toThrow(/fase/);
  });

  it("não fecha um combate que ainda está em andamento", () => {
    const s = createCombat(content, { seed: 1, character: "guerreiro", encounter: "goblin-solo" }).state;
    expect(() => finishCombat(content, newRun(), s, "goblin-solo")).toThrow(/terminou/);
  });

  it("não altera a run recebida", () => {
    const run = newRun();
    const snapshot = JSON.stringify(run);
    finishCombat(content, run, fakeEnd(70, "won"), "goblin-solo");
    expect(JSON.stringify(run)).toBe(snapshot);
  });
});

describe("recompensa de luta", () => {
  const rewardFor = (seed: number) => finishCombat(content, newRun(seed), fakeEnd(80, "won"), "goblin-solo");

  it("dá ouro dentro da faixa e soma ao total", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const run = rewardFor(seed);
      expect(run.reward!.gold).toBeGreaterThanOrEqual(10);
      expect(run.reward!.gold).toBeLessThanOrEqual(20);
      expect(run.gold).toBe(99 + run.reward!.gold);
    }
  });

  it("oferece 3 cartas distintas, que não são básicas nem melhoradas", () => {
    for (let seed = 1; seed <= 100; seed++) {
      const { cards } = rewardFor(seed).reward!;
      expect(cards).toHaveLength(3);
      expect(new Set(cards).size).toBe(3);
      for (const id of cards) {
        const def = content.cards[id]!;
        expect(def.rarity).not.toBe("basic");
        expect(def.upgradeOf).toBeUndefined();
      }
    }
  });

  it("é reproduzível: mesma semente, mesma recompensa", () => {
    expect(rewardFor(9)).toEqual(rewardFor(9));
    const variety = new Set(Array.from({ length: 30 }, (_, i) => rewardFor(i + 1).reward!.cards.join()));
    expect(variety.size).toBeGreaterThan(10);
  });

  it("a raridade segue os pesos: comuns dominam, raras são raras", () => {
    const count = { common: 0, uncommon: 0, rare: 0 } as Record<string, number>;
    for (let seed = 1; seed <= 400; seed++) {
      for (const id of rewardFor(seed).reward!.cards) count[content.cards[id]!.rarity]!++;
    }
    expect(count["common"]!).toBeGreaterThan(count["uncommon"]!);
    expect(count["uncommon"]!).toBeGreaterThan(count["rare"]!);
    expect(count["rare"]!).toBeGreaterThan(0);
  });

  it("elite e chefe usam as faixas e pesos próprios", () => {
    // Conteúdo real, com dois encontros extras marcados como elite e chefe.
    const real = JSON.parse(JSON.stringify({
      cards: Object.values(content.cards).filter((c) => !c.upgradeOf).map((c) => c), enemies: Object.values(content.enemies),
      characters: Object.values(content.characters), encounters: [...Object.values(content.encounters),
        { id: "elite", enemies: ["goblin-batedor"], kind: "elite" }, { id: "boss", enemies: ["lodo-verde"], kind: "boss" }],
      potions: Object.values(content.potions), run: content.run,
    })) as RawContent;
    const c2 = buildContent(real);
    const win = fakeEnd(80, "won");
    for (let seed = 1; seed <= 40; seed++) {
      const run = createRun(c2, { seed, character: "guerreiro" });
      const e = finishCombat(c2, run, win, "elite").reward!;
      expect(e.gold).toBeGreaterThanOrEqual(25);
      expect(e.gold).toBeLessThanOrEqual(35);
      const b = finishCombat(c2, run, win, "boss").reward!;
      expect(b.gold).toBeGreaterThanOrEqual(95);
      expect(b.cards.every((id) => c2.cards[id]!.rarity !== "common")).toBe(true); // peso 0 no chefe
    }
  });

  it("com poucas cartas no pool, oferece só o que existe", () => {
    const raw = JSON.parse(JSON.stringify(testRaw)) as RawContent;
    raw.cards = raw.cards.map((c, i) => (i < 2 ? c : { ...c, rarity: "common" as const }));
    const c2 = buildContent({ ...raw, run: { ...raw.run, choices: 50 } });
    const run = createRun(c2, { seed: 1, character: "hero" });
    const win = { ...fakeEnd(50, "won") };
    const r = finishCombat(c2, run, win, "one").reward!;
    expect(r.cards.length).toBe(raw.cards.length - 2);
    expect(new Set(r.cards).size).toBe(r.cards.length);
  });
});

describe("escolher ou pular", () => {
  const atReward = () => finishCombat(content, newRun(3), fakeEnd(80, "won"), "goblin-solo");

  it("escolher leva a carta ao baralho (com uid novo) e abre o intervalo", () => {
    const run = atReward();
    const id = run.reward!.cards[1]!;
    const next = claimCard(run, 1);
    expect(next.deck).toHaveLength(11);
    expect(next.deck.at(-1)).toEqual({ uid: 11, id });
    expect(next.reward).toMatchObject({ resolved: true, picked: id });
    expect(next.phase).toBe("interlude");
    expect(run.deck).toHaveLength(10); // a original não mudou
  });

  it("pular não muda o baralho e também avança", () => {
    const next = skipCard(atReward());
    expect(next.deck).toHaveLength(10);
    expect(next.reward!.picked).toBeNull();
    expect(next.phase).toBe("interlude");
  });

  it("não dá para escolher duas vezes, nem uma carta que não existe", () => {
    const run = atReward();
    expect(() => claimCard(run, 3)).toThrow(/Não há carta/);
    expect(() => claimCard(run, -1)).toThrow(EngineError);
    expect(() => claimCard(claimCard(run, 0), 0)).toThrow(/fase/);
    expect(() => skipCard(skipCard(run))).toThrow(/fase/);
  });

  it("só existe recompensa depois de vencer", () => {
    expect(() => claimCard(newRun(), 0)).toThrow(/fase/);
    expect(() => skipCard(newRun())).toThrow(/fase/);
  });
});

describe("melhorar", () => {
  const atInterlude = () => skipCard(finishCombat(content, newRun(3), fakeEnd(80, "won"), "goblin-solo"));
  const uidOf = (run: RunState, id: string) => run.deck.find((c) => c.id === id)!.uid;

  it("troca a carta por `<id>+`, mantendo o uid", () => {
    const run = atInterlude();
    const uid = uidOf(run, "golpe");
    const next = upgradeCard(content, run, uid);
    expect(next.deck.find((c) => c.uid === uid)!.id).toBe("golpe+");
    expect(next.deck).toHaveLength(10);
    expect(next.interludeUsed).toBe(true);
    expect(run.deck.find((c) => c.uid === uid)!.id).toBe("golpe"); // original intacta
  });

  it("a versão melhorada é marcada com + e é realmente melhor", () => {
    const base = content.cards["golpe"]!;
    const up = content.cards["golpe+"]!;
    expect(up.name).toBe("Golpe+");
    expect(up.upgradeOf).toBe("golpe");
    expect(up.effects).toEqual([{ type: "damage", amount: 9 }]);
    expect(base.effects).toEqual([{ type: "damage", amount: 6 }]);
  });

  it("não melhora duas vezes a mesma carta nem usa o intervalo duas vezes", () => {
    const run = atInterlude();
    const once = upgradeCard(content, run, uidOf(run, "golpe"));
    expect(() => upgradeCard(content, once, uidOf(once, "defesa"))).toThrow(/já foi usado/);
    const twice = { ...once, interludeUsed: false };
    expect(() => upgradeCard(content, twice, uidOf(twice, "golpe+"))).toThrow(/não pode ser melhorada/);
  });

  it("recusa carta fora do baralho e fase errada", () => {
    expect(() => upgradeCard(content, atInterlude(), 999)).toThrow(/não está/);
    expect(() => upgradeCard(content, newRun(), 1)).toThrow(/fase/);
  });

  it("upgradedId só existe para cartas-base que têm melhoria", () => {
    expect(upgradedId(content, "golpe")).toBe("golpe+");
    expect(upgradedId(content, "golpe+")).toBeNull();
    expect(upgradedId(content, "nada")).toBeNull();
  });

  it("a carta melhorada vale na luta seguinte: Golpe+ causa 9", () => {
    const { state } = createCombat(content, { seed: 1, character: "guerreiro", encounter: "goblin-solo", deck: ["golpe+"] });
    const r = playCard(content, state, 0, 0);
    expect(r.state.enemies[0]!.hp).toBe(20 - 9);
  });
});

describe("remover", () => {
  const atInterlude = () => skipCard(finishCombat(content, newRun(3), fakeEnd(80, "won"), "goblin-solo"));

  it("tira a carta do baralho", () => {
    const run = atInterlude();
    const next = removeCard(run, 1);
    expect(next.deck).toHaveLength(9);
    expect(next.deck.some((c) => c.uid === 1)).toBe(false);
    expect(next.interludeUsed).toBe(true);
    expect(run.deck).toHaveLength(10);
  });

  it("não deixa o baralho vazio, nem remove carta que não existe", () => {
    const run = { ...atInterlude(), deck: [{ uid: 1, id: "golpe" }] };
    expect(() => removeCard(run, 1)).toThrow(/vazio/);
    expect(() => removeCard(atInterlude(), 999)).toThrow(/não está/);
  });

  it("só uma melhoria OU remoção por intervalo", () => {
    const run = removeCard(atInterlude(), 1);
    expect(() => removeCard(run, 2)).toThrow(/já foi usado/);
    expect(() => upgradeCard(content, run, 3)).toThrow(/já foi usado/);
  });
});

describe("continuar", () => {
  it("volta ao combate, libera o intervalo seguinte e mantém o baralho", () => {
    const run = claimCard(finishCombat(content, newRun(3), fakeEnd(60, "won"), "goblin-solo"), 0);
    const next = continueRun(removeCard(run, 1));
    expect(next.phase).toBe("combat");
    expect(next.reward).toBeNull();
    expect(next.interludeUsed).toBe(false);
    expect(next.deck).toHaveLength(10); // +1 da recompensa, -1 da remoção
    expect(next.hp).toBe(60);
    expect(() => continueRun(next)).toThrow(/fase/);
  });
});

describe("run completa com o robô", () => {
  it("é reproduzível ponta a ponta (mesma semente, mesma run)", () => {
    const a = runBotRun(content, 11, 4);
    const b = runBotRun(content, 11, 4);
    expect(a.run).toEqual(b.run);
    expect(JSON.parse(JSON.stringify(a.run))).toEqual(a.run);
  });

  it("o baralho cresce e melhora ao longo das lutas, e a vida persiste", () => {
    const { run, fights } = runBotRun(content, 5, 3);
    expect(fights).toBeGreaterThanOrEqual(1);
    if (run.phase === "combat") {
      expect(run.deck.length).toBe(10 + fights);
      expect(run.deck.filter((c) => c.id.endsWith("+")).length).toBeGreaterThanOrEqual(fights);
      expect(run.gold).toBeGreaterThan(99);
    }
    expect(run.hp).toBeLessThanOrEqual(run.maxHp);
  });

  it("nenhuma semente quebra o motor", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { run } = runBotRun(content, seed, 5);
      expect(["combat", "dead"]).toContain(run.phase);
    }
  });
});

describe("validação dos dados de melhoria", () => {
  const mutate = (fn: (raw: RawContent) => void) => {
    const raw = JSON.parse(JSON.stringify(testRaw)) as RawContent;
    fn(raw);
    return () => buildContent(raw);
  };

  it("toda carta do jogo tem melhoria e ela difere da base", () => {
    const bases = Object.values(content.cards).filter((c) => !c.upgradeOf);
    for (const b of bases) {
      const up = content.cards[`${b.id}+`];
      expect(up, b.id).toBeDefined();
      const sig = (c: typeof b) => JSON.stringify([c.effects, c.cost, c.keywords ?? []]);
      expect(sig(up!), b.id).not.toBe(sig(b));
    }
  });

  it("melhoria que não muda nada é recusada", () => {
    expect(mutate((r) => { r.cards[0]!.upgrade = {}; })).toThrow(/não muda nada/);
  });

  it("melhoria inválida passa pela mesma validação das cartas", () => {
    expect(mutate((r) => { r.cards[0]!.upgrade = { cost: -1 }; })).toThrow(/custo/);
    expect(mutate((r) => { r.cards[0]!.upgrade = { effects: [{ type: "applyStatus", status: "nada", amount: 1 }] }; })).toThrow(/nada/);
  });

  it("exige nova description quando a base tem", () => {
    expect(mutate((r) => { r.cards[0]!.description = "x"; r.cards[0]!.upgrade = { cost: 0 }; })).toThrow(/description/);
  });

  it("valida a configuração da run", () => {
    expect(mutate((r) => { r.run.fightOrder = ["nada"]; })).toThrow(/nada/);
    expect(mutate((r) => { r.run.gold.normal = [20, 10]; })).toThrow(/ouro/);
    expect(mutate((r) => { r.run.choices = 0; })).toThrow(/choices/);
  });

  it("carta com personagem restrito só aparece para ele", () => {
    expect(mutate((r) => { r.cards[0]!.character = "fantasma"; })).toThrow(/fantasma/);
    const raw = JSON.parse(JSON.stringify(testRaw)) as RawContent;
    raw.cards = raw.cards.map((c) => ({ ...c, rarity: "common" as const, character: "outro" }));
    raw.characters.push({ ...raw.characters[0]!, id: "outro", name: "Outro" });
    const c2 = buildContent(raw);
    const win = fakeEnd(50, "won");
    expect(finishCombat(c2, createRun(c2, { seed: 1, character: "hero" }), win, "one").reward!.cards).toEqual([]);
    expect(finishCombat(c2, createRun(c2, { seed: 1, character: "outro" }), win, "one").reward!.cards).toHaveLength(3);
  });
});

describe("poção na recompensa", () => {
  const win = () => fakeEnd(80, "won");
  const reward = (seed: number, enc = "goblin-solo", c = content) =>
    finishCombat(c, createRun(c, { seed, character: "guerreiro" }), win(), enc).reward!;
  const withChance = (normal: number) =>
    buildContent({
      cards: Object.values(content.cards).filter((c) => !c.upgradeOf),
      enemies: Object.values(content.enemies),
      characters: Object.values(content.characters),
      encounters: Object.values(content.encounters),
      potions: Object.values(content.potions),
      run: { ...content.run, potionChance: { normal, elite: normal, boss: normal } },
    } as RawContent);
  const withPotion = () => {
    for (let seed = 1; seed < 200; seed++) {
      const run = finishCombat(content, createRun(content, { seed, character: "guerreiro" }), win(), "goblin-solo");
      if (run.reward!.potion) return run;
    }
    throw new Error("nenhuma semente soltou poção");
  };

  it("a poção sorteada é sempre uma poção que existe nos dados", () => {
    for (let seed = 1; seed <= 100; seed++) {
      const p = reward(seed).potion;
      if (p) expect(content.potions[p]).toBeDefined();
    }
  });

  it("é reproduzível: mesma semente, mesma poção (e mesma recompensa inteira)", () => {
    for (let seed = 1; seed <= 30; seed++) expect(reward(seed)).toEqual(reward(seed));
    const variety = new Set(Array.from({ length: 200 }, (_, i) => reward(i + 1).potion));
    expect(variety.size).toBeGreaterThan(3); // várias poções e também "nenhuma"
    expect(variety.has(null)).toBe(true);
  });

  it("a frequência segue a chance dos dados (40% nas lutas normais)", () => {
    let dropped = 0;
    const n = 600;
    for (let seed = 1; seed <= n; seed++) if (reward(seed).potion) dropped++;
    expect(dropped / n).toBeGreaterThan(0.32);
    expect(dropped / n).toBeLessThan(0.48);
  });

  it("chance 0 nunca solta; chance 1 sempre solta", () => {
    const never = withChance(0), always = withChance(1);
    for (let seed = 1; seed <= 60; seed++) {
      expect(reward(seed, "goblin-solo", never).potion).toBeNull();
      expect(reward(seed, "goblin-solo", always).potion).not.toBeNull();
    }
  });

  it("o chefe não solta poção (chance 0 nos dados)", () => {
    const real = buildContent({
      cards: Object.values(content.cards).filter((c) => !c.upgradeOf), enemies: Object.values(content.enemies),
      characters: Object.values(content.characters), potions: Object.values(content.potions), run: content.run,
      encounters: [...Object.values(content.encounters), { id: "boss", enemies: ["lodo-verde"], kind: "boss" }],
    } as RawContent);
    for (let seed = 1; seed <= 100; seed++) expect(reward(seed, "boss", real).potion).toBeNull();
  });

  it("a raridade da poção segue os pesos: comuns > incomuns > raras", () => {
    const always = withChance(1);
    const count: Record<string, number> = { common: 0, uncommon: 0, rare: 0 };
    for (let seed = 1; seed <= 600; seed++) count[always.potions[reward(seed, "goblin-solo", always).potion!]!.rarity]!++;
    expect(count["common"]!).toBeGreaterThan(count["uncommon"]!);
    expect(count["uncommon"]!).toBeGreaterThan(count["rare"]!);
    expect(count["rare"]!).toBeGreaterThan(0);
  });

  it("sortear a poção não muda ouro nem cartas (a poção é o último sorteio)", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const a = reward(seed, "goblin-solo", withChance(0)), b = reward(seed, "goblin-solo", withChance(1));
      expect(b.gold).toBe(a.gold);
      expect(b.cards).toEqual(a.cards);
    }
  });

  it("pegar a poção a coloca nos espaços e só vale uma vez", () => {
    const run = withPotion();
    const id = run.reward!.potion!;
    const next = claimPotion(content, run);
    expect(next.potions).toEqual([id]);
    expect(next.reward!.potionTaken).toBe(true);
    expect(run.potions).toEqual([]); // original intacta
    expect(() => claimPotion(content, next)).toThrow(/já foi pega/);
  });

  it("dá para pegar antes ou depois de escolher a carta, mas não depois de continuar", () => {
    const run = withPotion();
    const after = claimPotion(content, skipCard(run));
    expect(after.potions).toHaveLength(1);
    const left = continueRun(skipCard(run));
    expect(() => claimPotion(content, left)).toThrow(/fase/);
    expect(left.potions).toEqual([]); // não pegou: perdeu
  });

  it("sem poção na recompensa, pegar é erro", () => {
    const run = finishCombat(content, createRun(content, { seed: 1, character: "guerreiro" }), win(), "goblin-solo");
    const none = { ...run, reward: { ...run.reward!, potion: null } };
    expect(() => claimPotion(content, none)).toThrow(/não tem poção/);
    expect(() => claimPotion(content, createRun(content, { seed: 1, character: "guerreiro" }))).toThrow(/fase/);
  });

  it("espaços cheios impedem de pegar, até descartar uma poção", () => {
    const run = withPotion();
    const full = { ...run, potions: ["pocao-de-bloqueio", "pocao-explosiva", "pocao-venenosa"] };
    expect(() => claimPotion(content, full)).toThrow(/cheios/);
    const freed = discardPotion(full, 1);
    expect(freed.potions).toEqual(["pocao-de-bloqueio", "pocao-venenosa"]);
    expect(claimPotion(content, freed).potions).toHaveLength(3);
    expect(() => discardPotion(full, 5)).toThrow(/Não há poção/);
  });

  it("as poções persistem de uma luta para a outra", () => {
    const run = continueRun(skipCard(claimPotion(content, withPotion())));
    expect(run.potions).toHaveLength(1);
    expect(JSON.parse(JSON.stringify(run))).toEqual(run);
  });

  it("valida os dados de poção e de chance", () => {
    const bad = (fn: (r: RawContent) => void) => () => {
      const raw = JSON.parse(JSON.stringify(testRaw)) as RawContent;
      fn(raw);
      buildContent(raw);
    };
    expect(bad((r) => { r.potions[0]!.effects = []; })).toThrow(/sem efeitos/);
    expect(bad((r) => { r.potions[0]!.effects = [{ type: "applyStatus", status: "nada", amount: 1 }]; })).toThrow(/nada/);
    expect(bad((r) => { r.potions[0]!.target = "enemy"; r.potions[0]!.effects = [{ type: "block", amount: 1 }]; })).not.toThrow();
    expect(bad((r) => { r.potions[0]!.target = "self"; r.potions[0]!.effects = [{ type: "damage", amount: 1 }]; })).toThrow(/dano/);
    expect(bad((r) => { r.potions.push({ ...r.potions[0]! }); })).toThrow(/duplicado/);
    expect(bad((r) => { r.run.potionChance.normal = 1.5; })).toThrow(/potionChance/);
    expect(bad((r) => { r.run.potionRarityWeights = { common: 0, uncommon: 0, rare: 0 }; })).toThrow(/pesos de poção/);
  });
});
