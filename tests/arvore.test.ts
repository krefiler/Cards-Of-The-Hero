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
