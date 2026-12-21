// Sprites dos inimigos do Ato 1 (slime, morcego, goblins, esqueleto, cultista, ogros, capitão, mago sombrio, rei ogro): catálogo, área do corpo visível, mira e animações no combate.
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { fullProfile } from "../src/engine";
import { content as C } from "../src/data";
import { legacy } from "./fixtures/legacy";
import { carregarSprite, limparCacheDeSprites, type DepsDeCarregamento, type Fonte, type SpriteAnimado } from "../src/render/sprites";
import { SPRITES_INIMIGOS } from "../src/render/catalogo";
import { App } from "../src/ui/app";
import { Game } from "../src/ui/game";
import { CHAO_Y, INTENCAO_Y, UNIT, enemyPlace, enemyRect, intentRect } from "../src/ui/layout";
import { Renderer } from "../src/ui/render";

const json = (folha: string) => JSON.parse(readFileSync(new URL(`../public${folha}`, import.meta.url), "utf8"));

beforeEach(() => limparCacheDeSprites());

describe("catálogo dos inimigos", () => {
  it("liga os ids aos inimigos dos Atos 1 a 3; o goblin-menor é o goblin a 85%", () => {
    expect(Object.keys(SPRITES_INIMIGOS).sort()).toEqual([
      "aranha", "bruxa", "capitao-esqueleto", "cavaleiro-caido", "cavaleiro-negro", "cultista", "esqueleto", "gargula", "goblin", "goblin-menor", "golem-de-pedra",
      "mago-sombrio", "morcego", "necromante", "ogro", "ogro-brutamontes", "rato-gigante", "rei-ogro", "senhor-da-cripta", "slime-verde", "zumbi",
      "cavaleiro-de-fogo", "dragao-do-cume", "guardiao-do-cume", "mago-das-tempestades", "ogro-ancestral",
    ].sort());
    for (const [id, a] of Object.entries(SPRITES_INIMIGOS)) {
      expect(a.folha, id).toMatch(/_v2\.json$/); // folhas 288 (chefes 384)
      expect(a.escalaDesenho, id).toBe(1); // 1 px da arte = 1 px da tela, como os heróis
      expect(a.espelhar, id).toBe(true); // a arte olha para a direita
      expect(a.escala, id).toBe(id === "goblin-menor" ? 0.85 : 1); // sem escalas de ajuste (só o goblin-menor)
    }
    expect(SPRITES_INIMIGOS["necromante"]!.folha).toMatch(/sacerdote_da_cripta\/inimigo_sacerdote_da_cripta_v2\.json$/);
    expect(SPRITES_INIMIGOS["bruxa"]!.folha).toMatch(/bruxa_do_pantano\/inimigo_bruxa_do_pantano_v2\.json$/);
    expect(SPRITES_INIMIGOS["rei-ogro"]!.folha).toMatch(/rei_ogro\/inimigo_rei_ogro_v2\.json$/);
    expect(SPRITES_INIMIGOS["capitao-esqueleto"]!.folha).toMatch(/capitao_esqueleto\/inimigo_capitao_esqueleto_v2\.json$/);
    expect(SPRITES_INIMIGOS["slime-verde"]!.folha).toMatch(/slime_verde\/inimigo_slime_verde_v2\.json$/);
    expect(SPRITES_INIMIGOS["morcego"]!.folha).toMatch(/morcego\/inimigo_morcego_v2\.json$/);
    expect(SPRITES_INIMIGOS["goblin-menor"]!.folha).toBe(SPRITES_INIMIGOS["goblin"]!.folha);
    expect([SPRITES_INIMIGOS["goblin"]!.escala, SPRITES_INIMIGOS["goblin-menor"]!.escala]).toEqual([1, 0.85]);
  });

  it("todo id do catálogo é um inimigo do jogo", () => {
    for (const id of Object.keys(SPRITES_INIMIGOS)) expect(C.enemies[id], id).toBeDefined();
  });

  it("as folhas têm as quatro animações, âncora no chão e a duração do morrer bate com o catálogo", () => {
    for (const [id, arte] of Object.entries(SPRITES_INIMIGOS)) {
      const j = json(arte.folha);
      expect(Object.keys(j.animacoes).sort(), id).toEqual(id === "rei-ogro" ? ["atacar", "dano", "morrer", "parado", "rugido"] : id === "senhor-da-cripta" ? ["atacar", "dano", "invocar", "morrer", "parado", "rugido"] : id === "dragao-do-cume" ? ["atacar", "dano", "morrer", "parado", "rugido", "sopro"] : ["atacar", "dano", "morrer", "parado"]);
      expect(j.animacoes.parado.loop).toBe(true);
      for (const n of ["atacar", "dano", "morrer"]) expect(j.animacoes[n].loop, `${id} ${n}`).toBe(false);
      // Quadro 288 (chefes 384), âncora no meio e nos pés (144,273 / 192,369).
      const chefe = ["rei-ogro", "senhor-da-cripta", "dragao-do-cume"].includes(id);
      expect([j.frame.largura, j.frame.altura], id).toEqual(chefe ? [384, 384] : [288, 288]);
      expect([j.ancora.x, j.ancora.y], id).toEqual(chefe ? [192, 369] : [144, 273]);
      expect(arte.morteMs, id).toBe(Math.round((j.animacoes.morrer.quadros.length / j.animacoes.morrer.fps) * 1000));
      expect(arte.altura, id).toBeLessThanOrEqual(j.ancora.y);
    }
  });
});

