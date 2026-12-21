// Efeitos visuais do Necromante: que carta dispara qual efeito, onde ele cai e em que camada é desenhado.
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { fullProfile } from "../src/engine";
import { content as C } from "../src/data";
import { BibliotecaDeEfeitos, EFEITOS_POR_TRAS, ORIGEM_POR_EFEITO, carregarEfeitos, limparCacheDeEfeitos } from "../src/render/efeitos";
import { SPRITES } from "../src/render/catalogo";
import { carregarSprite, limparCacheDeSprites, type DepsDeCarregamento, type Fonte } from "../src/render/sprites";
import { App } from "../src/ui/app";
import { CHAO_Y, HERO_CX, allyPlace, enemyRect } from "../src/ui/layout";
import { TAMANHO_VISIVEL_POR_EFEITO, EFEITOS_ENTRE_HEROI_E_ALIADOS } from "../src/render/efeitos";
import { SPRITES_ALIADOS } from "../src/render/catalogo";
import { Renderer, ESCALA_SPRITE, ESCUDO_PX_POR_EFEITO, LANTERNA_PX, LEGIAO_PX, PACTO_DESLOCAMENTO_PX } from "../src/ui/render";

const DIR = new URL("../public/assets/sprites/herois/necromante/", import.meta.url);
const lerJson = (rel: string) => JSON.parse(readFileSync(new URL(rel, DIR), "utf8"));
const pngW = (rel: string) => readFileSync(new URL(rel, DIR)).readUInt32BE(16);

const fakeCtx = () => new Proxy({} as Record<string | symbol, unknown>, {
  get(t, p) { if (p in t) return t[p]; if (p === "measureText") return (s: string) => ({ width: s.length * 6 }); return () => undefined; },
  set(t, p, v) { t[p] = v; return true; },
}) as unknown as CanvasRenderingContext2D;

beforeEach(() => { limparCacheDeEfeitos(); limparCacheDeSprites(); });

describe("arquivos e catálogo", () => {
  it("o catálogo aponta a folha, os efeitos e os retratos do Necromante, e o personagem cita o sprite", () => {
    expect(SPRITES["necromante"]).toEqual({
      folha: "/assets/sprites/herois/necromante/necromante_160_v2.json",
      efeitos: "/assets/sprites/herois/necromante/efeitos/necromante_efeitos.json",
      retratos: "/assets/sprites/herois/necromante/retratos/necromante_retratos.json",
      rostoCombate: "/assets/sprites/herois/necromante/retratos/necromante_rosto_expressoes_pixel_48.png",
      corpoPx: [47, 39, 142],
    });
    expect(C.characters["necromante"]!.spriteAnimado).toBe("necromante");
  });

  it("as doze folhas existem com os quadros que o JSON declara", () => {
    const j = lerJson("efeitos/necromante_efeitos.json");
    expect(Object.keys(j.efeitos).sort()).toEqual(["aura_atras", "aura_frente", "erguer_ossos", "erguer_ossos_atras", "erguer_ossos_frente", "escudo_ossos", "explosao_ossos", "impacto_espectral", "legiao_do_veu", "pacto_funerario", "toque_espectral", "vitoria_almas"]);
    for (const e of Object.values(j.efeitos) as { arquivo: string; quadros: number[] }[]) expect(pngW(`efeitos/${e.arquivo}`)).toBe(e.quadros.length * 192);
    expect(j.efeitos.toque_espectral.loop).toBe(true);
    expect(EFEITOS_POR_TRAS.has("legiao_do_veu")).toBe(true);
    expect(EFEITOS_POR_TRAS.has("aura_atras")).toBe(true);
    expect(ORIGEM_POR_EFEITO["pacto_funerario"]).toEqual({ x: 130, y: 180 });
  });

  it("cada carta tem o efeito pedido", () => {
    const efeito = (id: string) => C.cards[id]!.efeito;
    for (const id of ["toque-sombrio", "toque-espectral", "dreno-de-vida", "colher-alma", "lamina-de-sangue", "ceifador"]) expect(efeito(id), id).toBe("toque_espectral");
    for (const id of ["pacto-funerario", "pacto-de-sangue", "ritual-proibido", "exercito-eterno", "coleta-de-almas", "ossos-endurecidos", "senhor-dos-mortos", "coroa-ceifadora", "imortalidade"]) expect(efeito(id), id).toBe("pacto_funerario");
    for (const id of ["legiao-do-veu", "ceifar", "apocalipse"]) expect(efeito(id), id).toBe("legiao_do_veu");
    for (const id of ["toque-sombrio+", "pacto-funerario+", "ceifar+"]) expect(C.cards[id]!.efeito, id).toBe(C.cards[id.replace("+", "")]!.efeito);
    for (const id of ["manto-de-ossos", "sacrificio", "erguer-esqueleto"]) expect(efeito(id), id).toBeUndefined();
  });
});

