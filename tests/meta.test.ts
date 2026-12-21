// Etapa 9: salvar a run, perfil, desbloqueios e Ascensão.
import { afterEach, describe, expect, it } from "vitest";
import { liberacao } from "../src/ui/liberacao";

afterEach(() => { liberacao.personagens = true; });
import {
  EngineError, PROFILE_VERSION, SAVE_FORMAT, SAVE_VERSION, ascensionMods, buildContent, campfireHealAmount, combatOptions,
  createCombat, createProfile, makeSave, createRun, enemyAscension, enterRoom, evaluateCombatEnd, evaluateRunEnd, finishCombat, fullProfile,
  generateMap, isCharacterUnlocked, lockedIds, maxAscension, playCard, restoreProfile, restoreRun, seedFromText,
  serializeProfile, serializeRun, spawnEnemy, unlockProgress, type CombatState, type Content, type Profile, type RunState,
} from "../src/engine";
import { content, rawContent } from "../src/data";
import { botStep, chooseAction, runBotCombat } from "../src/tools/bot";
import { cardPool, relicPool } from "../src/engine/runutil";
import { App } from "../src/ui/app";
import { MemoryStore, PROFILE_KEY, SAVE_KEY } from "../src/ui/storage";
import { RESUMO_VOLTAR, ASC_PLUS, characterTileRect, mapNodeAt, nodeCenter, titleButtonRect } from "../src/ui/layout";
import { semDificuldadeBase, withHand } from "./helpers";
const HP_GUERREIRO = content.characters["guerreiro"]!.maxHp;

const unlock = (id: string) => content.unlocks.find((u) => u.id === id)!;
const play = (run: RunState, steps: number): RunState => {
  for (let i = 0; i < steps && run.phase !== "won" && run.phase !== "dead"; i++) run = botStep(content, run);
  return run;
};
const eliteCount = (run: RunState): number =>
  [run.map, ...run.nextMaps].map((m) => m.floors.flat().filter((n) => n.type === "elite").length).reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------- Salvar a run

/** Valores do A6–A8 (redesenho das árvores: Ascensão alta mais dura). */
const A1_DANO = 1.12, A3_CHEFE = 1.08, A5_VIDA = 0.85, A6_OURO = 0.8, A6_VIDA = 0.85, A7_CHEFE = 1.17, A7_DANO_CHEFE = 1.1, A8_VIDA = 0.95;

describe("salvar e restaurar a run", () => {
  it("o save tem o formato, a versão e o estado do gerador de números aleatórios", () => {
    const run = play(createRun(content, { seed: 11, character: "guerreiro" }), 6);
    const data = JSON.parse(serializeRun(run));
    expect(data.format).toBe(SAVE_FORMAT);
    expect(data.version).toBe(SAVE_VERSION);
    expect(data.run.rng).toEqual(run.rng);
    expect(typeof data.run.rng.state).toBe("number");
  });

  it("restaurar deixa o estado idêntico, em vários pontos de uma run (os dois personagens)", () => {
    for (const character of ["guerreiro", "mago"]) {
      let run = createRun(content, { seed: 5, character, ascension: 2 });
      for (let i = 0; i < 40 && run.phase !== "won" && run.phase !== "dead"; i++) {
        const back = restoreRun(content, serializeRun(run));
        expect(back.ok).toBe(true);
        if (back.ok) expect(back.run).toEqual(run);
        run = botStep(content, run);
      }
    }
  });

  it("depois de restaurar, a run continua exatamente como a original (mesmas recompensas e combates)", () => {
    const mid = play(createRun(content, { seed: 21, character: "guerreiro" }), 12);
    const back = restoreRun(content, serializeRun(mid));
    if (!back.ok) throw new Error(back.message);
    expect(play(back.run, 60)).toEqual(play(mid, 60));
  });

  it("o resultado é uma cópia: mexer nele não altera o que foi guardado", () => {
    const run = createRun(content, { seed: 3, character: "guerreiro" });
    const text = serializeRun(run);
    const back = restoreRun(content, text);
    if (!back.ok) throw new Error(back.message);
    back.run.deck.pop();
    back.run.rng.state = 0;
    const again = restoreRun(content, text);
    expect(again.ok && again.run).toEqual(run);
  });

  it("texto que não é JSON, JSON de outra coisa e JSON sem versão falham com mensagem, sem lançar", () => {
    for (const text of ["{ não é json", "[]", "null", JSON.stringify({ a: 1 }), JSON.stringify({ format: SAVE_FORMAT, run: {} })]) {
      const r = restoreRun(content, text);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.message.length).toBeGreaterThan(5);
    }
  });

  it("versão diferente do jogo: avisa (com as duas versões) em vez de quebrar", () => {
    const run = createRun(content, { seed: 3, character: "guerreiro" });
    const old = JSON.stringify({ format: SAVE_FORMAT, version: SAVE_VERSION + 7, run });
    const r = restoreRun(content, old);
    expect(r).toMatchObject({ ok: false, reason: "version", version: SAVE_VERSION + 7 });
    if (!r.ok) expect(r.message).toContain(String(SAVE_VERSION + 7));
  });

  it("save corrompido ou com conteúdo que não existe mais é recusado", () => {
    const run = createRun(content, { seed: 3, character: "guerreiro" });
    const wrap = (r: unknown) => makeSave(r); // assinado: só o conteúdo errado é o problema
    const { rng: _rng, ...noRng } = run;
    expect(restoreRun(content, wrap(noRng))).toMatchObject({ ok: false, reason: "invalid" });
    expect(restoreRun(content, wrap({ ...run, hp: "muita" }))).toMatchObject({ ok: false, reason: "invalid" });
    expect(restoreRun(content, wrap({ ...run, phase: "dead" }))).toMatchObject({ ok: false, reason: "invalid" });
    expect(restoreRun(content, wrap({ ...run, ascension: 99 }))).toMatchObject({ ok: false, reason: "invalid" });
    expect(restoreRun(content, wrap({ ...run, character: "fantasma" }))).toMatchObject({ ok: false, reason: "content" });
    expect(restoreRun(content, wrap({ ...run, deck: [...run.deck, { uid: 99, id: "carta-que-nao-existe" }] })))
      .toMatchObject({ ok: false, reason: "content" });
    expect(restoreRun(content, wrap({ ...run, relics: ["relíquia-fantasma"] }))).toMatchObject({ ok: false, reason: "content" });
  });
});

// ---------------------------------------------------------------- Semente

describe("sementes", () => {
  it("a mesma semente gera o mesmo mapa (os 3 atos) e as mesmas lojas", () => {
    for (const seed of [1, 2, 99, 123456]) {
      const a = createRun(content, { seed, character: "guerreiro" });
      const b = createRun(content, { seed, character: "guerreiro" });
      expect(b.map).toEqual(a.map);
      expect(b.nextMaps).toEqual(a.nextMaps);
      expect(b).toEqual(a);
    }
    expect(createRun(content, { seed: 1, character: "guerreiro" }).map)
      .not.toEqual(createRun(content, { seed: 2, character: "guerreiro" }).map);
  });

  it("a mesma semente dá as mesmas recompensas, lojas e eventos ao longo de uma run inteira", () => {
    const log = (seed: number) => {
      const seen: unknown[] = [];
      let run = createRun(content, { seed, character: "guerreiro" });
      for (let i = 0; i < 120 && run.phase !== "won" && run.phase !== "dead"; i++) {
        if (run.phase === "reward") seen.push(["reward", run.reward!.gold, run.reward!.cards, run.reward!.potion, run.reward!.relic]);
        if (run.phase === "shop") seen.push(["shop", run.shop]);
        if (run.phase === "event") seen.push(["event", run.event!.id]);
        run = botStep(content, run);
      }
      return { seen, run };
    };
    const a = log(77);
    expect(a.seen.length).toBeGreaterThan(5);
    expect(log(77)).toEqual(a);
    expect(log(78).seen).not.toEqual(a.seen);
  });

  it("seedFromText: número vira ele mesmo, texto vira um hash estável e vazio não escolhe semente", () => {
    expect(seedFromText("")).toBeNull();
    expect(seedFromText("   ")).toBeNull();
    expect(seedFromText("12345")).toBe(12345);
    expect(seedFromText(" 42 ")).toBe(42);
    expect(seedFromText("abc")).toBe(seedFromText("abc"));
    expect(seedFromText("abc")).not.toBe(seedFromText("abd"));
    expect(seedFromText("desafio-do-joao")).toBeGreaterThanOrEqual(0);
    expect(Number.isInteger(seedFromText("desafio-do-joao"))).toBe(true);
  });
});

