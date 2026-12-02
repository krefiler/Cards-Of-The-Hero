import { describe, expect, it } from "vitest";
import { FONT_FAMILY, MIN_TEXT_PX, SIZES, ellipsize, fitLine, snapPos, snapSize, wrapLines } from "../src/ui/typography";
import { UNIT } from "../src/ui/layout";

/** Fonte falsa: cada caractere ocupa 5 unidades. */
const measure = (s: string) => s.length * 5;

describe("tamanhos de texto", () => {
  it("só há tamanhos múltiplos de 8 pixels internos (a grade da fonte pixelada), e o menor tem 16 px internos", () => {
    for (const size of SIZES) expect((size * UNIT) % 8).toBe(0);
    expect(Math.min(...SIZES) * UNIT).toBe(MIN_TEXT_PX);
    expect(MIN_TEXT_PX).toBe(16);
  });

  it("qualquer tamanho pedido vira um permitido, nunca abaixo de 8 unidades", () => {
    expect([5, 6, 7, 8, 9].map(snapSize)).toEqual([8, 8, 8, 8, 8]);
    expect([10, 11, 12, 13].map(snapSize)).toEqual([12, 12, 12, 12]);
    expect([14, 16, 18].map(snapSize)).toEqual([16, 16, 16]);
    expect([20, 24, 30].map(snapSize)).toEqual([24, 24, 24]);
    for (let s = 1; s < 40; s += 0.5) {
      expect((SIZES as readonly number[]).includes(snapSize(s))).toBe(true);
      expect(snapSize(s) * UNIT).toBeGreaterThanOrEqual(MIN_TEXT_PX);
    }
  });

  it("os títulos têm pelo menos 24 pixels internos", () => {
    expect(snapSize(12) * UNIT).toBeGreaterThanOrEqual(24);
  });

  it("a fonte é pixelada (Silkscreen), com reserva monoespaçada", () => {
    expect(FONT_FAMILY.startsWith('"Silkscreen"')).toBe(true);
    expect(FONT_FAMILY).toContain("monospace");
  });
});

describe("posição do texto", () => {
  it("cai em pixel interno inteiro (múltiplos de meia unidade)", () => {
    expect(snapPos(10)).toBe(10);
    expect(snapPos(10.2)).toBe(10);
    expect(snapPos(10.3)).toBe(10.5);
    expect(snapPos(10.74)).toBe(10.5);
    expect(snapPos(10.76)).toBe(11);
    for (let v = 0; v < 50; v += 0.137) expect(Number.isInteger(snapPos(v) * UNIT)).toBe(true);
  });
});

describe("texto que não cabe", () => {
  it("é cortado com ponto em vez de encolher a fonte", () => {
    expect(ellipsize(measure, "abc", 20)).toBe("abc");
    expect(ellipsize(measure, "abcdefghij", 20)).toBe("abc.");
    expect(measure(ellipsize(measure, "abcdefghij", 20))).toBeLessThanOrEqual(20);
    expect(ellipsize(measure, "abcdefghij", 5)).toBe("a.");
  });

  it("quebra por palavras e parte palavras longas com hífen", () => {
    expect(wrapLines(measure, "um dois tres", 30)).toEqual(["um", "dois", "tres"]);
    expect(wrapLines(measure, "aa bb cc dd", 30)).toEqual(["aa bb", "cc dd"]);
    expect(wrapLines(measure, "Tempestades", 30)).toEqual(["Tempe-", "stades"]);
    expect(wrapLines(measure, "Tempestades", 20)).toEqual(["Tem-", "pes-", "tad-", "es"]);
    for (const line of wrapLines(measure, "Mago das Tempestades corajoso", 40)) expect(measure(line)).toBeLessThanOrEqual(40);
  });

  it("limita o número de linhas e marca o corte", () => {
    const lines = wrapLines(measure, "um dois tres quatro cinco seis", 20, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1]!.endsWith(".")).toBe(true);
    expect(wrapLines(measure, "a b", 20, 5)).toEqual(["a b"]);
  });

  it("texto vazio não gera linhas", () => {
    expect(wrapLines(measure, "   ", 20)).toEqual([]);
  });
});

describe("linhas curtas de carta", () => {
  it("abrevia a maior palavra e preserva os números", () => {
    expect(fitLine(measure, "Vulneravel 2", 100)).toBe("Vulneravel 2");
    expect(fitLine(measure, "Vulneravel 2", 40)).toBe("Vulne. 2");
    expect(fitLine(measure, "2 bloq/carta", 45)).toBe("2 bloq/c.");
    expect(measure(fitLine(measure, "Dor Fortalece 1", 50))).toBeLessThanOrEqual(50);
    expect(fitLine(measure, "Dor Fortalece 1", 50)).toContain("1");
  });

  it("sem palavra para abreviar (só números e siglas), corta com ponto", () => {
    expect(fitLine(measure, "5x3 12", 20)).toBe("5x3.");
    expect(measure(fitLine(measure, "ab cd 1", 15))).toBeLessThanOrEqual(15);
  });
});
