import { describe, expect, it } from "vitest";
import {
  canvasOffset, INTENCAO_Y, INTENCAO_H, CARD_W, HAND_CARD_W, PREVIEW_W, H, HAND_Y, INTERNAL_H, INTERNAL_W, UNIT, W, displayMetrics, enemyRect, enemyPlace, CHAO_Y, PROFUNDIDADE, STATUS_DY, handIndexAt, handRects, inside, integerScale, toGameCoords, HERO, DRAW_PILE,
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

describe("exibição: maior escala que cabe, inteira ou fracionada, proporção 16:9 e devicePixelRatio", () => {
  it("escala inteira quando a sobra é pequena (até ~15% da área)", () => {
    expect(displayMetrics(1920, 1080, 1)).toEqual({ scale: 2, width: 1920, height: 1080, cssWidth: 1920, cssHeight: 1080 });
    expect(displayMetrics(2880, 1800, 1).scale).toBe(3);
    expect(displayMetrics(3840, 2160, 1).scale).toBe(4);
    expect(displayMetrics(2000, 1100, 1).scale).toBe(2); // 2,03 → sobra mínima: fica em 2
    expect(displayMetrics(1000, 600, 1).scale).toBe(1); // 1,04 → fica em 1
  });

  it("escala fracionada quando a inteira deixaria mais de ~15% vazio: o jogo ocupa a janela", () => {
    const m = displayMetrics(1440, 900, 1); // 1,5 em vez de 1
    expect(m.scale).toBeCloseTo(1.5);
    expect([m.width, m.height]).toEqual([1440, 810]);
    expect(displayMetrics(1919, 1079, 1).scale).toBeCloseTo(1919 / 960 > 1079 / 540 ? 1079 / 540 : 1919 / 960, 3); // 1,998: não cai para 1
    expect(displayMetrics(1366, 768, 1).width).toBe(1365);
  });

  it("janela menor que a tela interna encolhe o jogo (fracionada) em vez de cortar", () => {
    const m = displayMetrics(500, 300, 1);
    expect(m.scale).toBeCloseTo(500 / 960); // limitada pela largura
    expect(m.cssHeight).toBeLessThanOrEqual(300);
    expect(displayMetrics(10, 10, 1).scale).toBe(0.25); // nunca abaixo do mínimo
  });

  it("com devicePixelRatio 2 o canvas tem o dobro de pixels físicos e o CSS o devolve ao tamanho da janela", () => {
    const m = displayMetrics(1440, 900, 2);
    expect(m).toEqual({ scale: 3, width: 2880, height: 1620, cssWidth: 1440, cssHeight: 810 });
    const retina = displayMetrics(1920, 1080, 2);
    expect(retina.scale).toBe(4);
    expect([retina.width, retina.height]).toEqual([3840, 2160]);
    expect([retina.cssWidth, retina.cssHeight]).toEqual([1920, 1080]);
  });

  it("devicePixelRatio fracionário: 1536x864 a 1,25 são 1920x1080 físicos, escala 2", () => {
    const m = displayMetrics(1536, 864, 1.25);
    expect(m.scale).toBe(2);
    expect([m.width, m.height]).toEqual([1920, 1080]);
    expect(m.cssWidth).toBeCloseTo(1536);
    expect(m.cssHeight).toBeCloseTo(864);
  });

  it("a proporção é 16:9 (até o arredondamento) e o canvas nunca passa da janela", () => {
    for (let w = 300; w < 4200; w += 173) for (let h = 200; h < 2400; h += 111) for (const dpr of [1, 1.25, 1.5, 2, 3]) {
      const m = displayMetrics(w, h, dpr);
      expect(m.scale).toBeGreaterThanOrEqual(0.25);
      expect(Math.abs(m.width / m.height - 16 / 9)).toBeLessThan(0.02);
      if (m.scale > 0.25) {
        expect(m.cssWidth).toBeLessThanOrEqual(w + 1e-6);
        expect(m.cssHeight).toBeLessThanOrEqual(h + 1e-6);
      }
      // quando a escala é inteira, a sobra é de no máximo ~15% da área do jogo em tela cheia na dimensão limitante
      if (Number.isInteger(m.scale)) {
        const fit = Math.min((w * dpr) / 960, (h * dpr) / 540);
        expect((m.scale / fit) ** 2).toBeGreaterThanOrEqual(0.85 - 1e-9);
      }
    }
  });

  it("o clique acerta em qualquer escala: converte a posição da janela em unidades de tela", () => {
    for (const unit of [1.5, 2, 2.4, 3.75]) {
      for (const [gx = 0, gy = 0] of [[0, 0], [10, 3], [239, 135], [479, 269]]) {
        const left = 37, top = 12;
        const p = toGameCoords(left + (gx + 0.5) * unit, top + (gy + 0.5) * unit, left, top, unit);
        expect(p).toEqual({ x: gx, y: gy });
      }
    }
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
    for (let i = 1; i < 5; i++) expect(five[i]!.x).toBeGreaterThanOrEqual(five[i - 1]!.x + HAND_CARD_W - 1);
    const six = handRects(6);
    expect(six[1]!.x).toBeLessThan(six[0]!.x + CARD_W);
    const ten = handRects(10);
    for (let i = 1; i < 10; i++) expect(ten[i]!.x).toBeGreaterThan(ten[i - 1]!.x + 20);
  });

  it("a carta sob o mouse cresce para ~1,3x e sobe (por cima de tudo, enquanto o mouse está nela)", () => {
    for (const n of [1, 5, 10]) for (let i = 0; i < n; i++) {
      const base = handRects(n)[i]!;
      const zoom = handRects(n, i)[i]!;
      expect(zoom.w / base.w).toBeGreaterThan(1.5); // a ampliada (84x118) é bem maior que a carta da mão (80%)
      expect(zoom.w).toBe(PREVIEW_W);
      expect(zoom.y).toBeLessThan(base.y);
      expect(zoom.y + zoom.h).toBeLessThanOrEqual(H);
      expect(base.y - zoom.y).toBeGreaterThanOrEqual(26 - 1); // sobe além de só crescer
    }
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
  it("inimigos: lado direito (de ~50% em diante), espaçados por igual; com 4 ou mais, duas profundidades", () => {
    for (const n of [1, 2, 3, 4, 5]) {
      const rs = Array.from({ length: n }, (_, i) => enemyRect(i, n));
      const ps = Array.from({ length: n }, (_, i) => enemyPlace(i, n));
      rs.forEach((r, i) => {
        expect(r.x, `x ${i}/${n}`).toBeGreaterThanOrEqual(Math.floor(W * 0.5) + 2);
        expect(r.x + r.w).toBeLessThanOrEqual(W);
        expect(r.x).toBeGreaterThanOrEqual(HERO.x + HERO.w);
        expect(r.y + r.h, `pés ${i}/${n}`).toBeLessThanOrEqual(CHAO_Y + 2);
        expect(r.y - 13, "a intenção cabe acima").toBeGreaterThanOrEqual(36);
      });
      // Com até 3 inimigos: uma só fileira, sem se tocar e espaçados por igual. Com 4+: ímpares na frente (1ª, 3ª, 5ª), pares atrás.
      if (n < 4) {
        expect(ps.every((p) => p.fileira === "frente" && p.feet === CHAO_Y)).toBe(true);
        for (let i = 1; i < n; i++) expect(rs[i]!.x).toBeGreaterThanOrEqual(rs[i - 1]!.x + rs[i - 1]!.w);
        if (n >= 3) expect(ps[2]!.cx - ps[1]!.cx).toBeCloseTo(ps[1]!.cx - ps[0]!.cx, 5);
      } else {
        expect(ps.map((p) => p.fileira)).toEqual(Array.from({ length: n }, (_, i) => (i % 2 === 0 ? "frente" : "tras")));
        ps.forEach((p) => expect(p.feet).toBe(p.fileira === "frente" ? CHAO_Y : CHAO_Y - PROFUNDIDADE));
        for (let i = 2; i < n; i++) expect(rs[i]!.x).toBeGreaterThanOrEqual(rs[i - 2]!.x + rs[i - 2]!.w); // a mesma fileira não se cobre
        expect(ps[1]!.cx - ps[0]!.cx).toBeCloseTo(ps[n - 1]!.cx - ps[n - 2]!.cx, 5);
      }
    }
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
  it("os 5 espaços cabem na tela, acima da mão e longe do botão de encerrar o turno, com as barras abaixo dos pés", async () => {
    const { enemyRect: er, enemyPlace: ep, END_TURN: end } = await import("../src/ui/layout");
    for (let i = 0; i < 5; i++) {
      const r = er(i, 5);
      expect(r.x + r.w).toBeLessThanOrEqual(480);
      expect(r.y + r.h).toBeLessThan(end.y);
      expect(r.y).toBeGreaterThanOrEqual(INTENCAO_Y + INTENCAO_H); // o corpo começa abaixo dos andares da barra, dos ícones e da intenção
      expect(ep(i, 5).feet).toBeLessThanOrEqual(HAND_Y + 2); // os pés ficam na linha da mão
    }
  });
});

describe("exibição nítida: canvas em pixel físico inteiro", () => {
  const janelas: [number, number][] = [[800, 450], [1366, 768], [1440, 900], [1920, 1080], [2560, 1300], [300, 200], [1, 1]];
  const dprs = [1, 1.25, 1.5, 1.75, 2, 2.5, 3];

  it("o canvas tem tamanho físico inteiro e a escala medida em pixels físicos", () => {
    for (const [w, h] of janelas) for (const d of dprs) {
      const m = displayMetrics(w, h, d);
      expect(Number.isInteger(m.width), `${w}x${h}@${d}`).toBe(true);
      expect(Number.isInteger(m.height), `${w}x${h}@${d}`).toBe(true);
      expect(m.width).toBe(Math.floor(INTERNAL_W * m.scale));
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

  it("exemplo: 1366x768 a 1x ocupa a janela (escala fracionada) e fica centrado em pixels inteiros", () => {
    const m = displayMetrics(1366, 768, 1);
    expect([m.width, m.height]).toEqual([1365, 768]);
    expect(canvasOffset(1366, 768, 1)).toEqual({ left: 0, top: 0 });
  });
});