// ---------------------------------------------------------------- Ascensão

describe("Ascensão", () => {
  const LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  /** Os testes de cada nível medem só a Ascensão: sem a dificuldade base (run.enemyScale), que vale desde o A0 e tem teste próprio. */
  const neutro = semDificuldadeBase(content);

  it("a dificuldade base vale desde o A0 e se multiplica com a Ascensão", () => {
    const base = content.run.enemyScale!;
    expect(base.hp).toEqual({ normal: 1.15, elite: 1.15, boss: 1.15 });
    expect(base.damage).toEqual({ normal: 1.09, elite: 1.09, boss: 1.09 });
    const luta = (c: typeof content, n: number) =>
      createCombat(c, { seed: 1, character: "guerreiro", encounter: "dupla-de-goblins", ascension: n }).state.enemies[0]!;
    expect(luta(content, 0).maxHp).toBe(Math.floor(luta(neutro, 0).maxHp * 1.15 + 1e-9));
    expect(luta(content, 0).dmgScale).toBeCloseTo(1.09);
    expect(luta(content, 1).dmgScale).toBeCloseTo(1.09 * A1_DANO);
    expect(enemyAscension(content, 8, "boss").hp).toBeCloseTo(1.15 * A3_CHEFE * A7_CHEFE);
  });

  it("há 8 níveis em dados, cada um com uma regra nova", () => {
    expect(content.ascension.map((l) => l.level)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (const lv of content.ascension) expect(lv.modifiers.length).toBeGreaterThan(0);
  });

  it("o nível N combina as regras de 1 a N, e só elas", () => {
    for (const n of LEVELS) {
      const m = ascensionMods(content, n);
      expect(m.extraElites).toBe(0); // o elite extra saiu: elite pagava relíquia e virava recompensa
      expect(m.enemyDamage.normal).toBeCloseTo(n >= 1 ? A1_DANO : 1);
      expect(m.enemyDamage.boss).toBeCloseTo((n >= 1 ? A1_DANO : 1) * (n >= 7 ? A7_DANO_CHEFE : 1));
      expect(m.enemyDamage.elite).toBeCloseTo(n >= 2 ? A1_DANO * 1.1 : n >= 1 ? A1_DANO : 1);
      expect(m.enemyHp.normal).toBeCloseTo(n >= 2 ? 1.18 : 1);
      expect(m.enemyHp.elite).toBeCloseTo(n >= 2 ? 1.18 : 1);
      expect(m.enemyHp.boss).toBeCloseTo(n >= 7 ? A3_CHEFE * A7_CHEFE : n >= 3 ? A3_CHEFE : 1);
      expect(m.startCards).toEqual(n >= 4 ? ["fardo"] : []);
      expect(m.campfireHeal).toBeCloseTo(n >= 5 ? -0.15 : 0);
      expect(m.actHeal).toBeCloseTo(n >= 5 ? -0.3 : 0);
      expect(m.goldMult).toBeCloseTo(n >= 6 ? A6_OURO : 1);
      expect(m.removalsPerShop).toBe(n >= 6 ? 1 : Infinity);
      expect(m.playerMaxHp).toBeCloseTo(n >= 8 ? A8_VIDA : 1);
      expect(m.potionSlots).toBe(0); // o espaço de poção a menos tirava pontos demais (prévia do PDF) e saiu
      expect(m.startHp).toBeCloseTo((n >= 5 ? A5_VIDA : 1) * (n >= 6 ? A6_VIDA : 1));
    }
  });

  it("nível acima do último é limitado ao último", () => {
    expect(ascensionMods(content, 99)).toEqual(ascensionMods(content, 8));
  });

  it("nenhum nível adiciona elites ao mapa", () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const base = createRun(content, { seed, character: "guerreiro" });
      for (const n of [1, 4, 8]) expect(eliteCount(createRun(content, { seed, character: "guerreiro", ascension: n }))).toBe(eliteCount(base));
    }
    expect(generateMap(content, 1, 5).floors).toEqual(generateMap(content, 1, 5, 0).floors);
  });

  it("nível 1: inimigos causam +12% de dano (a escala de dano entra pelo mesmo ponto da escala por ato)", () => {
    const scale = (n: number, act = 1) =>
      createCombat(neutro, { seed: 1, character: "guerreiro", encounter: "dupla-de-goblins", ascension: n, act }).state.enemies[0]!.dmgScale;
    expect(scale(0)).toBe(1);
    expect(scale(1)).toBeCloseTo(A1_DANO);
    expect(scale(8)).toBeCloseTo(A1_DANO);
    const def = neutro.enemies["goblin"]!;
    expect(spawnEnemy(def, 2, 1, 0, enemyAscension(neutro, 1, "normal")).dmgScale).toBeCloseTo(1.15 * A1_DANO);
    expect(spawnEnemy(def, 2, 1, 0).dmgScale).toBeCloseTo(1.15);
  });

  it("nível 2: inimigos normais e elites com +18% de vida e elites com +10% de dano (chefe não)", () => {
    const hp = (n: number, encounter: string, kind: "normal" | "elite" | "boss") =>
      createCombat(neutro, { seed: 1, character: "guerreiro", encounter, kind, ascension: n }).state.enemies.map((e) => e.maxHp);
    const normal0 = hp(0, "dupla-de-goblins", "normal");
    expect(hp(1, "dupla-de-goblins", "normal")).toEqual(normal0);
    expect(hp(2, "dupla-de-goblins", "normal")).toEqual(normal0.map((v) => Math.floor(v * 1.18 + 1e-9)));
    const elite0 = hp(0, "capitao-esqueleto", "elite");
    expect(hp(2, "capitao-esqueleto", "elite")).toEqual(elite0.map((v) => Math.floor(v * 1.18 + 1e-9)));
    expect(hp(2, "rei-ogro", "boss")).toEqual(hp(0, "rei-ogro", "boss"));
  });

  it("níveis 3 e 7: chefes com +8% de vida no A3 e mais +17% no A7 (acumulam)", () => {
    const boss = (n: number) => createCombat(content, { seed: 1, character: "guerreiro", encounter: "rei-ogro", kind: "boss", ascension: n }).state.enemies[0]!.maxHp;
    expect(boss(2)).toBe(boss(0));
    expect(boss(3)).toBe(Math.floor(boss(0) * A3_CHEFE + 1e-9));
    expect(boss(6)).toBe(boss(3));
    expect(boss(7)).toBe(Math.floor(boss(0) * A3_CHEFE * A7_CHEFE + 1e-9));
  });

  it("nível 4: a run começa com a maldição Fardo no baralho", () => {
    for (const n of LEVELS) {
      const run = createRun(content, { seed: 1, character: "guerreiro", ascension: n });
      expect(run.deck.filter((c) => c.id === "fardo")).toHaveLength(n >= 4 ? 1 : 0);
      expect(run.deck).toHaveLength(n >= 4 ? 11 : 10);
      expect(new Set(run.deck.map((c) => c.uid)).size).toBe(run.deck.length);
    }
  });

  it("nível 5: a fogueira cura 15% em vez de 30%", () => {
    const rest = (n: number) => {
      const run = createRun(content, { seed: 1, character: "guerreiro", ascension: n });
      return campfireHealAmount(content, { ...run, hp: 1 });
    };
    expect(rest(4)).toBe(Math.floor(HP_GUERREIRO * 0.3));
    expect(rest(5)).toBe(Math.floor(HP_GUERREIRO * 0.15));
    expect(rest(8)).toBe(Math.floor(createRun(content, { seed: 1, character: "guerreiro", ascension: 8 }).maxHp * 0.15));
  });

  it("nível 6: 20% menos ouro nas recompensas (sem mudar o resto do sorteio) e a vida inicial cai mais 15%", () => {
    const win = (n: number) => {
      const run = createRun(content, { seed: 9, character: "guerreiro", ascension: n });
      const inCombat = enterRoom(content, run, run.map.floors[0]!.findIndex((r) => r.type === "combat"));
      const combat = runBotCombat(content, combatOptions(content, inCombat)).state;
      expect(combat.phase).toBe("won");
      return finishCombat(content, inCombat, combat);
    };
    const base = win(0), cut = win(6);
    expect(cut.reward!.gold).toBe(Math.floor(base.reward!.gold * A6_OURO + 1e-9));
    expect(cut.reward!.gold).toBeLessThan(base.reward!.gold);
    expect(win(5).reward!.gold).toBe(base.reward!.gold);
    const r6 = createRun(content, { seed: 1, character: "guerreiro", ascension: 6 });
    expect(r6.hp).toBe(Math.floor(r6.maxHp * A5_VIDA * A6_VIDA + 1e-9));
    expect(createRun(content, { seed: 1, character: "guerreiro", ascension: 4 }).hp).toBe(HP_GUERREIRO);
  });

  it("nível 8: vida máxima −5%", () => {
    for (const [character, maxHp] of [["guerreiro", HP_GUERREIRO], ["mago", content.characters["mago"]!.maxHp]] as const) {
      expect(createRun(content, { seed: 1, character, ascension: 7 }).maxHp).toBe(maxHp);
      const run = createRun(content, { seed: 1, character, ascension: 8 });
      expect(run.maxHp).toBe(Math.floor(maxHp * A8_VIDA + 1e-9));
      expect(run.hp).toBe(Math.floor(run.maxHp * A5_VIDA * A6_VIDA + 1e-9)); // o A5 e o A6 já cortam a vida inicial
    }
  });

  it("a run guarda o nível, e o combate e o save o levam junto", () => {
    const run = createRun(content, { seed: 1, character: "guerreiro", ascension: 5 });
    expect(run.ascension).toBe(5);
    const inCombat = enterRoom(content, run, 0);
    expect(combatOptions(content, inCombat)).toMatchObject({ ascension: 5, kind: "normal" });
    const back = restoreRun(content, serializeRun(run));
    expect(back.ok && back.run.ascension).toBe(5);
  });

  it("o tipo da luta (normal, elite, chefe) vem da sala; luta de evento é normal", () => {
    const run = createRun(content, { seed: 1, character: "guerreiro" });
    const boss = { ...run, phase: "combat" as const, position: { floor: 12, index: 0 }, path: [{ floor: 12, index: 0 }] };
    expect(combatOptions(content, boss).kind).toBe("boss");
    const elite = run.map.floors.flat().find((n) => n.type === "elite")!;
    expect(combatOptions(content, { ...boss, position: { floor: elite.floor, index: elite.index } }).kind).toBe("elite");
    const fight = { ...boss, eventFight: { encounter: "goblin", gold: 10, extraCards: 0 } };
    expect(combatOptions(content, fight as RunState).kind).toBe("normal");
  });

  it("nível inválido é recusado", () => {
    expect(() => createRun(content, { seed: 1, character: "guerreiro", ascension: 9 })).toThrow(EngineError);
    expect(() => createRun(content, { seed: 1, character: "guerreiro", ascension: -1 })).toThrow(EngineError);
    expect(() => createRun(content, { seed: 1, character: "guerreiro", ascension: 1.5 })).toThrow(EngineError);
  });

  it("vencer em um nível libera o seguinte, até o último, e nunca diminui", () => {
    const won = (n: number, profile: Profile) => evaluateRunEnd(content, profile, { run: { ...createRun(content, { seed: 1, character: "guerreiro", ascension: n }), phase: "won" }, won: true }).profile;
    let p = won(0, createProfile());
    expect(p.ascension.guerreiro).toBe(1); // marco "vencer o ato 3"
    p = won(1, p);
    expect(p.ascension.guerreiro).toBe(2);
    p = won(5, p);
    expect(p.ascension.guerreiro).toBe(6);
    p = won(2, p);
    expect(p.ascension.guerreiro).toBe(6);
    p = won(8, won(7, p));
    expect(p.ascension.guerreiro).toBe(8);
    expect(p.ascension.mago).toBeUndefined(); // é por personagem
    expect(maxAscension(content, p, "guerreiro")).toBe(8);
    expect(maxAscension(content, p, "mago")).toBe(0);
  });

  it("perder não libera nada", () => {
    const run = createRun(content, { seed: 1, character: "guerreiro", ascension: 3 });
    const { profile } = evaluateRunEnd(content, createProfile(), { run, won: false });
    expect(profile.ascension).toEqual({});
  });
});

