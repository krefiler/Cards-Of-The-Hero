import { describe, expect, it } from "vitest";
import { SANGRIA_DA_ARTE, recorteCover } from "../src/ui/render";

describe("ilustração da carta preenchendo a janela", () => {
  it("a área da arte é a janela (x 7-98, y 8-68) com 3 px de sangria: x 4-101, y 5-71", () => {
    expect(SANGRIA_DA_ARTE).toEqual({ x: 4, y: 5, w: 97, h: 66 });
  });
  it("cover: a arte 4:3 cobre a área inteira, sem esticar; corta cima e baixo, com o centro do corte a ~40%", () => {
    const { sx, sy, sw, sh } = recorteCover(120, 90, SANGRIA_DA_ARTE);
    expect(sw / sh).toBeCloseTo(SANGRIA_DA_ARTE.w / SANGRIA_DA_ARTE.h, 5); // mesma proporção da área: sem distorcer
    expect(sw).toBeCloseTo(120, 5); // a largura toda
    expect(sh).toBeLessThan(90); expect(sx).toBeCloseTo(0, 5);
    expect(sy).toBeGreaterThanOrEqual(0); expect(sy + sh).toBeLessThanOrEqual(90 + 1e-9);
    const cortadoEmCima = sy, cortadoEmbaixo = 90 - sh - sy;
    expect(cortadoEmCima).toBeLessThan(cortadoEmbaixo); // o centro fica acima do meio: corta menos em cima
  });
  it("uma arte mais larga que a janela é cortada dos lados; uma menor é ampliada para cobrir", () => {
    const larga = recorteCover(300, 100, SANGRIA_DA_ARTE);
    expect(larga.sh).toBeCloseTo(100, 5); expect(larga.sw).toBeLessThan(300);
    const pequena = recorteCover(48, 36, SANGRIA_DA_ARTE);
    expect(pequena.sw).toBeLessThanOrEqual(48);
  });
});
