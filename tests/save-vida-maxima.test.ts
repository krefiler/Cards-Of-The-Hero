// Save de uma run que pegou o Coração do Colosso (+15 de vida máxima ao pegar) precisa carregar.
import { describe, expect, it } from "vitest";
import { content as real } from "../src/data";
import { claimRelic, createRun, implausible, makeSave, restoreRun, serializeRun, type RunState } from "../src/engine";

const HEROIS = Object.keys(real.characters);
const pega = (run: RunState, relic: string) =>
  claimRelic({ ...run, phase: "reward", reward: { gold: 0, cards: [], resolved: true, picked: null, potion: null, potionTaken: false, relic, relicTaken: false } } as RunState, real);

describe("vida máxima do save", () => {
  it.each(HEROIS)("%s: run com o Coração do Colosso carrega", (H) => {
    for (const ascension of [0, 8]) {
      const run = createRun(real, { seed: 3, character: H, ascension });
      const r = pega(run, "coracao-do-colosso");
      expect(r.maxHp).toBe(run.maxHp + 15);
      expect(implausible(real, r), H + " A" + ascension).toBeNull();
      const volta = restoreRun(real, serializeRun(r));
      expect(volta.ok, volta.ok ? "" : volta.message).toBe(true);
    }
  });

  it.each(HEROIS)("%s: Coração do Colosso somado à vida de eventos carrega", (H) => {
    const run = createRun(real, { seed: 3, character: H });
    const r = pega(run, "coracao-do-colosso");
    const comEvento: RunState = { ...r, maxHp: r.maxHp + 4, hp: r.hp + 4, vidaDeEventos: 4 };
    expect(implausible(real, comEvento)).toBeNull();
    expect(restoreRun(real, serializeRun(comEvento)).ok).toBe(true);
  });

  it.each(HEROIS)("%s: vida máxima editada continua recusada", (H) => {
    const run = createRun(real, { seed: 3, character: H });
    // sem a relíquia, +15 não é possível
    expect(implausible(real, { ...run, maxHp: run.maxHp + 15, hp: run.hp + 15 })).toBe("vida máxima diferente da possível");
    const r = pega(run, "coracao-do-colosso");
    // com a relíquia, só o valor com os +15 dela vale
    expect(implausible(real, { ...r, maxHp: r.maxHp + 1 })).toBe("vida máxima diferente da possível");
    expect(implausible(real, { ...r, maxHp: run.maxHp, hp: run.hp })).toBe("vida máxima diferente da possível");
    const volta = restoreRun(real, makeSave({ ...r, maxHp: r.maxHp + 50 }));
    expect(volta.ok).toBe(false);
  });

  it("a Maga subiu de 65 para 70 de vida: a run salva com a vida antiga continua carregando", () => {
    expect(real.characters["mago"]!.maxHp).toBe(70);
    for (const ascension of [0, 8]) {
      const run = createRun(real, { seed: 3, character: "mago", ascension });
      const antiga = ascension === 8 ? Math.floor(65 * 0.95 + 1e-9) : 65;
      const salva: RunState = { ...run, maxHp: antiga, hp: Math.min(run.hp, antiga) };
      expect(implausible(real, salva)).toBeNull();
      expect(restoreRun(real, serializeRun(salva)).ok).toBe(true);
      // valores que nem a vida nova nem a antiga produzem continuam recusados
      expect(implausible(real, { ...salva, maxHp: antiga + 2 })).toBe("vida máxima diferente da possível");
    }
  });
});
