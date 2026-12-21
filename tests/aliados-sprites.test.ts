// Sprites dos aliados do Necromante: catálogo, animações (parado, atacar, dano, morrer) e a ordem de desenho.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fullProfile } from "../src/engine";
import { content as C } from "../src/data";
import { SPRITES_ALIADOS } from "../src/render/catalogo";
import { carregarEfeitos } from "../src/render/efeitos";
import { carregarSprite, limparCacheDeSprites, type DepsDeCarregamento, type Fonte, type SpriteAnimado } from "../src/render/sprites";
import { App } from "../src/ui/app";
import { Renderer } from "../src/ui/render";

const raiz = new URL("../public", import.meta.url);
const lerJson = (url: string) => JSON.parse(readFileSync(new URL(`.${url}`, `${raiz.href}/`), "utf8"));
const larguraPng = (url: string) => readFileSync(new URL(`.${url.replace(/\.json$/, ".png")}`, `${raiz.href}/`)).readUInt32BE(16);

const fakeCtx = () => new Proxy({} as Record<string | symbol, unknown>, {
  get(t, p) { if (p in t) return t[p]; if (p === "measureText") return (s: string) => ({ width: s.length * 6 }); return () => undefined; },
  set(t, p, v) { t[p] = v; return true; },
}) as unknown as CanvasRenderingContext2D;

describe("catálogo dos sprites de aliados", () => {
  it("os três aliados do Necromante e os três do Guardião têm folha", () => {
    expect(Object.keys(SPRITES_ALIADOS).sort()).toEqual(["cavaleiro-ossudo", "cogumelo-aliado", "espirito-do-veu", "esqueleto", "guardiao-de-musgo", "raiz-espinhosa"]);
    for (const id of Object.keys(SPRITES_ALIADOS)) expect(C.allies[id], id).toBeDefined();
    expect([SPRITES_ALIADOS["cogumelo-aliado"]!.altura, SPRITES_ALIADOS["guardiao-de-musgo"]!.altura, SPRITES_ALIADOS["raiz-espinhosa"]!.altura]).toEqual([98, 151, 115]); // folhas de 288 (corpo parado, em px do sprite)
  });

  it("cada folha tem quadros de 160x160 (âncora 80,152) ou de 288x288 (âncora 144,273, escalaDesenho 1), parado em loop e as animações atacar, dano e morrer", () => {
    for (const [id, arte] of Object.entries(SPRITES_ALIADOS)) {
      const j = lerJson(arte.folha);
      const q = arte.escalaDesenho === 1 ? 288 : 160;
      expect(j.frame, id).toEqual({ largura: q, altura: q });
      expect(j.ancora, id).toEqual(q === 288 ? { x: 144, y: 273 } : { x: 80, y: 152 });
      expect(j.animacoes.parado.loop, id).toBe(true);
      for (const nome of ["atacar", "dano", "morrer"]) expect(j.animacoes[nome].loop, `${id}/${nome}`).toBe(false);
      const maior = Math.max(...Object.values(j.animacoes as Record<string, { quadros: number[] }>).flatMap((a) => a.quadros));
      expect(larguraPng(arte.folha), id).toBeGreaterThanOrEqual((maior + 1) * q);
    }
  });
});

