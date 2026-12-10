import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { content } from "../src/data";
import { arteDaCarta, molduraDaCarta } from "../src/ui/render";

describe("ilustração e moldura das cartas", () => {
  it.each(["espadachim", "bruxa_astral", "alquimista", "necromante", "guardiao", "assassino", "guerreiro", "mago"])("toda carta de %s (e a melhorada) aponta para um arquivo que existe", (personagem) => {
    const base = Object.values(content.cards).filter((c) => c.character === personagem);
    expect(base.length).toBeGreaterThanOrEqual(60);
    for (const c of base) expect(existsSync(`public${arteDaCarta(c)}`), c.id).toBe(true);
  });
  it("outras classes e cartas sem personagem não têm ilustração", () => {
    const outra = Object.values(content.cards).find((c) => c.character && !["espadachim", "bruxa_astral", "alquimista", "necromante", "guardiao", "assassino", "guerreiro", "mago"].includes(c.character))!;
    expect(arteDaCarta(outra)).toBeUndefined();
    expect(arteDaCarta({ id: "x", character: undefined, upgradeOf: undefined })).toBeUndefined();
  });
  it("a moldura vem da raridade (inicial e comum usam a comum) e cada uma tem a sobreposição", () => {
    expect(molduraDaCarta("basic", false)).toBe("/assets/cartas/molduras/moldura_comum.png");
    expect(molduraDaCarta("common", true)).toBe("/assets/cartas/molduras/moldura_comum_sobreposicao.png");
    expect(molduraDaCarta("uncommon", false)).toBe("/assets/cartas/molduras/moldura_incomum.png");
    expect(molduraDaCarta("rare", true)).toBe("/assets/cartas/molduras/moldura_rara_sobreposicao.png");
    for (const r of ["basic", "common", "uncommon", "rare"] as const)
      for (const s of [false, true]) expect(existsSync(`public${molduraDaCarta(r, s)}`)).toBe(true);
  });
});
