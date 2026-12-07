import { describe, expect, it } from "vitest";
import { legacy as content } from "./fixtures/legacy";
import { runBotCombat } from "../src/tools/bot";

const run = (seed: number, encounter = "duo-inicial") =>
  runBotCombat(content, { seed, character: "guerreiro", encounter });

describe("jogador robô com os dados reais", () => {
  it("é reproduzível: mesma semente, mesmo resultado", () => {
    expect(run(7).state).toEqual(run(7).state);
  });

  it("todos os combates terminam", () => {
    for (let seed = 1; seed <= 100; seed++) {
      expect(["won", "lost"]).toContain(run(seed).result);
      expect(["won", "lost"]).toContain(run(seed, "goblin-solo").result);
    }
  });

  it("o encontro simples é vencível na maioria das sementes", () => {
    let wins = 0;
    for (let seed = 1; seed <= 100; seed++) if (run(seed, "goblin-solo").result === "won") wins++;
    expect(wins).toBeGreaterThan(50);
  });
});

describe("robôs e a relíquia opcional", () => {
  it("o genérico pega relíquia sem ponto negativo; o Núcleo Instável tem", async () => {
    const { content: C } = await import("../src/data");
    const { relicTemPontoNegativo } = await import("../src/tools/bot");
    expect(relicTemPontoNegativo(C.relics["nucleo-instavel"]!)).toBe(true);
    expect(relicTemPontoNegativo(C.relics["medalha-de-ferro"]!)).toBe(false);
  });

  it("o especialista pega o Núcleo Instável com baralho de cartas caras e o deixa com baralho barato", async () => {
    const { content: C } = await import("../src/data");
    const { createRun } = await import("../src/engine");
    const { querRelicaEspecialista } = await import("../src/tools/especialista");
    const run = createRun(C, { seed: 1, character: "guerreiro" });
    const cara = Object.values(C.cards).find((c) => c.cost >= 2 && !c.upgradeOf && c.character === "guerreiro")!.id;
    const barata = Object.values(C.cards).find((c) => c.cost === 1 && !c.upgradeOf && c.character === "guerreiro")!.id;
    const baralho = (id: string) => ({ ...run, deck: Array.from({ length: 14 }, (_, i) => ({ uid: i, id })) });
    const def = C.relics["nucleo-instavel"]!;
    expect(querRelicaEspecialista(C, baralho(cara), def)).toBe(true);
    expect(querRelicaEspecialista(C, baralho(barata), def)).toBe(false);
    expect(querRelicaEspecialista(C, baralho(barata), C.relics["medalha-de-ferro"]!)).toBe(true);
  });
});
