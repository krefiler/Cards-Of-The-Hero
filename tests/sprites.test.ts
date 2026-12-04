// Sprite animado (Espadachim Arcano): carregamento com cache, animações, âncora, efeito do golpe e a integração no combate.
import { readFileSync, existsSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { fullProfile } from "../src/engine";
import { content as C } from "../src/data";
import {
  AJUSTE_Y_POR_ANIMACAO, OFFSET_ESCUDO, QUADRO_EFEITO, QUADRO_IMPACTO, SpriteAnimado, TREMOR_DANO_PX, carregarSprite, limparCacheDeSprites,
  type DepsDeCarregamento, type Fonte,
} from "../src/render/sprites";
import { carregarEfeitos, limparCacheDeEfeitos, type BibliotecaDeEfeitos } from "../src/render/efeitos";
import { FLASH_ALVO_MS } from "../src/render/impacto";
import { SPRITES, caminhosDoSprite } from "../src/render/catalogo";
import { App } from "../src/ui/app";
import { Renderer, ESCALA_SPRITE, ESCUDO_ARCANO_PX, ESCUDO_PX_POR_EFEITO } from "../src/ui/render";

const DIR = new URL("../public/assets/sprites/herois/espadachim_arcano/", import.meta.url);
const URL_JSON = SPRITES["espadachim_arcano"]!.folha;
/** Os quadros de `de` a `ate`, inclusive. */
const faixa = (de: number, ate: number): number[] => Array.from({ length: ate - de + 1 }, (_, i) => de + i);
const realJson = () => JSON.parse(readFileSync(new URL("espadachim_arcano_160_v8.json", DIR), "utf8"));
const pngSize = (name: string) => {
  const b = readFileSync(new URL(name, DIR));
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};

/** Imagem de mentira com o tamanho da de verdade. */
const folha = (): Fonte => ({ width: 54 * 160, height: 160, nome: "folha" } as unknown as Fonte);
const efeitoImg = (): Fonte => ({ width: 960, height: 160, nome: "efeito" } as unknown as Fonte);
const escudoImg = (): Fonte => ({ width: 960, height: 160, nome: "escudo" } as unknown as Fonte);

function deps(over: Partial<DepsDeCarregamento> = {}) {
  const chamadas = { json: 0, imagem: [] as string[] };
  const d: DepsDeCarregamento = {
    json: async () => { chamadas.json++; return realJson(); },
    imagem: async (url) => { chamadas.imagem.push(url); return url.endsWith("efeito.png") ? efeitoImg() : url.includes("escudo") ? escudoImg() : folha(); },
    criarCanvas: (w, h) => fakeTinta(w, h),
    ...over,
  };
  return { d, chamadas };
}

interface Chamada { fn: string; args: unknown[] }
/** Contexto que só anota as chamadas. */
function fakeCtx() {
  const calls: Chamada[] = [];
  const store: Record<string | symbol, unknown> = {};
  const ctx = new Proxy(store, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === "measureText") return (s: string) => ({ width: s.length * 6 });
      return (...args: unknown[]) => { calls.push({ fn: String(p), args }); };
    },
    set(t, p, v) { t[p] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls, store };
}
function fakeTinta(w: number, h: number) {
  const { ctx, calls } = fakeCtx();
  return { width: w, height: h, getContext: () => ctx, calls, nome: "tinta" } as never;
}
const draws = (calls: Chamada[]) => calls.filter((c) => c.fn === "drawImage");

beforeEach(() => { limparCacheDeSprites(); limparCacheDeEfeitos(); });

// ---------------------------------------------------------------- Arquivos

describe("arquivos do Espadachim Arcano", () => {
  it("estão em public/assets/sprites/herois/espadachim_arcano/", () => {
    for (const f of [
      "espadachim_arcano_160_v8.png", "espadachim_arcano_160_v8.json", "espadachim_arcano_escudo_v6.png", "espadachim_arcano_efeito.png",
      "efeitos/espadachim_efeitos.json",
      "efeitos/espadachim_corte_arcano.png", "efeitos/espadachim_impacto.png", "efeitos/espadachim_redemoinho.png", "efeitos/espadachim_estocada.png",
    ]) {
      expect(existsSync(new URL(f, DIR)), f).toBe(true);
    }
    // A v8 é a folha que o jogo usa; as versões v1 e v2 foram apagadas.
    for (const f of ["espadachim_arcano_160_v2.png", "espadachim_arcano_160_v2.json", "espadachim_arcano_160.png", "espadachim_arcano_160.json"]) {
      expect(existsSync(new URL(f, DIR)), f).toBe(false);
    }
  });

  it("o JSON tem exatamente o formato combinado (chaves em português)", () => {
    expect(realJson()).toEqual({
      frame: { largura: 160, altura: 160 },
      ancora: { x: 80, y: 152 },
      animacoes: {
        parado: { quadros: faixa(0, 11), fps: 8, loop: true },
        atacar: { quadros: faixa(12, 21), fps: 14, loop: false },
        dano: { quadros: faixa(22, 25), fps: 10, loop: false },
        morrer: { quadros: faixa(26, 33), fps: 8, loop: false },
        defesa: { quadros: faixa(34, 39), fps: 10, loop: false },
        vitoria: { quadros: faixa(40, 45), fps: 8, loop: false },
        habilidade: { quadros: faixa(46, 53), fps: 12, loop: false },
      },
      efeito: { arquivo: "espadachim_arcano_efeito.png", quadros: [0, 1, 2, 3, 4, 5], fps: 12, loop: false },
      efeito_escudo: { arquivo: "espadachim_arcano_escudo_v6.png", quadros: [0, 1, 2, 3, 4, 5], fps: 10, loop: false },
      efeito_corte_dimensional: { arquivo: "espadachim_arcano_corte_dimensional.png", quadros: [0, 1, 2, 3, 4, 5, 6, 7], fps: 12, loop: false },
    });
  });

  it("a folha é horizontal, com os 54 quadros de 160x160; o escudo tem 6", () => {
    expect(pngSize("espadachim_arcano_160_v8.png")).toEqual({ w: 54 * 160, h: 160 });
    expect(pngSize("espadachim_arcano_escudo_v6.png")).toEqual({ w: 6 * 160, h: 160 });
  });
});

