import { describe, expect, it } from "vitest";
import {
  CARD_W, H, HAND_Y, W, enemyRect, handIndexAt, handRects, inside, integerScale, toGameCoords, HERO, DRAW_PILE,
  DISCARD_PILE, EXHAUST_PILE, END_TURN,
} from "../src/ui/layout";

describe("resolução e escala", () => {
  it("a resolução interna é 480x270", () => {
    expect([W, H]).toEqual([480, 270]);
  });

  it("a escala é sempre inteira e cabe na janela", () => {
    expect(integerScale(1920, 1080)).toBe(4);
    expect(integerScale(1440, 900)).toBe(3);
    expect(integerScale(1919, 1079)).toBe(3); // 3,99 → 3, nunca 3,99
    expect(integerScale(1000, 2000)).toBe(2); // limitada pela largura
    for (let w = 100; w < 2500; w += 137) for (let h = 100; h < 1500; h += 91) {
      const s = integerScale(w, h);
      expect(Number.isInteger(s)).toBe(true);
      expect(s).toBeGreaterThanOrEqual(1);
      if (w >= W && h >= H) expect(W * s <= w && H * s <= h).toBe(true);
    }
  });

  it("janela menor que a tela interna usa escala 1", () => {
    expect(integerScale(300, 200)).toBe(1);
  });

  it("converte o clique da janela em pixel interno", () => {
    expect(toGameCoords(100 + 30, 50 + 9, 100, 50, 3)).toEqual({ x: 10, y: 3 });
    expect(toGameCoords(100 + 31, 50 + 11, 100, 50, 3)).toEqual({ x: 10, y: 3 });
  });
});

describe("mão de cartas", () => {
  it("fica dentro da tela e centralizada, de 1 a 10 cartas", () => {
    for (let n = 1; n <= 10; n++) {
      const rects = handRects(n);
      expect(rects).toHaveLength(n);
      expect(rects[0]!.x).toBeGreaterThanOrEqual(36);
      const last = rects[n - 1]!;
      expect(last.x + last.w).toBeLessThanOrEqual(404); // sem encostar nos botões e pilhas
      expect(rects.every((r) => r.y === HAND_Y)).toBe(true);
    }
  });

  it("até 7 cartas não se sobrepõem; com 10 se sobrepõem mas todas continuam à mostra", () => {
    const seven = handRects(7);
    for (let i = 1; i < 7; i++) expect(seven[i]!.x).toBeGreaterThanOrEqual(seven[i - 1]!.x + CARD_W);
    const ten = handRects(10);
    for (let i = 1; i < 10; i++) expect(ten[i]!.x).toBeGreaterThan(ten[i - 1]!.x + 20);
  });

  it("a carta sob o mouse sobe", () => {
    expect(handRects(5, 2)[2]!.y).toBeLessThan(HAND_Y);
  });

  it("acerta a carta clicada; em sobreposição vence a mais à direita", () => {
    const r = handRects(10);
    expect(handIndexAt(10, r[3]!.x + 2, HAND_Y + 10)).toBe(3);
    expect(handIndexAt(10, r[9]!.x + 20, HAND_Y + 10)).toBe(9);
    expect(handIndexAt(10, 240, 50)).toBe(-1);
    // Dentro da área em que 3 e 4 se cruzam, a de cima é a 4.
    expect(handIndexAt(10, r[4]!.x + 1, HAND_Y + 10)).toBe(4);
  });

  it("a carta elevada mantém o foco enquanto o mouse está nela", () => {
    const r = handRects(10);
    const hovered = handRects(10, 3)[3]!;
    // Ponto na parte elevada da carta 3 (acima da base das outras), dentro da área da 4:
    const x = r[4]!.x + 1, y = hovered.y + 1;
    expect(handIndexAt(10, x, y, 3)).toBe(3);
  });
});

describe("elementos fixos", () => {
  it("inimigos não se sobrepõem entre si nem ao herói", () => {
    const rs = [0, 1, 2, 3].map(enemyRect);
    for (let i = 0; i < rs.length; i++) {
      expect(rs[i]!.x + rs[i]!.w).toBeLessThanOrEqual(W);
      if (i > 0) expect(rs[i]!.x).toBeGreaterThanOrEqual(rs[i - 1]!.x + rs[i - 1]!.w);
    }
    expect(rs[0]!.x).toBeGreaterThanOrEqual(HERO.x + HERO.w);
  });

  it("pilhas e botão cabem na tela sem se sobrepor", () => {
    const all = [DRAW_PILE, DISCARD_PILE, EXHAUST_PILE, END_TURN];
    for (const r of all) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(W);
      expect(r.y + r.h).toBeLessThanOrEqual(H);
    }
    expect(inside(END_TURN, END_TURN.x, END_TURN.y)).toBe(true);
    expect(inside(END_TURN, END_TURN.x + END_TURN.w, END_TURN.y)).toBe(false);
  });
});

describe("espaços de inimigo com invocação", () => {
  it("os 5 espaços cabem na tela sem sobrepor uns aos outros nem ao botão de encerrar o turno", async () => {
    const { enemyRect: er, END_TURN: end, MAX_ENEMIES_SLOTS } = await import("../src/ui/layout").then((m) => ({ ...m, MAX_ENEMIES_SLOTS: 5 }));
    const rects = Array.from({ length: MAX_ENEMIES_SLOTS }, (_, i) => er(i));
    rects.forEach((r, i) => {
      expect(r.x + r.w).toBeLessThanOrEqual(480);
      if (i > 0) expect(r.x).toBeGreaterThanOrEqual(rects[i - 1]!.x + rects[i - 1]!.w + 4);
      expect(r.y + r.h).toBeLessThan(end.y);
    });
  });
});