// ---------------------------------------------------------------- Perfil

describe("perfil", () => {
  it("começa vazio e é separado da run", () => {
    const p = createProfile();
    expect(p).toEqual({ runs: 0, wins: {}, best: {}, unlocked: [], ascension: {}, xp: {}, talents: {}, workshop: {} });
    expect(Object.keys(createRun(content, { seed: 1, character: "guerreiro" }))).not.toContain("unlocked");
  });

  it("registra runs, vitórias por personagem, melhor resultado e Ascensão por personagem; abandonar é derrota", () => {
    const run = (character: string, extra: Partial<RunState> = {}) => ({ ...createRun(content, { seed: 1, character }), ...extra });
    let p = createProfile();
    p = evaluateRunEnd(content, p, { run: run("guerreiro", { act: 2, position: { floor: 4, index: 0 } }), won: false }).profile;
    expect(p.runs).toBe(1);
    expect(p.wins).toEqual({});
    expect(p.best.guerreiro).toEqual({ won: false, act: 2, floor: 4, ascension: 0 });
    p = evaluateRunEnd(content, p, { run: run("guerreiro", { act: 1, position: { floor: 9, index: 0 } }), won: false }).profile;
    expect(p.best.guerreiro).toMatchObject({ act: 2, floor: 4 }); // o pior resultado não substitui o melhor
    p = evaluateRunEnd(content, p, { run: run("guerreiro", { act: 3, position: { floor: 12, index: 0 }, phase: "won" }), won: true }).profile;
    expect(p.wins).toEqual({ guerreiro: 1 });
    expect(p.best.guerreiro!.won).toBe(true);
    expect(p.runs).toBe(3);
    p = evaluateRunEnd(content, p, { run: run("mago"), won: false }).profile;
    expect(p.runs).toBe(4);
    expect(p.wins.mago).toBeUndefined();
  });

  it("serializar e restaurar o perfil devolve o mesmo perfil; versão diferente avisa", () => {
    const p = evaluateRunEnd(content, createProfile(), { run: createRun(content, { seed: 1, character: "guerreiro" }), won: true }).profile;
    const back = restoreProfile(serializeProfile(p));
    expect(back).toEqual({ ok: true, profile: p });
    expect(JSON.parse(serializeProfile(p)).version).toBe(PROFILE_VERSION);
    expect(restoreProfile(JSON.stringify({ format: "cards-of-the-hero/profile", version: 99, profile: p }))).toMatchObject({ ok: false, reason: "version" });
    expect(restoreProfile("lixo")).toMatchObject({ ok: false, reason: "invalid" });
    expect(restoreProfile(JSON.stringify({ format: "cards-of-the-hero/profile", version: PROFILE_VERSION, profile: { runs: "x" } }))).toMatchObject({ ok: false });
  });

  it("o fim da run não altera o perfil recebido (função pura)", () => {
    const p = createProfile();
    const snapshot = JSON.stringify(p);
    evaluateRunEnd(content, p, { run: createRun(content, { seed: 1, character: "guerreiro" }), won: true });
    expect(JSON.stringify(p)).toBe(snapshot);
  });
});

