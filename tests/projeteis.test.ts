// Física dos projéteis: carga, voo com aceleração, chegada exata ao alvo no tempo previsto, rastro e esticar pela velocidade.
import { describe, expect, it } from "vitest";
import {
  PROJETEIS, anguloNoVoo, duracaoDoVoo, duracaoTotal, estadoDoProjetil, perfilComVoo, perfilDoProjetil, perfilDoTipo, pontosDoRastroFisico,
  posicaoNoVoo, tempoAteOContato, velocidade,
} from "../src/render/projeteis";

const de = { x: 60, y: 140 };
const perto = { x: 180, y: 130 }, longe = { x: 400, y: 120 };
const perfis = Object.entries(PROJETEIS.perfis);

describe("perfis (data/projeteis.json)", () => {
  it("todo projétil de arte e todo tipo de dano apontam para um perfil que existe", () => {
    for (const nome of Object.keys(PROJETEIS.projeteis)) expect(perfilDoProjetil(nome), nome).toBeDefined();
    for (const tipo of Object.keys(PROJETEIS.tipoDeDano)) expect(perfilDoTipo(tipo), tipo).toBeDefined();
  });
  it("o raio não voa (80 ms de carga) e os demais voam entre 350 e 550 ms", () => {
    expect(PROJETEIS.perfis["raio"]!.instantaneo).toBe(true);
    expect(PROJETEIS.perfis["raio"]!.cargaMs).toBe(80);
    for (const [nome, p] of perfis) {
      if (p.instantaneo) continue;
      expect(p.cargaMs, nome).toBeGreaterThanOrEqual(90);
      expect(p.cargaMs, nome).toBeLessThanOrEqual(180);
      expect(duracaoDoVoo(p, de, perto), nome).toBeGreaterThanOrEqual(350);
      expect(duracaoDoVoo(p, de, longe), nome).toBeLessThanOrEqual(550);
    }
  });
  it("fogo acelera forte (2,5), gelo pouco (1,6), poção quase constante e a flecha tem arco", () => {
    expect(PROJETEIS.perfis["fogo"]!.curva).toBe(2.5);
    expect(PROJETEIS.perfis["gelo"]!.curva).toBe(1.6);
    expect(PROJETEIS.perfis["pocao"]!.curva).toBeLessThan(1.3);
    expect(PROJETEIS.perfis["flecha"]!.arco).toBeGreaterThan(0);
    expect(PROJETEIS.perfis["estelar"]!.espiral).toBeDefined();
  });
});

