// Ferramenta de simulação: o nível de Ascensão chega às runs do realista.ts e a varredura monta a tabela por nível.
import { describe, expect, it } from "vitest";
import { content as C } from "../src/data";
import { simular, tabelaDeAscensao, type Contagens } from "../src/tools/realista";

describe("realista: Ascensão", () => {
  it("simular repassa o nível de Ascensão para a run (nível inexistente é recusado pelo motor)", () => {
    const c = simular(C, "guerreiro", "generico", "novo", 1, 6000, undefined, 8);
    expect(c.ascensao).toBe(8);
    expect(c.runs).toBe(1);
    expect(() => simular(C, "guerreiro", "generico", "novo", 1, 6000, undefined, C.ascension.length + 1)).toThrow(/Ascensão/);
  });

  it("a tabela tem uma linha por herói e uma coluna por nível, com vitória ± erro padrão", () => {
    const c = (heroi: string, ascensao: number, vitorias: number): Contagens => ({
      heroi, robo: "especialista", perfil: "novo", runs: 100, ascensao, venceAto: [100, 100, vitorias], mortes: {}, pocoesPegas: 0,
      pocoesUsadas: {}, pocoesSobraram: 0, ouroGasto: 0, melhoradas: 0, baralho: 0, reliquias: 0, nivelMedioNoFim: 1, ms: 0,
    });
    const linhas = tabelaDeAscensao([c("mago", 0, 64), c("mago", 1, 50), c("elfa", 0, 100)]);
    expect(linhas[1]).toMatch(/A0\s+A1$/);
    expect(linhas[2]).toMatch(/^mago\s+64\.0±4\.8\s+50\.0±5\.0$/);
    expect(linhas[3]).toMatch(/^elfa\s+100\.0±0\.0\s+-$/);
  });
});