async function combate() {
  const app = new App(C, { seed: 4, character: "necromante", profile: fullProfile(C) }, () => 1);
  app.run = { ...app.run, relics: [], position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
  (app as unknown as { afterChange(p: string): void }).afterChange("map");
  app.update(100_000);
  const g = app.game as unknown as {
    state: { hand: { uid: number; id: string }[]; player: { energy: number; hp: number }; enemies: { hp: number; maxHp: number }[] };
    view: { hand: unknown[]; enemies: { hp: number }[] };
    dispatch(a: unknown): void;
    areaDoInimigo(i: number): { x: number; y: number; w: number; h: number };
  };
  g.state.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
  g.view.enemies.forEach((e) => { e.hp = 999; });
  const sprite: DepsDeCarregamento = {
    json: async () => lerJson("necromante_160_v2.json"),
    imagem: async () => ({ width: 60 * 160, height: 160 } as unknown as Fonte),
    criarCanvas: (w, h) => ({ width: w, height: h, getContext: () => fakeCtx() }) as never,
  };
  const fx: DepsDeCarregamento = {
    json: async () => lerJson("efeitos/necromante_efeitos.json"),
    imagem: async () => ({ width: 10 * 192, height: 192 } as unknown as Fonte),
  };
  const renderer = new Renderer(fakeCtx(), app, 1, (u) => carregarSprite(u, sprite), (u) => carregarEfeitos(u, fx));
  const frames = (n: number, ms = 16) => { for (let i = 0; i < n; i++) { app.update(ms); renderer.frame(); } };
  frames(1);
  await new Promise((r) => setTimeout(r, 20));
  frames(1);
  const r = renderer as unknown as { bib: BibliotecaDeEfeitos | null; heroAnim: { nome: string } | null; escalaArte(): number };
  const efeitos = () => (r.bib?.ativos ?? []).map((e) => e.nome);
  const joga = (carta: string, alvo?: number, extra: Record<string, unknown> = {}) => {
    g.state.hand = [{ uid: 9000, id: carta }];
    g.view.hand = g.state.hand.map((c) => ({ ...c }));
    g.state.player.energy = 9;
    g.dispatch({ type: "playCard", handIndex: 0, ...(alvo !== undefined ? { targetIndex: alvo } : {}), ...extra });
  };
  const ate = (fn: () => boolean, max = 600) => { for (let i = 0; i < max && !fn(); i++) frames(1); return fn(); };
  return { app, g, r, frames, efeitos, joga, ate };
}

describe("efeitos do Necromante no combate", () => {
  it("o herói carrega os efeitos", async () => {
    const c = await combate();
    expect(c.r.bib).not.toBeNull();
    expect(c.r.bib!.nomes).toContain("toque_espectral");
  });

  it("ataque: o toque espectral voa da mão ao alvo e, ao chegar, toca o impacto espectral nele", async () => {
    const c = await combate();
    c.joga("toque-sombrio", 0);
    expect(c.ate(() => c.efeitos().includes("toque_espectral"))).toBe(true);
    const p = c.r.bib!.ativos.find((e) => e.nome === "toque_espectral")!;
    const alvo = c.g.areaDoInimigo(0);
    expect(p.ate).toEqual({ x: alvo.x + alvo.w / 2, y: alvo.y + alvo.h / 2 });
    expect(c.ate(() => c.efeitos().includes("impacto_espectral"))).toBe(true);
    const i = c.r.bib!.ativos.find((e) => e.nome === "impacto_espectral")!;
    expect([i.x, i.y]).toEqual([alvo.x + alvo.w / 2, alvo.y + alvo.h / 2]);
    c.frames(30);
    expect(c.g.view.enemies[0]!.hp).toBe(999 - (C.cards["toque-sombrio"]!.effects[0] as { amount: number }).amount); // o dano chega junto do impacto
  });

  it("invocar: os ossos se erguem no lugar do aliado que surge, com o herói em habilidade", async () => {
    const c = await combate();
    c.joga("erguer-esqueleto");
    expect(c.ate(() => c.efeitos().includes("erguer_ossos_atras"))).toBe(true);
    expect(c.r.heroAnim!.nome).toBe("habilidade");
    const p = allyPlace(0, 1);
    // As duas camadas tocam no mesmo instante, com a base nos pés: a de trás atrás do aliado e a da frente na frente dele.
    const atras = c.r.bib!.ativos.find((x) => x.nome === "erguer_ossos_atras")!;
    const frente = c.r.bib!.ativos.find((x) => x.nome === "erguer_ossos_frente")!;
    expect([atras.x, atras.y]).toEqual([p.cx, p.feet]);
    expect([frente.x, frente.y]).toEqual([p.cx, p.feet]);
    expect(atras.tempo).toBe(frente.tempo);
    expect(atras.escala).toBe(frente.escala);
    expect(atras.atrasDe).toBeDefined();
    expect(atras.frenteDe).toBeUndefined();
    expect(frente.frenteDe).toBe(atras.atrasDe);
    expect(frente.atrasDe).toBeUndefined();
    expect(c.efeitos()).not.toContain("erguer_ossos"); // o antigo de uma camada fica só de reserva
  });

  it("Horda: um efeito por aliado que surge", async () => {
    const c = await combate();
    c.joga("horda");
    c.ate(() => c.efeitos().filter((n) => n === "erguer_ossos_atras").length === 2, 200);
    expect(c.efeitos().filter((n) => n === "erguer_ossos_atras")).toHaveLength(2);
    expect(c.efeitos().filter((n) => n === "erguer_ossos_frente")).toHaveLength(2);
  });

  it("Pacto Funerário: a lápide à direita do herói, com a base nos pés, e os ossos só depois dela", async () => {
    const c = await combate();
    c.joga("pacto-funerario");
    expect(c.ate(() => c.efeitos().includes("pacto_funerario"))).toBe(true);
    const e = c.r.bib!.ativos.find((x) => x.nome === "pacto_funerario")!;
    expect(e.y).toBe(CHAO_Y); // y = os pés (origem na base da lápide)
    expect(e.x).toBeGreaterThan(HERO_CX + (PACTO_DESLOCAMENTO_PX * ESCALA_SPRITE) / 2); // à frente (direita) do herói, colada a ele
    expect(e.x).toBeLessThan(HERO_CX + 30);
    // No máximo ~60% da altura do herói (corpo de 113 px de arte) e desenhada entre o herói e os aliados.
    expect(TAMANHO_VISIVEL_POR_EFEITO["pacto_funerario"]!.h * e.escala!).toBeLessThanOrEqual(0.6 * 113 * c.r.escalaArte() + 1e-6);
    expect(EFEITOS_ENTRE_HEROI_E_ALIADOS.has("pacto_funerario")).toBe(true);
    expect(c.efeitos()).not.toContain("erguer_ossos_atras");
    expect(c.ate(() => c.efeitos().includes("erguer_ossos_atras"))).toBe(true);
    expect(c.efeitos()).not.toContain("pacto_funerario"); // a lápide já acabou
  });

  it("Pacto de Sangue e os Poderes usam a lápide, sem os ossos", async () => {
    const c = await combate();
    c.joga("coleta-de-almas");
    expect(c.ate(() => c.efeitos().includes("pacto_funerario"))).toBe(true);
    expect(c.efeitos()).not.toContain("erguer_ossos_atras");
  });

  it("Legião do Véu: atrás do herói, um pouco acima e à direita, sem cair nos inimigos", async () => {
    const c = await combate();
    c.joga("ceifar");
    expect(c.ate(() => c.efeitos().includes("legiao_do_veu"))).toBe(true);
    expect(c.r.heroAnim!.nome).toBe("habilidade");
    const e = c.r.bib!.ativos.find((x) => x.nome === "legiao_do_veu")!;
    expect([e.x, e.y]).toEqual([HERO_CX + (LEGIAO_PX.x * ESCALA_SPRITE) / 2, CHAO_Y + (LEGIAO_PX.y * ESCALA_SPRITE) / 2]);
  });

  it("defesa: o escudo de ossos à frente do herói", async () => {
    const c = await combate();
    c.joga("manto-de-ossos");
    expect(c.ate(() => c.efeitos().includes("escudo_ossos"))).toBe(true);
    expect(c.r.heroAnim!.nome).toBe("defesa");
    const e = c.r.bib!.ativos.find((x) => x.nome === "escudo_ossos")!;
    const p = ESCUDO_PX_POR_EFEITO["escudo_ossos"]!;
    expect([e.x, e.y]).toEqual([HERO_CX + (p.x * ESCALA_SPRITE) / 2, CHAO_Y + (p.y * ESCALA_SPRITE) / 2]);
  });

  it("sacrifício: a explosão cai no lugar do aliado sacrificado", async () => {
    const c = await combate();
    c.joga("erguer-esqueleto");
    c.ate(() => !(c.g as unknown as { busy: boolean }).busy && c.efeitos().length === 0);
    const uid = (c.g as unknown as { state: { allies: { uid: number }[] } }).state.allies[0]!.uid;
    c.joga("sacrificio", undefined, { sacrificeUid: uid });
    expect(c.ate(() => c.efeitos().includes("explosao_ossos"))).toBe(true);
    const e = c.r.bib!.ativos.find((x) => x.nome === "explosao_ossos")!;
    const p = allyPlace(0, 2); // o sacrifício acontece com 2 aliados em campo
    // Centrada no meio do corpo do Esqueleto (82 px de arte a 2 px internos = 82 unidades) e do tamanho dele (~1,2x a altura, para baixo).
    expect([e.x, e.y]).toEqual([p.cx, p.feet - 41]);
    const visivel = TAMANHO_VISIVEL_POR_EFEITO["explosao_ossos"]!;
    expect(e.escala).toBeDefined();
    const altura = visivel.h * e.escala!; // pixels internos
    expect(altura).toBeLessThanOrEqual(1.2 * 82 * 2 + 1e-6);
    expect(altura).toBeGreaterThan(1.2 * 82 * 2 * 0.6);
  });

  it("morte normal (dano ou fim do tempo): só a animação 'morrer' do aliado, sem a explosão de ossos", async () => {
    const c = await combate();
    c.joga("erguer-esqueleto");
    c.ate(() => !(c.g as unknown as { busy: boolean }).busy && c.efeitos().length === 0);
    const st = (c.g as unknown as { state: { allies: { uid: number; hp: number }[]; enemies: { nextAction: string; alvoAliado?: number }[] } });
    // Um golpe que mata o aliado.
    st.state.allies[0]!.hp = 1;
    c.g.dispatch({ type: "endTurn" });
    for (let i = 0; i < 120; i++) { c.frames(1, 16); expect(c.efeitos()).not.toContain("explosao_ossos"); }
  });

  it("invocação em camadas: o anel mede ~1,8x a largura do aliado que surge (Esqueleto pequeno, Cavaleiro maior)", async () => {
    const c = await combate();
    c.joga("erguer-esqueleto");
    expect(c.ate(() => c.efeitos().includes("erguer_ossos_atras"))).toBe(true);
    const esq = c.r.bib!.ativos.find((x) => x.nome === "erguer_ossos_atras")!;
    const visivel = TAMANHO_VISIVEL_POR_EFEITO["erguer_ossos_atras"]!;
    const larguraEsq = visivel.w * esq.escala!; // pixels internos
    expect(larguraEsq / (SPRITES_ALIADOS["esqueleto"]!.largura * 2)).toBeCloseTo(1.8, 1);
    // O anel do Cavaleiro (mais largo) é maior que o do Esqueleto.
    const c2 = await combate();
    c2.joga("pacto-funerario");
    expect(c2.ate(() => c2.efeitos().includes("erguer_ossos_atras"))).toBe(true);
    const cav = c2.r.bib!.ativos.find((x) => x.nome === "erguer_ossos_atras")!;
    expect(visivel.w * cav.escala!).toBeGreaterThan(larguraEsq);
  });

  it("vitória: as almas (vitoria_almas, em loop) chegam à Lanterna Fantasma do cinto, sem a aura em espiral", async () => {
    const c = await combate();
    c.g.state.enemies.forEach((e) => { e.hp = 1; });
    c.g.view.enemies.forEach((e) => { e.hp = 1; });
    c.joga("toque-sombrio", 0);
    const almas = () => c.r.bib!.ativos.filter((x) => x.nome === "vitoria_almas");
    expect(c.ate(() => almas().length === 1, 600)).toBe(true);
    expect(c.r.heroAnim!.nome).toBe("vitoria");
    c.frames(200); // bem depois da animação: segue girando
    expect(almas()).toHaveLength(1);
    expect(almas()[0]!.duracaoMs).toBeUndefined();
    expect(c.efeitos()).not.toContain("aura_atras");
    expect(c.efeitos()).not.toContain("aura_frente");
    // O ponto de chegada do efeito (ORIGEM) cai na lanterna: 1 px atrás e 49 px acima dos pés do herói.
    expect(ORIGEM_POR_EFEITO["vitoria_almas"]).toEqual({ x: 30, y: 113 });
    expect([almas()[0]!.x, almas()[0]!.y]).toEqual([HERO_CX + (LANTERNA_PX.x * ESCALA_SPRITE) / 2, CHAO_Y + (LANTERNA_PX.y * ESCALA_SPRITE) / 2]);
  });

  it("o impacto espectral cai sobre o inimigo na escala dele (~a largura da caixa), não na do herói", async () => {
    const c = await combate();
    c.joga("toque-sombrio", 0);
    expect(c.ate(() => c.efeitos().includes("impacto_espectral"))).toBe(true);
    const i = c.r.bib!.ativos.find((e) => e.nome === "impacto_espectral")!;
    const alvo = c.g.areaDoInimigo(0);
    expect(i.escala).toBeDefined();
    expect(TAMANHO_VISIVEL_POR_EFEITO["impacto_espectral"]!.w * i.escala!).toBeLessThanOrEqual(alvo.w * 2 + 1e-6);
  });
});
