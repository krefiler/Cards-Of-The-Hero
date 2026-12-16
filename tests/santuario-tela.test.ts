// Tela nova do Santuário do Herói: estados dos emblemas, marcos, total, escala do fogo, arco e seleção.
import { describe, expect, it } from "vitest";
import { createProfile } from "../src/engine";
import { content as C } from "../src/data";
import { App } from "../src/ui/app";
import { MemoryStore } from "../src/ui/storage";
import { SANT_CENA, SANT_PAINEL, SANT_PEDESTAL, SANT_VOLTAR, santEmblemaAt, santEmblemaCentro, santEmblemaRect } from "../src/ui/layout";
import { escalaDoFogo, estadoDoEmblema, marcosDoSantuario, primeiroIncompleto, totalDoSantuario } from "../src/ui/santuario";

const W = C.progression.workshop;
const perfil = (workshop: Record<string, number> = {}, extra: object = {}) => ({ ...createProfile(), workshop, ...extra });
const abrir = (workshop: Record<string, number> = {}): App => {
  const app = new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore(), profile: perfil(workshop) }, () => 9);
  app.abrirSantuario();
  return app;
};

describe("Santuário: estados, totais e fogo", () => {
  it("estado do emblema: nenhum nível = vazio; algum = parcial; todos = completo", () => {
    expect(estadoDoEmblema(0, 3)).toBe("vazio");
    expect(estadoDoEmblema(1, 3)).toBe("parcial");
    expect(estadoDoEmblema(3, 3)).toBe("completo");
  });
  it("o total soma os níveis liberados (são 15 no conteúdo) e o fogo vai de 0,7 a 1,2", () => {
    expect(totalDoSantuario(C, perfil())).toEqual({ liberados: 0, total: 15 });
    expect(totalDoSantuario(C, perfil({ "bolsa-de-viagem": 2, "segunda-chance": 1 }))).toEqual({ liberados: 3, total: 15 });
    expect(escalaDoFogo(0, 15)).toBeCloseTo(0.7);
    expect(escalaDoFogo(15, 15)).toBeCloseTo(1.2);
    expect(escalaDoFogo(3, 15)).toBeGreaterThan(escalaDoFogo(2, 15));
  });
  it("o primeiro emblema incompleto vem selecionado (e o 0 se estiver tudo liberado)", () => {
    expect(primeiroIncompleto(C, perfil())).toBe(0);
    expect(primeiroIncompleto(C, perfil({ "bolsa-de-viagem": 3 }))).toBe(1);
    const tudo = Object.fromEntries(W.map((w) => [w.id, w.unlocks.length]));
    expect(primeiroIncompleto(C, perfil(tudo))).toBe(0);
    expect(abrir({ "bolsa-de-viagem": 3, "corpo-forte": 3 }).santuarioFoco).toBe(2);
  });
  it("marcos: concluído, o próximo com progresso e os heróis que contam, e os bloqueados", () => {
    const w = W.find((x) => x.id === "bolsa-de-viagem")!;
    const p = perfil({ "bolsa-de-viagem": 1 }, { best: { guerreiro: { won: true, act: 3, floor: 15, ascension: 4 }, mago: { won: true, act: 3, floor: 15, ascension: 5 } } });
    const m = marcosDoSantuario(C, p, w);
    expect(m.map((x) => x.estado)).toEqual(["concluido", "proximo", "bloqueado"]);
    expect(m[1]).toMatchObject({ atual: 2, alvo: 3, herois: ["Guerreiro", "Maga"] });
  });
});

describe("Santuário: arco e seleção", () => {
  it("os 7 emblemas sobem em arco (baixo à esquerda ao alto e ao baixo à direita), dentro da cena e sem se tocar", () => {
    const n = W.length;
    const c = W.map((_, i) => santEmblemaCentro(i, n));
    const alto = Math.min(...c.map((p) => p.y));
    expect(c[0]!.y).toBeGreaterThan(alto + 100);
    expect(c[n - 1]!.y).toBeGreaterThan(alto + 100);
    expect(c[0]!.x).toBeLessThan(c[n - 1]!.x);
    for (let i = 0; i < n; i++) {
      const r = santEmblemaRect(i, n);
      expect(r.x).toBeGreaterThanOrEqual(SANT_CENA.x);
      expect(r.x + r.w).toBeLessThanOrEqual(SANT_PAINEL.x);
      expect(r.y).toBeGreaterThanOrEqual(SANT_CENA.y);
      expect(r.y + r.h).toBeLessThanOrEqual(SANT_CENA.y + SANT_CENA.h);
      for (let j = i + 1; j < n; j++) expect(Math.hypot(c[i]!.x - c[j]!.x, c[i]!.y - c[j]!.y), `${i}-${j}`).toBeGreaterThan(SANT_PEDESTAL);
    }
  });
  it("clique ou toque seleciona o emblema; setas e números navegam; Voltar e Esc saem", () => {
    const app = abrir();
    const n = W.length;
    const c = santEmblemaCentro(4, n);
    expect(santEmblemaAt(n, c.x, c.y)).toBe(4);
    app.pointerDown(c.x, c.y);
    expect(app.santuarioFoco).toBe(4);
    app.keyDown("ArrowRight");
    expect(app.santuarioFoco).toBe(5);
    app.keyDown("ArrowLeft"); app.keyDown("ArrowLeft");
    expect(app.santuarioFoco).toBe(3);
    app.keyDown("7");
    expect(app.santuarioFoco).toBe(6);
    app.keyDown("ArrowRight");
    expect(app.santuarioFoco).toBe(6);
    app.pointerDown(SANT_VOLTAR.x + 2, SANT_VOLTAR.y + 2);
    expect(app.screen).not.toBe("workshop");
  });
});