// ---------------------------------------------------------------- Carregamento e cache

describe("carregarSprite", () => {
  it("carrega o JSON, a folha (mesmo nome, .png) e o escudo (da pasta do JSON), uma vez só", async () => {
    const { d, chamadas } = deps();
    const a = await carregarSprite(URL_JSON, d);
    const b = await carregarSprite(URL_JSON, d);
    expect(chamadas.json).toBe(1);
    // O efeito do golpe antigo não é mais carregado (o corte arcano o substitui); o escudo continua.
    expect(chamadas.imagem).toEqual([
      "/assets/sprites/herois/espadachim_arcano/espadachim_arcano_160_v8.png",
      "/assets/sprites/herois/espadachim_arcano/espadachim_arcano_escudo_v6.png",
    ]);
    expect(a).not.toBe(b); // cada um tem o seu estado de animação
    expect(a.def.frame).toEqual({ largura: 160, altura: 160 });
    a.tocar("atacar");
    expect(b.nome).toBe("parado");
  });

  it("carregamentos ao mesmo tempo dividem a mesma busca", async () => {
    const { d, chamadas } = deps();
    await Promise.all([carregarSprite(URL_JSON, d), carregarSprite(URL_JSON, d), carregarSprite(URL_JSON, d)]);
    expect(chamadas.json).toBe(1);
  });

  it("um erro não fica no cache: dá para tentar de novo", async () => {
    let falhar = true;
    const { d, chamadas } = deps({ json: async () => { if (falhar) throw new Error("rede"); return realJson(); } });
    await expect(carregarSprite(URL_JSON, d)).rejects.toThrow("rede");
    falhar = false;
    await expect(carregarSprite(URL_JSON, d)).resolves.toBeInstanceOf(SpriteAnimado);
    expect(chamadas.imagem.length).toBeGreaterThan(0);
  });

  it("recusa JSON incompleto ou com quadros que a folha não tem", async () => {
    const mal = (patch: (j: Record<string, unknown>) => void) => {
      const j = realJson();
      patch(j);
      return deps({ json: async () => j }).d;
    };
    await expect(carregarSprite("/a/x.json", mal((j) => { delete j["ancora"]; }))).rejects.toThrow(/ancora/);
    await expect(carregarSprite("/b/x.json", mal((j) => { delete (j["animacoes"] as Record<string, unknown>)["parado"]; }))).rejects.toThrow(/parado/);
    await expect(carregarSprite("/c/x.json", mal((j) => { (j["animacoes"] as Record<string, { fps: number }>)["atacar"]!.fps = 0; }))).rejects.toThrow(/atacar/);
    await expect(carregarSprite("/d/x.json", mal((j) => { (j["animacoes"] as Record<string, { quadros: number[] }>)["morrer"]!.quadros = [70]; }))).rejects.toThrow(/quadros/);
  });
});

// ---------------------------------------------------------------- Animações

async function novo(): Promise<SpriteAnimado> {
  return carregarSprite(URL_JSON, deps().d);
}

describe("animações", () => {
  it("começa em 'parado', em loop: 12 quadros a 8 fps, 1,5 segundo por volta", async () => {
    const s = await novo();
    expect(s.nome).toBe("parado");
    const vistos: number[] = [];
    for (let i = 0; i < 24; i++) { vistos.push(s.quadro); s.atualizar(1000 / 8); }
    expect(vistos).toEqual([...faixa(0, 11), ...faixa(0, 11)]);
    expect(s.terminou).toBe(false);
  });

  it("'atacar' toca os quadros 12 a 21 a 14 fps, avisa ao terminar e volta sozinha para 'parado'", async () => {
    const s = await novo();
    let avisos = 0;
    s.tocar("atacar", () => avisos++);
    const vistos: number[] = [];
    for (let i = 0; i < 10; i++) { vistos.push(s.quadro); s.atualizar(1000 / 14); }
    expect(vistos).toEqual(faixa(12, 21));
    expect(avisos).toBe(1);
    expect(s.nome).toBe("parado");
    expect(s.quadro).toBe(0);
    s.atualizar(5000);
    expect(avisos).toBe(1); // só uma vez
  });

  it("'dano' (22 a 25 a 10 fps) também volta para 'parado'", async () => {
    const s = await novo();
    s.tocar("dano");
    s.atualizar(100);
    expect(s.quadro).toBe(23);
    s.atualizar(400);
    expect(s.nome).toBe("parado");
  });

  it("'morrer' (26 a 33 a 8 fps) para no último quadro e fica congelada", async () => {
    const s = await novo();
    let avisos = 0;
    s.tocar("morrer", () => avisos++);
    s.atualizar(1000 / 8 * 7.5);
    expect([s.nome, s.quadro, s.terminou]).toEqual(["morrer", 33, false]);
    s.atualizar(1000);
    expect([s.nome, s.quadro, s.terminou, avisos]).toEqual(["morrer", 33, true, 1]);
    s.atualizar(60_000);
    expect([s.nome, s.quadro]).toEqual(["morrer", 33]);
  });

  it("sem loop, para no último quadro antes de terminar e só chama o aviso depois dele", async () => {
    const s = await novo();
    let avisos = 0;
    s.tocar("atacar", () => avisos++);
    s.atualizar(9 * (1000 / 14) + 10); // dentro do último quadro
    expect([s.quadro, avisos]).toEqual([21, 0]);
    s.atualizar(100);
    expect(avisos).toBe(1);
  });

  it("o aviso pode escolher outra animação (e ela não é trocada por 'parado')", async () => {
    const s = await novo();
    s.tocar("atacar", () => s.tocar("dano"));
    s.atualizar(2000);
    expect(s.nome).toBe("dano");
  });

  it("tocar de novo recomeça do primeiro quadro", async () => {
    const s = await novo();
    s.tocar("atacar");
    s.atualizar(300);
    s.tocar("atacar");
    expect(s.quadro).toBe(12);
  });

  it("gatilhos disparam uma vez, quando o quadro entra (mesmo pulando quadros)", async () => {
    const s = await novo();
    const log: string[] = [];
    const efeito = s.quadroDe("atacar", QUADRO_EFEITO);
    const impacto = s.quadroDe("atacar", QUADRO_IMPACTO);
    expect([efeito, impacto]).toEqual([14, 16]);
    s.tocar("atacar", undefined, { [efeito]: () => log.push("efeito"), [impacto]: () => log.push("impacto") });
    s.atualizar(1000 / 14 * 1.5);
    expect(log).toEqual([]);
    s.atualizar(1000 / 14); // chegou ao quadro 14
    expect(log).toEqual(["efeito"]);
    s.atualizar(30_000); // passa direto por todo o resto
    expect(log).toEqual(["efeito", "impacto"]);
    s.tocar("atacar", undefined, { 12: () => log.push("primeiro") });
    expect(log.at(-1)).toBe("primeiro"); // quadro 0 da animação dispara já
  });

  it("os tempos que o combate usa: a estocada (5º quadro de 'atacar', o 16) a 286 ms; morrer leva 1 s", async () => {
    const s = await novo();
    expect(QUADRO_EFEITO).toBe(2); // o corte arcano abre aqui (posição em "atacar")
    expect(QUADRO_IMPACTO).toBe(4);
    expect(s.duracaoMs("atacar", s.quadroDe("atacar", QUADRO_IMPACTO))).toBeCloseTo(285.71, 1);
    expect(s.duracaoMs("atacar", s.quadroDe("atacar", QUADRO_EFEITO))).toBeCloseTo(142.86, 1);
    expect(s.duracaoMs("morrer")).toBe(1000);
    expect(() => s.duracaoMs("dança")).toThrow(/desconhecida/);
    expect(() => s.duracaoMs("dano", 6)).toThrow(/quadro/);
    expect(() => s.quadroDe("dano", 4)).toThrow(/posição/);
    expect(() => s.tocar("dança")).toThrow(/desconhecida/);
  });
});

