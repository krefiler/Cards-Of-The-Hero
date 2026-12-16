// Santuário do Herói liberado por marcos: textos e painel de baixo com nível atual, próximo nível e o marco embaixo.
import { describe, expect, it } from "vitest";
import { content as C } from "../src/data";
import { createProfile } from "../src/engine";
import { App } from "../src/ui/app";
import { Renderer } from "../src/ui/render";
import { MemoryStore } from "../src/ui/storage";
import { efeitoDoSantuario, linhaDoSantuario, painelDoSantuario } from "../src/ui/santuario";
import { fillTextJuntando } from "./helpers";

const item = (id: string) => C.progression.workshop.find((w) => w.id === id)!;
const perfil = (workshop: Record<string, number> = {}) => ({ ...createProfile(), workshop });

function desenhar(app: App) {
  const texts: string[] = [];
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === "measureText") return (s: string) => ({ width: s.length * 6 });
      if (p === "fillText") return fillTextJuntando(texts);
      return () => undefined;
    },
    set(t, p, v) { t[p] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  new Renderer(ctx, app, 1).frame();
  return texts;
}
const abrir = (workshop: Record<string, number> = {}): App => {
  const app = new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore(), profile: perfil(workshop) }, () => 9);
  app.abrirSantuario();
  return app;
};

describe("Santuário liberado por marcos", () => {
  it("o efeito acumulado de cada nível", () => {
    expect(efeitoDoSantuario(item("bolsa-de-viagem"), 2)).toBe("+20 de ouro inicial");
    expect(efeitoDoSantuario(item("mercador-amigo"), 3)).toBe("preços da loja −15%");
    expect(efeitoDoSantuario(item("acampamento-melhor"), 1)).toBe("a fogueira cura +5%");
  });
  it("nível 0: sem nível atual; nível do meio: atual e próximo; nível máximo: sem próximo", () => {
    const w = item("bolsa-de-viagem");
    expect(painelDoSantuario(C, perfil(), w)).toEqual({ titulo: "Bolsa de Viagem (nível 0/3)", atual: null, proximo: "Próximo nível: +10 de ouro inicial", criterio: "Desbloqueio: Chegar ao nível 6 com qualquer herói (nível 0/6)" });
    expect(painelDoSantuario(C, perfil({ "bolsa-de-viagem": 1 }), w)).toEqual({ titulo: "Bolsa de Viagem (nível 1/3)", atual: "Nível atual: +10 de ouro inicial", proximo: "Próximo nível: +20 de ouro inicial", criterio: "Desbloqueio: Vencer em A4 com 3 heróis diferentes (0/3 heróis)" });
    expect(painelDoSantuario(C, perfil({ "bolsa-de-viagem": 3 }), w)).toEqual({ titulo: "Bolsa de Viagem (nível 3/3)", atual: "Nível atual: +30 de ouro inicial", proximo: null, criterio: "Todos os níveis liberados" });
  });
  it("nenhum texto do Santuário fala em Essência", () => {
    const textos: string[] = [];
    for (const w of C.progression.workshop) {
      textos.push(w.name, w.description, ...w.unlocks.map((m) => m.description));
      for (let lv = 0; lv <= w.unlocks.length; lv++) {
        const p = painelDoSantuario(C, perfil({ [w.id]: lv }), w);
        textos.push(p.titulo, p.atual ?? "", p.proximo ?? "", p.criterio, linhaDoSantuario(w));
      }
    }
    for (const workshop of [{} as Record<string, number>, { "bolsa-de-viagem": 1, "segunda-chance": 1 }]) {
      const app = abrir(workshop);
      textos.push(...desenhar(app), ...app.infoLines());
      for (let i = 0; i < C.progression.workshop.length; i++) { app.santuarioFoco = i; textos.push(...desenhar(app), ...app.infoLines()); }
    }
    expect(textos.filter((s) => /ess[eê]ncia/i.test(s))).toEqual([]);
  });
  it("a tela desenha o efeito por nível, o marco liberado e o próximo marco do emblema selecionado", () => {
    const app = abrir({ "bolsa-de-viagem": 1 });
    app.santuarioFoco = C.progression.workshop.findIndex((w) => w.id === "bolsa-de-viagem");
    const t = desenhar(app).join(" ");
    expect(t).toContain("+10 de ouro inicial por nível.");
    expect(t).toContain("Nível 1 liberado");
    expect(t).toContain("Vencer em A4 com 3 heróis diferentes");
    expect(t).toContain("Total liberado: 1 de 15 níveis");
  });
});