// ---------------------------------------------------------------- Desbloqueios

describe("os marcos de desbloqueio (dados)", () => {
  it("são 35 (os 8 do documento, o da Elfa, os 6 dos heróis e os 20 de relíquia por Ascensão), com condição e recompensa em JSON", () => {
    expect(content.unlocks).toHaveLength(35);
    for (const u of content.unlocks) {
      expect(["combatEnd", "runEnd"]).toContain(u.hook);
      expect(u.condition.type).toBeTruthy();
      expect(u.reward.type).toBeTruthy();
    }
    expect(content.unlocks.map((u) => u.id)).toEqual([
      "chefe-do-ato-1", "chefe-do-ato-2", "vencer-o-ato-3", "tres-elites", "vitoria-no-limite", "cofre-cheio", "dez-cartas-em-um-turno", "cinco-reacoes", "cinco-runs",
      "elite-do-ato-1", "tres-pocoes", "tres-elites-heroi", "chegar-ao-ato-2", "duas-vitorias-no-chefe-2", "chegar-ao-ato-3",
      "reliquia-pergaminho-de-carga", "reliquia-olho-de-aguia-dourado", "reliquia-lamina-de-treino", "reliquia-tocha-de-abertura", "reliquia-bolota-encantada", "reliquia-cicatriz-de-guerra", "reliquia-diadema-de-ressonancia", "reliquia-diadema-estelar", "reliquia-urna-funeraria", "reliquia-armadura-de-escamas", "reliquia-manoplas-de-bronze", "reliquia-coroa-de-ferro", "reliquia-gorjal-de-aco", "reliquia-lamina-de-ferrugem", "reliquia-muralha-de-pedra", "reliquia-tomo-ritual", "reliquia-avental-de-alquimista", "reliquia-metronomo", "reliquia-anel-da-serpente", "reliquia-pena-de-fenix",
    ]);
  });

  it("a Maga e as recompensas começam bloqueados; o Guerreiro e o resto, não", () => {
    const locked = lockedIds(content, createProfile());
    expect(locked).toEqual(expect.arrayContaining([
      "mago", "elfa", "couraca-de-espinhos", "trovao", "coracao-teimoso", "bolsa-sem-fundo", "vinganca", "convergencia",
      "santuario-esquecido", "vendedor-de-pocoes", "guardiao", "alquimista", "espadachim", "necromante", "assassino", "bruxa_astral",
    ]));
    expect(locked).toHaveLength(36);
    expect(locked).not.toContain("guerreiro");
    expect(isCharacterUnlocked(content, createProfile(), "mago")).toBe(false);
    expect(isCharacterUnlocked(content, createProfile(), "guerreiro")).toBe(true);
    expect(lockedIds(content, fullProfile(content))).toEqual([]);
  });

  it("um personagem bloqueado não começa a run", () => {
    expect(() => createRun(content, { seed: 1, character: "mago", locked: lockedIds(content, createProfile()) })).toThrow(/bloqueado/);
    expect(createRun(content, { seed: 1, character: "mago", locked: [] }).character).toBe("mago");
  });

  // Estados prontos para avaliar cada gancho sem precisar jogar até lá.
  const wonCombat = (kind: "normal" | "elite" | "boss", act = 1, character = "guerreiro"): { run: RunState; combat: CombatState } => {
    const run = createRun(content, { seed: 1, character });
    const combat = createCombat(content, { seed: 1, character, encounter: "goblin", kind, act }).state;
    combat.phase = "won";
    return { run, combat };
  };
  const ids = (r: { newly: { id: string }[] }) => r.newly.map((u) => u.id);

  it("1. vencer o chefe do ato 1 libera o Mago (só o chefe do ato 1, só vencendo)", () => {
    const p = createProfile();
    expect(ids(evaluateCombatEnd(content, p, wonCombat("normal")))).toEqual([]);
    expect(ids(evaluateCombatEnd(content, p, wonCombat("elite")))).toEqual(["elite-do-ato-1"]); // o do Guardião, não o do Mago
    expect(ids(evaluateCombatEnd(content, p, wonCombat("boss", 3)))).toEqual([]);
    const lost = wonCombat("boss");
    lost.combat.phase = "lost";
    expect(ids(evaluateCombatEnd(content, p, lost))).toEqual([]);
    const r = evaluateCombatEnd(content, p, wonCombat("boss"));
    expect(ids(r)).toEqual(["chefe-do-ato-1", "chegar-ao-ato-2"]); // o Mago e o Necromante
    expect(isCharacterUnlocked(content, r.profile, "mago")).toBe(true);
  });

  it("2. vencer o ato 3 libera a Ascensão 1 para o personagem que venceu", () => {
    const run = { ...createRun(content, { seed: 1, character: "mago" }), phase: "won" as const };
    expect(ids(evaluateRunEnd(content, createProfile(), { run, won: false }))).not.toContain("vencer-o-ato-3");
    const r = evaluateRunEnd(content, createProfile(), { run, won: true });
    expect(ids(r)).toContain("vencer-o-ato-3");
    expect(r.profile.ascension).toEqual({ mago: 1 });
  });

  it("3. derrotar 3 elites em uma run libera 3 cartas incomuns... (as 2 que existem, uma por personagem)", () => {
    const at = (elites: number) => {
      const w = wonCombat("elite");
      w.run.stats.elites = elites;
      return evaluateCombatEnd(content, createProfile(), w);
    };
    expect(ids(at(2))).toEqual(["elite-do-ato-1"]);
    const r = at(3);
    expect(ids(r)).toEqual(["tres-elites", "elite-do-ato-1", "tres-elites-heroi"]);
    expect(unlock("tres-elites").reward).toEqual({ type: "card", ids: ["couraca-de-espinhos", "trovao"] });
    expect(content.cards["couraca-de-espinhos"]!.rarity).toBe("uncommon");
    expect(content.cards["trovao"]!.rarity).toBe("uncommon");
    expect(lockedIds(content, r.profile)).not.toContain("trovao");
  });

  it("3b. finishCombat conta os elites derrotados na run (e só os elites)", () => {
    const base = createRun(content, { seed: 4, character: "guerreiro" });
    const elite = base.map.floors.flat().find((n) => n.type === "elite")!;
    const inRoom = (node: { floor: number; index: number }): RunState => ({
      ...base, phase: "combat", position: { floor: node.floor, index: node.index }, path: [{ floor: node.floor, index: node.index }],
    });
    const win = (run: RunState) => {
      const combat = createCombat(content, combatOptions(content, run)).state;
      combat.phase = "won";
      return finishCombat(content, run, combat);
    };
    expect(win(inRoom(elite)).stats.elites).toBe(1);
    const fight = base.map.floors.flat().find((n) => n.type === "combat")!;
    expect(win(inRoom(fight)).stats.elites).toBe(0);
    expect(win({ ...inRoom(elite), stats: { elites: 2, bosses: 0 } }).stats.elites).toBe(3);
  });

  it("4. vencer com menos de 30% de vida libera o Coração Teimoso", () => {
    const end = (hp: number, won = true) => ids(evaluateRunEnd(content, createProfile(), { run: { ...createRun(content, { seed: 1, character: "guerreiro" }), hp, phase: "won" }, won }));
    expect(end(Math.floor(HP_GUERREIRO * 0.29))).toContain("vitoria-no-limite"); // abaixo de 30% da vida máxima
    expect(end(29)).not.toContain("vitoria-no-limite"); // 31,5%
    expect(end(15, false)).not.toContain("vitoria-no-limite"); // perder não vale
    expect(unlock("vitoria-no-limite").reward).toEqual({ type: "relic", ids: ["coracao-teimoso"] });
  });

  it("5. terminar a run com 300 ou mais de ouro libera a Bolsa Sem Fundo", () => {
    const end = (gold: number, won = true) => ids(evaluateRunEnd(content, createProfile(), { run: { ...createRun(content, { seed: 1, character: "guerreiro" }), gold, phase: "won" }, won }));
    expect(end(299)).not.toContain("cofre-cheio");
    expect(end(300)).toContain("cofre-cheio");
    expect(end(900, false)).not.toContain("cofre-cheio");
    expect(unlock("cofre-cheio").reward).toEqual({ type: "relic", ids: ["bolsa-sem-fundo"] });
  });

  it("6. jogar 10 cartas em um único turno libera 1 carta rara do Guerreiro", () => {
    const run = createRun(content, { seed: 1, character: "guerreiro" });
    let state = createCombat(content, { seed: 1, character: "guerreiro", encounter: "dupla-de-goblins" }).state;
    state = withHand(state, Array(10).fill("golpe"), 30);
    state.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
    for (let i = 0; i < 9; i++) state = playCard(content, state, 0, 0).state;
    expect(state.stats).toMatchObject({ cardsThisTurn: 9, maxCardsInTurn: 9 });
    expect(ids(evaluateCombatEnd(content, createProfile(), { run, combat: { ...state, phase: "won" } }))).not.toContain("dez-cartas-em-um-turno");
    state = playCard(content, state, 0, 0).state;
    expect(state.stats.maxCardsInTurn).toBe(10);
    expect(ids(evaluateCombatEnd(content, createProfile(), { run, combat: { ...state, phase: "won" } }))).toContain("dez-cartas-em-um-turno");
    const reward = unlock("dez-cartas-em-um-turno").reward;
    expect(reward).toEqual({ type: "card", ids: ["vinganca"] });
    expect(content.cards["vinganca"]).toMatchObject({ rarity: "rare", character: "guerreiro" });
  });

  it("6b. a contagem de cartas por turno zera a cada turno, e o recorde fica", () => {
    let state = createCombat(content, { seed: 1, character: "guerreiro", encounter: "dupla-de-goblins" }).state;
    state = withHand(state, ["golpe", "golpe", "golpe"], 9);
    state.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
    for (let i = 0; i < 3; i++) state = playCard(content, state, 0, 0).state;
    expect(state.stats).toMatchObject({ cardsThisTurn: 3, maxCardsInTurn: 3 });
    const next = createCombat(content, { seed: 1, character: "guerreiro", encounter: "goblin" }).state;
    expect(next.stats).toEqual({ cardsThisTurn: 0, maxCardsInTurn: 0, reactions: 0, attacksThisTurn: 0, potionsUsed: 0 });
  });

  it("7. provocar 5 reações em um combate (Maga) libera 1 carta rara da Maga", () => {
    // As reações contadas de verdade: Queimar e depois Gelado no mesmo alvo.
    let state = createCombat(content, { seed: 1, character: "mago", encounter: "dupla-de-goblins" }).state;
    state.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
    state = withHand(state, ["chama", "brisa-gelida"], 5);
    state = playCard(content, state, 0, 0).state;
    state = playCard(content, state, 0, 0).state;
    expect(state.stats.reactions).toBe(1);

    const run = createRun(content, { seed: 1, character: "mago" });
    const five = { ...state, phase: "won" as const, stats: { ...state.stats, reactions: 5 } };
    const four = { ...state, phase: "won" as const, stats: { ...state.stats, reactions: 4 } };
    expect(ids(evaluateCombatEnd(content, createProfile(), { run, combat: four }))).not.toContain("cinco-reacoes");
    expect(ids(evaluateCombatEnd(content, createProfile(), { run, combat: five }))).toContain("cinco-reacoes");
    // É um marco do Mago: o Guerreiro não o cumpre.
    expect(ids(evaluateCombatEnd(content, createProfile(), { run: createRun(content, { seed: 1, character: "guerreiro" }), combat: five }))).not.toContain("cinco-reacoes");
    expect(content.cards["convergencia"]).toMatchObject({ rarity: "rare", character: "mago" });
  });

  it("8. completar 5 runs (também por abandono) libera mais 2 eventos", () => {
    let p = createProfile();
    const run = createRun(content, { seed: 1, character: "guerreiro" });
    for (let i = 1; i <= 4; i++) {
      const r = evaluateRunEnd(content, p, { run, won: false });
      expect(ids(r)).not.toContain("cinco-runs");
      p = r.profile;
      expect(unlockProgress(p, unlock("cinco-runs"))).toBe(`${i}/5`);
    }
    const r = evaluateRunEnd(content, p, { run, won: false });
    expect(ids(r)).toContain("cinco-runs");
    expect(unlock("cinco-runs").reward).toEqual({ type: "event", ids: ["santuario-esquecido", "vendedor-de-pocoes"] });
    expect(lockedIds(content, r.profile)).not.toContain("santuario-esquecido");
    expect(unlockProgress(r.profile, unlock("cinco-runs"))).toBeNull();
  });

  it("cada marco só dispara uma vez", () => {
    const first = evaluateCombatEnd(content, createProfile(), wonCombat("boss"));
    expect(ids(first)).toEqual(["chefe-do-ato-1", "chegar-ao-ato-2"]);
    expect(ids(evaluateCombatEnd(content, first.profile, wonCombat("boss")))).toEqual([]);
    expect(first.profile.unlocked).toEqual(["chefe-do-ato-1", "chegar-ao-ato-2"]);
  });
});

