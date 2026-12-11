// O texto de uma carta modificada por talento nunca fica vazio e mostra os números novos.
import { describe, expect, it } from "vitest";
import { modifiedCard, scaleModifier, type Modifier } from "../src/engine";
import { content as C } from "../src/data";
import { MARCA_ABRE, cardSummary, descricaoAtualizada, numericos, semMarcas, textoDaCartaComMarcas } from "../src/ui/text";

const TIPOS = ["cardDamage", "cardBlock", "cardStatus", "cardAppend", "bloodDiscount"];

/** Cada par (talento, carta alvo): a carta normal e a melhorada "+". */
function casos() {
  const out: { talento: string; mod: Modifier; carta: string }[] = [];
  for (const t of C.progression.talents) {
    for (const m of t.effects) {
      if (!TIPOS.includes(m.type)) continue;
      const mod = scaleModifier(m, 1);
      const alvos = "card" in mod ? [mod.card]
        : Object.values(C.cards).filter((c) => c.character === t.character && !c.upgradeOf && c.effects.some((e) => e.type === "loseHp")).map((c) => c.id);
      for (const id of alvos) for (const carta of [id, `${id}+`]) if (C.cards[carta]) out.push({ talento: t.id, mod, carta });
    }
  }
  return out;
}

describe("texto de carta com talento", () => {
  const todos = casos();

  it("há talentos desses tipos em vários heróis", () => {
    expect(todos.length).toBeGreaterThan(20);
    expect(new Set(todos.map((c) => C.cards[c.carta]!.character)).size).toBeGreaterThan(3);
  });

  it("a carta alvo (e a melhorada) nunca fica com texto vazio e traz o número novo", () => {
    for (const { talento, mod, carta } of todos) {
      const base = C.cards[carta]!;
      const def = modifiedCard(base, [mod]);
      const t = textoDaCartaComMarcas(base, [mod]);
      const limpo = semMarcas(t);
      const onde = `${talento} → ${carta}`;
      expect(limpo.trim(), onde).not.toBe("");
      expect(cardSummary(def).join("").trim(), `${onde} (resumo)`).not.toBe("");
      if (def === base) continue; // o talento não muda esta carta (ex.: status que ela não aplica)
      const antes = numericos(base.effects), depois = numericos(def.effects.slice(0, base.effects.length));
      depois.forEach((d, i) => { if (d.valor !== antes[i]!.valor) expect(limpo, `${onde}: ${d.valor}`).toMatch(new RegExp(`(?<!\\d)${d.valor}(?!\\d)`)); });
      if (def.effects.length > base.effects.length) expect(limpo, onde).not.toBe(base.description);
      expect(limpo, onde).not.toMatch(/[\u0001\u0002]/);
    }
  });

  it("Lâmina Serrilhada com Lâmina Suja: \"Duas vezes\" com os números novos, em verde", () => {
    const talento = C.progression.talents.find((t) => t.effects.some((e) => e.type === "cardStatus" && e.card === "as-lamina-serrilhada"))!;
    const mods = talento.effects.map((m) => scaleModifier(m, 1));
    const novo = textoDaCartaComMarcas(C.cards["as-lamina-serrilhada"]!, mods);
    expect(novo).toContain(MARCA_ABRE);
    expect(semMarcas(novo)).toMatch(/^Duas vezes: cause 3 de dano e aplique 2 Sangramento\.$/);
    expect(semMarcas(textoDaCartaComMarcas(C.cards["as-lamina-serrilhada+"]!, mods))).toMatch(/^Duas vezes: cause 4 de dano e aplique 2 Sangramento\.$/);
  });

  it("o resumo automático descreve \"repeat\" e nunca devolve vazio", () => {
    const d = modifiedCard(C.cards["as-lamina-serrilhada"]!, C.progression.talents.flatMap((t) => t.effects.filter((e) => e.type === "cardStatus" && e.card === "as-lamina-serrilhada").map((m) => scaleModifier(m, 1))));
    expect(cardSummary(d)).toEqual(["Duas vezes: cause 3 de dano e aplique 2 Sangramento"]);
    for (const c of Object.values(C.cards)) expect(cardSummary(c).join("").trim(), c.id).not.toBe("");
  });

  it("sem talento a carta mostra a descrição original; descricaoAtualizada devolve null sem descrição", () => {
    const c = C.cards["as-lamina-serrilhada"]!;
    expect(textoDaCartaComMarcas(c, [])).toBe(c.description);
    expect(descricaoAtualizada({ ...c, description: undefined }, c)).toBeNull();
  });
});
