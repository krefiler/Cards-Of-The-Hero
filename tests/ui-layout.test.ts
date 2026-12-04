import { describe, expect, it } from "vitest";
import {
  canvasOffset, CARD_W, H, HAND_Y, INTERNAL_H, INTERNAL_W, UNIT, W, displayMetrics, enemyRect, handIndexAt, handRects, inside, integerScale, toGameCoords, HERO, DRAW_PILE,
  DISCARD_PILE, EXHAUST_PILE, END_TURN,
} from "../src/ui/layout";

describe("resolução e escala", () => {
  it("a resolução interna é 960x540 (16:9), e a grade de desenho tem 480x270 unidades de 2 pixels", () => {
    expect([INTERNAL_W, INTERNAL_H]).toEqual([960, 540]);
    expect(INTERNAL_W / INTERNAL_H).toBeCloseTo(16 / 9);
    expect([W, H, UNIT]).toEqual([480, 270, 2]);
    expect([W * UNIT, H * UNIT]).toEqual([INTERNAL_W, INTERNAL_H]);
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

describe("exibição: escala inteira, proporção 16:9 e devicePixelRatio", () => {
  it("a escala é inteira e medida em pixels físicos; o canvas é 960x540 vezes ela", () => {
    expect(displayMetrics(1920, 1080, 1)).toEqual({ scale: 2, width: 1920, height: 1080, cssWidth: 1920, cssHeight: 1080 });
    expect(displayMetrics(1440, 900, 1).scale).toBe(1);
    expect(displayMetrics(2880, 1800, 1).scale).toBe(3);
    expect(displayMetrics(3840, 2160, 1).scale).toBe(4);
    expect(displayMetrics(1919, 1079, 1).scale).toBe(1); // 1,99 → 1, nunca 1,99
  });

  it("com devicePixelRatio 2 o canvas tem o dobro de pixels físicos e o CSS o devolve ao tamanho da janela", () => {
    const m = displayMetrics(1440, 900, 2);
    expect(m).toEqual({ scale: 3, width: 2880, height: 1620, cssWidth: 1440, cssHeight: 810 });
    const retina = displayMetrics(1920, 1080, 2);
    expect(retina.scale).toBe(4);
    expect([retina.width, retina.height]).toEqual([3840, 2160]);
    expect([retina.cssWidth, retina.cssHeight]).toEqual([1920, 1080]);
  });

  it("devicePixelRatio fracionário: o canvas continua em múltiplo inteiro, só o CSS fica fracionário", () => {
    const m = displayMetrics(1536, 864, 1.25); // 1920x1080 físicos
    expect(m.scale).toBe(2);
    expect([m.width, m.height]).toEqual([1920, 1080]);
    expect(m.cssWidth).toBeCloseTo(1536);
    expect(m.cssHeight).toBeCloseTo(864);
  });

  it("a proporção é sempre 16:9, a escala é sempre inteira e o canvas nunca passa da janela (salvo o mínimo 1)", () => {
    for (let w = 300; w < 4200; w += 173) for (let h = 200; h < 2400; h += 111) for (const dpr of [1, 1.25, 1.5, 2, 3]) {
      const m = displayMetrics(w, h, dpr);
      expect(Number.isInteger(m.scale)).toBe(true);
      expect(m.scale).toBeGreaterThanOrEqual(1);
      expect(m.width / m.height).toBeCloseTo(16 / 9);
      expect(m.width).toBe(INTERNAL_W * m.scale);
      if (w * dpr >= INTERNAL_W && h * dpr >= INTERNAL_H) {
        expect(m.cssWidth).toBeLessThanOrEqual(w + 1e-6);
        expect(m.cssHeight).toBeLessThanOrEqual(h + 1e-6);
      }
    }
  });

  it("janela menor que a tela interna usa escala 1", () => {
    expect(displayMetrics(500, 300, 1).scale).toBe(1);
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

  it("até 5 cartas (a mão inicial) não se sobrepõem; com 10 se sobrepõem mas todas continuam à mostra", () => {
    const five = handRects(5);
    for (let i = 1; i < 5; i++) expect(five[i]!.x).toBeGreaterThanOrEqual(five[i - 1]!.x + CARD_W);
    const six = handRects(6);
    expect(six[1]!.x).toBeLessThan(six[0]!.x + CARD_W);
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

describe("exibição nítida: escala inteira e canvas em pixel físico inteiro", () => {
  const janelas: [number, number][] = [[800, 450], [1366, 768], [1440, 900], [1920, 1080], [2560, 1300], [300, 200], [1, 1]];
  const dprs = [1, 1.25, 1.5, 1.75, 2, 2.5, 3];

  it("a escala é sempre inteira e nunca menor que 1, em qualquer janela e devicePixelRatio", () => {
    for (const [w, h] of janelas) for (const d of dprs) {
      const m = displayMetrics(w, h, d);
      expect(Number.isInteger(m.scale), `${w}x${h}@${d}`).toBe(true);
      expect(m.scale).toBeGreaterThanOrEqual(1);
      expect(m.width).toBe(INTERNAL_W * m.scale);
      expect(m.height).toBe(INTERNAL_H * m.scale);
    }
  });

  it("o canto do canvas cai em pixel físico inteiro (centralizar por CSS cairia em meio pixel)", () => {
    for (const [w, h] of janelas) for (const d of dprs) {
      const o = canvasOffset(w, h, d);
      const m = displayMetrics(w, h, d);
      expect(Math.abs(o.left * d - Math.round(o.left * d)) < 1e-9, `${w}x${h}@${d} left`).toBe(true);
      expect(Math.abs(o.top * d - Math.round(o.top * d)) < 1e-9, `${w}x${h}@${d} top`).toBe(true);
      expect(o.left).toBeGreaterThanOrEqual(0);
      expect(o.top).toBeGreaterThanOrEqual(0);
      if (w * d >= m.width) expect(o.left * d * 2 + m.width).toBeLessThanOrEqual(Math.floor(w * d) + 1); // centrado, sem passar da janela
    }
  });

  it("exemplo: 1366x768 a 1x tem escala 1 e fica centrado em pixels inteiros", () => {
    expect(canvasOffset(1366, 768, 1)).toEqual({ left: 203, top: 114 });
  });
});
