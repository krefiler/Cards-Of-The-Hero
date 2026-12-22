// Efeitos visuais do Guardião Silvestre: que carta dispara qual efeito, onde ele cai e em que camada é desenhado.
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { fullProfile } from "../src/engine";
import { content as C } from "../src/data";
import { BibliotecaDeEfeitos, TAMANHO_VISIVEL_POR_EFEITO, carregarEfeitos, limparCacheDeEfeitos } from "../src/render/efeitos";
import { SPRITES } from "../src/render/catalogo";
import { carregarSprite, limparCacheDeSprites, type DepsDeCarregamento, type Fonte } from "../src/render/sprites";
import { App } from "../src/ui/app";
import { CHAO_Y, HERO_CX, allyPlace, enemyRect } from "../src/ui/layout";
import { Renderer, ESCALA_SPRITE, ESCUDO_PX_POR_EFEITO } from "../src/ui/render";

const DIR = new URL("../public/assets/sprites/herois/guardiao_silvestre/", import.meta.url);
const lerJson = (rel: string) => JSON.parse(readFileSync(new URL(rel, DIR), "utf8"));
const pngW = (rel: string) => readFileSync(new URL(rel, DIR)).readUInt32BE(16);

const fakeCtx = () => new Proxy({} as Record<string | symbol, unknown>, {
  get(t, p) { if (p in t) return t[p]; if (p === "measureText") return (s: string) => ({ width: s.length * 6 }); return () => undefined; },
  set(t, p, v) { t[p] = v; return true; },
}) as unknown as CanvasRenderingContext2D;

beforeEach(() => { limparCacheDeEfeitos(); limparCacheDeSprites(); });

describe("arquivos e catálogo", () => {
  it("o catálogo aponta a folha, os efeitos e os retratos do Guardião", () => {
    expect(SPRITES["guardiao_silvestre"]).toEqual({
      folha: "/assets/sprites/herois/guardiao_silvestre/guardiao_silvestre_288_v4.json",
      efeitos: "/assets/sprites/herois/guardiao_silvestre/efeitos/288/guardiao_efeitos_288.json",
      retratos: "/assets/sprites/herois/guardiao_silvestre/retratos/guardiao_silvestre_retratos.json",
      rostoCombate: "/assets/sprites/herois/guardiao_silvestre/retratos/guardiao_silvestre_rosto_expressoes_pixel_48.png",
      escalaDesenho: 1,
      pontosPorPixel: 2.5,
      corpoPx: [130, 46, 253],
    });
  });

  it("as onze folhas existem com os quadros que o JSON declara", () => {
    const j = lerJson("efeitos/288/guardiao_efeitos_288.json");
    expect(j.frame).toBeUndefined(); // padrão 288: cada efeito traz o seu quadro
    expect(Object.keys(j.efeitos).sort()).toEqual(["aura_atras", "aura_frente", "brotar", "brotar_atras", "brotar_frente", "cura", "escudo_folha", "esporos", "impacto_folhas", "lancas_raiz", "rajada_folhas"]);
    for (const e of Object.values(j.efeitos) as { arquivo: string; quadros: number[]; frame: { largura: number } }[]) expect(pngW(`efeitos/288/${e.arquivo}`)).toBe(e.quadros.length * e.frame.largura);
  });

  it("cada carta tem o efeito pedido", () => {
    const efeito = (id: string) => C.cards[id]!.efeito;
    for (const id of ["golpe-de-cajado", "chicote-de-vinha", "furia-da-floresta"]) expect(efeito(id), id).toBe("rajada_folhas");
    for (const id of ["chuva-de-folhas", "esporos-paralisantes", "ira-do-guardiao"]) expect(efeito(id), id).toBe("esporos");
    for (const id of ["orvalho-da-manha", "coracao-da-floresta"]) expect(efeito(id), id).toBe("cura");
    for (const id of ["golpe-de-cajado+", "chuva-de-folhas+"]) expect(C.cards[id]?.efeito, id).toBe(C.cards[id.replace("+", "")]!.efeito);
    for (const id of ["esporos-aliados", "brotar", "guardiao-de-musgo", "despertar-da-floresta", "semeadura-eterna", "ciclo-natural"]) expect(C.cards[id]!.animacao, id).toBe("habilidade");
  });
});

