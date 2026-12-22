// Nenhum texto cortado, abreviado ou fora da caixa: cartas (nome e descrição), relíquias, poções e opções de evento, nos tamanhos usados.
import { describe, expect, it } from "vitest";
import { fullProfile } from "../src/engine";
import { content as C } from "../src/data";
import { App } from "../src/ui/app";
import { Renderer } from "../src/ui/render";
import { MemoryStore } from "../src/ui/storage";
import { ajustarDescricao, TAMANHO_MINIMO_DA_DESCRICAO } from "../src/ui/typography";
import { semMarcas } from "../src/ui/text";

/** Largura da fonte falsa: o Nunito 800 mede em média 0,58 do tamanho por letra. */
const medir = (t: string, px: number) => t.length * px * 0.58;

/** Desenha a tela e devolve cada texto escrito, na ordem (com o tamanho de fonte de cada um). */
function desenhar(app: App): { s: string; px: number }[] {
  const out: { s: string; px: number }[] = [];
  let px = 11;
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === "measureText") return (s: string) => ({ width: medir(s, px) });
      if (p === "fillText" || p === "strokeText") return (s: string) => { if (p === "fillText") out.push({ s, px }); };
      return () => undefined;
    },
    set(t, p, v) { if (p === "font") px = parseFloat(/(\d+(?:\.\d+)?)px/.exec(String(v))?.[1] ?? "11"); t[p] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  new Renderer(ctx, app, 1).frame();
  return out;
}

/** Palavras que o evento reescreve de propósito ("recebe 60 de ouro" vira "+60 ouro"). */
const PREFIXOS = new Set(["de", "ganha", "ganhe", "recebe", "perde", "perca", "paga", "sofre", "gasta"]);
const novo = (character = "alquimista") => new App(C, { seed: 3, character, profile: fullProfile(C), storage: new MemoryStore() }, () => 1);
const todasAsCartas = () => Object.values(C.cards);
const junto = (l: { s: string }[]) => l.map((t) => t.s).join("").replace(/\s+/g, "");
const sem = (t: string) => t.replace(/\s+/g, "").replace(/º/g, "°");
const palavras = (t: string) => semMarcas(t).split(/\s+/).map((w) => w.replace(/[.,:;!?()*]/g, "")).filter((w) => w.length > 0);

describe("descrição da carta: sempre inteira, dentro da caixa", () => {
  it("toda carta cabe na caixa da carta de combate (80 x 54) e na montada (104 x 54) encolhendo a fonte, sem abreviar", () => {
    const falhas: string[] = [];
    for (const def of todasAsCartas()) {
      const texto = new App(C, { seed: 1, character: def.character ?? "mago", profile: fullProfile(C), storage: new MemoryStore() }, () => 1).textoMarcadoDaCarta(def);
      for (const [larg, alt] of [[80, 54], [104, 54]] as const) {
        const r = ajustarDescricao(medir, texto, larg, alt);
        if (!r.cabe || r.px < TAMANHO_MINIMO_DA_DESCRICAO) falhas.push(`${def.id} (${larg}): ${r.px}px, ${r.linhas.length} linhas`);
        // Todas as palavras estão, sem corte nem abreviação.
        expect(palavras(r.linhas.join(" ")), def.id).toEqual(palavras(texto));
        for (const l of r.linhas) expect(l, def.id).not.toMatch(/\.\.\.|…/);
      }
    }
    expect(falhas).toEqual([]);
  });
});

describe("telas: todo nome e descrição aparecem inteiros", () => {
  it("recompensa com cada carta: nome e todas as palavras da descrição são escritos", () => {
    const cartas = todasAsCartas().filter((c) => !c.id.includes("+"));
    for (let i = 0; i < cartas.length; i += 3) {
      const grupo = cartas.slice(i, i + 3);
      const app = novo(grupo[0]!.character ?? "mago");
      app.run = { ...app.run, phase: "reward", reward: { gold: 1, cards: grupo.map((c) => c.id), resolved: false, picked: null, potionTaken: false, relicTaken: false } } as never;
      const escrito = junto(desenhar(app));
      for (const c of grupo) {
        expect(escrito, c.id).toContain(sem(c.name));
        for (const w of palavras(app.textoMarcadoDaCarta(c))) expect(escrito, `${c.id}: ${w}`).toContain(sem(w));
      }
      expect(escrito).not.toMatch(/\.\.\.|…/);
    }
  });

  it("recompensa com cada relíquia e cada poção: o nome sai inteiro, sem \"...\" nem ponto de abreviação", () => {
    for (const r of Object.values(C.relics)) {
      const app = novo();
      app.run = { ...app.run, phase: "reward", reward: { gold: 1, cards: [], resolved: false, picked: null, potionTaken: false, relic: r.id, relicTaken: false } } as never;
      const t = junto(desenhar(app));
      for (const w of palavras(r.name)) expect(t, `${r.id}: ${w}`).toContain(sem(w));
      expect(t, r.id).not.toMatch(/\.\.\.|…/);
    }
    for (const p of Object.values(C.potions)) {
      const app = novo();
      app.run = { ...app.run, phase: "reward", reward: { gold: 1, cards: [], resolved: false, picked: null, potion: p.id, potionTaken: false, relicTaken: false } } as never;
      const t = junto(desenhar(app));
      for (const w of palavras(p.name)) expect(t, `${p.id}: ${w}`).toContain(sem(w));
    }
  });

  it("cada evento: o título, o texto e as opções saem inteiros", () => {
    for (const ev of Object.values(C.events)) {
      const app = novo();
      app.run = { ...app.run, phase: "event", event: { id: ev.id, chosen: null, prompt: null } } as never;
      const t = junto(desenhar(app));
      expect(t, ev.id).not.toMatch(/\.\.\.|…/);
      for (const w of palavras(ev.name ?? "")) expect(t, `${ev.id}: ${w}`).toContain(sem(w));
      for (const o of ev.options) for (const w of [...palavras(o.text), ...palavras(o.description).filter((x) => !PREFIXOS.has(x.toLowerCase()))]) expect(t, `${ev.id}/${o.text}: ${w}`).toContain(sem(w));
    }
  });
});

describe("loja: a prévia fica na faixa de cima e traz o texto inteiro", () => {
  it("carta, relíquia e poção sob o mouse mostram nome e descrição completos", () => {
    const app = novo("mago");
    const shop = { cards: [{ id: "estabilizar", price: 50, sold: false }], relics: [{ id: Object.keys(C.relics)[0]!, price: 100, sold: false }], potions: [{ id: Object.keys(C.potions)[0]!, price: 30, sold: false }] };
    app.run = { ...app.run, phase: "shop", shop } as never;
    const anyApp = app as unknown as { hoverShop: unknown };
    const casos: [string, string][] = [["card", C.cards["estabilizar"]!.name], ["relic", C.relics[shop.relics[0]!.id]!.name], ["potion", C.potions[shop.potions[0]!.id]!.name]];
    for (const [kind, nome] of casos) {
      anyApp.hoverShop = { kind, index: 0 };
      const t = junto(desenhar(app));
      expect(t, kind).toContain(sem(nome));
      expect(t, kind).not.toMatch(/\.\.\.|…/);
    }
  });
});