describe("o que está bloqueado não aparece", () => {
  const profile = createProfile();
  const locked = lockedIds(content, profile);
  const lockedCards = locked.filter((id) => id in content.cards);
  const lockedRelics = locked.filter((id) => id in content.relics);
  const lockedEvents = locked.filter((id) => id in content.events);

  it("as cartas bloqueadas ficam fora do pool de recompensas e da loja; liberadas, entram", () => {
    const warrior = createRun(content, { seed: 1, character: "guerreiro", locked });
    const mage = createRun(content, { seed: 1, character: "mago", locked: lockedIds(content, { ...profile, unlocked: ["chefe-do-ato-1"] }) });
    for (const id of lockedCards) {
      expect(cardPool(content, warrior).map((c) => c.id)).not.toContain(id);
      expect(cardPool(content, mage).map((c) => c.id)).not.toContain(id);
    }
    const open = createRun(content, { seed: 1, character: "guerreiro", locked: [] });
    expect(cardPool(content, open).map((c) => c.id)).toContain("vinganca");
    expect(cardPool(content, open).map((c) => c.id)).toContain("couraca-de-espinhos");
    expect(cardPool(content, createRun(content, { seed: 1, character: "mago", locked: [] })).map((c) => c.id)).toContain("convergencia");
  });

  it("as relíquias bloqueadas ficam fora do pool; liberadas, entram", () => {
    const run = createRun(content, { seed: 1, character: "guerreiro", locked });
    expect(relicPool(content, run).map((r) => r.id)).not.toContain("coracao-teimoso");
    expect(relicPool(content, run).map((r) => r.id)).not.toContain("bolsa-sem-fundo");
    expect(relicPool(content, createRun(content, { seed: 1, character: "guerreiro", locked: [] })).map((r) => r.id)).toContain("bolsa-sem-fundo");
  });

  it("numa run inteira (recompensas, lojas, relíquias de elite, tesouros e eventos) nada bloqueado aparece", () => {
    const appeared = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      for (const character of ["guerreiro"]) {
        let run = createRun(content, { seed, character, locked });
        for (let i = 0; i < 200 && run.phase !== "won" && run.phase !== "dead"; i++) {
          if (run.reward) run.reward.cards.forEach((c) => appeared.add(c));
          if (run.reward?.relic) appeared.add(run.reward.relic);
          if (run.shop) [...run.shop.cards, ...run.shop.relics].forEach((x) => appeared.add(x.id));
          if (run.event) appeared.add(run.event.id);
          if (run.event?.prompt?.type === "pickCard") run.event.prompt.cards.forEach((c) => appeared.add(c));
          run.deck.forEach((c) => appeared.add(c.id));
          run.relics.forEach((r) => appeared.add(r));
          run = botStep(content, run);
        }
      }
    }
    for (const id of locked) expect(appeared.has(id)).toBe(false);
    expect(appeared.size).toBeGreaterThan(20); // a run realmente rodou
  });

  it("com tudo liberado, as cartas, as relíquias e os eventos desbloqueáveis passam a aparecer", () => {
    const appeared = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      let run = createRun(content, { seed, character: "guerreiro", locked: [] });
      for (let i = 0; i < 200 && run.phase !== "won" && run.phase !== "dead"; i++) {
        if (run.reward) run.reward.cards.forEach((c) => appeared.add(c));
        if (run.reward?.relic) appeared.add(run.reward.relic);
        if (run.shop) [...run.shop.cards, ...run.shop.relics].forEach((x) => appeared.add(x.id));
        if (run.event) appeared.add(run.event.id);
        run = botStep(content, run);
      }
    }
    expect(lockedEvents.some((id) => appeared.has(id))).toBe(true);
    expect(lockedRelics.some((id) => appeared.has(id))).toBe(true);
    expect(["couraca-de-espinhos", "vinganca"].some((id) => appeared.has(id))).toBe(true);
  });

  it("o conjunto bloqueado é fixado quando a run começa: um marco cumprido no meio dela só vale na próxima", () => {
    const run = createRun(content, { seed: 1, character: "guerreiro", locked });
    const mid = evaluateCombatEnd(content, profile, {
      run: { ...run, stats: { elites: 3, bosses: 0 } },
      combat: { ...createCombat(content, { seed: 1, character: "guerreiro", encounter: "goblin", kind: "elite" }).state, phase: "won" },
    });
    expect(ids(mid)).toContain("tres-elites");
    expect(run.locked).toEqual(locked);
    expect(cardPool(content, run).map((c) => c.id)).not.toContain("trovao");
    expect(createRun(content, { seed: 1, character: "guerreiro", locked: lockedIds(content, mid.profile) }).locked).not.toContain("trovao");
  });

  function ids(r: { newly: { id: string }[] }): string[] {
    return r.newly.map((u) => u.id);
  }
});