describe("área do inimigo = o corpo visível", () => {
  const meio = (v: number) => Math.round(v * UNIT) / UNIT; // em pixels internos inteiros (meias unidades)
  const k = (escala: number, fx = 1) => (1 * escala * fx) / UNIT; // 1 px da arte = 1 px da tela (escalaDesenho 1)

  it("com arte, a área é a do corpo (e termina nos pés); sem arte, é a caixa antiga", () => {
    const slime = enemyRect(0, 1, "slime-verde");
    expect(slime.h).toBe(meio(67 * k(1)));
    expect(slime.y + slime.h).toBe(CHAO_Y);
    expect(Math.abs(slime.x + slime.w / 2 - enemyPlace(0, 1).cx)).toBeLessThanOrEqual(1);
    expect(enemyRect(0, 1, "id-sem-arte")).toEqual(enemyRect(0, 1)); // sem arte
    expect(enemyRect(0, 1).h).toBe(92);
  });

  it("o goblin-menor tem 85% do goblin, na mesma escala única", () => {
    const g = enemyRect(0, 1, "goblin"), m = enemyRect(0, 1, "goblin-menor");
    expect(g.h).toBe(meio(146 * k(1)));
    expect(m.h).toBe(meio(146 * k(1, 0.85)));
    expect(m.y + m.h).toBe(CHAO_Y);
  });

  it("o morcego voa: a área sobe do chão (a âncora é a do chão) e a intenção fica na linha fixa do alto", () => {
    const b = enemyRect(0, 1, "morcego");
    expect(b.y + b.h).toBe(CHAO_Y - meio(80 * k(1)));
    expect(b.h).toBe(meio(204 * k(1)) - meio(80 * k(1)));
    expect(intentRect(0, 1, "morcego").y).toBe(INTENCAO_Y);
  });
});

