// Árvore de talentos: dados (cor de cada ramo, ícone de cada talento) e regras de apresentação (arvore.ts).
import { describe, expect, it } from "vitest";
import { createProfile, buyTalent, talentsOf, treeOf } from "../src/engine";
import { content } from "../src/data";
import { alternativasDe, caminhoDoSimbolo, corDoRamo, ehSuporte, estadoVisual, ramoPrincipal, simboloDe } from "../src/ui/arvore";

const herois = Object.keys(content.characters).filter((id) => treeOf(content, id));

describe("dados da árvore", () => {
  it("todo ramo tem cor hexadecimal e todo talento tem ícone (andar 7: final_<ramo>)", () => {
    for (const id of herois) {
      const tree = treeOf(content, id)!;
      for (const b of tree.branches) expect(b.color, `${id}/${b.id}`).toMatch(/^#[0-9a-fA-F]{6}$/);
      for (const t of talentsOf(content, id)) {
        expect(t.icon, t.id).toBeTruthy();
        if (t.floor === 7) expect(t.icon).toBe(`final_${t.branch}`);
        else expect(t.icon).toMatch(/^simb_[a-z]+$/);
      }
    }
  });
  it("o caminho da arte do símbolo vem de simbolos/ ou finais/", () => {
    expect(caminhoDoSimbolo("simb_espada")).toContain("/arvore/simbolos/simb_espada.png");
    expect(caminhoDoSimbolo("final_furia")).toContain("/arvore/finais/final_furia.png");
  });
});

describe("apresentação da árvore", () => {
  const id = "necromante";
  const t = talentsOf(content, id);
  const tree = treeOf(content, id)!;
  const [b0, b1] = [tree.branches[0]!.id, tree.branches[1]!.id];
  const compra = (ids: string[]) => {
    let p = { ...createProfile(), xp: { [id]: 1_000_000 } } as ReturnType<typeof createProfile>;
    for (const x of ids) p = buyTalent(content, p, id, x);
    return p;
  };
  const tronco = t.filter((x) => x.floor === 0)[0]!;
  const f1a = t.find((x) => x.branch === b0 && x.floor === 1)!;
  const f1b = t.find((x) => x.branch === b1 && x.floor === 1)!;
  const [f2a, f2b] = t.filter((x) => x.branch === b0 && x.floor === 2);

  it("estados: bloqueado, disponível, aprendido, descartado", () => {
    const p0 = createProfile();
    expect(estadoVisual(content, p0, id, tronco)).toBe("disponivel");
    expect(estadoVisual(content, p0, id, f2a!)).toBe("bloqueado");
    const p = compra([tronco.id, f1a.id, f2a!.id]);
    expect(estadoVisual(content, p, id, f2a!)).toBe("aprendido");
    expect(estadoVisual(content, p, id, f2b!)).toBe("descartado");
  });
  it("ramo principal é o de mais talentos; o outro ramo comprado é suporte", () => {
    expect(ramoPrincipal(content, createProfile(), id)).toBeNull();
    const p = compra([tronco.id, f1a.id, f2a!.id, f1b.id]);
    expect(ramoPrincipal(content, p, id)).toBe(b0);
    expect(ehSuporte(content, p, id, f1b)).toBe(true);
    expect(ehSuporte(content, p, id, f1a)).toBe(false);
    expect(ehSuporte(content, p, id, tronco)).toBe(false);
  });
  it("alternativa: a outra opção do andar; nos finais, os outros finais", () => {
    expect(alternativasDe(content, id, f2a!).map((x) => x.id)).toEqual([f2b!.id]);
    expect(alternativasDe(content, id, f1a)).toEqual([]);
    const fin = t.filter((x) => x.floor === 7);
    expect(alternativasDe(content, id, fin[0]!).length).toBe(fin.length - 1);
  });
  it("cor do ramo e símbolo do talento", () => {
    expect(corDoRamo(content, id, b0)).toMatch(/^#/);
    expect(simboloDe(f2a!)).toBe(f2a!.icon);
  });
});

import { GLIFOS_FINOS } from "../src/ui/typography";
describe("glifos do C e do ç", () => {
  it("o C e o c têm a abertura do lado direito e o Ç e o ç, a cedilha; todas as linhas têm a mesma largura", () => {
    for (const [ch, g] of Object.entries(GLIFOS_FINOS)) {
      expect(new Set(g.rows.map((r) => r.length)).size, ch).toBe(1);
      expect(g.rows.some((r) => r.startsWith("###") && r.endsWith("..."), ch)).toBe(true); // linha aberta à direita
    }
    expect(GLIFOS_FINOS["Ç"]!.rows.length).toBeGreaterThan(GLIFOS_FINOS["C"]!.rows.length);
    expect(GLIFOS_FINOS["ç"]!.rows.length).toBeGreaterThan(GLIFOS_FINOS["c"]!.rows.length);
  });
  it("os nomes dos ramos só usam letras que a fonte desenha (C/Ç/ç tratados à parte)", () => {
    for (const id of herois) for (const b of treeOf(content, id)!.branches) expect(b.name).toMatch(/^[A-Za-zÀ-ÿ ]+$/);
  });
});

import { APRENDER_BUTTON, ARVORE_PAINEL, ARVORE_VIEW, ARV_PAINEL_PAD, ARV_UTIL, ARV_VOLTAR, REFAZER_BUTTON, W, H, arvCentroY, arvEixoX } from "../src/ui/layout";
describe("grade única da tela de talentos", () => {
  it("a área útil fica 24 px (12 unidades) para dentro da moldura, nos 4 lados", () => {
    expect(ARV_UTIL.x).toBe(6 + 12);
    expect(ARV_UTIL.y).toBe(6 + 12);
    expect(W - (ARV_UTIL.x + ARV_UTIL.w)).toBe(6 + 12);
    expect(H - (ARV_UTIL.y + ARV_UTIL.h)).toBe(6 + 12);
  });
  it("árvore e painel têm o mesmo topo e a mesma base, 24 px entre si, e o painel tem 300 px", () => {
    expect(ARVORE_VIEW.y).toBe(ARVORE_PAINEL.y);
    expect(ARVORE_VIEW.y + ARVORE_VIEW.h).toBe(ARVORE_PAINEL.y + ARVORE_PAINEL.h);
    expect(ARVORE_PAINEL.x - (ARVORE_VIEW.x + ARVORE_VIEW.w)).toBe(12);
    expect(ARVORE_PAINEL.w * 2).toBe(300);
    expect(ARVORE_VIEW.x).toBe(ARV_UTIL.x);
    expect(ARVORE_PAINEL.x + ARVORE_PAINEL.w).toBe(ARV_UTIL.x + ARV_UTIL.w);
    expect(ARVORE_PAINEL.y + ARVORE_PAINEL.h).toBe(ARV_UTIL.y + ARV_UTIL.h);
  });
  it("as 3 colunas ficam centralizadas, com a mesma distância entre si e até as bordas", () => {
    const [a, b, c] = [0, 1, 2].map(arvEixoX) as [number, number, number];
    expect(Math.abs((b - a) - (c - b))).toBeLessThanOrEqual(1);
    expect(Math.abs((a - ARVORE_VIEW.x) - (ARVORE_VIEW.x + ARVORE_VIEW.w - c))).toBeLessThanOrEqual(1);
  });
  it("os andares 1 a 7 são equidistantes e ficam entre a faixa dos nomes e o tronco", () => {
    for (let f = 2; f <= 7; f++) expect(arvCentroY(f - 1) - arvCentroY(f)).toBe(23);
    expect(arvCentroY(7)).toBeGreaterThan(ARVORE_VIEW.y + 16);
    expect(arvCentroY(0)).toBeLessThan(ARVORE_VIEW.y + ARVORE_VIEW.h);
  });
  it("Voltar na margem direita sem tocar a moldura; botões do painel lado a lado, dentro do padding, na base", () => {
    expect(ARV_VOLTAR.x + ARV_VOLTAR.w).toBe(ARV_UTIL.x + ARV_UTIL.w);
    expect(ARV_VOLTAR.y).toBe(ARV_UTIL.y);
    expect(APRENDER_BUTTON.y).toBe(REFAZER_BUTTON.y);
    expect(APRENDER_BUTTON.x).toBe(ARVORE_PAINEL.x + ARV_PAINEL_PAD);
    expect(REFAZER_BUTTON.x + REFAZER_BUTTON.w).toBe(ARVORE_PAINEL.x + ARVORE_PAINEL.w - ARV_PAINEL_PAD);
    expect(APRENDER_BUTTON.y + APRENDER_BUTTON.h).toBe(ARVORE_PAINEL.y + ARVORE_PAINEL.h - ARV_PAINEL_PAD);
    expect(REFAZER_BUTTON.x).toBeGreaterThan(APRENDER_BUTTON.x + APRENDER_BUTTON.w);
  });
});