describe("validação dos dados de desbloqueio e Ascensão", () => {
  const build = (patch: Partial<typeof rawContent>) => () => buildContent({ ...rawContent, ...patch });

  it("os dados do jogo são válidos", () => {
    expect(build({})).not.toThrow();
  });

  it("recusa recompensa com id inexistente, gancho errado e recompensa repetida", () => {
    const u = rawContent.unlocks!;
    const by = (id: string) => u.find((x) => x.id === id)!;
    expect(build({ unlocks: [{ ...by("tres-elites"), reward: { type: "card", ids: ["carta-fantasma"] } }] })).toThrow(/não existe/);
    expect(build({ unlocks: [{ ...by("tres-elites"), hook: "runEnd" }] })).toThrow(/gancho/);
    expect(build({ unlocks: [by("tres-elites"), { ...by("dez-cartas-em-um-turno"), reward: by("tres-elites").reward }] })).toThrow(/já é recompensa/);
    expect(build({ unlocks: [by("chefe-do-ato-1"), by("chefe-do-ato-1")] })).toThrow(/duplicado/);
    expect(build({ unlocks: [{ ...by("chefe-do-ato-1"), reward: { type: "relic", ids: ["ombreira-do-veterano"] } }] })).toThrow(/inicial/);
    expect(build({ unlocks: [{ ...by("vencer-o-ato-3"), reward: { type: "ascension", level: 9 } }] })).toThrow(/Ascensão/);
  });

  it("recusa Ascensão fora de ordem ou com regra inválida", () => {
    const a = rawContent.ascension!;
    expect(build({ ascension: [a[1]!] })).toThrow(/em ordem/);
    expect(build({ ascension: [{ ...a[0]!, modifiers: [] }] })).toThrow(/sem modificadores/);
    expect(build({ ascension: [{ ...a[2]!, level: 1 }], unlocks: [] })).not.toThrow();
    expect(build({ ascension: [{ ...a[0]!, modifiers: [{ type: "startCard", card: "golpe" }] }] })).toThrow(/maldições/);
    expect(build({ ascension: [{ ...a[0]!, modifiers: [{ type: "enemyHp", kind: "normal", mult: 0 }] }] })).toThrow(/mult/);
  });

  it("sem os campos opcionais, nada é bloqueado e não há níveis (conteúdo de testes antigo continua válido)", () => {
    const { ascension: _a, unlocks: _u, ...rest } = rawContent;
    const plain: Content = buildContent(rest);
    expect(plain.ascension).toEqual([]);
    expect(lockedIds(plain, createProfile())).toEqual([]);
  });

  it("o motor não cita nenhum marco, personagem ou nível de Ascensão no código", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const dir = new URL("../src/engine/", import.meta.url);
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".ts"))) {
      const src = readFileSync(new URL(f, dir), "utf8");
      for (const word of ["guerreiro", "mago", "chefe-do-ato-1", "tres-elites", "coracao-teimoso", "bolsa-sem-fundo", "cinco-runs"]) {
        expect(src, `${f} cita "${word}"`).not.toContain(`"${word}"`);
      }
    }
  });
});

// ---------------------------------------------------------------- Telas, save automático e perfil no navegador

const at = (r: { x: number; y: number }) => [r.x + 4, r.y + 4] as const;
const mkApp = (store = new MemoryStore(), extra: { profile?: Profile; exportText?: (t: string) => void } = {}) =>
  new App(content, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: store, ...extra }, () => 4242);
const press = (app: App, id: string) => app.pressTitle(app.titleButtons.findIndex((b) => b.id === id));
const startRun = (app: App, character = 0) => {
  press(app, "new");
  app.pickCharacter(character);
};
const clickRoom = (app: App, floor: number, index: number) => {
  const c = nodeCenter(floor, index, app.run.map.floors[floor - 1]!.length);
  app.pointerMove(c.x, c.y);
  app.pointerDown(c.x, c.y);
};
/** Vence a luta aberta (os inimigos entram com 1 de vida; o foco é o fluxo, não o equilíbrio). */
function winFight(app: App): void {
  app.pularFalas(); app.update(100_000);
  const g = app.game as unknown as { state: Parameters<typeof chooseAction>[1]; dispatch(a: unknown): void };
  for (const e of g.state.enemies) e.hp = 1;
  while (g.state.phase === "player") {
    g.dispatch(chooseAction(content, g.state));
    app.update(100_000);
  }
}

