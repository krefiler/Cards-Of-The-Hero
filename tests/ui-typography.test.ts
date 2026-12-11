import { describe, expect, it } from "vitest";
import { FONTE_DOS_DIGITOS, FONT_FAMILY, MIN_TEXT_PX, SIZES, baseDoTexto, ellipsize, fitLine, partirDigitos, snapPos, snapSize, tamanhoDosDigitos, wrapLines } from "../src/ui/typography";
import { UNIT } from "../src/ui/layout";

/** Fonte falsa: cada caractere ocupa 5 unidades. */
const measure = (s: string) => s.length * 5;

describe("tamanhos de texto", () => {
  it("só há tamanhos múltiplos de 11 pixels internos (a grade da Pixelify Sans): 22, 33 e 44", () => {
    expect(SIZES.map((size) => size * UNIT)).toEqual([22, 33, 44]);
    for (const size of SIZES) expect((size * UNIT) % 11).toBe(0);
    expect(Math.min(...SIZES) * UNIT).toBe(MIN_TEXT_PX);
    expect(MIN_TEXT_PX).toBe(22);
  });

  it("qualquer tamanho pedido (na escala antiga) vira um permitido: 8 texto, 12 a 16 subtítulo, 20 em diante título", () => {
    expect([5, 6, 7, 8, 9].map(snapSize)).toEqual([11, 11, 11, 11, 11]);
    expect([10, 11, 12, 13, 14, 16, 18].map(snapSize)).toEqual([16.5, 16.5, 16.5, 16.5, 16.5, 16.5, 16.5]);
    expect([20, 24, 30].map(snapSize)).toEqual([22, 22, 22]);
    for (let s = 1; s < 40; s += 0.5) {
      expect((SIZES as readonly number[]).includes(snapSize(s))).toBe(true);
      expect(snapSize(s) * UNIT).toBeGreaterThanOrEqual(MIN_TEXT_PX);
    }
  });

  it("a fonte é a Pixelify Sans, com reserva monoespaçada; os dígitos vêm da Silkscreen", () => {
    expect(FONT_FAMILY.startsWith('"Pixelify Sans"')).toBe(true);
    expect(FONT_FAMILY).toContain("monospace");
    expect(FONTE_DOS_DIGITOS.startsWith('"Silkscreen"')).toBe(true);
  });

  it("os dígitos têm um corpo de pixel inteiro (24, 32 e 48 px internos) e a linha de base cai em pixel inteiro", () => {
    expect(SIZES.map((s) => tamanhoDosDigitos(s) * UNIT)).toEqual([24, 32, 48]);
    for (const s of SIZES) {
      expect((tamanhoDosDigitos(s) * UNIT) % 8).toBe(0);
      expect(Number.isInteger(baseDoTexto(s * UNIT))).toBe(true);
    }
  });

  it("separa o texto em trechos de letras e de dígitos", () => {
    expect(partirDigitos("PV 72/84")).toEqual([
      { texto: "PV ", digitos: false }, { texto: "72", digitos: true }, { texto: "/", digitos: false }, { texto: "84", digitos: true },
    ]);
    expect(partirDigitos("Ouro")).toEqual([{ texto: "Ouro", digitos: false }]);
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
    for (const line of wrapLines(measure, "Arauto da Tempestade corajoso", 40)) expect(measure(line)).toBeLessThanOrEqual(40);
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
