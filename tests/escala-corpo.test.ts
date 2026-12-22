import { describe, expect, it } from "vitest";
import { ESCALA_DO_CORPO_MAX, ESCALA_DO_CORPO_MIN, escalaComOCorpo, fatorDoCorpo } from "../src/render/escala-corpo";

describe("escala dos efeitos pelo corpo de quem recebe", () => {
  it("altura do corpo ÷ 240, limitada entre 0,5 e 1,45", () => {
    expect(fatorDoCorpo(240)).toBe(1);
    expect(fatorDoCorpo(180)).toBeCloseTo(0.75, 5);
    expect(fatorDoCorpo(60)).toBe(ESCALA_DO_CORPO_MIN); // um slime pequeno
    expect(fatorDoCorpo(600)).toBe(ESCALA_DO_CORPO_MAX); // o Rei Ogro
    expect(fatorDoCorpo(300)).toBeCloseTo(1.25, 5);
  });
  it("a escala com que a biblioteca é desenhada entra na conta", () => {
    expect(fatorDoCorpo(480, 2)).toBe(1);
    expect(fatorDoCorpo(240, 2)).toBe(ESCALA_DO_CORPO_MIN);
  });
  it("valores inválidos voltam a 1 / usam a escala 1", () => {
    expect(fatorDoCorpo(Number.NaN)).toBe(1);
    expect(fatorDoCorpo(240, 0)).toBe(1);
  });
  it("projéteis, cortes em voo e os cristais do Congelado não escalam; o resto, sim", () => {
    for (const n of ["projetil_fogo", "flecha", "pocao_arremessada", "corte", "estocada", "congelado_p", "congelado_g"]) expect(escalaComOCorpo(n)).toBe(false);
    for (const n of ["impacto_fogo", "reacao_vapor", "reacao_explosao", "reacao_estilhaco", "raio", "ressonancia", "barreira", "escudo", "furia", "armadura", "cura", "brotar", "sublimar", "nuvem_toxica", "marca", "esquiva", "fumaca", "impacto_lamina"]) expect(escalaComOCorpo(n)).toBe(true);
  });
});