describe("tela inicial: Continuar, Nova run e Abandonar run", () => {
  it("começa na tela inicial, sem run: só Nova run, Personagens, Santuário do Herói, Desbloqueios e Importar estão ativos", () => {
    const app = mkApp();
    expect(app.screen).toBe("title");
    expect(app.titleButtons.map((b) => [b.id, b.enabled])).toEqual([
      ["continue", false], ["new", true], ["abandon", false], ["characters", true], ["diario", true],
      ["export", false], ["import", true],
    ]);
  });

  it("Nova run abre a escolha do herói; escolher começa a run e salva ao entrar no mapa", () => {
    const store = new MemoryStore();
    const app = mkApp(store);
    press(app, "new");
    expect(app.screen).toBe("select");
    expect(store.getItem(SAVE_KEY)).toBeNull();
    app.pickCharacter(0);
    expect(app.screen).toBe("map");
    expect(app.active).toBe(true);
    const saved = restoreRun(content, store.getItem(SAVE_KEY)!);
    expect(saved.ok && saved.run).toEqual(app.run);
  });

  it("salva ao sair de cada sala, e o save é o do mapa antes da sala (o combate em curso não é salvo)", () => {
    const store = new MemoryStore();
    const app = mkApp(store);
    startRun(app);
    const atMap = JSON.parse(JSON.stringify(app.run)) as RunState;
    const room = app.run.map.floors[0]!.find((n) => n.type === "combat") ?? app.run.map.floors[0]![0]!;
    clickRoom(app, room.floor, room.index);
    expect(app.screen).toBe("combat");
    expect(restoreRun(content, store.getItem(SAVE_KEY)!)).toMatchObject({ ok: true, run: atMap }); // ainda o do mapa
    winFight(app);
    app.pointerDown(5, 5);
    expect(app.screen).toBe("reward");
    expect(restoreRun(content, store.getItem(SAVE_KEY)!)).toMatchObject({ ok: true, run: atMap }); // recompensa não salva
    app.keyDown("s");
    expect(app.screen).toBe("map");
    const after = restoreRun(content, store.getItem(SAVE_KEY)!);
    expect(after.ok && after.run).toEqual(app.run); // saiu da sala: salvou
    expect(app.run.path).toHaveLength(1);
  });

  it("fechar no meio do combate: ao reabrir, a run volta ao mapa antes da sala e a luta sai igual (mesma semente)", () => {
    const store = new MemoryStore();
    const a = mkApp(store);
    startRun(a);
    const room = a.run.map.floors[0]![0]!;
    clickRoom(a, room.floor, room.index);
    const firstFight = combatOptions(content, a.run);
    // "Fecha o navegador" e abre de novo com o mesmo armazenamento.
    const b = mkApp(store);
    expect(b.screen).toBe("title");
    expect(b.active).toBe(true);
    press(b, "continue");
    expect(b.screen).toBe("map");
    expect(b.run.position).toBeNull();
    clickRoom(b, room.floor, room.index);
    expect(b.screen).toBe("combat");
    expect(combatOptions(content, b.run)).toEqual(firstFight);
  });

  it("Continuar retoma a run salva (inclusive o gerador de números aleatórios)", () => {
    const store = new MemoryStore();
    const a = mkApp(store);
    startRun(a, 0);
    const b = mkApp(store);
    expect(b.run).toEqual(a.run);
    expect(b.run.rng).toEqual(a.run.rng);
  });

  it("Esc no mapa abre o menu; Continuar volta à mesma run; Nova run fica desativada", () => {
    const app = mkApp();
    startRun(app);
    app.keyDown("Escape");
    expect(app.screen).toBe("title");
    expect(app.titleButtons.find((b) => b.id === "new")!.enabled).toBe(false);
    press(app, "new");
    expect(app.screen).toBe("title");
    expect(app.notice).toMatch(/abandone/);
    press(app, "continue");
    expect(app.screen).toBe("map");
  });

  it("Abandonar run pede confirmação, conta como derrota, apaga o save e mantém o perfil", () => {
    const store = new MemoryStore();
    const app = mkApp(store);
    startRun(app);
    press(app, "continue"); // volta ao jogo para abrir o menu de novo abaixo
    app.keyDown("Escape");
    press(app, "abandon");
    expect(app.active).toBe(true); // só pediu confirmação
    expect(app.titleButtons.find((b) => b.id === "abandon")!.label).toMatch(/Confirmar/);
    expect(app.profile.runs).toBe(0);
    press(app, "abandon");
    expect(app.active).toBe(false);
    expect(app.profile.runs).toBe(1);
    expect(app.profile.wins).toEqual({});
    expect(app.profile.best.guerreiro!.won).toBe(false);
    expect(store.getItem(SAVE_KEY)).toBeNull();
    expect(store.getItem(PROFILE_KEY)).not.toBeNull();
    expect(app.titleButtons.find((b) => b.id === "new")!.enabled).toBe(true);
    // Outro botão cancela a confirmação.
    const other = mkApp();
    startRun(other);
    other.keyDown("Escape");
    press(other, "abandon");
    press(other, "diario");
    other.keyDown("Escape");
    press(other, "abandon");
    expect(other.active).toBe(true);
  });

  it("o perfil sobrevive ao fim da run e ao recarregar", () => {
    const store = new MemoryStore();
    const app = mkApp(store);
    startRun(app);
    app.keyDown("Escape");
    press(app, "abandon");
    press(app, "abandon");
    const again = mkApp(store);
    expect(again.profile.runs).toBe(1);
    expect(again.active).toBe(false);
  });

  it("perder o combate registra a derrota, apaga o save e volta ao menu", () => {
    const store = new MemoryStore();
    const app = mkApp(store);
    startRun(app);
    const room = app.run.map.floors[0]![0]!;
    clickRoom(app, room.floor, room.index);
    app.update(100_000);
    const g = app.game as unknown as { state: CombatState };
    g.state.player.hp = 0;
    g.state.phase = "lost";
    (app.game as unknown as { result: string }).result = "lost";
    app.pointerDown(5, 5);
    expect(app.screen).toBe("summary"); // o resumo da run vem antes do menu
    expect(app.active).toBe(false);
    expect(app.profile.runs).toBe(1);
    expect(store.getItem(SAVE_KEY)).toBeNull();
    app.pointerDown(RESUMO_VOLTAR.x + 4, RESUMO_VOLTAR.y + 4);
    expect(app.screen).toBe("title");
  });

  it("save de outra versão: avisa na tela inicial e não apaga nem sobrescreve", () => {
    const store = new MemoryStore();
    const old = JSON.stringify({ format: SAVE_FORMAT, version: SAVE_VERSION + 3, run: {} });
    store.setItem(SAVE_KEY, old);
    const app = mkApp(store);
    expect(app.screen).toBe("title");
    expect(app.active).toBe(false);
    expect(app.notice).toContain(String(SAVE_VERSION + 3));
    expect(store.getItem(SAVE_KEY)).toBe(old);
    expect(app.titleButtons.find((b) => b.id === "export")!.enabled).toBe(true); // o texto antigo ainda pode ser exportado
  });

  it("perfil de outra versão: avisa e não sobrescreve o guardado", () => {
    const store = new MemoryStore();
    const old = JSON.stringify({ format: "cards-of-the-hero/profile", version: PROFILE_VERSION + 1, profile: {} });
    store.setItem(PROFILE_KEY, old);
    const app = mkApp(store);
    expect(app.notice).toMatch(/versão/);
    startRun(app);
    app.keyDown("Escape");
    press(app, "abandon");
    press(app, "abandon");
    expect(store.getItem(PROFILE_KEY)).toBe(old);
  });

  it("sem armazenamento o jogo roda do mesmo jeito (só não salva)", () => {
    const app = new App(content, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, profile: createProfile() }, () => 1);
    startRun(app);
    expect(app.screen).toBe("map");
    expect(app.titleButtons.find((b) => b.id === "export")!.enabled).toBe(true); // exporta a run em memória
  });
});

describe("exportar e importar o save", () => {
  it("exportar entrega o JSON do save; importar numa instalação nova restaura a mesma run", () => {
    let exported = "";
    const a = mkApp(new MemoryStore(), { exportText: (t) => (exported = t) });
    startRun(a);
    a.keyDown("Escape");
    const text = a.exportSave();
    expect(text).toBe(exported);
    expect(JSON.parse(exported).version).toBe(SAVE_VERSION);

    const store = new MemoryStore();
    const b = mkApp(store);
    expect(b.importSave(exported)).toBe(true);
    expect(b.active).toBe(true);
    expect(b.run).toEqual(a.run);
    expect(restoreRun(content, store.getItem(SAVE_KEY)!)).toMatchObject({ ok: true, run: a.run });
    press(b, "continue");
    expect(b.screen).toBe("map");
  });

  it("importar com uma run em andamento é recusado; arquivo ruim ou de outra versão só avisa", () => {
    const a = mkApp();
    startRun(a);
    a.keyDown("Escape");
    const text = a.exportSave()!;
    expect(a.importSave(text)).toBe(false);
    expect(a.notice).toMatch(/Abandone/);

    const b = mkApp();
    expect(b.importSave("não é json")).toBe(false);
    expect(b.notice).toMatch(/JSON/);
    expect(b.importSave(JSON.stringify({ format: SAVE_FORMAT, version: 42, run: {} }))).toBe(false);
    expect(b.notice).toContain("42");
    expect(b.active).toBe(false);
    expect(b.screen).toBe("title");
  });

  it("o botão Importar pede o arquivo ao navegador", () => {
    let asked = 0;
    const app = new App(content, { seed: 1, character: "guerreiro", title: true, profile: createProfile(), requestImport: () => asked++ }, () => 1);
    press(app, "import");
    expect(asked).toBe(1);
  });
});

