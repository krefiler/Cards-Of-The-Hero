import { describe, expect, it } from "vitest";
import { content as C } from "../src/data";
import { createCombat } from "../src/engine";
import { bonusContraCongelado, limiteDoCongelado } from "../src/engine/maga";

/** Talentos de gancho que agora escalam pelo amount (ajuste da curva: andares 1–5 mais fracos, 6–7 mais fortes). */
const t = (id: string) => C.progression.talents.find((x) => x.id === id)!;
const amt = (id: string) => (t(id).effects[0] as { amount: number }).amount;
const tal = (id: string, amount: number) => [{ type: "talent" as const, id, amount }];

describe("talentos que escalam pelo amount", () => {
  it("valores da curva final", () => {
    expect([amt("mg-gelo-protetor"), amt("mg-zero-absoluto"), amt("mg-quebra-gelo")]).toEqual([1, 2, 8]);
    expect([amt("el-ferida-exposta"), amt("el-sentenca")]).toEqual([2, 2]);
    expect([amt("aq-antidoto"), amt("aq-miasma"), amt("gu-furia-duradoura"), amt("rei-dos-ossos")]).toEqual([1, 2, 1, 1]);
    expect([amt("bosque-denso"), amt("floresta-plena"), amt("musgo-leal")]).toEqual([20, 3, 1]);
  });

  it("Congelar Cedo vale contra inimigo comum, não contra chefe", () => {
    const comum = createCombat(C, { seed: 1, character: "mago", encounter: "dupla-de-goblins", modifiers: tal("congelar-cedo", 1) }).state;
    const semTal = createCombat(C, { seed: 1, character: "mago", encounter: "dupla-de-goblins" }).state;
    expect(limiteDoCongelado(comum)).toBe(limiteDoCongelado(semTal) - 1);
    const chefe = createCombat(C, { seed: 1, character: "mago", encounter: "rei-ogro", kind: "boss", modifiers: tal("congelar-cedo", 1) }).state;
    const chefeSem = createCombat(C, { seed: 1, character: "mago", encounter: "rei-ogro", kind: "boss" }).state;
    expect(limiteDoCongelado(chefe)).toBe(limiteDoCongelado(chefeSem));
  });

  it("Quebra-Gelo soma o amount contra inimigo Congelado", () => {
    const s = createCombat(C, { seed: 1, character: "mago", encounter: "dupla-de-goblins", modifiers: tal("quebra-gelo", 5) }).state;
    expect(bonusContraCongelado(s, 0)).toBe(0);
    s.enemies[0]!.statuses["frozen"] = 1;
    expect(bonusContraCongelado(s, 0)).toBe(5);
  });
});