/** Um combate com a tela de verdade e os sprites de inimigos carregados das folhas reais (a imagem é de mentira). */
async function combate(encounter: string) {
  const app = new App(legacy, { seed: 4, character: "guerreiro", profile: fullProfile(legacy) }, () => 1);
  app.run = { ...app.run, relics: [], position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
  (app as unknown as { afterChange(p: string): void }).afterChange("map");
  const g = new Game(legacy, { seed: 4, character: "guerreiro", encounter }, () => 1);
  g.update(100_000);
  app.game = g;
  g.state.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
  g.view.enemies.forEach((e) => { e.hp = 999; });
  const draws: { nome: string }[] = [];
  const store: Record<string | symbol, unknown> = {};
  const ctx = new Proxy(store, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === "measureText") return (s: string) => ({ width: s.length * 6 });
      return (...args: unknown[]) => { if (p === "drawImage") draws.push(args[0] as { nome: string }); };
    },
    set(t, p, v) { t[p] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  const d: DepsDeCarregamento = {
    json: async (url) => json(url),
    imagem: async (url) => {
      const png = readFileSync(new URL(`../public${url}`, import.meta.url)); // o tamanho real da folha, lido do cabeçalho do PNG
      return { width: png.readUInt32BE(16), height: png.readUInt32BE(20), nome: /inimigo_[a-z_]+_v2\.png$/.test(url) ? "folha" : "outra" } as unknown as Fonte;
    },
    criarCanvas: (w, h) => ({ width: w, height: h, getContext: () => ctx, nome: "tinta" } as never),
  };
  const renderer = new Renderer(ctx, app, 1, (u) => carregarSprite(u, d));
  const frames = (n: number, ms = 16) => { for (let i = 0; i < n; i++) { app.update(ms); renderer.frame(); } };
  frames(1);
  await new Promise((r) => setTimeout(r, 20));
  frames(1);
  const anims = () => (renderer as unknown as { inimigoAnims: Map<number, SpriteAnimado> }).inimigoAnims;
  const nomes = () => g.view.enemies.map((e) => anims().get(e.uid)?.nome);
  const folhas = () => { draws.length = 0; frames(1); return draws.filter((x) => x.nome === "folha").length; };
  return { g, frames, anims, nomes, folhas, app };
}

const dispatch = (g: Game, a: unknown) => (g as unknown as { dispatch(a: unknown): void }).dispatch(a);

describe("inimigos grandes: espaçamento e posição", () => {
  const noAlto = (r: { x: number; w: number }) => [r.x, r.x + r.w];
  it("os ogros ficam com o corpo na escala única e os pés no chão", () => {
    for (const id of ["ogro", "ogro-brutamontes", "rei-ogro"]) {
      const a = SPRITES_INIMIGOS[id]!, r = enemyRect(0, 1, id);
      expect(r.y + r.h, id).toBe(CHAO_Y);
      expect(r.h, id).toBe(Math.round(a.altura * a.escala) / UNIT);
    }
  });

  it("o inimigo sozinho, chefe ou não, fica em x 729 px (364,5 unidades), no meio da zona", () => {
    for (const id of ["rei-ogro", "dragao-do-cume", "slime-verde"]) {
      const r = enemyRect(0, 1, id, [id]);
      expect(Math.abs(enemyPlace(0, 1).cx - 364.5), id).toBeLessThanOrEqual(0.01); // o lugar (os pés); a caixa acompanha o corpo visível, que pode ficar de lado
      expect(Math.abs(r.x + r.w / 2 - 364.5), id).toBeLessThanOrEqual(20);
      expect(r.x + r.w, id).toBeLessThanOrEqual(480);
    }
  });

  it("dois ogros grandes não se sobrepõem; sem ids, o espaçamento antigo é o mesmo", () => {
    const ids = ["ogro-brutamontes", "ogro-brutamontes"];
    const a = enemyRect(0, 2, ids[0], ids), b = enemyRect(1, 2, ids[1], ids);
    expect(noAlto(a)[1]! - noAlto(b)[0]!).toBeLessThanOrEqual(20); // 2 x 156 não cabem em 232: a zona se abre e quase não se tocam
    expect(noAlto(a)[0]).toBeGreaterThanOrEqual(180);
    expect(noAlto(b)[1]).toBeLessThanOrEqual(480);
    expect(enemyPlace(0, 2).cx).toBe(253 + 55.75);
    expect(enemyRect(0, 2, "goblin", ["goblin", "goblin"])).toEqual(enemyRect(0, 2, "goblin")); // goblins já cabem: nada muda
  });

  it("a intenção de cada grande fica acima da cabeça e dentro da tela (o rei usa a intenção ao lado)", () => {
    for (const id of ["ogro", "ogro-brutamontes", "rei-ogro"]) {
      const r = enemyRect(0, 1, id, [id]), i = intentRect(0, 1, id, [id]);
      if (id === "rei-ogro") expect(i.x + i.w, id).toBeLessThanOrEqual(r.x); // ao lado da cabeça (à esquerda)
      else {
        expect(i.y, id).toBe(INTENCAO_Y);
        expect(i.y, id).toBeLessThan(r.y); // o selo começa acima da cabeça (nos de 260 px ele a encosta)
      }
    }
    expect(SPRITES_INIMIGOS["rei-ogro"]!.altura).toBeGreaterThan(SPRITES_INIMIGOS["ogro-brutamontes"]!.altura); // o chefe é o maior
  });
});

describe("inimigos com sprite no combate", () => {
  it("cada inimigo tem o seu sprite parado em loop, desenhado como sprite (não como caixa)", async () => {
    const c = await combate("dupla-de-goblins");
    expect(c.anims().size).toBe(2);
    expect(c.nomes()).toEqual(["parado", "parado"]);
    expect(c.folhas()).toBe(2);
  });

  it("inimigo sem sprite continua como caixa", async () => {
    const c = await combate("duo-inicial"); // os inimigos de treino do conjunto de teste não têm arte
    const comArte = c.g.state.enemies.filter((e) => SPRITES_INIMIGOS[e.defId]).length;
    expect(c.anims().size).toBe(comArte);
    expect(c.folhas()).toBe(comArte);
  });

  it("a mira por clique e por mouse usa a área do corpo, não a caixa antiga", async () => {
    const c = await combate("dupla-de-goblins");
    const { g } = c;
    const corpo = g.areaDoInimigo(0);
    const antiga = enemyRect(0, 2);
    expect(corpo.w).toBeLessThan(antiga.w);
    g.state.hand = [{ uid: 9000, id: "golpe" }];
    g.view.hand = [{ uid: 9000, id: "golpe" }] as never;
    g.state.player.energy = 5;
    g.keyDown("1");
    const outro = g.areaDoInimigo(1);
    g.pointerMove(outro.x + outro.w / 2, outro.y + outro.h / 2);
    expect(g.mira).toBe(1);
    g.pointerMove(corpo.x + corpo.w / 2, corpo.y + corpo.h / 2);
    expect(g.mira).toBe(0);
    g.pointerMove(outro.x + outro.w / 2, outro.y + outro.h / 2);
    g.pointerMove(antiga.x + 1, antiga.y + antiga.h / 2); // dentro da caixa antiga, fora do corpo
    expect(g.mira).toBe(1); // o mouse não pegou o inimigo 0
  });

  it("atacar quando o inimigo ataca, dano ao levar dano", async () => {
    const c = await combate("dupla-de-goblins");
    c.g.state.hand = [{ uid: 9000, id: "golpe" }];
    c.g.view.hand = [{ uid: 9000, id: "golpe" }] as never;
    c.g.state.player.energy = 5;
    dispatch(c.g, { type: "playCard", handIndex: 0, targetIndex: 0 });
    let visto = false;
    for (let i = 0; i < 100 && !visto; i++) { c.frames(1); visto = c.nomes()[0] === "dano"; }
    expect(visto).toBe(true);
    dispatch(c.g, { type: "endTurn" });
    let atacou = false;
    for (let i = 0; i < 300 && !atacou; i++) { c.frames(1); atacou = c.nomes().includes("atacar"); }
    expect(atacou).toBe(true);
  });

  it("morrer: toca inteiro e só então some; o outro inimigo continua na tela", async () => {
    const c = await combate("dupla-de-goblins");
    c.g.state.enemies[0]!.hp = 1;
    c.g.view.enemies[0]!.hp = 1;
    c.g.state.hand = [{ uid: 9000, id: "golpe" }];
    c.g.view.hand = [{ uid: 9000, id: "golpe" }] as never;
    c.g.state.player.energy = 5;
    dispatch(c.g, { type: "playCard", handIndex: 0, targetIndex: 0 });
    const uid = c.g.view.enemies[0]!.uid;
    let morrendo = false;
    for (let i = 0; i < 200 && !morrendo; i++) { c.frames(1); morrendo = c.anims().get(uid)?.nome === "morrer"; }
    expect(morrendo).toBe(true);
    expect(c.g.view.enemies[0]!.dead).toBe(true);
    expect(c.folhas()).toBe(2); // ainda desenhado enquanto toca
    c.frames(80, 16); // passa dos 750 ms do morrer
    expect(c.anims().get(uid)!.terminou).toBe(true);
    c.frames(20, 16);
    expect(c.folhas()).toBe(1); // sumiu; sobra só o vivo
  });
});
