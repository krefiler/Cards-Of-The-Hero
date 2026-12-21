// Tela de combate alvo (docs/arte/combate_alvo.md): medidas em pixels internos (960x540), convertidas em unidades (2 px).
import { describe, expect, it } from "vitest";
import { BARRA_HEROI, CHAO_Y, CARD_COMBATE_H, CARD_COMBATE_W, DISCARD_PILE, DRAW_PILE, END_TURN, ENERGY_ORB, EXHAUST_PILE, HAND_CENTER_X, HAND_GAP, HAND_Y, HERO_CX, INTENCAO_H, INTENCAO_W, OPCOES_COMBAT_BUTTON, TELA_CHEIA_BUTTON, enemyPlace, handRects, intentRect, potionSlotRect } from "../src/ui/layout";

const px = (r: { x: number; y: number; w: number; h: number }) => [r.x * 2, r.y * 2, r.w * 2, r.h * 2];

describe("combate alvo: medidas", () => {
  it("pés em y 347, herói em x 172 e inimigo único em x 729", () => {
    expect(CHAO_Y * 2).toBe(347);
    expect(HERO_CX * 2).toBe(172);
    expect(enemyPlace(0, 1).cx * 2).toBeCloseTo(729, 0);
  });

  it("topo: barra do herói, poções, tela cheia e menu", () => {
    expect(px(BARRA_HEROI)).toEqual([80, 45, 132, 23]);
    expect([0, 1, 2].map((i) => px(potionSlotRect(i, 3))[0])).toEqual([740, 779, 818]);
    expect(px(TELA_CHEIA_BUTTON).slice(0, 3)).toEqual([866, 9, 36]);
    expect(px(OPCOES_COMBAT_BUTTON).slice(0, 3)).toEqual([910, 9, 36]);
  });

  it("selo de intenção 61x26 sobre o inimigo; ouro, orbe e pilhas nos cantos de baixo", () => {
    expect([INTENCAO_W * 2, INTENCAO_H * 2]).toEqual([61, 26]);
    expect(intentRect(0, 1).y * 2).toBe(79);
    expect([ENERGY_ORB.cx * 2, ENERGY_ORB.cy * 2, ENERGY_ORB.r * 2]).toEqual([67, 443, 26]);
    expect(px(DRAW_PILE).slice(0, 2)).toEqual([20, 479]);
    expect(px(DISCARD_PILE)).toEqual([838, 476, 40, 38]);
    expect(px(EXHAUST_PILE)).toEqual([890, 476, 51, 38]);
    expect(px(END_TURN)).toEqual([795, 419, 149, 40]);
  });

  it("mão: cartas 106x155 lado a lado (espaço 12), centro em x 470, topo em y 359", () => {
    expect([CARD_COMBATE_W * 2, CARD_COMBATE_H * 2, HAND_GAP * 2, HAND_CENTER_X * 2, HAND_Y * 2]).toEqual([106, 155, 12, 470, 359]);
    const r = handRects(5);
    expect(r.map((c) => c.y)).toEqual(Array(5).fill(HAND_Y)); // sem leque
    for (let i = 1; i < 5; i++) expect((r[i]!.x - r[i - 1]!.x) * 2).toBe(118); // 106 + 12
    expect(((r[0]!.x + r[4]!.x + CARD_COMBATE_W) / 2) * 2).toBeCloseTo(470, 0);
  });
});