// ---------------------------------------------------------------- Desenho

describe("desenhar", () => {
  it("põe a âncora (80, 152) no ponto do chão e recorta o quadro N em x = N × 160", async () => {
    const s = await novo();
    const { ctx, calls, store } = fakeCtx();
    s.tocar("atacar");
    s.atualizar(4 * (1000 / 14) + 1); // quadro 16
    s.desenhar(ctx, 100, 200, 1);
    const [img, sx, sy, sw, sh, dx, dy, dw, dh] = draws(calls)[0]!.args as number[];
    expect((img as unknown as { nome: string }).nome).toBe("folha");
    expect([sx, sy, sw, sh]).toEqual([16 * 160, 0, 160, 160]);
    expect([dx, dy, dw, dh]).toEqual([-80, -152, 160, 160]); // relativo ao ponto: a tradução leva ao chão
    expect(calls.find((c) => c.fn === "translate")!.args).toEqual([100, 200]);
    expect(store["imageSmoothingEnabled"]).toBe(false);
  });

  it("os pés ficam no mesmo lugar em todos os quadros e animações", async () => {
    const s = await novo();
    const destinos = new Set<string>();
    for (const nome of ["parado", "atacar", "dano", "morrer"]) {
      s.tocar(nome);
      for (let i = 0; i < 10; i++) {
        const { ctx, calls } = fakeCtx();
        s.desenhar(ctx, 68, 100, 1, { pixelsPorUnidade: 2 });
        const a = draws(calls)[0]!.args as number[];
        destinos.add(JSON.stringify([calls.find((c) => c.fn === "translate")!.args, a.slice(5)]));
        s.atualizar(60);
      }
    }
    expect(destinos.size).toBe(1);
  });

  it("no jogo (1 unidade = 2 pixels internos) o sprite mede 80x80 unidades e a âncora cai no ponto", async () => {
    const s = await novo();
    const { ctx, calls } = fakeCtx();
    s.desenhar(ctx, 68, 100, ESCALA_SPRITE, { pixelsPorUnidade: 2 });
    const [, , , , , dx, dy, dw, dh] = draws(calls)[0]!.args as number[];
    expect([dx, dy, dw, dh]).toEqual([-40, -76, 80, 80]);
  });

  it("a escala é sempre inteira: 2x dobra o tamanho, 1,5 e 0 são recusadas", async () => {
    const s = await novo();
    const { ctx, calls } = fakeCtx();
    s.desenhar(ctx, 0, 0, 2, { pixelsPorUnidade: 2 });
    const [, , , , , dx, dy, dw] = draws(calls)[0]!.args as number[];
    expect([dx, dy, dw]).toEqual([-80, -152, 160]);
    for (const ruim of [1.5, 0, -1, Number.NaN]) expect(() => s.desenhar(ctx, 0, 0, ruim)).toThrow(/inteiro/);
  });

  it("a posição vai para um pixel interno inteiro", async () => {
    const s = await novo();
    const { ctx, calls } = fakeCtx();
    s.desenhar(ctx, 68.3, 100.1, 1, { pixelsPorUnidade: 2 });
    expect(calls.find((c) => c.fn === "translate")!.args).toEqual([68.5, 100]);
  });

  it("o herói olha para a direita; espelhar=true vira para a esquerda em torno do ponto do chão", async () => {
    const s = await novo();
    const normal = fakeCtx();
    s.desenhar(normal.ctx, 50, 90, 1);
    expect(normal.calls.some((c) => c.fn === "scale")).toBe(false);
    const espelhado = fakeCtx();
    s.desenhar(espelhado.ctx, 50, 90, 1, { espelhar: true });
    expect(espelhado.calls.find((c) => c.fn === "scale")!.args).toEqual([-1, 1]);
    expect(draws(espelhado.calls)[0]!.args.slice(5)).toEqual(draws(normal.calls)[0]!.args.slice(5)); // a âncora continua no ponto
  });

  it("o flash desenha o quadro em branco (silhueta) por um canvas de apoio; sem ele, é ignorado", async () => {
    const s = await novo();
    const { ctx, calls } = fakeCtx();
    s.desenhar(ctx, 0, 0, 1, { flash: true });
    const d = draws(calls)[0]!.args as unknown[];
    expect((d[0] as { nome: string }).nome).toBe("tinta");
    expect(d[1]).toBe(0);
    const semTinta = await carregarSprite("/x/y.json", deps({ criarCanvas: undefined, json: async () => realJson() }).d);
    const outro = fakeCtx();
    semTinta.desenhar(outro.ctx, 0, 0, 1, { flash: true });
    expect((draws(outro.calls)[0]!.args[0] as { nome: string }).nome).toBe("folha");
  });

});