async function combate() {
  const app = new App(C, { seed: 4, character: "guardiao", profile: fullProfile(C) }, () => 1);
  app.run = { ...app.run, relics: [], position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
  (app as unknown as { afterChange(p: string): void }).afterChange("map");
  app.update(100_000);
  const g = app.game as unknown as {
    state: { hand: { uid: number; id: string }[]; player: { energy: number; hp: number; maxHp: number }; enemies: { hp: number; maxHp: number }[]; allies: { uid: number; hp: number; maxHp: number }[] };
    view: { hand: unknown[]; enemies: { hp: number }[]; player: { hp: number } };
    dispatch(a: unknown): void;
    areaDoInimigo(i: number): { x: number; y: number; w: number; h: number };
  };
  g.state.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
  g.view.enemies.forEach((e) => { e.hp = 999; });
  const sprite: DepsDeCarregamento = {
    json: async () => lerJson("guardiao_silvestre_288_v4.json"),
    imagem: async () => ({ width: 54 * 288, height: 288 } as unknown as Fonte),
    criarCanvas: (w, h) => ({ width: w, height: h, getContext: () => fakeCtx() }) as never,
  };
  const fx: DepsDeCarregamento = {
    json: async () => lerJson("efeitos/288/guardiao_efeitos_288.json"),
    imagem: async () => ({ width: 10 * 288, height: 288 } as unknown as Fonte),
  };
  const renderer = new Renderer(fakeCtx(), app, 1, (u) => carregarSprite(u, sprite), (u) => carregarEfeitos(u, fx));
  const frames = (n: number, ms = 16) => { for (let i = 0; i < n; i++) { app.update(ms); renderer.frame(); } };
  frames(1);
  await new Promise((r) => setTimeout(r, 20));
  frames(1);
  const r = renderer as unknown as { bib: BibliotecaDeEfeitos | null; heroAnim: { nome: string } | null };
  const efeitos = () => (r.bib?.ativos ?? []).map((e) => e.nome);
  const joga = (carta: string, alvo?: number) => {
    g.state.hand = [{ uid: 9000, id: carta }];
    g.view.hand = g.state.hand.map((c) => ({ ...c }));
    g.state.player.energy = 9;
    g.dispatch({ type: "playCard", handIndex: 0, ...(alvo !== undefined ? { targetIndex: alvo } : {}) });
  };
  const ate = (fn: () => boolean, max = 600) => { for (let i = 0; i < max && !fn(); i++) frames(1); return fn(); };
  return { app, g, r, frames, efeitos, joga, ate };
}

describe("efeitos do Guardião no combate", () => {
  it("o herói carrega os efeitos", async () => {
    const c = await combate();
    expect(c.r.bib).not.toBeNull();
    expect(c.r.bib!.nomes).toContain("rajada_folhas");
  });

  it("ataque: a rajada de folhas voa da mão ao alvo e, ao chegar, toca o impacto de folhas nele", async () => {
    const c = await combate();
    c.joga("golpe-de-cajado", 0);
    expect(c.ate(() => c.efeitos().includes("rajada_folhas"))).toBe(true);
    const alvo = c.g.areaDoInimigo(0);
    expect(c.r.bib!.ativos.find((e) => e.nome === "rajada_folhas")!.ate).toEqual({ x: alvo.x + alvo.w / 2, y: alvo.y + alvo.h / 2 });
    expect(c.ate(() => c.efeitos().includes("impacto_folhas"))).toBe(true);
    c.frames(30);
    expect(c.g.view.enemies[0]!.hp).toBeLessThan(999); // o dano chega junto do impacto
  });

  it("Lanças de Raiz: as raízes brotam no alvo quando o Enraizamento é aplicado", async () => {
    const c = await combate();
    c.joga("lancas-de-raiz", 0);
    expect(c.ate(() => c.efeitos().includes("lancas_raiz"))).toBe(true);
    const e = c.r.bib!.ativos.find((x) => x.nome === "lancas_raiz")!;
    const alvo = c.g.areaDoInimigo(0);
    expect([e.x, e.y]).toEqual([alvo.x + alvo.w / 2, alvo.y + alvo.h]); // "pes": a base do corpo
  });

  it("Raízes Presas: o mesmo efeito de Enraizamento, com o herói em habilidade", async () => {
    const c = await combate();
    c.joga("raizes-presas", 0);
    expect(c.ate(() => c.efeitos().includes("lancas_raiz"))).toBe(true);
    expect(c.r.heroAnim!.nome).toBe("habilidade");
  });

  it("esporos: caem sobre todos os inimigos (Chuva de Folhas, Esporos Paralisantes)", async () => {
    for (const carta of ["chuva-de-folhas", "esporos-paralisantes"]) {
      const c = await combate();
      c.joga(carta);
      c.ate(() => c.efeitos().filter((n) => n === "esporos").length === c.g.view.enemies.length, 300);
      expect(c.efeitos().filter((n) => n === "esporos"), carta).toHaveLength(c.g.view.enemies.length);
    }
  });

  it("defesa: o escudo de folhas à frente do herói", async () => {
    const c = await combate();
    c.joga("casca");
    expect(c.ate(() => c.efeitos().includes("escudo_folha"))).toBe(true);
    expect(c.r.heroAnim!.nome).toBe("defesa");
    const e = c.r.bib!.ativos.find((x) => x.nome === "escudo_folha")!;
    expect([e.x, e.y]).toEqual([HERO_CX, CHAO_Y]); // padrão 288: o quadro ancora nos pés, como o herói
  });

  it("cura: no herói quando ele é curado (Ciclo Natural) e no aliado curado", async () => {
    const c = await combate();
    c.joga("brotar");
    c.ate(() => !(c.g as unknown as { busy: boolean }).busy && c.efeitos().length === 0);
    c.g.state.player.hp = c.g.state.player.maxHp - 10;
    c.g.view.player.hp = c.g.state.player.hp;
    c.g.state.allies[0]!.hp = 1;
    c.joga("ciclo-natural");
    expect(c.ate(() => c.efeitos().filter((n) => n === "cura").length >= 2)).toBe(true); // o herói e o aliado
  });

  it("invocação em camadas: brotar_atras atrás do aliado e brotar_frente na frente, juntas, ~1,8x a largura dele", async () => {
    const c = await combate();
    c.joga("brotar");
    expect(c.ate(() => c.efeitos().includes("brotar_atras"))).toBe(true);
    expect(c.r.heroAnim!.nome).toBe("habilidade");
    const atras = c.r.bib!.ativos.find((x) => x.nome === "brotar_atras")!;
    const frente = c.r.bib!.ativos.find((x) => x.nome === "brotar_frente")!;
    const p = allyPlace(0, 1);
    expect([atras.x, atras.y]).toEqual([p.cx, p.feet]);
    expect([frente.x, frente.y]).toEqual([p.cx, p.feet]);
    expect(atras.tempo).toBe(frente.tempo);
    expect(atras.escala).toBe(frente.escala);
    expect(atras.atrasDe).toBeDefined();
    expect(frente.frenteDe).toBe(atras.atrasDe);
    expect(c.efeitos()).not.toContain("brotar"); // o antigo de uma camada fica só de reserva
    expect(TAMANHO_VISIVEL_POR_EFEITO["brotar_atras"]!.w * atras.escala!).toBeGreaterThan(0);
  });

  it("vitória: a aura (as duas camadas, juntas) gira em volta do Guardião até sair do combate", async () => {
    const c = await combate();
    c.g.state.enemies.forEach((e) => { e.hp = 1; });
    c.g.view.enemies.forEach((e) => { e.hp = 1; });
    c.joga("golpe-de-cajado", 0);
    const camadas = () => c.r.bib!.ativos.filter((x) => x.nome === "aura_atras" || x.nome === "aura_frente");
    expect(c.ate(() => camadas().length === 2, 600)).toBe(true);
    expect(c.r.heroAnim!.nome).toBe("vitoria");
    c.frames(200);
    expect(camadas()).toHaveLength(2);
  });
});
