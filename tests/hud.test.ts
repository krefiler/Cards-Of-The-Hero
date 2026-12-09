// HUD enxuta do combate: sem a faixa de cima, pilhas e botões nos cantos, chão mais baixo, mão sobre o piso.
import { describe, expect, it } from "vitest";
import {
  CHAO_Y, DISCARD_PILE, DRAW_PILE, END_TURN, ENERGY_ORB, EXHAUST_PILE, H, HAND_Y, INDICADOR_Y, OPCOES_COMBAT_BUTTON, OURO_POS, STATUS_DY, W,
  HAND_CARD_H, HAND_CARD_W, HAND_ESCALA, HUD_DIREITA, ajustarIntencao, handRects, previewRect, PREVIEW_W, PREVIEW_H, CARD_W, enemyRect, intentRect, potionSlotRect, type Rect,
} from "../src/ui/layout";
import { SPRITES_INIMIGOS } from "../src/render/catalogo";

const dentro = (r: Rect) => r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H;
const toca = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe("HUD enxuta", () => {
  it("pilhas nos cantos de baixo (compra à esquerda, descarte à direita, exaurido junto do descarte) e o encerrar turno acima deles", () => {
    expect(DRAW_PILE.x).toBeLessThan(W / 2);
    expect(DISCARD_PILE.x).toBeGreaterThan(W / 2);
    expect(EXHAUST_PILE.x + EXHAUST_PILE.w).toBeLessThanOrEqual(DISCARD_PILE.x);
    expect(EXHAUST_PILE.w * EXHAUST_PILE.h).toBeLessThan(DISCARD_PILE.w * DISCARD_PILE.h);
    expect(END_TURN.y + END_TURN.h).toBeLessThanOrEqual(DISCARD_PILE.y);
    expect(END_TURN.w * END_TURN.h).toBeLessThan(90 * 20); // menor que o botão antigo
    for (const r of [DRAW_PILE, DISCARD_PILE, EXHAUST_PILE, END_TURN, OPCOES_COMBAT_BUTTON]) expect(dentro(r)).toBe(true);
  });

  it("menu e poções no canto superior direito; a energia e o ouro ao lado da mão, na coluna da esquerda", () => {
    expect(OPCOES_COMBAT_BUTTON.y).toBeLessThan(24);
    expect(OPCOES_COMBAT_BUTTON.x + OPCOES_COMBAT_BUTTON.w).toBeGreaterThan(W - 12);
    for (let i = 0; i < 3; i++) {
      const p = potionSlotRect(i, 3);
      expect(p.y).toBeLessThan(24);
      expect(p.x + p.w).toBeLessThanOrEqual(OPCOES_COMBAT_BUTTON.x);
      expect(p.w).toBeGreaterThanOrEqual(16); // alvo de toque (com a folga do dedo chega a ~44 px)
    }
    expect(ENERGY_ORB.cx + ENERGY_ORB.r).toBeLessThan(60);
    expect(OURO_POS.y).toBeLessThan(ENERGY_ORB.cy - ENERGY_ORB.r);
    expect(OURO_POS.y).toBeGreaterThan(INDICADOR_Y);
    expect(toca({ x: ENERGY_ORB.cx - ENERGY_ORB.r, y: ENERGY_ORB.cy - ENERGY_ORB.r, w: 2 * ENERGY_ORB.r, h: 2 * ENERGY_ORB.r }, DRAW_PILE)).toBe(false);
  });

  it("o chão desceu e a mão cobre o piso; a linha do chão fica acima das cartas", () => {
    expect(CHAO_Y).toBeGreaterThanOrEqual(170);
    expect(HAND_Y).toBeGreaterThan(CHAO_Y);
    expect(INDICADOR_Y).toBe(CHAO_Y + STATUS_DY); // os indicadores de recurso ficam na linha dos ícones de status
  });

  it("os inimigos grandes têm a intenção acima da cabeça, dentro da tela; só o rei e o brutamontes são reduzidos", () => {
    for (const [id, ator] of [["ogro", 1], ["ogro-brutamontes", 0.89], ["rei-ogro", 0.74]] as const) {
      expect(SPRITES_INIMIGOS[id]!.escala).toBe(ator);
      const r = enemyRect(0, 1, id, [id]);
      expect(r.y).toBeGreaterThanOrEqual(13);
      expect(intentRect(0, 1, id, [id]).y).toBeGreaterThanOrEqual(0);
    }
  });

  it("a mão aparece inteira (cartas a 80%, nada cortado pela borda de baixo) e a ampliada é a carta cheia, maior que a da mão", () => {
    expect(HAND_ESCALA).toBe(0.8);
    for (const n of [1, 5, 10]) for (const r of handRects(n)) {
      expect(r.y + r.h).toBeLessThanOrEqual(H);
      expect(r.w).toBeCloseTo(CARD_W * 0.8, 5);
      expect(r.x).toBeGreaterThanOrEqual(58); // à direita da coluna da energia e do ouro
      expect(r.x + r.w).toBeLessThanOrEqual(END_TURN.x);
    }
    expect(HAND_CARD_W).toBeLessThan(CARD_W);
    expect(HAND_CARD_H + HAND_Y).toBeLessThanOrEqual(H);
    const p = previewRect(handRects(5, 2)[2]!);
    expect(p.w).toBe(PREVIEW_W);
    expect(p.w).toBeGreaterThan(HAND_CARD_W * 1.5);
    expect(p.y + PREVIEW_H).toBeLessThanOrEqual(H);
    expect(p.x).toBeGreaterThanOrEqual(0);
  });

  it("a intenção nunca fica sobre as poções e o menu do canto: desliza para a esquerda, ao lado da cabeça", () => {
    const a = ajustarIntencao(440, 3, 30);
    expect(a.x + 30).toBeLessThanOrEqual(HUD_DIREITA.x);
    expect(ajustarIntencao(200, -8, 30)).toEqual({ x: 200, y: 2 }); // fora do alto da tela: sobe até o limite
    expect(ajustarIntencao(440, 40, 30)).toEqual({ x: 440, y: 40 }); // abaixo da faixa: não mexe
    for (const slots of [2, 3, 4]) expect(potionSlotRect(0, slots).x).toBeGreaterThanOrEqual(HUD_DIREITA.x);
    const dois = ["ogro-brutamontes", "ogro-brutamontes"];
    const dir = enemyRect(1, 2, dois[1], dois);
    expect(intentRect(1, 2, dois[1], dois).y).toBeGreaterThanOrEqual(0);
    expect(dir.y).toBeGreaterThanOrEqual(13);
  });
});