// ---------------------------------------------------------------- No combate

/** Combate do Espadachim Arcano (o personagem que usa o sprite) com um carregador falso e um contexto que anota os desenhos. */
const URL_FX = SPRITES["espadachim_arcano"]!.efeitos!;
const efeitosJson = () => JSON.parse(readFileSync(new URL("efeitos/espadachim_efeitos.json", DIR), "utf8"));
const depsFx = (): DepsDeCarregamento => ({
  json: async () => efeitosJson(),
  imagem: async (url) => ({ width: 8 * 192, height: 192, nome: url.split("/").pop()!.replace(".png", "") } as unknown as Fonte),
});

async function combate(carregar?: (u: string) => Promise<SpriteAnimado>, character = "espadachim", carregarFx?: (u: string) => Promise<BibliotecaDeEfeitos>) {
  const app = new App(C, { seed: 4, character, profile: fullProfile(C) }, () => 1);
  app.run = { ...app.run, relics: [], position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" }; // sem a Bússola Arcana (ela soma 1 de Carga e mudaria o dano)
  (app as unknown as { afterChange(p: string): void }).afterChange("map");
  app.update(100_000);
  const g = app.game as unknown as {
    state: { hand: { uid: number; id: string }[]; player: { energy: number; hp: number }; enemies: { hp: number; maxHp: number }[] };
    view: { hand: unknown[]; enemies: { hp: number }[]; player: { hp: number } };
    tempo: { impactoMs: number; morteMs: number } | null; result: string | null; busy: boolean;
    dispatch(a: unknown): void;
  };
  g.state.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
  g.view.enemies.forEach((e) => { e.hp = 999; });
  const { ctx, calls } = fakeCtx();
  const renderer = new Renderer(ctx, app, 1, carregar ?? ((u) => carregarSprite(u, deps().d)), carregarFx ?? ((u) => carregarEfeitos(u, depsFx())));
  const frames = (n: number, ms = 16) => { for (let i = 0; i < n; i++) { app.update(ms); renderer.frame(); } };
  const mao = (...ids: string[]) => {
    g.state.hand = ids.map((id, i) => ({ uid: 9000 + i, id }));
    g.view.hand = g.state.hand.map((c) => ({ ...c }));
    g.state.player.energy = 5;
  };
  frames(1);
  await new Promise((r) => setTimeout(r, 20)); // o carregamento falso termina
  frames(1);
  const anim = () => (renderer as unknown as { heroAnim: SpriteAnimado | null }).heroAnim;
  const bib = () => (renderer as unknown as { bib: BibliotecaDeEfeitos | null }).bib;
  /** Nomes dos efeitos que estão tocando agora. */
  const efeitos = () => (bib()?.ativos ?? []).map((e) => e.nome);
  return { app, g, renderer, calls, frames, mao, anim, efeitos, bib };
}

describe("o herói animado no combate", () => {
  it("só o personagem com sprite animado usa o sprite; os outros continuam como estão", async () => {
    // Os dados citam o nome no catálogo; o catálogo aponta para a v8.
    expect(C.characters["espadachim"]!.spriteAnimado).toBe("espadachim_arcano");
    expect(caminhosDoSprite("espadachim_arcano")).toEqual({ folha: URL_JSON, efeitos: URL_FX, retratos: expect.stringMatching(/retratos\/espadachim_arcano_retratos\.json$/), rostoCombate: expect.stringMatching(/retratos\/espadachim_arcano_rosto_expressoes_pixel_48\.png$/) });
    expect(URL_JSON).toMatch(/espadachim_arcano_160_v8\.json$/);
    expect(C.characters["mago"]!.spriteAnimado).toBeUndefined();
    expect(C.characters["guerreiro"]!.spriteAnimado).toBeUndefined();
    expect(C.characters["elfa"]!.spriteAnimado).toBeUndefined();
    const guerreiro = await combate();
    expect(guerreiro.anim()).not.toBeNull();
    expect(draws(guerreiro.calls).some((c) => (c.args[0] as { nome?: string }).nome === "folha")).toBe(true);
    const mago = await combate(undefined, "mago");
    expect(mago.anim()).toBeNull();
    expect(draws(mago.calls).some((c) => (c.args[0] as { nome?: string }).nome === "folha")).toBe(false);
  });

  it("enquanto o sprite não chega (ou se falhar), o herói aparece como antes e o jogo segue", async () => {
    const falha = await combate(() => Promise.reject(new Error("sem rede")));
    expect(falha.anim()).toBeNull();
    falha.mao("golpe");
    falha.g.dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
    falha.frames(40);
    expect(falha.g.view.enemies[0]!.hp).toBe(993); // dano sem esperar a estocada
  });

  it("parado em loop: o quadro muda com o tempo", async () => {
    const c = await combate();
    const q = new Set<number>();
    for (let i = 0; i < 30; i++) { q.add(c.anim()!.quadro); c.frames(1, 40); }
    expect(c.anim()!.nome).toBe("parado");
    expect(q.size).toBeGreaterThan(6); // a folha nova tem 24 quadros de "parado"
  });

  it("atacar: a carta de ataque toca 'atacar', o corte arcano abre no quadro 14 sobre o inimigo e o dano só vem no quadro 16", async () => {
    const c = await combate();
    expect(c.g.tempo!.impactoMs).toBeCloseTo(285.71, 0);
    c.mao("golpe", "defesa");
    c.g.dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
    c.frames(1);
    expect(c.anim()!.nome).toBe("atacar");
    expect(c.efeitos()).toEqual([]);
    expect(c.g.view.enemies[0]!.hp).toBe(999);
    c.frames(7, 16); // ~112 ms: antes do quadro 14
    expect(c.efeitos()).toEqual([]);
    c.frames(3, 16); // ~160 ms: o quadro 14 entrou
    expect(c.efeitos()).toEqual(["corte_arcano"]);
    expect(c.g.view.enemies[0]!.hp).toBe(999); // ainda sem dano
    expect(c.anim()!.quadro).toBeLessThan(16);
    c.frames(12, 16); // passou de 286 ms: o dano apareceu, com o impacto sobre o alvo
    expect(c.g.view.enemies[0]!.hp).toBe(993);
    expect(c.anim()!.quadro).toBeGreaterThanOrEqual(16);
    expect(c.efeitos()).toContain("impacto");
  });

  it("o corte arcano é desenhado sobre o inimigo (somando luz) e some sozinho", async () => {
    const c = await combate();
    c.mao("golpe");
    c.g.dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
    c.frames(14, 16);
    expect(draws(c.calls).some((d) => (d.args[0] as { nome?: string }).nome === "espadachim_corte_arcano")).toBe(true);
    c.frames(90, 16);
    expect(c.efeitos()).toEqual([]);
  });

  it("uma habilidade não faz o herói atacar: nada de efeito de golpe (a defesa é outra animação)", async () => {
    const c = await combate();
    c.mao("defesa");
    c.g.dispatch({ type: "playCard", handIndex: 0 });
    c.frames(8);
    expect(c.anim()!.nome).toBe("defesa");
    expect(c.efeitos().filter((n) => n !== "escudo_arcano")).toEqual([]); // só o escudo; nenhum efeito de golpe
    c.frames(60);
    expect(c.anim()!.nome).toBe("parado");
  });

  it("depois do ataque o herói volta a 'parado' sozinho", async () => {
    const c = await combate();
    c.mao("golpe");
    c.g.dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
    c.frames(80, 16);
    expect(c.anim()!.nome).toBe("parado");
  });

  it("dano no herói: animação 'dano', flash branco de 80 ms e tremor de 2 px", async () => {
    expect(FLASH_ALVO_MS).toBe(80);
    expect(TREMOR_DANO_PX).toBe(2);
    const c = await combate();
    c.renderer.debugAnimacao("dano");
    expect(c.anim()!.nome).toBe("dano");
    c.calls.length = 0;
    c.frames(1, 16);
    expect(draws(c.calls).some((d) => (d.args[0] as { nome?: string }).nome === "tinta")).toBe(true); // flash
    c.frames(6, 16); // ~110 ms
    c.calls.length = 0;
    c.frames(1, 16);
    expect(draws(c.calls).some((d) => (d.args[0] as { nome?: string }).nome === "tinta")).toBe(false); // o flash acabou
    expect(c.anim()!.nome).toBe("dano");
    c.frames(30, 16);
    expect(c.anim()!.nome).toBe("parado");
  });

  it("dano de verdade (um inimigo bate no herói) dispara a animação de dano", async () => {
    const c = await combate();
    c.g.state.hand = [];
    c.g.dispatch({ type: "endTurn" });
    let viu = false;
    for (let i = 0; i < 200; i++) { c.frames(1, 16); if (c.anim()!.nome === "dano") viu = true; }
    expect(viu).toBe(true);
  });

  it("morrer: toca uma vez e fica congelada no último quadro; a derrota espera a animação", async () => {
    const c = await combate();
    c.g.state.player.hp = 1;
    c.g.state.hand = [];
    c.g.dispatch({ type: "endTurn" });
    for (let i = 0; i < 400 && c.g.result === null; i++) c.frames(1, 16);
    expect(c.anim()!.nome).toBe("morrer");
    expect(c.g.result).toBe("lost");
    c.frames(200, 16);
    expect([c.anim()!.nome, c.anim()!.quadro]).toEqual(["morrer", 33]);
  });

  it("atalho de depuração: tocar parado, atacar, dano e morrer", async () => {
    const c = await combate();
    for (const nome of ["atacar", "dano", "morrer", "defesa", "vitoria", "parado"] as const) {
      c.renderer.debugAnimacao(nome);
      expect(c.anim()!.nome).toBe(nome);
    }
    c.renderer.debugAnimacao("atacar");
    c.frames(14, 16);
    expect(c.efeitos()).toContain("corte_arcano"); // o atalho de ataque também abre o efeito
  });

  it("cada combate novo começa o herói 'parado'", async () => {
    const c = await combate();
    c.renderer.debugAnimacao("morrer");
    c.g.dispatch({ type: "endTurn" });
    (c.app as unknown as { game: { restart(): void } }).game.restart();
    c.frames(2);
    await new Promise((r) => setTimeout(r, 20));
    c.frames(2);
    expect(c.anim()!.nome).toBe("parado");
  });

  it("a escala do sprite no jogo é inteira", () => {
    expect(Number.isInteger(ESCALA_SPRITE)).toBe(true);
    expect(ESCALA_SPRITE).toBeGreaterThanOrEqual(1);
  });
});

// ---------------------------------------------------------------- v2: defesa, vitória e escudo

describe("animações da v2: defesa e vitória", () => {
  it("'defesa' toca os quadros 34 a 39 a 10 fps e volta sozinha para 'parado'", async () => {
    const s = await novo();
    let avisos = 0;
    s.tocar("defesa", () => avisos++);
    const vistos: number[] = [];
    for (let i = 0; i < 6; i++) { vistos.push(s.quadro); s.atualizar(100); }
    expect(vistos).toEqual(faixa(34, 39));
    expect(avisos).toBe(1);
    expect(s.nome).toBe("parado");
  });

  it("'vitoria' toca os quadros 40 a 45 a 8 fps e congela no último, sem voltar a 'parado'", async () => {
    const s = await novo();
    s.tocar("vitoria");
    s.atualizar(1000 / 8 * 5.5);
    expect([s.nome, s.quadro]).toEqual(["vitoria", 45]);
    s.atualizar(60_000);
    expect([s.nome, s.quadro, s.terminou]).toEqual(["vitoria", 45, true]);
  });

  it("nenhuma animação precisa de ajuste em y: os pés da v8 já ficam no mesmo lugar", async () => {
    expect(AJUSTE_Y_POR_ANIMACAO).toEqual({});
    const s = await novo();
    const pe = (nome: string) => {
      s.tocar(nome);
      const { ctx, calls } = fakeCtx();
      s.desenhar(ctx, 68, 100, 1, { pixelsPorUnidade: 2 });
      return calls.find((c) => c.fn === "translate")!.args as number[];
    };
    expect(pe("parado")).toEqual([68, 100]);
    expect(pe("atacar")).toEqual([68, 100]);
    expect(pe("dano")).toEqual([68, 100]);
    expect(pe("morrer")).toEqual([68, 100]);
    expect(pe("defesa")).toEqual([68, 100]);
    expect(pe("vitoria")).toEqual([68, 100]);
    // O mecanismo continua valendo (para uma folha futura): -1 px num nome de animação sobe meia unidade.
    AJUSTE_Y_POR_ANIMACAO["defesa"] = -1;
    try { expect(pe("defesa")).toEqual([68, 99.5]); } finally { delete AJUSTE_Y_POR_ANIMACAO["defesa"]; }
  });

  it("o ajuste acompanha a escala (2x sobe 2 pixels internos)", async () => {
    const s = await novo();
    s.tocar("defesa");
    AJUSTE_Y_POR_ANIMACAO["defesa"] = -1;
    try {
      const { ctx, calls } = fakeCtx();
      s.desenhar(ctx, 0, 100, 2, { pixelsPorUnidade: 2 });
      expect(calls.find((c) => c.fn === "translate")!.args).toEqual([0, 99]);
    } finally { delete AJUSTE_Y_POR_ANIMACAO["defesa"]; }
  });
});

describe("efeito do escudo", () => {
  it("6 quadros a 10 fps (0,6 s), com a mesma âncora do personagem (o escudo aparece na frente dele)", async () => {
    const s = await novo();
    expect(s.temEscudo).toBe(true);
    expect(s.duracaoEscudoMs).toBe(600);
    for (const [t, n] of [[0, 0], [150, 1], [450, 4], [590, 5]] as const) {
      const { ctx, calls } = fakeCtx();
      expect(s.desenharEscudo(ctx, 68, 100, 1, t, { pixelsPorUnidade: 2 })).toBe(true);
      const a = draws(calls)[0]!.args as number[];
      expect((a[0] as unknown as { nome: string }).nome).toBe("escudo");
      expect(a[1]).toBe(n * 160);
      expect(calls.find((c) => c.fn === "translate")!.args).toEqual([68 + OFFSET_ESCUDO.x / 2, 100 + OFFSET_ESCUDO.y / 2]);
      expect(a.slice(5)).toEqual([-40, -76, 80, 80]); // âncora (80, 152) no ponto: igual ao do herói
    }
    const fim = fakeCtx();
    expect(s.desenharEscudo(fim.ctx, 0, 0, 1, 600)).toBe(false);
    expect(draws(fim.calls)).toHaveLength(0);
  });

  it("sem o efeito_escudo no JSON, não desenha nada (e o sprite v1 continua válido)", async () => {
    const semEscudo = await carregarSprite("/v1/x.json", deps({ json: async () => { const j = realJson(); delete j.efeito_escudo; return j; } }).d);
    expect(semEscudo.temEscudo).toBe(false);
    const { ctx, calls } = fakeCtx();
    expect(semEscudo.desenharEscudo(ctx, 0, 0, 1, 10)).toBe(false);
    expect(draws(calls)).toHaveLength(0);
  });
});

describe("defesa e vitória no combate", () => {
  const escudos = (c: Awaited<ReturnType<typeof combate>>) => (c.renderer as unknown as { escudos: number[] }).escudos;

  it("carta que dá Bloqueio: o herói toca 'defesa' e o escudo abre sobre ele ao mesmo tempo; depois volta a 'parado'", async () => {
    const c = await combate();
    c.mao("defesa", "golpe");
    c.g.dispatch({ type: "playCard", handIndex: 0 });
    c.frames(1);
    expect(c.anim()!.nome).toBe("defesa");
    // O Arcano usa o círculo mágico da biblioteca de efeitos (não o efeito_escudo do JSON do sprite).
    expect(escudos(c)).toHaveLength(0);
    const e = c.bib()!.ativos.find((x) => x.nome === "escudo_arcano")!;
    expect(e).toBeDefined();
    expect(e.duracaoMs).toBe(600); // o tempo da animação de defesa (6 quadros a 10 fps)
    // À frente da mão estendida do herói (68, 100 = pés; mão a 74 px à frente e 66 acima).
    expect(e.x).toBeCloseTo(68 + ESCUDO_ARCANO_PX.x / 2, 5);
    expect(e.y).toBeCloseTo(100 + ESCUDO_ARCANO_PX.y / 2, 5);
    c.calls.length = 0;
    c.frames(5, 16);
    expect(draws(c.calls).some((d) => (d.args[0] as { nome?: string }).nome === "espadachim_escudo_arcano")).toBe(true);
    expect(draws(c.calls).some((d) => (d.args[0] as { nome?: string }).nome === "escudo")).toBe(false);
    c.frames(60, 16);
    expect(c.anim()!.nome).toBe("parado");
    expect(c.efeitos()).not.toContain("escudo_arcano");
  });

  it("sem escudo_arcano na biblioteca (a Bruxa e outros heróis), usa o efeito_escudo do JSON do sprite, ancorado nos pés", async () => {
    const semArcano = async (u: string) => {
      const b = await carregarEfeitos(u, { ...depsFx(), json: async () => { const j = efeitosJson(); delete j.efeitos.escudo_arcano; return j; } });
      return b;
    };
    const c = await combate(undefined, "espadachim", semArcano);
    c.mao("defesa", "golpe");
    c.g.dispatch({ type: "playCard", handIndex: 0 });
    c.frames(1);
    expect(escudos(c)).toHaveLength(1);
    expect(c.efeitos()).not.toContain("escudo_arcano");
    c.calls.length = 0;
    c.frames(5, 16);
    expect(draws(c.calls).some((d) => (d.args[0] as { nome?: string }).nome === "escudo")).toBe(true);
    c.frames(60, 16);
    expect(escudos(c)).toHaveLength(0);
  });

  it("ataque não faz o herói se defender; Bloqueio de um ataque com bloqueio não troca a animação de golpe", async () => {
    const c = await combate();
    c.mao("golpe");
    c.g.dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
    c.frames(2);
    expect(c.anim()!.nome).toBe("atacar");
    expect(escudos(c)).toHaveLength(0);
  });

  it("carta sem Bloqueio e sem ataque não anima o herói", async () => {
    const c = await combate();
    c.mao("provocacao");
    c.g.dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
    c.frames(3);
    expect(c.anim()!.nome).toBe("parado");
    expect(escudos(c)).toHaveLength(0);
  });

  it("vencer o combate: toca 'vitoria' e congela no último quadro (até a tela de recompensa)", async () => {
    const c = await combate();
    c.g.state.enemies.forEach((e) => { e.hp = 1; });
    c.g.view.enemies.forEach((e) => { e.hp = 1; });
    c.mao("golpe");
    c.g.dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
    for (let i = 0; i < 300 && c.anim()!.nome !== "vitoria"; i++) c.frames(1, 16);
    expect(c.anim()!.nome).toBe("vitoria");
    c.frames(120, 16);
    expect([c.anim()!.nome, c.anim()!.quadro]).toEqual(["vitoria", 45]);
    expect(c.g.result).toBe("won");
  });

  it("perder não toca 'vitoria'", async () => {
    const c = await combate();
    c.g.state.player.hp = 1;
    c.g.state.hand = [];
    c.g.dispatch({ type: "endTurn" });
    for (let i = 0; i < 400 && c.g.result === null; i++) c.frames(1, 16);
    c.frames(100, 16);
    expect(c.anim()!.nome).toBe("morrer");
  });

  it("o atalho de depuração dispara as 7 animações (1 a 7)", async () => {
    const c = await combate();
    const ordem = ["parado", "atacar", "dano", "morrer", "defesa", "vitoria", "habilidade"] as const;
    for (const nome of ordem) {
      c.renderer.debugAnimacao(nome);
      expect(c.anim()!.nome).toBe(nome);
    }
    expect(c.efeitos()).toContain("escudo_arcano"); // a defesa do atalho também abre o escudo
    const fonte = readFileSync(new URL("../src/ui/main.ts", import.meta.url), "utf8");
    expect(fonte).toContain('["parado", "atacar", "dano", "morrer", "defesa", "vitoria", "habilidade"]');
    expect(fonte).toContain("/^[1-7]$/");
  });
});

// ---------------------------------------------------------------- Bruxa Astral (folha v4, 54 quadros de 160)

describe("a folha da Bruxa Astral (v4)", () => {
  const PASTA_BRUXA = new URL("../public/assets/sprites/herois/bruxa_astral/", import.meta.url);
  const jsonBruxa = () => JSON.parse(readFileSync(new URL("bruxa_astral_160_v4.json", PASTA_BRUXA), "utf8"));
  const tamanho = (nome: string) => { const b = readFileSync(new URL(nome, PASTA_BRUXA)); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; };
  const FX_BRUXA = SPRITES["bruxa_astral"]!.efeitos!;
  const efeitosBruxa = () => JSON.parse(readFileSync(new URL("efeitos/bruxa_astral_efeitos.json", PASTA_BRUXA), "utf8"));

  it("o catálogo aponta para a v4; as folhas antigas (sem versão, v2 e v3) foram apagadas", () => {
    expect(SPRITES["bruxa_astral"]!.folha).toMatch(/bruxa_astral_160_v4\.json$/);
    for (const f of ["bruxa_astral_160_v4.png", "bruxa_astral_160_v4.json", "bruxa_astral_escudo.png"]) expect(existsSync(new URL(f, PASTA_BRUXA)), f).toBe(true);
    for (const f of ["bruxa_astral_160.png", "bruxa_astral_160.json", "bruxa_astral_160_v2.png", "bruxa_astral_160_v2.json", "bruxa_astral_160_v3.png", "bruxa_astral_160_v3.json"]) expect(existsSync(new URL(f, PASTA_BRUXA)), f).toBe(false);
  });

  it("54 quadros de 160 e as mesmas animações do Arcano; o escudo é o bruxa_astral_escudo.png", () => {
    expect(tamanho("bruxa_astral_160_v4.png")).toEqual({ w: 54 * 160, h: 160 });
    expect(tamanho("bruxa_astral_escudo.png")).toEqual({ w: 6 * 160, h: 160 });
    expect(jsonBruxa()).toEqual({
      frame: { largura: 160, altura: 160 },
      ancora: { x: 80, y: 152 },
      animacoes: {
        parado: { quadros: faixa(0, 11), fps: 8, loop: true },
        atacar: { quadros: faixa(12, 21), fps: 14, loop: false },
        dano: { quadros: faixa(22, 25), fps: 10, loop: false },
        morrer: { quadros: faixa(26, 33), fps: 8, loop: false },
        defesa: { quadros: faixa(34, 39), fps: 10, loop: false },
        vitoria: { quadros: faixa(40, 45), fps: 8, loop: false },
        habilidade: { quadros: faixa(46, 53), fps: 12, loop: false },
      },
      efeito_escudo: { arquivo: "bruxa_astral_escudo.png", quadros: [0, 1, 2, 3, 4, 5], fps: 10, loop: false },
    });
  });

  it("os quadros-chave (efeito, impacto, golpe da habilidade) caem nos quadros 14, 16 e 50", async () => {
    const s = await carregarSprite("/b/x.json", deps({ json: async () => jsonBruxa(), imagem: async () => ({ width: 54 * 160, height: 160 } as unknown as Fonte) }).d);
    expect([s.quadroDe("atacar", QUADRO_EFEITO), s.quadroDe("atacar", QUADRO_IMPACTO)]).toEqual([14, 16]);
    expect(s.quadroDe("habilidade", 4)).toBe(50);
  });

  /** Combate da Bruxa com a folha e os efeitos dela (a biblioteca da Bruxa não tem o corte arcano, o impacto nem o redemoinho). */
  async function combateBruxa() {
    const imagemFx = async (url: string) => ({ width: 8 * 192, height: 192, nome: url.split("/").pop()!.replace(".png", "") } as unknown as Fonte);
    return combate(
      (u) => carregarSprite(u, deps({ json: async () => jsonBruxa(), imagem: async (url) => (url.includes("escudo") ? escudoImg() : ({ width: 54 * 160, height: 160, nome: "folha" } as unknown as Fonte)) }).d),
      "bruxa_astral",
      (u) => carregarEfeitos(u, { json: async () => efeitosBruxa(), imagem: imagemFx }),
    );
  }

  it("no combate: o efeito próprio da habilidade sai no auge do gesto (quadro 50), não no primeiro quadro", async () => {
    expect(FX_BRUXA).toMatch(/bruxa_astral_efeitos\.json$/);
    const c = await combateBruxa();
    c.mao("singularidade", "veu-estelar");
    c.g.dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
    c.frames(1);
    expect(c.anim()!.nome).toBe("habilidade");
    expect(c.anim()!.quadro).toBeLessThan(50);
    expect(c.efeitos()).toEqual([]); // ainda no começo do gesto
    for (let i = 0; i < 60 && !c.efeitos().includes("singularidade"); i++) c.frames(1);
    expect(c.efeitos()).toContain("singularidade");
    expect(c.anim()!.quadro).toBeGreaterThanOrEqual(50);
  });

  it("no combate: o ataque da Bruxa solta o projétil estelar no quadro 14 do atacar", async () => {
    const c = await combateBruxa();
    c.mao("projetil-estelar", "veu-estelar");
    c.g.dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
    c.frames(1);
    expect(c.anim()!.nome).toBe("atacar");
    expect(c.efeitos()).toEqual([]);
    for (let i = 0; i < 60 && !c.efeitos().includes("projetil_estelar"); i++) c.frames(1);
    expect(c.efeitos()).toContain("projetil_estelar");
    expect(c.anim()!.quadro).toBeGreaterThanOrEqual(14);
    expect(c.anim()!.quadro).toBeLessThan(16);
  });
  it("o JSON dos efeitos da Bruxa tem os 6 efeitos de 192x192 (a constelação agora com 8 quadros) e as folhas existem", () => {
    expect(efeitosBruxa()).toEqual({
      frame: { largura: 192, altura: 192 },
      efeitos: {
        projetil_estelar: { arquivo: "bruxa_astral_projetil_estelar.png", quadros: faixa(0, 5), fps: 14, loop: false },
        cometa: { arquivo: "bruxa_astral_cometa.png", quadros: faixa(0, 7), fps: 14, loop: false },
        singularidade: { arquivo: "bruxa_astral_singularidade.png", quadros: faixa(0, 7), fps: 10, loop: true },
        constelacao: { arquivo: "bruxa_astral_constelacao.png", quadros: faixa(0, 7), fps: 10, loop: false },
        colapso_astral: { arquivo: "bruxa_astral_colapso_astral.png", quadros: faixa(0, 7), fps: 12, loop: false },
        cristal_astral: { arquivo: "bruxa_astral_cristal_astral.png", quadros: faixa(0, 7), fps: 12, loop: false },
      },
    });
    const largura = { projetil_estelar: 6, cometa: 8, singularidade: 8, constelacao: 8, colapso_astral: 8, cristal_astral: 8 };
    for (const [nome, n] of Object.entries(largura)) expect(tamanho(`efeitos/bruxa_astral_${nome}.png`), nome).toEqual({ w: n * 192, h: 192 });
  });

  it("toda carta da Bruxa com `efeito` aponta para um efeito que existe no JSON dela", () => {
    const fx = Object.keys(efeitosBruxa().efeitos);
    const cartas = Object.values(C.cards).filter((c) => c.character === "bruxa_astral" && c.efeito !== undefined);
    expect(cartas.length).toBeGreaterThan(0);
    for (const c of cartas) expect(fx, `${c.id}: ${c.efeito}`).toContain(c.efeito);
  });

  it("defesa: o cristal astral (da biblioteca da Bruxa) aparece à frente da mão pelo tempo da defesa, e não o efeito_escudo dos pés", async () => {
    const c = await combateBruxa();
    c.mao("veu-estelar", "projetil-estelar");
    c.g.dispatch({ type: "playCard", handIndex: 0 });
    c.frames(1);
    expect(c.anim()!.nome).toBe("defesa");
    const escudos = (c.renderer as unknown as { escudos: number[] }).escudos;
    expect(escudos).toHaveLength(0);
    const e = c.bib()!.ativos.find((x) => x.nome === "cristal_astral")!;
    expect(e).toBeDefined();
    expect(e.duracaoMs).toBe(600); // o tempo da animação de defesa (6 quadros a 10 fps)
    expect(e.x).toBeCloseTo(68 + ESCUDO_PX_POR_EFEITO["cristal_astral"]!.x / 2, 5);
    expect(e.y).toBeCloseTo(100 + ESCUDO_PX_POR_EFEITO["cristal_astral"]!.y / 2, 5);
    expect(e.x).toBeGreaterThan(68 + ESCUDO_PX_POR_EFEITO["escudo_arcano"]!.x / 2 - 10); // à frente, como o escudo do Arcano
    c.calls.length = 0;
    c.frames(5, 16);
    expect(draws(c.calls).some((d) => (d.args[0] as { nome?: string }).nome === "bruxa_astral_cristal_astral")).toBe(true);
    expect(draws(c.calls).some((d) => (d.args[0] as { nome?: string }).nome === "escudo")).toBe(false);
    c.frames(60, 16);
    expect(c.efeitos()).not.toContain("cristal_astral");
  });

  it("herói sem escudo próprio na biblioteca (efeitos da Bruxa sem o cristal) usa o efeito_escudo do sprite", async () => {
    const semCristal = () => { const j = efeitosBruxa(); delete j.efeitos.cristal_astral; return j; };
    const c = await combate(
      (u) => carregarSprite(u, deps({ json: async () => jsonBruxa(), imagem: async (url) => (url.includes("escudo") ? escudoImg() : ({ width: 54 * 160, height: 160, nome: "folha" } as unknown as Fonte)) }).d),
      "bruxa_astral",
      (u) => carregarEfeitos(u, { json: async () => semCristal(), imagem: async (url) => ({ width: 8 * 192, height: 192, nome: url.split("/").pop()!.replace(".png", "") } as unknown as Fonte) }),
    );
    c.mao("veu-estelar", "projetil-estelar");
    c.g.dispatch({ type: "playCard", handIndex: 0 });
    c.frames(1);
    expect((c.renderer as unknown as { escudos: number[] }).escudos).toHaveLength(1);
    expect(c.efeitos()).not.toContain("cristal_astral");
  });
});