describe("física do voo", () => {
  for (const [nome, perfil] of perfis) {
    for (const [rotulo, alvo] of [["perto", perto], ["longe", longe]] as const) {
      for (const reduzir of [false, true]) {
        it(`${nome} (${rotulo}${reduzir ? ", movimento reduzido" : ""}): chega exatamente ao alvo no tempo previsto, e antes disso não chegou`, () => {
          const total = duracaoTotal(perfil, de, alvo, reduzir);
          const fim = estadoDoProjetil(perfil, de, alvo, total, reduzir);
          expect(fim.fase).toBe("fim");
          expect(fim.pos.x).toBeCloseTo(alvo.x, 6);
          expect(fim.pos.y).toBeCloseTo(alvo.y, 6);
          const antes = estadoDoProjetil(perfil, de, alvo, total - 40, reduzir);
          expect(antes.fase).not.toBe("fim");
          if (!perfil.instantaneo) expect(Math.hypot(antes.pos.x - alvo.x, antes.pos.y - alvo.y)).toBeGreaterThan(0.5);
        });
      }
    }
    it(`${nome}: durante a carga fica na mão, pequeno e crescendo`, () => {
      const a = estadoDoProjetil(perfil, de, longe, 5), b = estadoDoProjetil(perfil, de, longe, perfil.cargaMs - 5);
      expect(a.fase).toBe("carga");
      expect(a.pos).toEqual(de);
      expect(b.escala).toBeGreaterThan(a.escala);
      expect(a.escala).toBeLessThan(1);
    });
  }

  it("a aceleração é t^curva: a metade do tempo cobre menos de um terço do caminho no fogo", () => {
    const p = PROJETEIS.perfis["fogo"]!;
    const meio = posicaoNoVoo({ ...p, onda: undefined }, de, longe, 0.5);
    expect((meio.x - de.x) / (longe.x - de.x)).toBeCloseTo(Math.pow(0.5, 2.5), 6);
    expect(velocidade(p, 0.2)).toBeLessThan(velocidade(p, 0.9)); // vai ficando mais rápido
    expect(velocidade(p, 1)).toBe(1); // chega na velocidade máxima
  });

  it("a ondulação do fogo some ao acelerar (no começo se afasta da reta, no fim volta a ela)", () => {
    const p = PROJETEIS.perfis["fogo"]!;
    const reta = (u: number) => de.y + (longe.y - de.y) * Math.pow(u, p.curva);
    const desvio = (u: number) => Math.abs(posicaoNoVoo(p, de, longe, u).y - reta(u));
    expect(desvio(0.2)).toBeGreaterThan(0.5);
    expect(desvio(0.97)).toBeLessThan(desvio(0.2));
    // sem ondulação com "reduzir movimento"
    expect(Math.abs(posicaoNoVoo(p, de, longe, 0.2, true).y - reta(0.2))).toBeLessThan(1e-9);
  });

  it("a flecha faz um arco para cima e a poção, uma parábola alta e quase constante", () => {
    const f = PROJETEIS.perfis["flecha"]!, p = PROJETEIS.perfis["pocao"]!;
    const meioF = posicaoNoVoo(f, de, longe, 0.5), meioP = posicaoNoVoo(p, de, longe, 0.5);
    expect(meioF.y).toBeLessThan(de.y + (longe.y - de.y) * Math.pow(0.5, f.curva));
    expect(de.y - meioP.y).toBeGreaterThan(20);
  });

  it("a flecha aponta para onde vai (acompanha a curva) e a poção gira no ar", () => {
    const f = PROJETEIS.perfis["flecha"]!, p = PROJETEIS.perfis["pocao"]!;
    expect(anguloNoVoo(f, de, longe, 0.1)).toBeLessThan(anguloNoVoo(f, de, longe, 0.9)); // sobe e depois desce
    expect(anguloNoVoo(p, de, longe, 1) - anguloNoVoo(p, de, longe, 0)).toBeCloseTo(2 * Math.PI * (p.giroVoltas ?? 0), 6);
  });

  it("o rastro e o esticar crescem com a velocidade; com 'reduzir movimento' não estica", () => {
    const p = PROJETEIS.perfis["fogo"]!;
    const total = duracaoTotal(p, de, longe), voo = total - p.cargaMs;
    const cedo = p.cargaMs + voo * 0.15, tarde = p.cargaMs + voo * 0.95;
    expect(pontosDoRastroFisico(p, de, longe, tarde).length).toBeGreaterThan(pontosDoRastroFisico(p, de, longe, cedo).length);
    expect(estadoDoProjetil(p, de, longe, tarde).estica).toBeGreaterThan(estadoDoProjetil(p, de, longe, cedo).estica);
    expect(estadoDoProjetil(p, de, longe, tarde, true).estica).toBe(1);
    expect(pontosDoRastroFisico(p, de, longe, 10)).toEqual([]); // na carga não há rastro
  });

  it("o voo é mais curto com 'reduzir movimento' e mais longo para alvos mais longe", () => {
    const p = PROJETEIS.perfis["gelo"]!;
    expect(duracaoDoVoo(p, de, longe, true)).toBeLessThan(duracaoDoVoo(p, de, longe, false));
    expect(duracaoDoVoo(p, de, longe)).toBeGreaterThan(duracaoDoVoo(p, de, perto));
  });
});

describe("salva com vários alvos: o dano espera o contato do mais distante", () => {
  it("tempoAteOContato = carga + voo do alvo mais longe, e perfilComVoo fixa esse voo para todos", () => {
    const p = PROJETEIS.perfis["fogo"]!;
    const total = tempoAteOContato(p, de, [perto, longe]);
    expect(total).toBe(p.cargaMs + duracaoDoVoo(p, de, longe));
    const fixo = perfilComVoo(p, total - p.cargaMs);
    expect(duracaoTotal(fixo, de, perto)).toBe(total);
    expect(duracaoTotal(fixo, de, longe)).toBe(total);
    const r = estadoDoProjetil(fixo, de, perto, total);
    expect([r.pos.x, r.pos.y]).toEqual([perto.x, perto.y]);
  });
});