describe("seleção de personagem com Ascensão e semente", () => {
  it("o Mago começa bloqueado: escolher não começa a run e diz como liberar", () => {
    liberacao.personagens = false; // aqui valem as regras de desbloqueio (o interruptor temporário volta no afterEach)
    const app = mkApp();
    press(app, "new");
    app.pickCharacter(1);
    expect(app.screen).toBe("select");
    expect(app.notice).toMatch(/bloqueado/);
    expect(app.notice).toMatch(/chefe do ato 1/);
    app.keyDown("2");
    app.keyDown("Enter");
    expect(app.screen).toBe("select");
    const p = characterTileRect(1);
    app.pointerDown(...at(p));
    expect(app.screen).toBe("select");
    app.pointerMove(...at(p));
    expect(app.infoLines()[0]).toMatch(/bloqueado/);
  });

  it("depois de derrotar o chefe do ato 1, o Mago passa a poder ser escolhido (e a run dele não tem as cartas ainda bloqueadas)", () => {
    const app = mkApp();
    startRun(app);
    // Vai até o chefe do ato 1 e o derrota.
    app.run = { ...app.run, phase: "combat", position: { floor: 12, index: 0 }, path: [{ floor: 12, index: 0 }] };
    (app as unknown as { afterChange(p: string): void }).afterChange("map");
    winFight(app);
    app.pointerDown(5, 5);
    expect(app.profile.unlocked).toContain("chefe-do-ato-1");
    expect(app.lastUnlocked.map((u) => u.id)).toContain("chefe-do-ato-1");
    app.keyDown("s"); // pula a carta do chefe: ato 2
    app.keyDown("Escape");
    press(app, "abandon");
    press(app, "abandon");
    press(app, "new");
    app.pickCharacter(1);
    expect(app.screen).toBe("map");
    expect(app.run.character).toBe("mago");
    expect(app.run.locked).toContain("convergencia");
    expect(app.run.locked).not.toContain("mago");
  });

  it("Ascensão: o seletor vai de 0 até o maior nível liberado e a run leva o nível escolhido", () => {
    const profile: Profile = { ...createProfile(), unlocked: ["chefe-do-ato-1"], ascension: { guerreiro: 3 } };
    const app = mkApp(new MemoryStore(), { profile });
    press(app, "new");
    for (let i = 0; i < 6; i++) app.keyDown("+");
    expect(app.ascensionChoice).toBe(3);
    app.keyDown("-");
    expect(app.ascensionChoice).toBe(2);
    app.pointerDown(...at(ASC_PLUS));
    expect(app.ascensionChoice).toBe(3);
    app.keyDown("2"); // Mago: ainda sem Ascensão liberada (o seletor dele fica em 0)
    expect(app.ascensionChoice).toBe(0);
    app.keyDown("+");
    expect(app.ascensionChoice).toBe(0);
    expect(app.notice).toMatch(/Vença uma run com Maga para liberar a Ascensão 1/);
    app.keyDown("1"); // de volta ao Guerreiro: a escolha dele (3) foi guardada
    expect(app.ascensionChoice).toBe(3);
    app.keyDown("-");
    app.keyDown("Enter");
    expect(app.run.ascension).toBe(2);
    expect(app.run.maxHp).toBe(HP_GUERREIRO);
  });

  it("sem Ascensão liberada o seletor fica em 0", () => {
    const app = mkApp();
    press(app, "new");
    app.keyDown("+");
    expect(app.ascensionChoice).toBe(0);
  });

  it("semente opcional: a mesma semente digitada dá o mesmo mapa, e vazio usa uma semente própria", () => {
    const withSeed = (text: string) => {
      const app = mkApp();
      press(app, "new");
      app.keyDown("s");
      for (const ch of text) app.keyDown(ch);
      app.keyDown("Enter");
      app.keyDown("1");
      app.keyDown("Enter");
      return app.run;
    };
    const a = withSeed("987654");
    const b = withSeed("987654");
    expect(a.seed).toBe(987654);
    expect(b.map).toEqual(a.map);
    expect(b.nextMaps).toEqual(a.nextMaps);
    expect(withSeed("desafio").seed).toBe(seedFromText("desafio"));
    expect(withSeed("desafio").map).toEqual(withSeed("desafio").map);
    expect(withSeed("").seed).toBe(7); // sem texto: a semente da instalação
    expect(withSeed("987655").map).not.toEqual(a.map);
  });

  it("enquanto o campo da semente recebe teclas, números não escolhem personagem; Backspace apaga; Esc sai do campo", () => {
    const app = mkApp();
    press(app, "new");
    app.keyDown("s");
    app.keyDown("1");
    app.keyDown("2");
    expect(app.screen).toBe("select");
    expect(app.seedText).toBe("12");
    app.keyDown("Backspace");
    expect(app.seedText).toBe("1");
    app.keyDown("Escape");
    expect(app.seedFocus).toBe(false);
    expect(app.screen).toBe("select");
    app.keyDown("Escape"); // agora volta ao menu
    expect(app.screen).toBe("title");
  });
});

describe("tela de desbloqueios", () => {
  it("lista os marcos, mostra o progresso e volta ao menu", () => {
    const app = mkApp();
    app.abrirFeitos();
    expect(app.screen).toBe("unlocks");
    expect(app.content.unlocks).toHaveLength(35);
    expect(app.infoLines()[0]).toMatch(/Ascensão liberada/);
    app.keyDown("Escape");
    expect(app.screen).toBe("title");
    expect(unlockProgress(app.profile, unlock("cinco-runs"))).toBe("0/5");
  });

  it("os marcos cumpridos ficam marcados e os efeitos aparecem na escolha do herói", () => {
    const profile = evaluateCombatEnd(content, createProfile(), (() => {
      const run = createRun(content, { seed: 1, character: "guerreiro" });
      const combat = createCombat(content, { seed: 1, character: "guerreiro", encounter: "rei-ogro", kind: "boss" }).state;
      combat.phase = "won";
      return { run, combat };
    })()).profile;
    const app = mkApp(new MemoryStore(), { profile });
    app.abrirFeitos();
    app.keyDown("Enter");
    press(app, "new");
    app.pickCharacter(1);
    expect(app.run.character).toBe("mago");
  });
});

describe("mapa: clique continua funcionando com a tela inicial por cima", () => {
  it("cliques no mapa são ignorados enquanto o menu está aberto", () => {
    const app = mkApp();
    startRun(app);
    app.keyDown("Escape");
    const room = app.run.map.floors[10]![0]!; // (a sala do andar 11, longe dos botões do menu)
    const c = nodeCenter(room.floor, room.index, app.run.map.floors[10]!.length);
    expect(mapNodeAt(app.run.map.floors.map((f) => f.length), c.x, c.y)).not.toBeNull();
    app.pointerDown(c.x, c.y);
    expect(app.screen).toBe("title");
    expect(app.run.position).toBeNull();
    const b = titleButtonRect(0);
    app.pointerDown(...at(b)); // Continuar
    expect(app.screen).toBe("map");
  });
});
