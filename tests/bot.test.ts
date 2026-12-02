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
