// Sprite animado (Espadachim Arcano): carregamento com cache, animações, âncora, efeito do golpe e a integração no combate.
import type { RunasDaLamina } from "../src/render/runas-lamina";
import type { LuaDaMao } from "../src/render/lua-mao";
import type { SombraDaCapa } from "../src/render/sombra-capa";
import { duracaoTotal } from "../src/render/projeteis";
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
import { CHAO_Y, HERO_CX } from "../src/ui/layout";
import { Renderer, ORIGEM_DO_EFEITO_PX, ESCALA_SPRITE, ESCUDO_ARCANO_PX, ESCUDO_PX_POR_EFEITO, MAO_DO_ARREMESSO_PX, DURACAO_BUFF_MS } from "../src/ui/render";
const DANO_ESPADA = (C.cards["golpe-de-espada"]!.effects[0] as { amount: number }).amount;

const DIR = new URL("../public/assets/sprites/herois/espadachim_arcano/", import.meta.url);
// Fixture das contas de geometria (160x160, âncora 80,152): a v10 continua no disco; o jogo hoje usa a de 288 (veja catalogo.test).
const URL_JSON = "/assets/sprites/herois/espadachim_arcano/espadachim_arcano_160_v10.json";
/** Os quadros de `de` a `ate`, inclusive. */
const faixa = (de: number, ate: number): number[] => Array.from({ length: ate - de + 1 }, (_, i) => de + i);
const jsonDaFolha = () => JSON.parse(readFileSync(new URL("espadachim_arcano_160_v10.json", DIR), "utf8"));
// A v9 traz só frame/âncora/animações (formato do Guerreiro e da Maga); os testes do carregador ainda
// exercitam os campos opcionais de efeito, então juntamos os antigos aqui.
const realJson = () => ({
  ...jsonDaFolha(),
  efeito: { arquivo: "espadachim_arcano_efeito.png", quadros: [0, 1, 2, 3, 4, 5], fps: 12, loop: false },
  efeito_escudo: { arquivo: "espadachim_arcano_escudo_v6.png", quadros: [0, 1, 2, 3, 4, 5], fps: 10, loop: false },
  efeito_corte_dimensional: { arquivo: "espadachim_arcano_corte_dimensional.png", quadros: [0, 1, 2, 3, 4, 5, 6, 7], fps: 12, loop: false },
});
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
      "espadachim_arcano_160_v10.png", "espadachim_arcano_160_v10.json", "espadachim_arcano_escudo_v6.png", "espadachim_arcano_efeito.png",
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
    expect(jsonDaFolha()).toEqual({
      frame: { largura: 160, altura: 160 },
      ancora: { x: 80, y: 152 },
      animacoes: {
        parado: { quadros: faixa(0, 11), fps: 8, loop: true },
        atacar: { quadros: faixa(12, 21), fps: 14, loop: false },
        dano: { quadros: faixa(22, 25), fps: 10, loop: false },
        morrer: { quadros: faixa(26, 33), fps: 8, loop: false },
        defesa: { quadros: faixa(34, 39), fps: 10, loop: false },
        vitoria: { quadros: [41, 42, 43, 44, 45, 44, 43, 42], fps: 8, loop: true },
        habilidade: { quadros: faixa(46, 53), fps: 12, loop: false },
      },
    });
  });

  it("a folha é horizontal, com os 54 quadros de 160x160; o escudo tem 6", () => {
    expect(pngSize("espadachim_arcano_160_v10.png")).toEqual({ w: 54 * 160, h: 160 });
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
      "/assets/sprites/herois/espadachim_arcano/espadachim_arcano_160_v10.png",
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

  it("no jogo (1 unidade = 2 pixels internos) o sprite do herói (2x) mede 160x160 unidades e a âncora cai no ponto", async () => {
    const s = await novo();
    const { ctx, calls } = fakeCtx();
    s.desenhar(ctx, 68, 100, ESCALA_SPRITE, { pixelsPorUnidade: 2 });
    const [, , , , , dx, dy, dw, dh] = draws(calls)[0]!.args as number[];
    expect([dx, dy, dw, dh]).toEqual([-80, -152, 160, 160]);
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

async function combate(carregar?: (u: string) => Promise<SpriteAnimado>, character = "espadachim", carregarFx?: (u: string) => Promise<BibliotecaDeEfeitos>, carregarLua?: (json: string, pasta: string) => Promise<LuaDaMao | null>, carregarSombra?: (json: string, pasta: string) => Promise<SombraDaCapa | null>, carregarRunas?: (json: string, pasta: string) => Promise<RunasDaLamina | null>) {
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
  const renderer = new Renderer(ctx, app, 1, carregar ?? ((u) => (u.includes("/inimigos/") ? Promise.reject(new Error("os sprites de inimigos têm testes próprios")) : carregarSprite(u, deps().d))), carregarFx ?? ((u) => carregarEfeitos(u, depsFx())), undefined, carregarLua ?? (async () => null), carregarSombra ?? (async () => null), carregarRunas ?? (async () => null));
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
  it("cada personagem com sprite animado usa o sprite dele", async () => {
    // Os dados citam o nome no catálogo; o catálogo aponta para a v8.
    expect(C.characters["espadachim"]!.spriteAnimado).toBe("espadachim_arcano");
    expect(caminhosDoSprite("espadachim_arcano")).toMatchObject({ folha: expect.stringMatching(/espadachim_arcano_288_v12\.json$/), efeitos: URL_FX, retratos: expect.stringMatching(/retratos\/espadachim_arcano_retratos\.json$/), rostoCombate: expect.stringMatching(/retratos\/espadachim_arcano_rosto_expressoes_pixel_48\.png$/) });
    expect(C.characters["mago"]!.spriteAnimado).toBe("maga");
    expect(C.characters["guerreiro"]!.spriteAnimado).toBe("guerreiro");
    expect(C.characters["elfa"]!.spriteAnimado).toBe("elfa");
    const guerreiro = await combate();
    expect(guerreiro.anim()).not.toBeNull();
    expect(draws(guerreiro.calls).some((c) => (c.args[0] as { nome?: string }).nome === "folha")).toBe(true);
    const elfa = await combate(undefined, "elfa");
    expect(elfa.anim()).not.toBeNull();
    expect(draws(elfa.calls).some((c) => (c.args[0] as { nome?: string }).nome === "folha")).toBe(true);
  });

  it("enquanto o sprite não chega (ou se falhar), o herói aparece como antes e o jogo segue", async () => {
    const falha = await combate(() => Promise.reject(new Error("sem rede")));
    expect(falha.anim()).toBeNull();
    falha.mao("golpe-de-espada");
    falha.g.dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
    falha.frames(40);
    expect(falha.g.view.enemies[0]!.hp).toBe(999 - DANO_ESPADA); // dano sem esperar a estocada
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
    c.mao("golpe-de-espada", "defesa");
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
    expect(c.g.view.enemies[0]!.hp).toBe(999 - DANO_ESPADA);
    expect(c.anim()!.quadro).toBeGreaterThanOrEqual(16);
    expect(c.efeitos()).toContain("impacto");
  });

  it("o corte arcano é desenhado sobre o inimigo (somando luz) e some sozinho", async () => {
    const c = await combate();
    c.mao("golpe-de-espada");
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
    c.mao("golpe-de-espada");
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

  it("'vitoria' (v9) vai de 41 a 45 e volta a 42 a 8 fps, em loop, sem voltar a 'parado'", async () => {
    const s = await novo();
    s.tocar("vitoria");
    s.atualizar(1000 / 8 * 4.5);
    expect([s.nome, s.quadro]).toEqual(["vitoria", 45]);
    s.atualizar(60_000);
    expect(s.nome).toBe("vitoria");
    expect([41, 42, 43, 44, 45]).toContain(s.quadro);
    expect(s.terminou).toBe(false);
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
    expect(e.x).toBeCloseTo(HERO_CX + Math.round(ESCUDO_ARCANO_PX.x * SPRITES["espadachim_arcano"]!.pontosPorPixel!) / 2, 5);
    expect(e.y).toBeCloseTo(CHAO_Y + Math.round(ESCUDO_ARCANO_PX.y * SPRITES["espadachim_arcano"]!.pontosPorPixel!) / 2, 5);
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
    c.mao("golpe-de-espada");
    c.g.dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
    c.frames(2);
    expect(c.anim()!.nome).toBe("atacar");
    expect(escudos(c)).toHaveLength(0);
  });

  it("carta sem Bloqueio e sem ataque não anima o herói", async () => {
    const c = await combate();
    c.mao("marcar-alvo");
    c.g.dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
    c.frames(3);
    expect(c.anim()!.nome).toBe("parado");
    expect(escudos(c)).toHaveLength(0);
  });

  it("vencer o combate: toca 'vitoria' em loop (até a tela de recompensa)", async () => {
    const c = await combate();
    c.g.state.enemies.forEach((e) => { e.hp = 1; });
    c.g.view.enemies.forEach((e) => { e.hp = 1; });
    c.mao("golpe-de-espada");
    c.g.dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
    for (let i = 0; i < 300 && c.anim()!.nome !== "vitoria"; i++) c.frames(1, 16);
    expect(c.anim()!.nome).toBe("vitoria");
    c.frames(120, 16);
    expect(c.anim()!.nome).toBe("vitoria");
    expect([41, 42, 43, 44, 45]).toContain(c.anim()!.quadro);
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

  it("Segunda Chance: o herói salvo no último instante não cai (o sprite não toca 'morrer') e a morte só vem na derrota definitiva", async () => {
    const c = await combate();
    const estado = c.g.state as unknown as { revive: number | null; turn: number };
    c.g.state.player.hp = 1;
    estado.revive = 0.5;
    c.g.state.hand = [];
    const nomes = new Set<string>();
    c.g.dispatch({ type: "endTurn" });
    for (let i = 0; i < 400 && estado.turn < 2; i++) { c.frames(1, 16); nomes.add(c.anim()!.nome); }
    c.frames(100, 16);
    expect(c.g.state.player.hp).toBeGreaterThan(1);
    expect(nomes.has("morrer")).toBe(false);
    expect(c.anim()!.nome).not.toBe("morrer");
    expect(c.g.result).toBeNull();
  });

  it("se o sprite já estava deitado no 'morrer' e a vida volta, ele levanta (dano e depois parado)", async () => {
    const c = await combate();
    c.g.view.player.hp = 0;
    c.renderer.debugAnimacao("morrer");
    c.frames(2, 16);
    expect(c.anim()!.nome).toBe("morrer");
    c.g.view.player.hp = 12; // a vida voltou (cura no mesmo instante)
    c.frames(3, 16);
    expect(c.anim()!.nome).toBe("dano");
    c.frames(60, 16);
    expect(c.anim()!.nome).toBe("parado");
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

// ---------------------------------------------------------------- Bruxa Astral (folha v5, 54 quadros de 160)

describe("a folha da Bruxa Astral (v5)", () => {
  const PASTA_BRUXA = new URL("../public/assets/sprites/herois/bruxa_astral/", import.meta.url);
  const jsonDaFolhaBruxa = () => JSON.parse(readFileSync(new URL("bruxa_astral_160_v5.json", PASTA_BRUXA), "utf8"));
  // A v5 só tem frame/âncora/animações; o escudo do sprite continua como campo opcional do carregador.
  // O jogo usa a folha de 288 (o catálogo): os testes de combate carregam o JSON dela.
  const jsonBruxa288 = () => ({ ...JSON.parse(readFileSync(new URL("bruxa_astral_288_v3.json", PASTA_BRUXA), "utf8")), efeito_escudo: { arquivo: "bruxa_astral_escudo.png", quadros: [0, 1, 2, 3, 4, 5], fps: 10, loop: false } });
  const jsonBruxa = () => ({ ...jsonDaFolhaBruxa(), efeito_escudo: { arquivo: "bruxa_astral_escudo.png", quadros: [0, 1, 2, 3, 4, 5], fps: 10, loop: false } });
  const tamanho = (nome: string) => { const b = readFileSync(new URL(nome, PASTA_BRUXA)); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; };
  const FX_BRUXA = SPRITES["bruxa_astral"]!.efeitos!;
  const efeitosBruxa = () => JSON.parse(readFileSync(new URL("efeitos/288/bruxa_astral_efeitos_288.json", PASTA_BRUXA), "utf8"));

  it("o catálogo aponta para a v5; as folhas antigas (sem versão, v2 e v3) foram apagadas", () => {
    expect(SPRITES["bruxa_astral"]!.folha).toMatch(/bruxa_astral_288_v3\.json$/); // a v5 (160) continua no disco
    expect(SPRITES["bruxa_astral"]!.anterior!.folha).toMatch(/bruxa_astral_288_v2\.json$/); // o fallback
    for (const f of ["bruxa_astral_160_v5.png", "bruxa_astral_160_v5.json", "bruxa_astral_escudo.png"]) expect(existsSync(new URL(f, PASTA_BRUXA)), f).toBe(true);
    for (const f of ["bruxa_astral_160.png", "bruxa_astral_160.json", "bruxa_astral_160_v2.png", "bruxa_astral_160_v2.json", "bruxa_astral_160_v3.png", "bruxa_astral_160_v3.json"]) expect(existsSync(new URL(f, PASTA_BRUXA)), f).toBe(false);
  });

  it("54 quadros de 160 e as mesmas animações do Arcano; o escudo é o bruxa_astral_escudo.png", () => {
    expect(tamanho("bruxa_astral_160_v5.png")).toEqual({ w: 54 * 160, h: 160 });
    expect(tamanho("bruxa_astral_escudo.png")).toEqual({ w: 6 * 160, h: 160 });
    expect(jsonDaFolhaBruxa()).toEqual({
      frame: { largura: 160, altura: 160 },
      ancora: { x: 80, y: 152 },
      animacoes: {
        parado: { quadros: faixa(0, 11), fps: 8, loop: true },
        atacar: { quadros: faixa(12, 21), fps: 14, loop: false },
        dano: { quadros: faixa(22, 25), fps: 10, loop: false },
        morrer: { quadros: faixa(26, 33), fps: 8, loop: false },
        defesa: { quadros: faixa(34, 39), fps: 10, loop: false },
        vitoria: { quadros: [41, 42, 43, 44, 45, 44, 43, 42], fps: 8, loop: true },
        habilidade: { quadros: faixa(46, 53), fps: 12, loop: false },
      },
    });
  });

  it("os quadros-chave (efeito, impacto, golpe da habilidade) caem nos quadros 14, 16 e 50", async () => {
    const s = await carregarSprite("/b/x.json", deps({ json: async () => jsonBruxa(), imagem: async () => ({ width: 54 * 160, height: 160 } as unknown as Fonte) }).d);
    expect([s.quadroDe("atacar", QUADRO_EFEITO), s.quadroDe("atacar", QUADRO_IMPACTO)]).toEqual([14, 16]);
    expect(s.quadroDe("habilidade", 4)).toBe(50);
  });

  /** Combate da Bruxa com a folha e os efeitos dela (a biblioteca da Bruxa não tem o corte arcano, o impacto nem o redemoinho). */
  async function combateBruxa() {
    const imagemFx = async (url: string) => ({ width: 8 * 288, height: 288, nome: url.split("/").pop()!.replace(".png", "") } as unknown as Fonte);
    return combate(
      (u) => carregarSprite(u, deps({ json: async () => jsonBruxa288(), imagem: async (url) => (url.includes("escudo") ? escudoImg() : ({ width: 54 * 288, height: 288, nome: "folha" } as unknown as Fonte)) }).d),
      "bruxa_astral",
      (u) => carregarEfeitos(u, { json: async () => efeitosBruxa(), imagem: imagemFx }),
    );
  }

  it("no combate: o efeito próprio da habilidade sai no auge do gesto (quadro 50), não no primeiro quadro", async () => {
    expect(FX_BRUXA).toMatch(/efeitos\/288\/bruxa_astral_efeitos_288\.json$/);
    expect(SPRITES["bruxa_astral"]!.escalaEfeitos).toBeUndefined(); // sem o 0,9: 1 px do efeito = 1 px da folha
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

  it("no combate: o ataque da Bruxa solta o projétil estelar no quadro 4 do atacar (16 da folha de 288, com o orbe estendido)", async () => {
    const c = await combateBruxa();
    c.mao("projetil-estelar", "veu-estelar");
    c.g.dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
    c.frames(1);
    expect(c.anim()!.nome).toBe("atacar");
    expect(c.efeitos()).toEqual([]);
    for (let i = 0; i < 60 && !c.efeitos().includes("projetil_estelar"); i++) c.frames(1);
    expect(c.efeitos()).toContain("projetil_estelar");
    expect(c.anim()!.quadro).toBeGreaterThanOrEqual(16);
    expect(c.anim()!.quadro).toBeLessThan(18);
  });
  it("o JSON dos efeitos da Bruxa (288) tem os 12 efeitos, cada um com o seu quadro e o apoio certo, e as folhas existem", () => {
    const fx = efeitosBruxa();
    expect(fx.frame).toBeUndefined();
    const esperado: Record<string, { n: number; q: number; apoio: string }> = {
      projetil_estelar: { n: 6, q: 144, apoio: "centro" }, cometa: { n: 8, q: 144, apoio: "centro" }, impacto_estelar: { n: 6, q: 288, apoio: "centro" },
      constelacao: { n: 8, q: 288, apoio: "centro" }, singularidade: { n: 8, q: 288, apoio: "centro" },
      raio_lunar: { n: 8, q: 288, apoio: "pes" }, colapso_astral: { n: 8, q: 288, apoio: "pes" }, cristal_astral: { n: 8, q: 288, apoio: "pes" },
      escudo_luar: { n: 6, q: 288, apoio: "pes" }, troca_fase: { n: 8, q: 288, apoio: "pes" }, aura_atras: { n: 8, q: 288, apoio: "pes" }, aura_frente: { n: 8, q: 288, apoio: "pes" },
    };
    expect(Object.keys(fx.efeitos).sort()).toEqual(Object.keys(esperado).sort());
    for (const [nome, e] of Object.entries(esperado)) {
      const d = fx.efeitos[nome];
      expect(d.frame, nome).toEqual({ largura: e.q, altura: e.q });
      expect(d.apoio, nome).toBe(e.apoio);
      expect(d.quadros, nome).toHaveLength(e.n);
      expect(tamanho(`efeitos/288/${d.arquivo}`), nome).toEqual({ w: e.n * e.q, h: e.q });
    }
  });

  it("toda carta da Bruxa com `efeito` aponta para um efeito que existe no JSON dela", () => {
    const fx = Object.keys(efeitosBruxa().efeitos);
    const cartas = Object.values(C.cards).filter((c) => c.character === "bruxa_astral" && c.efeito !== undefined);
    expect(cartas.length).toBeGreaterThan(0);
    for (const c of cartas) expect(fx, `${c.id}: ${c.efeito}`).toContain(c.efeito);
  });

  const luaFalsa = async (): Promise<LuaDaMao> => ({
    pontos: Array.from({ length: 54 }, () => ({ x: 200, y: 80, visivel: true })),
    tiras: [{ width: 384, height: 64, nome: "lua_crescente" }, { width: 384, height: 64, nome: "lua_cheia" }, { width: 384, height: 64, nome: "lua_minguante" }] as never,
  });
  async function combateComLua(sprite: () => unknown = jsonBruxa288) {
    const imagemFx = async (url: string) => ({ width: 8 * 288, height: 288, nome: url.split("/").pop()!.replace(".png", "") } as unknown as Fonte);
    return combate(
      (u) => carregarSprite(u, deps({ json: async () => sprite() as never, imagem: async (url) => (url.includes("escudo") ? escudoImg() : ({ width: 54 * 288, height: 288, nome: "folha" } as unknown as Fonte)) }).d),
      "bruxa_astral", (u) => carregarEfeitos(u, { json: async () => efeitosBruxa(), imagem: imagemFx }), luaFalsa,
    );
  }
  const luasDesenhadas = (c: Awaited<ReturnType<typeof combateComLua>>) => draws(c.calls).map((d) => (d.args[0] as { nome?: string }).nome).filter((n) => n?.startsWith("lua_"));

  it("a lua da fase atual é desenhada na mão por cima da folha; trocar de fase troca a lua", async () => {
    const c = await combateComLua();
    c.frames(1); await new Promise((r) => setTimeout(r, 20)); // o pedido da lua sai no primeiro desenho
    c.calls.length = 0; c.frames(3, 16);
    expect(new Set(luasDesenhadas(c))).toEqual(new Set(["lua_crescente"])); // o combate começa na Crescente
    c.mao("girar-astros", "projetil-estelar");
    c.g.dispatch({ type: "playCard", handIndex: 0 });
    c.frames(60, 16);
    c.calls.length = 0; c.frames(3, 16);
    expect(new Set(luasDesenhadas(c))).toEqual(new Set(["lua_cheia"])); // a fase seguinte do ciclo
  });

  it("com a folha de antes (a v3 falhou), a lua já vem desenhada nela e não é desenhada de novo", async () => {
    const c = await combate(
      (u) => (u.includes("_v3") ? Promise.reject(new Error("falta")) : carregarSprite(u, deps({ json: async () => jsonBruxa288(), imagem: async (url) => (url.includes("escudo") ? escudoImg() : ({ width: 54 * 288, height: 288, nome: "folha" } as unknown as Fonte)) }).d)),
      "bruxa_astral", (u) => carregarEfeitos(u, { json: async () => efeitosBruxa(), imagem: async (url) => ({ width: 8 * 288, height: 288, nome: url.split("/").pop()!.replace(".png", "") } as unknown as Fonte) }), luaFalsa,
    );
    expect(c.anim()).not.toBeNull();
    c.calls.length = 0; c.frames(3, 16);
    expect(draws(c.calls).some((d) => (d.args[0] as { nome?: string }).nome === "folha")).toBe(true);
    expect(draws(c.calls).some((d) => (d.args[0] as { nome?: string }).nome?.startsWith("lua_"))).toBe(false);
  });

  it("sem os arquivos da lua o combate segue normal (sem lua, sem erro)", async () => {
    const c = await combateBruxa();
    c.calls.length = 0; c.frames(3, 16);
    expect(draws(c.calls).some((d) => (d.args[0] as { nome?: string }).nome === "folha")).toBe(true);
  });

  it("Raio Lunar toca raio_lunar nos pés do alvo; Projétil Estelar e Cometa soltam o impacto_estelar ao chegar", async () => {
    const a = await combateBruxa();
    a.mao("raio-lunar", "veu-estelar");
    a.g.dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
    for (let i = 0; i < 90 && !a.efeitos().includes("raio_lunar"); i++) a.frames(1);
    expect(a.efeitos()).toContain("raio_lunar");
    expect(a.efeitos()).not.toContain("projetil_estelar");
    for (const id of ["projetil-estelar", "cometa"]) {
      const c = await combateBruxa();
      c.mao(id, "veu-estelar");
      c.g.dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
      let visto = false;
      for (let i = 0; i < 300 && !visto; i++) { c.frames(1); visto = c.efeitos().includes("impacto_estelar"); }
      expect(visto, id).toBe(true);
    }
  });

  it("defesa: a lua crescente (escudo_luar, da biblioteca da Bruxa) aparece à frente da mão pelo tempo da defesa, e não o efeito_escudo dos pés", async () => {
    const c = await combateBruxa();
    c.mao("veu-estelar", "projetil-estelar");
    c.g.dispatch({ type: "playCard", handIndex: 0 });
    c.frames(1);
    expect(c.anim()!.nome).toBe("defesa");
    const escudos = (c.renderer as unknown as { escudos: number[] }).escudos;
    expect(escudos).toHaveLength(0);
    const e = c.bib()!.ativos.find((x) => x.nome === "escudo_luar")!;
    expect(e).toBeDefined();
    expect(e.duracaoMs).toBe(600); // o tempo da animação de defesa (6 quadros a 10 fps)
    // Efeito 288 novo: o arco já vem posicionado em volta do corpo no quadro (âncora 144,273 nos pés), sem os ajustes do quadro antigo.
    expect(e.x).toBeCloseTo(HERO_CX, 5);
    expect(e.y).toBeCloseTo(CHAO_Y, 5);
    c.calls.length = 0;
    c.frames(5, 16);
    expect(draws(c.calls).some((d) => (d.args[0] as { nome?: string }).nome === "bruxa_astral_escudo_luar")).toBe(true);
    expect(draws(c.calls).some((d) => (d.args[0] as { nome?: string }).nome === "escudo")).toBe(false);
    c.frames(60, 16);
    expect(c.efeitos()).not.toContain("escudo_luar");
  });

  it("Aurora (ataque com bloqueio) levanta a lua na Bruxa, e a troca de fase toca troca_fase nela", async () => {
    const c = await combateBruxa();
    c.mao("aurora", "projetil-estelar");
    c.g.dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
    c.frames(30, 16);
    expect(c.bib()!.ativos.some((x) => x.nome === "escudo_luar") || c.efeitos().includes("escudo_luar")).toBe(true);
    const d = await combateBruxa();
    d.mao("girar-astros", "projetil-estelar");
    d.g.dispatch({ type: "playCard", handIndex: 0 });
    d.frames(30, 16);
    expect(d.efeitos()).toContain("troca_fase");
  });

  it("herói sem escudo próprio na biblioteca (efeitos da Bruxa sem o cristal) usa o efeito_escudo do sprite", async () => {
    const semCristal = () => { const j = efeitosBruxa(); delete j.efeitos.cristal_astral; delete j.efeitos.escudo_luar; return j; };
    const c = await combate(
      (u) => carregarSprite(u, deps({ json: async () => jsonBruxa288(), imagem: async (url) => (url.includes("escudo") ? escudoImg() : ({ width: 54 * 288, height: 288, nome: "folha" } as unknown as Fonte)) }).d),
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

// ---------------------------------------------------------------- Assassino: fumaça da capa

describe("a fumaça da capa do Assassino no combate", () => {
  const PASTA = new URL("../public/assets/sprites/herois/assassino/", import.meta.url);
  const folhaJson = () => JSON.parse(readFileSync(new URL("assassino_288_v4.json", PASTA), "utf8"));
  const fxJson = () => JSON.parse(readFileSync(new URL("efeitos/288/assassino_efeitos_288.json", PASTA), "utf8"));
  const sombraFalsa = async (): Promise<SombraDaCapa> => ({
    pontos: Array.from({ length: 54 }, () => ({ x: 120, y: 160, visivel: true })),
    tiras: [{ width: 1024, height: 128, nome: "sombra_p" }, { width: 1024, height: 128, nome: "sombra_m" }, { width: 1024, height: 128, nome: "sombra_g" }] as never,
  });
  const novaFolha = (u: string) => carregarSprite(u, deps({ json: async () => folhaJson(), imagem: async () => ({ width: 54 * 288, height: 288, nome: "folha" } as unknown as Fonte) }).d);
  const fx = (u: string) => carregarEfeitos(u, { json: async () => fxJson(), imagem: async (url) => ({ width: 8 * 288, height: 288, nome: url.split("/").pop()!.replace(".png", "") } as unknown as Fonte) });
  const nomes = (c: { calls: Parameters<typeof draws>[0] }) => draws(c.calls).map((d) => (d.args[0] as { nome?: string }).nome);
  const esperar = () => new Promise((r) => setTimeout(r, 20));

  it("o nível da fumaça segue a Sombra (0 p, 1-2 m, 3+ g) e vai ANTES do corpo (atrás dele)", async () => {
    const c = await combate(novaFolha, "assassino", fx, undefined, sombraFalsa);
    c.frames(1); await esperar();
    const view = (c.g as unknown as { view: { player: { statuses: Record<string, number> } } }).view;
    for (const [sombra, nome] of [[0, "sombra_p"], [1, "sombra_m"], [2, "sombra_m"], [3, "sombra_g"], [5, "sombra_g"]] as const) {
      view.player.statuses["umbra"] = sombra;
      c.frames(25, 16); // passa o fade e o estouro
      c.calls.length = 0; c.frames(2, 16);
      const n = nomes(c);
      expect(new Set(n.filter((x) => x?.startsWith("sombra_"))), `Sombra ${sombra}`).toEqual(new Set([nome]));
      expect(n.indexOf(nome), `Sombra ${sombra}: atrás do corpo`).toBeLessThan(n.indexOf("folha"));
    }
  });

  it("com a folha de antes (a v5 falhou) a fumaça não é desenhada de novo; sem os arquivos o combate segue normal", async () => {
    const a = await combate((u) => (u.includes("_v5") ? Promise.reject(new Error("falta")) : novaFolha(u)), "assassino", fx, undefined, sombraFalsa);
    a.frames(1); await esperar(); a.calls.length = 0; a.frames(3, 16);
    expect(nomes(a).includes("folha")).toBe(true);
    expect(nomes(a).some((n) => n?.startsWith("sombra_"))).toBe(false);
    const b = await combate(novaFolha, "assassino", fx);
    b.frames(1); await esperar(); b.calls.length = 0; b.frames(3, 16);
    expect(nomes(b).includes("folha")).toBe(true);
  });
});

// ---------------------------------------------------------------- Espadachim Arcano: runas da Carga

describe("as runas da Carga Arcana no combate", () => {
  const runasFalsas = async (): Promise<RunasDaLamina> => ({
    pontos: Array.from({ length: 54 }, () => ({ base_x: 150, base_y: 150, ponta_x: 250, ponta_y: 100, visivel: true })),
    tiras: Array.from({ length: 6 }, (_, i) => ({ width: 96, height: 24, nome: `runa_${i + 1}` })) as never,
  });
  const nomes = (c: { calls: Parameters<typeof draws>[0] }) => draws(c.calls).map((d) => (d.args[0] as { nome?: string }).nome);
  const esperar = () => new Promise((r) => setTimeout(r, 20));
  const runas = (n: (string | undefined)[]) => n.filter((x) => x?.startsWith("runa_")).length;

  it("uma runa por ponto de Carga (até 6; 9 ainda são 6), meia volta atrás do corpo e meia na frente", async () => {
    const c = await combate(undefined, "espadachim", undefined, undefined, undefined, runasFalsas);
    c.frames(1); await esperar();
    const view = (c.g as unknown as { view: { player: { statuses: Record<string, number> } } }).view;
    for (const [carga, esperado] of [[0, 0], [1, 1], [3, 3], [6, 6], [9, 12]] as const) { // com 9 de Carga são 6 runas, cada uma com o brilho extra por cima (dois desenhos)
      view.player.statuses["arcaneCharge"] = carga;
      c.frames(30, 16); // passa a entrada da runa nova
      c.calls.length = 0; c.frames(1, 16);
      const n = nomes(c);
      expect(runas(n), `Carga ${carga}`).toBe(esperado);
      if (carga === 6) {
        const corpo = n.indexOf("folha");
        const antes = runas(n.slice(0, corpo)), depois = runas(n.slice(corpo));
        expect(antes).toBeGreaterThan(0); expect(depois).toBeGreaterThan(0); // as duas metades da volta
        expect(antes + depois).toBe(6);
      }
      if (carga === 9) {
        expect(new Set(n.filter((x) => x?.startsWith("runa_"))).size).toBe(6);
      }
    }
  });

  it("sem os arquivos (ou com a folha de antes) o combate segue sem as runas, sem erro", async () => {
    const a = await combate(undefined, "espadachim");
    a.frames(1); await esperar(); a.calls.length = 0; a.frames(3, 16);
    expect(nomes(a).includes("folha")).toBe(true);
    expect(runas(nomes(a))).toBe(0);
    const b = await combate((u) => (u.includes("_v12") ? Promise.reject(new Error("falta")) : carregarSprite(u, deps().d)), "espadachim", undefined, undefined, undefined, runasFalsas);
    b.frames(1); await esperar(); b.calls.length = 0; b.frames(3, 16);
    expect(nomes(b).includes("folha")).toBe(true);
    expect(runas(nomes(b))).toBe(0);
  });
});

// ---------------------------------------------------------------- Alquimista Errante: efeitos

describe("os efeitos do Alquimista Errante", () => {
  const PASTA = new URL("../public/assets/sprites/herois/alquimista_errante/", import.meta.url);
  const folhaJson = () => JSON.parse(readFileSync(new URL("alquimista_errante_288_v5.json", PASTA), "utf8"));
  const fxJson = () => JSON.parse(readFileSync(new URL("efeitos/288/alquimista_efeitos_288.json", PASTA), "utf8"));
  const NOMES = ["pocao_arremessada", "impacto_pocao", "nuvem_toxica", "detonacao", "escudo_alquimico", "aura_alquimica", "sublimar"];

  async function combateAlq() {
    return combate(
      (u) => carregarSprite(u, deps({ json: async () => folhaJson(), imagem: async () => ({ width: 54 * 288, height: 288, nome: "folha" } as unknown as Fonte) }).d),
      "alquimista",
      (u) => carregarEfeitos(u, { json: async () => fxJson(), imagem: async (url) => ({ width: 8 * 288, height: 288, nome: url.split("/").pop()!.replace(".png", "") } as unknown as Fonte) }),
    );
  }
  const jogar = (c: Awaited<ReturnType<typeof combateAlq>>, id: string, extra = "capa-de-viajante", alvo = 0) => {
    c.mao(id, extra);
    c.g.dispatch({ type: "playCard", handIndex: 0, targetIndex: alvo });
  };
  const vivos = (c: Awaited<ReturnType<typeof combateAlq>>) => c.g.state.enemies.length;
  const quantos = (c: Awaited<ReturnType<typeof combateAlq>>, nome: string) => c.efeitos().filter((n) => n === nome).length;
  const ate = (c: Awaited<ReturnType<typeof combateAlq>>, nome: string, max = 120) => { for (let i = 0; i < max && !c.efeitos().includes(nome); i++) c.frames(1); };

  it("o JSON tem os 7 efeitos, cada um com o seu quadro (a poção 144, o resto 288), e as folhas existem com o tamanho certo", () => {
    expect(fxJson().frame).toBeUndefined();
    expect(Object.keys(fxJson().efeitos)).toEqual(NOMES);
    for (const n of NOMES) {
      const e = fxJson().efeitos[n];
      const b = readFileSync(new URL(`efeitos/288/${e.arquivo}`, PASTA));
      const q = n === "pocao_arremessada" ? 144 : 288;
      expect(e.frame, n).toEqual({ largura: q, altura: q });
      expect({ w: b.readUInt32BE(16), h: b.readUInt32BE(20) }, n).toEqual({ w: e.quadros.length * q, h: q });
    }
    expect(SPRITES["alquimista_errante"]!.efeitos).toMatch(/efeitos\/288\/alquimista_efeitos_288\.json$/);
    expect(SPRITES["alquimista_errante"]!.escalaEfeitos).toBeUndefined(); // sem o paliativo de 0,8
  });

  it("toda carta do Alquimista com `efeito` aponta para um efeito do JSON, e a melhorada herda o efeito", () => {
    const cartas = Object.values(C.cards).filter((c) => c.character === "alquimista" && !c.upgradeOf);
    const com = cartas.filter((c) => c.efeito !== undefined);
    expect(com.map((c) => c.id).sort()).toEqual([
      "acido-corrosivo", "alquimia-proibida", "catalisador", "destilar", "detonador", "frasco-arremessado", "frasco-explosivo", "frasco-gelido",
      "garrafa-incendiaria", "gota-acida", "grande-explosao", "laboratorio-ambulante", "nevoa-toxica", "pedra-filosofal", "po-de-faisca", "pocao-acida",
      "praga", "reacao-em-cadeia", "reacao-instavel", "toxina-lenta", "transmutar", "veneno-concentrado",
    ].sort());
    for (const c of com) {
      expect(NOMES, `${c.id}: ${c.efeito}`).toContain(c.efeito);
      expect(C.cards[`${c.id}+`]!.efeito, `${c.id}+`).toBe(c.efeito);
    }
    const por = (nome: string) => com.filter((c) => c.efeito === nome).map((c) => c.id).sort();
    expect(por("pocao_arremessada")).toEqual(["acido-corrosivo", "frasco-arremessado", "frasco-explosivo", "frasco-gelido", "gota-acida", "pocao-acida", "reacao-em-cadeia"]);
    expect(por("impacto_pocao")).toEqual(["garrafa-incendiaria"]);
    expect(por("nuvem_toxica")).toEqual(["nevoa-toxica", "praga", "veneno-concentrado"]);
    expect(por("detonacao")).toEqual(["detonador", "grande-explosao", "po-de-faisca", "reacao-instavel"]);
    expect(por("aura_alquimica")).toEqual(["alquimia-proibida", "catalisador", "destilar", "laboratorio-ambulante", "pedra-filosofal", "toxina-lenta", "transmutar"]);
  });

  it("o frasco sai da mão no quadro 17 (o 6º do atacar), voa até o alvo, e só ao chegar toca o impacto e causa o dano", async () => {
    const c = await combateAlq();
    jogar(c, "frasco-arremessado");
    c.frames(1);
    expect(c.anim()!.nome).toBe("atacar");
    expect(c.efeitos()).toEqual([]);
    ate(c, "pocao_arremessada");
    expect(c.efeitos()).toContain("pocao_arremessada");
    expect(c.anim()!.quadro).toBeGreaterThanOrEqual(17);
    expect(c.anim()!.quadro).toBeLessThan(19);
    const voo = c.bib()!.ativos.find((e) => e.nome === "pocao_arremessada")!;
    expect(voo.ate).toBeDefined();
    // Com a física: carga + voo, que acelera/arqueia; o efeito dura exatamente o que o combate espera para o dano.
    expect(voo.voo).toBeDefined();
    expect(voo.duracaoMs).toBe(duracaoTotal(voo.voo!.perfil, { x: voo.x, y: voo.y }, voo.ate!, false));
    expect((c.g.tempo as unknown as { vooDe: (e: string, a: number[]) => number }).vooDe("pocao_arremessada", [0])).toBe(voo.duracaoMs);
    expect(c.g.view.enemies[0]!.hp).toBe(999); // ainda voando: sem dano
    expect(c.efeitos()).not.toContain("impacto_pocao");
    for (let i = 0; i < 80 && !c.efeitos().includes("impacto_pocao"); i++) c.frames(1);
    expect(c.efeitos()).toContain("impacto_pocao");
    expect(c.efeitos()).not.toContain("pocao_arremessada");
    const imp = c.bib()!.ativos.find((e) => e.nome === "impacto_pocao")!;
    expect(imp.x).toBe(voo.ate!.x);
    const area = (c.g as unknown as { areaDoInimigo: (i: number) => { y: number; h: number } }).areaDoInimigo(0);
    expect(imp.y).toBe(area.y + area.h); // impacto_pocao se apoia nos pés do alvo
    for (let i = 0; i < 60 && c.g.view.enemies[0]!.hp === 999; i++) c.frames(1);
    expect(c.g.view.enemies[0]!.hp).toBeLessThan(999);
  });

  it("o dano do frasco espera a viagem (tempo: lançamento + voo); o dano sem voo (garrafa, pó) acontece no lançamento", async () => {
    const c = await combateAlq();
    const t = c.g.tempo as unknown as { impactoMs: number; voosMs?: Record<string, number> };
    const s = c.anim()!;
    expect(t.impactoMs).toBeCloseTo(s.duracaoMs("atacar", s.quadroDe("atacar", 5)), 5);
    expect(t.voosMs).toEqual({ pocao_arremessada: c.bib()!.duracaoMs("pocao_arremessada") });
  });

  it("o frasco nasce na mão esticada (ORIGEM_DO_EFEITO_PX) e viaja até o centro do inimigo", async () => {
    const c = await combateAlq();
    jogar(c, "gota-acida");
    ate(c, "pocao_arremessada");
    const voo = c.bib()!.ativos.find((e) => e.nome === "pocao_arremessada")!;
    const KP = SPRITES["alquimista_errante"]!.pontosPorPixel!, mao = ORIGEM_DO_EFEITO_PX["alquimista_errante"]!;
    expect(voo.x).toBeCloseTo(HERO_CX + Math.round(mao.x * KP) / 2, 5);
    expect(voo.y).toBeCloseTo(CHAO_Y + Math.round(mao.y * KP) / 2, 5);
    expect(voo.ate!.x).toBeGreaterThan(voo.x);
  });

  it("Garrafa Incendiária (todos): um impacto da poção sobre cada inimigo, sem projétil", async () => {
    const c = await combateAlq();
    jogar(c, "garrafa-incendiaria");
    ate(c, "impacto_pocao");
    expect(quantos(c, "impacto_pocao")).toBe(vivos(c));
    expect(c.efeitos()).not.toContain("pocao_arremessada");
  });

  it("Névoa Tóxica e Praga: a nuvem tóxica em loop sobre cada inimigo, que acaba sozinha; Vapor Concentrado: só no alvo", async () => {
    for (const id of ["nevoa-toxica", "praga"]) {
      const c = await combateAlq();
      jogar(c, id);
      ate(c, "nuvem_toxica");
      expect(quantos(c, "nuvem_toxica"), id).toBe(vivos(c));
      expect(c.bib()!.def("nuvem_toxica").loop).toBe(true);
      c.frames(120);
      expect(c.efeitos(), id).not.toContain("nuvem_toxica");
    }
    const c = await combateAlq();
    jogar(c, "veneno-concentrado");
    ate(c, "nuvem_toxica");
    expect(quantos(c, "nuvem_toxica")).toBe(1);
    const nuvem = c.bib()!.ativos.find((e) => e.nome === "nuvem_toxica")!;
    expect(nuvem.x).toBeGreaterThan(HERO_CX + 40); // sobre o inimigo, não sobre o herói
  });

  it("a Detonação da Instabilidade toca a explosão sobre cada inimigo e mantém o aviso; o Detonador não repete", async () => {
    const c = await combateAlq();
    c.mao("destilar", "capa-de-viajante");
    (c.g.state as unknown as { instabilidade: number }).instabilidade = 9;
    (c.g.view as unknown as { instabilidade: number }).instabilidade = 9;
    c.g.dispatch({ type: "playCard", handIndex: 0 }); // +1 de Instabilidade: chega a 10 e detona sozinha
    for (let i = 0; i < 120 && !c.efeitos().includes("detonacao"); i++) c.frames(1);
    expect(quantos(c, "detonacao")).toBe(vivos(c));
    const banner = (c.renderer as unknown as { banner: { text: string } | null }).banner;
    expect(banner?.text).toBe("Detonação!");

    const d = await combateAlq();
    d.mao("detonador", "capa-de-viajante");
    (d.g.state as unknown as { instabilidade: number }).instabilidade = 4;
    (d.g.view as unknown as { instabilidade: number }).instabilidade = 4;
    d.g.dispatch({ type: "playCard", handIndex: 0 });
    let maximo = 0;
    for (let i = 0; i < 150; i++) { d.frames(1); maximo = Math.max(maximo, quantos(d, "detonacao")); }
    expect(maximo).toBe(vivos(d)); // uma explosão por inimigo, não duas
  });

  it("Reação Instável e Grande Explosão: a Detonação sobre cada inimigo; Pó de Faísca só com o Volátil", async () => {
    for (const id of ["reacao-instavel", "grande-explosao"]) {
      const c = await combateAlq();
      jogar(c, id);
      ate(c, "detonacao");
      expect(quantos(c, "detonacao"), id).toBe(vivos(c));
    }
    const sem = await combateAlq();
    jogar(sem, "po-de-faisca");
    let viuDetonacao = false;
    for (let i = 0; i < 100; i++) { sem.frames(1); viuDetonacao ||= sem.efeitos().includes("detonacao"); }
    expect(viuDetonacao).toBe(false);
    const com = await combateAlq();
    (com.g.state as unknown as { instabilidade: number }).instabilidade = 3;
    (com.g.view as unknown as { instabilidade: number }).instabilidade = 3;
    jogar(com, "po-de-faisca");
    ate(com, "detonacao");
    expect(quantos(com, "detonacao")).toBe(vivos(com));
  });

  it("defesa: o escudo alquímico aparece à frente da mão pelo tempo da animação, em toda carta de bloqueio", async () => {
    for (const id of ["capa-de-viajante", "estabilizar", "bancada-portatil", "frasco-de-fumaca", "residuo", "elixir-de-ferro"]) {
      const c = await combateAlq();
      c.mao(id, "frasco-arremessado");
      c.g.dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
      c.frames(1);
      expect(c.anim()!.nome, id).toBe("defesa");
      const e = c.bib()!.ativos.find((x) => x.nome === "escudo_alquimico")!;
      expect(e, id).toBeDefined();
      expect(e.duracaoMs).toBe(600);
      expect(e.x).toBeCloseTo(HERO_CX, 5); // padrão 288: o quadro ancora nos pés, como o herói
      expect(e.y).toBeCloseTo(CHAO_Y, 5);
      expect((c.renderer as unknown as { escudos: number[] }).escudos).toHaveLength(0);
    }
  });

  it("Poderes e reforços: a aura alquímica, uma só, no corpo do herói, por uma volta e por cima do sprite", async () => {
    for (const id of ["catalisador", "pedra-filosofal", "laboratorio-ambulante", "toxina-lenta", "alquimia-proibida", "transmutar", "destilar"]) {
      const c = await combateAlq();
      c.mao(id, "capa-de-viajante");
      c.g.dispatch({ type: "playCard", handIndex: 0 });
      c.frames(1);
      expect(c.anim()!.nome, id).toBe("habilidade");
      ate(c, "aura_alquimica");
      expect(quantos(c, "aura_alquimica"), id).toBe(1);
      const a = c.bib()!.ativos.find((x) => x.nome === "aura_alquimica")!;
      expect(a.duracaoMs).toBe(DURACAO_BUFF_MS);
      expect(a.x).toBeCloseTo(HERO_CX, 5); // o corpo do herói
      expect(a.y).toBe(CHAO_Y); // padrão 288: a aura ancora nos pés
      expect(a.ate).toBeUndefined();
    }
  });

  it("vitória: a aura alquímica gira em loop até sair do combate (uma camada, na frente)", async () => {
    const c = await combateAlq();
    (c.renderer as unknown as { iniciarAuraVitoria(): void }).iniciarAuraVitoria();
    const auras = c.bib()!.ativos.filter((e) => e.nome === "aura_alquimica");
    expect(auras).toHaveLength(1);
    expect(auras[0]!.duracaoMs).toBeUndefined();
    c.frames(200);
    expect(c.efeitos()).toContain("aura_alquimica"); // não acaba sozinha
    const { EFEITOS_POR_TRAS } = await import("../src/render/efeitos");
    expect(EFEITOS_POR_TRAS.has("aura_alquimica")).toBe(false);
  });

  it("a biblioteca chama aoTerminar uma vez quando o efeito acaba sozinho, e não quando é parado", async () => {
    const bib = await carregarEfeitos("/fx.json", { json: async () => fxJson(), imagem: async () => ({ width: 8 * 288, height: 288 } as unknown as Fonte) });
    let chegou = 0;
    bib.tocarEfeito("pocao_arremessada", 0, 0, { ate: { x: 10, y: 0 }, duracaoMs: bib.duracaoMs("pocao_arremessada"), aoTerminar: () => { chegou++; } });
    bib.atualizar(200);
    expect(chegou).toBe(0);
    bib.atualizar(300);
    expect(chegou).toBe(1);
    bib.atualizar(500);
    expect(chegou).toBe(1);
    const parado = bib.tocarEfeito("pocao_arremessada", 0, 0, { aoTerminar: () => { chegou++; } });
    parado.parar();
    bib.atualizar(10);
    expect(chegou).toBe(1);
  });
});

describe("loopDesde", () => {
  const PASTA_ALQ = new URL("../public/assets/sprites/herois/alquimista_errante/", import.meta.url);
  for (const f of ["alquimista_errante_160_v4", "alquimista_errante_160_v4_80"]) {
    it(`${f}: a vitória entra inteira (quadro 40 uma vez) e depois cicla de 42 a 45`, async () => {
      const json = JSON.parse(readFileSync(new URL(`${f}.json`, PASTA_ALQ), "utf8"));
      expect(json.animacoes.vitoria).toMatchObject({ quadros: [40, 41, 42, 43, 44, 45], loop: true, loopDesde: 2 });
      const s = await carregarSprite("x.json", deps({ json: async () => json }).d);
      s.tocar("vitoria");
      const vistos: number[] = [];
      for (let i = 0; i < 16; i++) { vistos.push(s.quadro); s.atualizar(1000 / 8); }
      expect(vistos).toEqual([40, 41, 42, 43, 44, 45, 42, 43, 44, 45, 42, 43, 44, 45, 42, 43]);
      expect(vistos.filter((q) => q === 40)).toHaveLength(1);
      expect(s.terminou).toBe(false);
    });
  }

  it("o carregador recusa loopDesde fora dos quadros", async () => {
    const json = jsonDaFolha();
    json.animacoes.parado.loopDesde = 99;
    await expect(carregarSprite("y.json", deps({ json: async () => json }).d)).rejects.toThrow(/loopDesde/);
  });
});

describe("folha em grade (colunas)", () => {
  const def = { frame: { largura: 100, altura: 80 }, colunas: 4 };
  it("o quadro N fica na coluna N % colunas e na linha ⌊N / colunas⌋; sem colunas, numa linha só", async () => {
    const { posicaoDoQuadro } = await import("../src/render/sprites");
    expect(posicaoDoQuadro(def, 0)).toEqual({ sx: 0, sy: 0 });
    expect(posicaoDoQuadro(def, 3)).toEqual({ sx: 300, sy: 0 });
    expect(posicaoDoQuadro(def, 4)).toEqual({ sx: 0, sy: 80 });
    expect(posicaoDoQuadro(def, 10)).toEqual({ sx: 200, sy: 160 });
    expect(posicaoDoQuadro({ frame: def.frame }, 5)).toEqual({ sx: 500, sy: 0 });
  });
  const json = (colunas: unknown) => ({ frame: { largura: 100, altura: 80 }, ancora: { x: 50, y: 70 }, colunas, animacoes: { parado: { quadros: [0, 9], fps: 8, loop: true } } });
  const comFolha = (w: number, h: number, colunas: unknown): DepsDeCarregamento => ({ json: async () => json(colunas), imagem: async () => ({ width: w, height: h } as unknown as Fonte) });
  it("o carregador confere os quadros contra a grade inteira", async () => {
    limparCacheDeSprites();
    await expect(carregarSprite("/g1.json", comFolha(400, 240, 4))).resolves.toBeDefined(); // 4 x 3 = 12 quadros
    limparCacheDeSprites();
    await expect(carregarSprite("/g2.json", comFolha(400, 160, 4))).rejects.toThrow(/8 quadros/); // só 8 quadros: o 9 não existe
    limparCacheDeSprites();
    await expect(carregarSprite("/g3.json", comFolha(400, 240, 0))).rejects.toThrow(/colunas/);
  });
});
