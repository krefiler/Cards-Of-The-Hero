import { describe, expect, it } from "vitest";
import { createRng, nextFloat, nextInt, shuffle } from "../src/engine";

describe("rng", () => {
  it("mesma semente gera a mesma sequência", () => {
    const a = createRng(42), b = createRng(42);
    expect(Array.from({ length: 10 }, () => nextFloat(a))).toEqual(Array.from({ length: 10 }, () => nextFloat(b)));
  });

  it("sementes diferentes geram sequências diferentes", () => {
    expect(nextFloat(createRng(1))).not.toBe(nextFloat(createRng(2)));
  });

  it("nextFloat fica em [0,1) e nextInt respeita o limite", () => {
    const r = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const f = nextFloat(r);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      expect(nextInt(r, 5)).toBeLessThan(5);
    }
  });

  it("shuffle preserva os elementos, não altera a entrada e é reproduzível", () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8];
    const out = shuffle(createRng(3), input);
    expect([...out].sort()).toEqual(input);
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(shuffle(createRng(3), input)).toEqual(out);
  });
});