async function combate(relics: string[] = []) {
  limparCacheDeSprites();
  const app = new App(C, { seed: 4, character: "necromante", profile: fullProfile(C) }, () => 1);
  app.run = { ...app.run, relics, position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
  (app as unknown as { afterChange(p: string): void }).afterChange("map");
  app.update(100_000);
  const g = app.game as unknown as {
    state: { hand: { uid: number; id: string }[]; player: { energy: number; hp: number }; enemies: { hp: number; maxHp: number; nextAction: string }[]; allies: { uid: number; defId: string }[] };
    view: { hand: unknown[]; enemies: { hp: number }[]; allies: { uid: number }[] };
    dispatch(a: unknown): void;
  };
  g.state.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
  g.view.enemies.forEach((e) => { e.hp = 999; });
  const deps: DepsDeCarregamento = {
    json: async (u) => (u.includes("/aliados/") ? lerJson(u) : lerJson("/assets/sprites/herois/necromante/necromante_160_v2.json")),
    imagem: async () => ({ width: 60 * 160, height: 160 } as unknown as Fonte),
    criarCanvas: (w, h) => ({ width: w, height: h, getContext: () => fakeCtx() }) as never,
  };
  const fx: DepsDeCarregamento = {
    json: async () => lerJson("/assets/sprites/herois/necromante/efeitos/necromante_efeitos.json"),
    imagem: async () => ({ width: 10 * 192, height: 192 } as unknown as Fonte),
  };
  const r = new Renderer(fakeCtx(), app, 1, (u) => carregarSprite(u, deps), (u) => carregarEfeitos(u, fx));
  const frames = (n: number, ms = 16) => { for (let i = 0; i < n; i++) { app.update(ms); r.frame(); } };
  frames(1);
  await new Promise((res) => setTimeout(res, 20));
  frames(1);
  const rr = r as unknown as { aliadoAnims: Map<number, SpriteAnimado>; fantasmas: { anim?: SpriteAnimado; ally: { uid: number } }[] };
  const joga = (carta: string, extra: Record<string, unknown> = {}) => {
    g.state.hand = [{ uid: 9000, id: carta }];
    g.view.hand = g.state.hand.map((c) => ({ ...c }));
    g.state.player.energy = 9;
    g.dispatch({ type: "playCard", handIndex: 0, ...extra });
  };
  const ate = (fn: () => boolean, max = 900) => { for (let i = 0; i < max && !fn(); i++) frames(1); return fn(); };
  const espera = async () => { frames(1); await new Promise((res) => setTimeout(res, 20)); frames(1); };
  return { app, g, rr, frames, joga, ate, espera };
}

describe("aliados com arte em combate", () => {
  it("o aliado invocado ganha um sprite que toca 'parado' em loop", async () => {
    const c = await combate();
    c.joga("erguer-esqueleto");
    expect(c.ate(() => c.g.view.allies.length === 1)).toBe(true);
    await c.espera();
    const anim = [...c.rr.aliadoAnims.values()][0]!;
    expect(anim).toBeDefined();
    expect(anim.nome).toBe("parado");
    c.frames(200);
    expect(anim.nome).toBe("parado"); // em loop: nunca termina
    expect(anim.terminou).toBe(false);
  });

  it("cada aliado tem o seu sprite (relógios independentes)", async () => {
    const c = await combate();
    c.joga("horda");
    c.ate(() => c.g.view.allies.length === 2);
    await c.espera();
    expect(c.rr.aliadoAnims.size).toBe(2);
    const [a, b] = [...c.rr.aliadoAnims.values()];
    expect(a).not.toBe(b);
  });

  it("atacar quando o aliado ataca (no fim do turno), voltando ao parado", async () => {
    const c = await combate();
    c.joga("erguer-esqueleto");
    c.ate(() => c.g.view.allies.length === 1);
    await c.espera();
    const anim = [...c.rr.aliadoAnims.values()][0]!;
    c.g.dispatch({ type: "endTurn" });
    expect(c.ate(() => anim.nome === "atacar")).toBe(true);
    expect(c.ate(() => anim.nome === "parado" && c.app.game.view.allies.length === 1)).toBe(true);
  });

  it("dano quando leva dano (e volta ao parado)", async () => {
    const c = await combate();
    c.joga("erguer-esqueleto");
    c.ate(() => c.g.view.allies.length === 1);
    await c.espera();
    const [uid, anim] = [...c.rr.aliadoAnims.entries()][0]!;
    const g = c.app.game as unknown as { fx: { seq: number; t: number; fx: unknown }[]; time: number };
    g.fx.push({ seq: 1e6, t: g.time, fx: { type: "shake", target: { ally: uid } } });
    c.frames(1);
    expect(anim.nome).toBe("dano");
    expect(c.ate(() => anim.nome === "parado")).toBe(true);
  });

  it("morrer quando é sacrificado: o sprite toca o 'morrer' inteiro, com a explosão, e só então some", async () => {
    const c = await combate();
    c.joga("erguer-esqueleto");
    c.ate(() => c.g.view.allies.length === 1);
    await c.espera();
    const uid = c.g.state.allies[0]!.uid;
    const anim = c.rr.aliadoAnims.get(uid)!;
    c.ate(() => !(c.g as unknown as { busy: boolean }).busy);
    c.joga("sacrificio", { sacrificeUid: uid });
    expect(c.ate(() => c.rr.fantasmas.length === 1)).toBe(true);
    const f = c.rr.fantasmas[0]!;
    expect(f.anim).toBe(anim);
    expect(anim.nome).toBe("morrer");
    expect(c.rr.aliadoAnims.has(uid)).toBe(false);
    expect(anim.terminou).toBe(false);
    c.frames(5);
    expect(c.rr.fantasmas).toHaveLength(1); // ainda tocando
    expect(c.ate(() => c.rr.fantasmas.length === 0)).toBe(true);
    expect(anim.terminou).toBe(true);
  });

  it("aliados sem arte (Guardião) continuam com as formas simples, sem sprite", async () => {
    limparCacheDeSprites();
    const app = new App(C, { seed: 4, character: "guardiao", profile: fullProfile(C) }, () => 1);
    app.run = { ...app.run, relics: ["semente-ancestral"], position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
    (app as unknown as { afterChange(p: string): void }).afterChange("map");
    app.update(100_000);
    const r = new Renderer(fakeCtx(), app, 1);
    for (let i = 0; i < 20; i++) { app.update(16); r.frame(); }
    expect(app.game.view.allies.length).toBeGreaterThan(0);
    expect((r as unknown as { aliadoAnims: Map<number, unknown> }).aliadoAnims.size).toBe(0);
  });
});
