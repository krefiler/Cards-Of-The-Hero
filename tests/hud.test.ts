// HUD enxuta do combate: sem a faixa de cima, pilhas e botões nos cantos, chão mais baixo, mão sobre o piso.
import { describe, expect, it } from "vitest";
import {
  CHAO_Y, DISCARD_PILE, DRAW_PILE, END_TURN, ENERGY_ORB, EXHAUST_PILE, H, HAND_Y, INDICADOR_Y, OPCOES_COMBAT_BUTTON, OURO_POS, STATUS_DY, W,
  HAND_CARD_H, HAND_CARD_W, HAND_ESCALA, INTENCAO_Y, INTENCAO_H, BARRA_Y, BARRA_H, CHIPS_Y, CONTADOR, handRects, previewRect, PREVIEW_W, PREVIEW_H, CARD_W, enemyRect, intentRect, potionSlotRect, CONTADOR_FIM, TELA_CHEIA_BUTTON, relicCombatRect, enemyPlace, type Rect,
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
    expect(OURO_POS.y).toBeGreaterThan(CHAO_Y);
    expect(toca({ x: ENERGY_ORB.cx - ENERGY_ORB.r, y: ENERGY_ORB.cy - ENERGY_ORB.r, w: 2 * ENERGY_ORB.r, h: 2 * ENERGY_ORB.r }, DRAW_PILE)).toBe(false);
  });

  it("o chão desceu e a mão cobre o piso; a linha do chão fica acima das cartas", () => {
    expect(CHAO_Y).toBeGreaterThanOrEqual(190);
    expect(HAND_Y).toBeGreaterThanOrEqual(CHAO_Y - 2);
    expect(HAND_Y).toBeLessThanOrEqual(CHAO_Y + 4); // a mão só toca nos pés
  });

  it("os inimigos grandes têm a intenção acima da cabeça, dentro da tela; só o rei e o brutamontes são reduzidos", () => {
    for (const [id, ator] of [["ogro", 0.9], ["ogro-brutamontes", 0.78], ["rei-ogro", 0.7]] as const) {
      expect(SPRITES_INIMIGOS[id]!.escala).toBe(ator);
      const r = enemyRect(0, 1, id, [id]);
      expect(r.y).toBeGreaterThanOrEqual(id === "rei-ogro" ? CHIPS_Y + 11 : INTENCAO_Y + INTENCAO_H);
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

  it("andares do alto: poções/menu, barra de vida, ícones de status, intenção (linha fixa) e só então as cabeças; sem nada por cima das poções", () => {
    const menu = OPCOES_COMBAT_BUTTON;
    expect(menu.y + menu.h).toBeLessThan(BARRA_Y); // a barra (e tudo abaixo) fica sempre abaixo do menu e das poções
    for (let i = 0; i < 4; i++) expect(potionSlotRect(i, 4).y + potionSlotRect(i, 4).h).toBeLessThan(BARRA_Y);
    expect(BARRA_Y + BARRA_H).toBeLessThanOrEqual(CHIPS_Y);
    expect(CHIPS_Y + 11).toBeLessThanOrEqual(INTENCAO_Y);
    for (const id of ["ogro", "ogro-brutamontes", "rei-ogro", "goblin", "morcego", "slime-verde"]) {
      const i = intentRect(0, 1, id, [id]);
      const corpo = enemyRect(0, 1, id, [id]);
      if (id === "rei-ogro") { // a intenção do rei fica à esquerda da cabeça, na altura dela
        expect(i.x + i.w, id).toBeLessThanOrEqual(corpo.x);
        expect(i.y, id).toBeGreaterThanOrEqual(corpo.y);
        expect(corpo.y, id).toBeGreaterThanOrEqual(CHIPS_Y + 11); // a coroa fica logo abaixo das barras do topo
        expect(corpo.y, id).toBeLessThanOrEqual(INTENCAO_Y + 6);
      } else {
        expect(i.y, id).toBe(INTENCAO_Y); // a mesma altura para todos
        expect(i.y + INTENCAO_H, id).toBeLessThanOrEqual(corpo.y);
      }
      expect(i.x, id).toBeGreaterThanOrEqual(0);
      expect(i.x + i.w, id).toBeLessThanOrEqual(W);
    }
    expect(CONTADOR.y).toBe(BARRA_Y); // os contadores de classe ficam no andar da barra do herói
  });
});

describe("HUD: bugs do Assassino contra o Senhor da Cripta", () => {
  const sobrepoe = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  it("o espaço do contador acaba antes de onde as barras dos inimigos podem começar", () => {
    expect(CONTADOR.x).toBeLessThan(CONTADOR_FIM);
    expect(CONTADOR_FIM - CONTADOR.x).toBeGreaterThanOrEqual(80); // cabe a Sombra, a caixa mais larga
  });

  it("as relíquias ficam numa fileira do alto, fora da arena, sem tocar poções nem os botões", () => {
    for (let i = 0; i < 12; i++) {
      const r = relicCombatRect(i);
      expect(r.y + r.h).toBeLessThan(19); // acima das barras de vida
      expect(sobrepoe(r, TELA_CHEIA_BUTTON) || sobrepoe(r, OPCOES_COMBAT_BUTTON)).toBe(false);
      for (let p = 0; p < 3; p++) expect(sobrepoe(r, potionSlotRect(p, 3))).toBe(false);
    }
  });

  it("tela cheia, poções e menu ficam lado a lado, sem sobreposição", () => {
    const itens = [TELA_CHEIA_BUTTON, OPCOES_COMBAT_BUTTON, ...[0, 1, 2].map((i) => potionSlotRect(i, 3))];
    itens.forEach((a, i) => itens.forEach((b, j) => { if (i < j) expect(sobrepoe(a, b), `${i} x ${j}`).toBe(false); }));
  });

  it("as faixas de intenção de três inimigos não se sobrepõem", () => {
    const ids = ["senhor-da-cripta", "esqueleto", "esqueleto"];
    const faixas = [0, 1, 2].map((i) => intentRect(i, 3, ids[i], ids));
    faixas.forEach((a, i) => faixas.forEach((b, j) => { if (i < j) expect(sobrepoe(a, b), `${i} x ${j}`).toBe(false); }));
    for (const f of faixas.slice(1)) expect(f.y).toBe(INTENCAO_Y); // o Senhor da Cripta tem a intenção ao lado da cabeça (como o Rei Ogro)
    expect(enemyPlace(0, 3, ids).cx).toBeGreaterThan(0);
  });
});
