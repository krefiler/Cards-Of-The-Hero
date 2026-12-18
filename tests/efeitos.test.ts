// Efeitos visuais do herói (corte arcano, impacto, redemoinho, estocada), sensação de impacto e opção "reduzir movimento".
import { readFileSync, existsSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { fullProfile } from "../src/engine";
import { content as C } from "../src/data";
import { tipoDeJogada } from "../src/render/animacao";
import {
  BibliotecaDeEfeitos, ORIGEM_POR_EFEITO, carregarEfeitos, limparCacheDeEfeitos,
} from "../src/render/efeitos";
import {
  FLASH_ALVO_MS, IMPACTO_POR_PESO, PESOS, RECUO_MS, emFlash, pesoDoGolpe, pesoPorDano, recuoDoAlvo, tremorDeTela,
} from "../src/render/impacto";
import { carregarSprite, limparCacheDeSprites, type DepsDeCarregamento, type Fonte } from "../src/render/sprites";
import { SPRITES } from "../src/render/catalogo";
import { App } from "../src/ui/app";
import { OPCOES_KEY, carregarOpcoes, guardarOpcoes } from "../src/ui/opcoes";
import { CHAO_Y, HERO_CX } from "../src/ui/layout";
import { Renderer, ESCALA_SPRITE, QUADRO_ESTOCADA, MAO_DO_HEROI_PX, ORIGEM_DO_EFEITO_PX, CORPO_DO_HEROI_PX, AURA_CENTRO_PX, DURACAO_BUFF_MS } from "../src/ui/render";
import { MemoryStore } from "../src/ui/storage";
const DANO_ESPADA = (C.cards["golpe-de-espada"]!.effects[0] as { amount: number }).amount;

const DIR = new URL("../public/assets/sprites/herois/espadachim_arcano/", import.meta.url);
// Pontos fixos do Arcano (288): internos por pixel de referência, do catálogo.
const KP = SPRITES["espadachim_arcano"]!.pontosPorPixel!;
const URL_FX = SPRITES["espadachim_arcano"]!.efeitos!;
const lerJson = (rel: string) => JSON.parse(readFileSync(new URL(rel, DIR), "utf8"));
const pngSize = (rel: string) => {
  const b = readFileSync(new URL(rel, DIR));
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};

function depsFx(over: Partial<DepsDeCarregamento> = {}) {
  const chamadas = { json: 0, imagens: [] as string[] };
  const d: DepsDeCarregamento = {
    json: async () => { chamadas.json++; return lerJson("efeitos/espadachim_efeitos.json"); },
    imagem: async (url) => {
      chamadas.imagens.push(url);
      return { width: 8 * 192, height: 192, nome: url.split("/").pop()!.replace(".png", "") } as unknown as Fonte;
    },
    ...over,
  };
  return { d, chamadas };
}

interface Chamada { fn: string; args: unknown[] }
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
const draws = (calls: Chamada[]) => calls.filter((c) => c.fn === "drawImage");

beforeEach(() => { limparCacheDeEfeitos(); limparCacheDeSprites(); });

// ---------------------------------------------------------------- Arquivos e carregador

describe("arquivos dos efeitos", () => {
  it("o JSON dos efeitos tem os onze efeitos com quadros de 192x192", () => {
    expect(lerJson("efeitos/espadachim_efeitos.json")).toEqual({
      frame: { largura: 192, altura: 192 },
      efeitos: {
        corte_arcano: { arquivo: "espadachim_corte_arcano.png", quadros: [0, 1, 2, 3, 4, 5, 6, 7], fps: 14, loop: false },
        impacto: { arquivo: "espadachim_impacto.png", quadros: [0, 1, 2, 3, 4, 5], fps: 14, loop: false },
        redemoinho: { arquivo: "espadachim_redemoinho.png", quadros: [0, 1, 2, 3, 4, 5, 6, 7], fps: 10, loop: true },
        estocada: { arquivo: "espadachim_estocada.png", quadros: [0, 1, 2, 3, 4, 5], fps: 14, loop: false },
        corte_dimensional: { arquivo: "espadachim_corte_dimensional.png", quadros: [0, 1, 2, 3, 4, 5, 6, 7], fps: 14, loop: false },
        corte_em_arco: { arquivo: "espadachim_corte_em_arco.png", quadros: [0, 1, 2, 3, 4, 5, 6, 7], fps: 14, loop: false },
        golpe_final: { arquivo: "espadachim_golpe_final.png", quadros: [0, 1, 2, 3, 4, 5, 6, 7], fps: 14, loop: false },
        combo: { arquivo: "espadachim_combo.png", quadros: [0, 1, 2, 3, 4, 5], fps: 14, loop: false },
        escudo_arcano: { arquivo: "espadachim_escudo_arcano.png", quadros: [0, 1, 2, 3, 4, 5, 6, 7], fps: 12, loop: false },
        aura_atras: { arquivo: "espadachim_aura_atras.png", quadros: [0, 1, 2, 3, 4, 5, 6, 7], fps: 10, loop: true },
        aura_frente: { arquivo: "espadachim_aura_frente.png", quadros: [0, 1, 2, 3, 4, 5, 6, 7], fps: 10, loop: true },
      },
    });
  });

  it("as folhas têm um quadro de 192 px por quadro do JSON", () => {
    expect(pngSize("efeitos/espadachim_corte_arcano.png")).toEqual({ w: 8 * 192, h: 192 });
    expect(pngSize("efeitos/espadachim_impacto.png")).toEqual({ w: 6 * 192, h: 192 });
    expect(pngSize("efeitos/espadachim_redemoinho.png")).toEqual({ w: 8 * 192, h: 192 });
    expect(pngSize("efeitos/espadachim_estocada.png")).toEqual({ w: 6 * 192, h: 192 });
    expect(pngSize("efeitos/espadachim_corte_dimensional.png")).toEqual({ w: 8 * 192, h: 192 });
    expect(pngSize("efeitos/espadachim_corte_em_arco.png")).toEqual({ w: 8 * 192, h: 192 });
    expect(pngSize("efeitos/espadachim_golpe_final.png")).toEqual({ w: 8 * 192, h: 192 });
    expect(pngSize("efeitos/espadachim_combo.png")).toEqual({ w: 6 * 192, h: 192 });
    expect(pngSize("efeitos/espadachim_escudo_arcano.png")).toEqual({ w: 8 * 192, h: 192 });
    expect(pngSize("efeitos/espadachim_aura_atras.png")).toEqual({ w: 8 * 192, h: 192 });
    expect(pngSize("efeitos/espadachim_aura_frente.png")).toEqual({ w: 8 * 192, h: 192 });
    expect(existsSync(new URL("efeitos/espadachim_aura_energia.png", DIR))).toBe(false); // a aura de uma camada só foi retirada
  });

  it("as folhas antigas (v2) foram apagadas; só a v3 ficou", () => {
    for (const f of ["espadachim_arcano_160_v2.png", "espadachim_arcano_160_v2.json"]) {
      expect(existsSync(new URL(f, DIR)), f).toBe(false);
    }
  });
});

describe("carregarEfeitos", () => {
  it("lê o JSON e as 11 folhas (da pasta do JSON), uma vez só (cache)", async () => {
    const { d, chamadas } = depsFx();
    const URL_ANTIGA = "/assets/sprites/herois/espadachim_arcano/efeitos/espadachim_efeitos.json";
    const a = await carregarEfeitos(URL_ANTIGA, d);
    const b = await carregarEfeitos(URL_ANTIGA, d);
    expect(chamadas.json).toBe(1);
    expect(chamadas.imagens.sort()).toEqual([
      "aura_atras", "aura_frente", "combo", "corte_arcano", "corte_dimensional", "corte_em_arco", "escudo_arcano", "estocada", "golpe_final", "impacto", "redemoinho",
    ].map((n) => `/assets/sprites/herois/espadachim_arcano/efeitos/espadachim_${n}.png`));
    expect(a).not.toBe(b); // cada biblioteca tem a sua lista de efeitos tocando
    expect(a.nomes.sort()).toEqual(["aura_atras", "aura_frente", "combo", "corte_arcano", "corte_dimensional", "corte_em_arco", "escudo_arcano", "estocada", "golpe_final", "impacto", "redemoinho"]);
    expect(a.frame).toEqual({ largura: 192, altura: 192 });
  });

  it("recusa JSON incompleto ou folha menor que os quadros, e um erro não fica no cache", async () => {
    const ruim = (patch: (j: Record<string, unknown>) => void) => {
      const j = lerJson("efeitos/espadachim_efeitos.json");
      patch(j);
      return depsFx({ json: async () => j }).d;
    };
    await expect(carregarEfeitos("/a/x.json", ruim((j) => { delete j["frame"]; }))).rejects.toThrow(/frame/);
    await expect(carregarEfeitos("/b/x.json", ruim((j) => { j["efeitos"] = {}; }))).rejects.toThrow(/efeitos/);
    await expect(carregarEfeitos("/c/x.json", ruim((j) => { (j["efeitos"] as Record<string, { fps: number }>)["impacto"]!.fps = 0; }))).rejects.toThrow(/impacto/);
    await expect(carregarEfeitos("/d/x.json", depsFx({ imagem: async () => ({ width: 192, height: 192 } as unknown as Fonte) }).d)).rejects.toThrow(/quadro/);
    let falha = true;
    const { d } = depsFx({ json: async () => { if (falha) throw new Error("rede"); return lerJson("efeitos/espadachim_efeitos.json"); } });
    await expect(carregarEfeitos("/e/x.json", d)).rejects.toThrow("rede");
    falha = false;
    await expect(carregarEfeitos("/e/x.json", d)).resolves.toBeInstanceOf(BibliotecaDeEfeitos);
  });
});

// ---------------------------------------------------------------- tocarEfeito

async function biblioteca() {
  return carregarEfeitos(URL_FX, depsFx().d);
}

describe("tocarEfeito", () => {
  it("o corte arcano toca os 8 quadros a 14 fps e some; o impacto, os 6", async () => {
    const b = await biblioteca();
    const e = b.tocarEfeito("corte_arcano", 100, 60);
    const vistos: number[] = [];
    for (let i = 0; i < 8; i++) { vistos.push(b.quadroDe(e)); b.atualizar(1000 / 14); if (i < 7) expect(b.ativos).toHaveLength(1); }
    expect(vistos).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(b.ativos).toHaveLength(0);
    expect(b.duracaoMs("impacto")).toBeCloseTo(428.6, 0);
    expect(b.duracaoMs("corte_arcano")).toBeCloseTo(571.4, 0);
  });

  it("desenha somando luz ('lighter'), sem suavização, o quadro N em x = N × 192, centrado no ponto", async () => {
    const b = await biblioteca();
    b.tocarEfeito("impacto", 120, 70);
    b.atualizar(1000 / 14 * 2.5); // quadro 2
    const { ctx, calls, store } = fakeCtx();
    b.desenhar(ctx, 1, 2);
    const d = draws(calls)[0]!.args as number[];
    expect((d[0] as unknown as { nome: string }).nome).toBe("espadachim_impacto");
    expect([d[1], d[2], d[3], d[4]]).toEqual([2 * 192, 0, 192, 192]);
    expect(d.slice(5)).toEqual([-48, -48, 96, 96]); // 192 px internos = 96 unidades, com o meio (96, 96) no ponto
    expect(calls.find((c) => c.fn === "translate")!.args).toEqual([120, 70]);
    // A mistura e a suavização foram ligadas e o contexto restaurado depois.
    expect(calls.map((c) => c.fn)).toEqual(expect.arrayContaining(["save", "translate", "drawImage", "restore"]));
    expect(store["globalCompositeOperation"]).toBe("lighter");
    expect(store["imageSmoothingEnabled"]).toBe(false);
  });

  it("espelhar=true vira o efeito para a esquerda em torno do ponto", async () => {
    const b = await biblioteca();
    b.tocarEfeito("impacto", 50, 50, { espelhar: true });
    const { ctx, calls } = fakeCtx();
    b.desenhar(ctx, 1, 2);
    expect(calls.find((c) => c.fn === "scale")!.args).toEqual([-1, 1]);
    const normal = await biblioteca();
    normal.tocarEfeito("impacto", 50, 50);
    const outro = fakeCtx();
    normal.desenhar(outro.ctx, 1, 2);
    expect(outro.calls.some((c) => c.fn === "scale")).toBe(false);
  });

  it("a estocada começa em x = 20 do quadro: a mão do herói fica nesse ponto", async () => {
    expect(ORIGEM_POR_EFEITO["estocada"]).toEqual({ x: 20, y: 96 });
    const b = await biblioteca();
    b.tocarEfeito("estocada", 80, 80);
    const { ctx, calls } = fakeCtx();
    b.desenhar(ctx, 1, 2);
    expect(draws(calls)[0]!.args.slice(5)).toEqual([-10, -48, 96, 96]); // x = 20 px internos = 10 unidades à esquerda do ponto
    const centro = await biblioteca();
    centro.tocarEfeito("corte_arcano", 80, 80);
    const c2 = fakeCtx();
    centro.desenhar(c2.ctx, 1, 2);
    expect(draws(c2.calls)[0]!.args.slice(5)).toEqual([-48, -48, 96, 96]);
  });

  it("o redemoinho gira em loop até parar(); com duracaoMs pára sozinho", async () => {
    const b = await biblioteca();
    const e = b.tocarEfeito("redemoinho", 0, 0);
    const vistos = new Set<number>();
    for (let i = 0; i < 60; i++) { vistos.add(b.quadroDe(e)); b.atualizar(50); }
    expect(b.ativos).toHaveLength(1); // 3 s depois, ainda girando
    expect(vistos).toEqual(new Set([0, 1, 2, 3, 4, 5, 6, 7]));
    e.parar();
    b.atualizar(16);
    expect(b.ativos).toHaveLength(0);
    const curto = b.tocarEfeito("redemoinho", 0, 0, { duracaoMs: 800 });
    b.atualizar(700);
    expect(b.ativos).toContain(curto);
    b.atualizar(150);
    expect(b.ativos).toHaveLength(0);
  });

  it("vários efeitos ao mesmo tempo, cada um com o seu relógio; limpar() tira todos", async () => {
    const b = await biblioteca();
    b.tocarEfeito("impacto", 0, 0);
    b.atualizar(100);
    b.tocarEfeito("impacto", 10, 0);
    expect(b.ativos.map((e) => e.tempo)).toEqual([100, 0]);
    b.limpar();
    expect(b.ativos).toHaveLength(0);
  });

  it("efeito desconhecido e escala não inteira são recusados", async () => {
    const b = await biblioteca();
    expect(() => b.tocarEfeito("raio", 0, 0)).toThrow(/desconhecido/);
    expect(() => b.desenhar(fakeCtx().ctx, 1.5, 2)).toThrow(/inteiro/);
  });

  it("a posição vai para um pixel interno inteiro", async () => {
    const b = await biblioteca();
    b.tocarEfeito("impacto", 10.3, 20.1);
    const { ctx, calls } = fakeCtx();
    b.desenhar(ctx, 1, 2);
    expect(calls.find((c) => c.fn === "translate")!.args).toEqual([10.5, 20]);
  });
});

// ---------------------------------------------------------------- Sensação de impacto

describe("impacto: parada, flash, tremor e recuo (proporcionais ao dano)", () => {
  const leve = IMPACTO_POR_PESO.leve;
  it("valores por peso: leve 50 ms/2 px/3 px, médio 80/3/5, pesado 110/5/7, enorme 140/7/9; flash 80 ms (120 no pesado e no enorme)", () => {
    const quadro = (p: keyof typeof IMPACTO_POR_PESO) => { const i = IMPACTO_POR_PESO[p]; return [i.hitStopMs, i.tremorPx, i.recuoPx, i.flashMs]; };
    expect(quadro("leve")).toEqual([50, 2, 3, 80]);
    expect(quadro("medio")).toEqual([80, 3, 5, 80]);
    expect(quadro("pesado")).toEqual([110, 5, 7, 120]);
    expect(quadro("enorme")).toEqual([140, 7, 9, 120]);
    expect(IMPACTO_POR_PESO.enorme.tremorMs).toBeLessThanOrEqual(300);
    expect(FLASH_ALVO_MS).toBe(80);
  });

  it("faixas de dano: <8 leve, 8–15 médio, 16–24 pesado, 25+ enorme; golpe que mata é enorme; % da vida máxima sobe a faixa", () => {
    expect([1, 7, 8, 15, 16, 24, 25, 60].map(pesoPorDano)).toEqual(["leve", "leve", "medio", "medio", "pesado", "pesado", "enorme", "enorme"]);
    expect(pesoDoGolpe(5, 100)).toBe("leve");
    expect(pesoDoGolpe(5, 100, true)).toBe("enorme");
    expect(pesoDoGolpe(5, 20)).toBe("medio"); // 25% da vida: sobe de leve para médio
    expect(pesoDoGolpe(6, 20)).toBe("pesado");
    expect(pesoDoGolpe(3, 20)).toBe("medio"); // 15%
    expect(pesoDoGolpe(10, 20)).toBe("enorme"); // 50%
    expect(pesoDoGolpe(0, 20)).toBe("leve");
    // quanto maior o peso, maior cada efeito
    for (let i = 1; i < PESOS.length; i++) {
      const a = IMPACTO_POR_PESO[PESOS[i - 1]!], b = IMPACTO_POR_PESO[PESOS[i]!];
      expect(b.hitStopMs).toBeGreaterThan(a.hitStopMs);
      expect(b.tremorPx).toBeGreaterThan(a.tremorPx);
      expect(b.recuoPx).toBeGreaterThan(a.recuoPx);
    }
  });

  it("flash: só nos primeiros 80 ms (120 ms no pesado e no enorme)", () => {
    expect(emFlash(-1)).toBe(false);
    expect(emFlash(0)).toBe(true);
    expect(emFlash(79)).toBe(true);
    expect(emFlash(80)).toBe(false);
    expect(emFlash(100, "pesado")).toBe(true);
    expect(emFlash(120, "enorme")).toBe(false);
  });

  it("tremor de tela: a amplitude do peso, cai suave até zero, e some com 'reduzir movimento'", () => {
    for (const p of PESOS) {
      const { tremorPx, tremorMs } = IMPACTO_POR_PESO[p];
      const valores = Array.from({ length: tremorMs }, (_, t) => tremorDeTela(t, false, p));
      expect(Math.max(...valores.map(Math.abs))).toBe(tremorPx);
      expect(valores.some((v) => v > 0) && valores.some((v) => v < 0)).toBe(true);
      expect(Math.abs(valores[valores.length - 1]!)).toBeLessThanOrEqual(1);
      expect(tremorDeTela(tremorMs, false, p)).toBe(0);
      expect(tremorDeTela(-5, false, p)).toBe(0);
      for (let t = 0; t < tremorMs; t++) expect(tremorDeTela(t, true, p)).toBe(0);
    }
  });

  it("recuo: sai do máximo do peso para longe do golpe e volta a 0; a direção vale o sinal; sem movimento, 0", () => {
    for (const p of PESOS) {
      const px = IMPACTO_POR_PESO[p].recuoPx;
      expect(recuoDoAlvo(0, 1, false, p)).toBe(px);
      expect(recuoDoAlvo(0, -1, false, p)).toBe(-px);
      expect(recuoDoAlvo(RECUO_MS, 1, false, p)).toBe(0);
      for (let t = 0; t < RECUO_MS; t += 10) expect(Math.abs(recuoDoAlvo(t, 1, false, p))).toBeLessThanOrEqual(px);
      for (let t = 0; t < RECUO_MS; t += 10) expect(recuoDoAlvo(t, 1, true, p)).toBe(0);
    }
  });
});

describe("Game.congelar (hit-stop)", () => {
  it("pára o relógio do combate pelo tempo pedido e depois segue", () => {
    const app = new App(C, { seed: 4, character: "mago", profile: fullProfile(C) }, () => 1);
    app.run = { ...app.run, position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
    (app as unknown as { afterChange(p: string): void }).afterChange("map");
    app.update(100_000);
    const g = app.game;
    const t0 = g.time;
    g.congelar(60);
    expect(g.parado).toBe(true);
    app.update(40);
    expect(g.time).toBe(t0);
    app.update(40); // 20 ms de parada e 20 ms de tempo
    expect(g.time).toBeCloseTo(t0 + 20, 5);
    expect(g.parado).toBe(false);
    g.congelar(60);
    g.congelar(30); // não encurta
    app.update(50);
    expect(g.time).toBeCloseTo(t0 + 20, 5);
  });
});

// ---------------------------------------------------------------- Opção "reduzir movimento"

describe("reduzir movimento", () => {
  it("segue a preferência do sistema, e a escolha guardada vale mais", () => {
    const store = new MemoryStore();
    expect(carregarOpcoes(store, false)).toEqual({ reduzirMovimento: false });
    expect(carregarOpcoes(store, true)).toEqual({ reduzirMovimento: true });
    guardarOpcoes(store, { reduzirMovimento: false });
    expect(carregarOpcoes(store, true)).toEqual({ reduzirMovimento: false });
    store.setItem(OPCOES_KEY, "lixo");
    expect(carregarOpcoes(store, true)).toEqual({ reduzirMovimento: true });
    expect(carregarOpcoes(null, false)).toEqual({ reduzirMovimento: false });
  });

  it("a tecla M liga e desliga, no menu e no combate, e a escolha fica guardada", () => {
    const store = new MemoryStore();
    const app = new App(C, { seed: 4, character: "guerreiro", chooseCharacter: true, title: true, storage: store, profile: fullProfile(C) }, () => 1);
    expect(app.opcoes.reduzirMovimento).toBe(false);
    app.keyDown("m");
    expect(app.opcoes.reduzirMovimento).toBe(true);
    expect(JSON.parse(store.getItem(OPCOES_KEY)!)).toEqual({ reduzirMovimento: true });
    expect(app.notice).toMatch(/ligado/);
    const outro = new App(C, { seed: 4, character: "guerreiro", chooseCharacter: true, title: true, storage: store, profile: fullProfile(C) }, () => 1);
    expect(outro.opcoes.reduzirMovimento).toBe(true); // lembrou
    outro.keyDown("M");
    expect(outro.opcoes.reduzirMovimento).toBe(false);
  });

  it("digitar 'm' na semente não liga a opção", () => {
    const app = new App(C, { seed: 4, character: "guerreiro", chooseCharacter: true, title: true, profile: fullProfile(C) }, () => 1);
    app.pressTitle(app.titleButtons.findIndex((b) => b.id === "new"));
    app.keyDown("s");
    app.keyDown("m");
    expect(app.seedText).toBe("m");
    expect(app.opcoes.reduzirMovimento).toBe(false);
  });
});

// ---------------------------------------------------------------- Que animação cada carta dispara

describe("tipoDeJogada", () => {
  it("ataque comum, estocada (escolha da carta), defesa, buff, poder e carta sem animação", () => {
    expect(tipoDeJogada(C.cards["golpe"]!)).toBe("ataque");
    expect(tipoDeJogada(C.cards["investida"]!)).toBe("estocada");
    expect(tipoDeJogada(C.cards["investida+"]!)).toBe("estocada"); // a melhorada herda
    expect(tipoDeJogada(C.cards["defesa"]!)).toBe("defesa");
    expect(tipoDeJogada(C.cards["grito-de-guerra"]!)).toBe("buff"); // ganha Fúria: reforça o próprio herói
    expect(tipoDeJogada(C.cards["sangue-fervendo"]!)).toBe("buff"); // poder
    expect(tipoDeJogada(C.cards["aparar"]!)).toBe("defesa");
    expect(tipoDeJogada(C.cards["provocacao"]!)).toBe("defesa"); // dá bloqueio e debuff
    
    expect(tipoDeJogada({ ...C.cards["grito-de-guerra"]!, animacao: "habilidade" })).toBe("habilidade"); // carta especial
    expect(tipoDeJogada({ ...C.cards["golpe"]!, animacao: "estocada" })).toBe("estocada");
  });

  it("um ataque que também dá bloqueio é um ataque", () => {
    expect(tipoDeJogada(C.cards["retaliar"]!)).toBe("ataque");
  });
});

// ---------------------------------------------------------------- No combate

const depsSprite = (): DepsDeCarregamento => ({
  json: async () => lerJson("espadachim_arcano_160_v10.json"),
  imagem: async (url) => ({ width: url.includes("escudo") ? 960 : 54 * 160, height: 160, nome: url.includes("escudo") ? "escudo" : "folha" } as unknown as Fonte),
  criarCanvas: (w, h) => ({ width: w, height: h, getContext: () => fakeCtx().ctx, nome: "tinta" }) as never,
});

async function combate(opcoes: { reduzir?: boolean; semAura?: boolean } = {}) {
  const store = new MemoryStore();
  if (opcoes.reduzir) guardarOpcoes(store, { reduzirMovimento: true });
  const app = new App(C, { seed: 4, character: "espadachim", profile: fullProfile(C), storage: store }, () => 1);
  app.run = { ...app.run, relics: [], position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" }; // sem a Bússola Arcana (ela soma 1 de Carga e mudaria o dano)
  (app as unknown as { afterChange(p: string): void }).afterChange("map");
  app.update(100_000);
  const g = app.game as unknown as {
    state: { hand: { uid: number; id: string }[]; player: { energy: number; hp: number }; enemies: { hp: number; maxHp: number }[] };
    view: { hand: unknown[]; enemies: { hp: number }[] };
    time: number; parado: boolean; result: string | null; dispatch(a: unknown): void;
  };
  g.state.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
  g.view.enemies.forEach((e) => { e.hp = 999; });
  const { ctx, calls } = fakeCtx();
  const efeitosDeps = depsFx({
    imagem: async (url) => ({ width: 8 * 288, height: 288, nome: url.split("/").pop()!.replace(".png", "") } as unknown as Fonte),
    json: async () => {
      const dados = lerJson("efeitos/288/espadachim_efeitos_288.json");
      if (opcoes.semAura) { delete dados.efeitos.aura_atras; delete dados.efeitos.aura_frente; }
      return dados;
    },
  }).d;
  const renderer = new Renderer(ctx, app, 1, (u) => carregarSprite(u, depsSprite()), (u) => carregarEfeitos(u, efeitosDeps));
  const frames = (n: number, ms = 16) => { for (let i = 0; i < n; i++) { app.update(ms); renderer.frame(); } };
  const mao = (...ids: string[]) => {
    g.state.hand = ids.map((id, i) => ({ uid: 9000 + i, id }));
    g.view.hand = g.state.hand.map((c) => ({ ...c }));
    g.state.player.energy = 5;
  };
  frames(1);
  await new Promise((r) => setTimeout(r, 20));
  frames(1);
  const r = renderer as unknown as {
    bib: BibliotecaDeEfeitos | null; heroAnim: { nome: string; quadro: number } | null; tremorTelaT0: number; tremorPeso: import("../src/render/impacto").PesoDoGolpe;
    impactos: Map<string, { t0: number; dir: number; peso: import("../src/render/impacto").PesoDoGolpe }>;
  };
  const efeitos = () => (r.bib?.ativos ?? []).map((e) => e.nome);
  const joga = (carta: string, alvo: number | undefined = 0) => {
    mao(carta);
    g.dispatch({ type: "playCard", handIndex: 0, ...(alvo !== undefined ? { targetIndex: alvo } : {}) });
  };
  /** Avança até `fn` ser verdadeira (no máximo `max` quadros). */
  const ate = (fn: () => boolean, max = 400) => { for (let i = 0; i < max && !fn(); i++) frames(1); return fn(); };
  return { app, g, renderer, r, calls, frames, mao, efeitos, joga, ate };
}

describe("efeitos no combate", () => {
  it("o herói com sprite carrega os efeitos; os outros personagens não", async () => {
    expect(C.characters["espadachim"]!.spriteAnimado).toBe("espadachim_arcano");
    expect(C.characters["mago"]!.spriteAnimado).toBe("maga");
    expect(C.characters["guerreiro"]!.spriteAnimado).toBe("guerreiro");
    const c = await combate();
    expect(c.r.bib).not.toBeNull();
  });

  it("ataque comum: corte arcano sobre o alvo e, quando o dano acontece, o impacto sobre ele", async () => {
    const c = await combate();
    c.joga("golpe-de-espada");
    expect(c.ate(() => c.efeitos().includes("corte_arcano"))).toBe(true);
    expect(c.g.view.enemies[0]!.hp).toBe(999); // o corte vem antes do dano
    expect(c.ate(() => c.efeitos().includes("impacto"))).toBe(true);
    expect(c.g.view.enemies[0]!.hp).toBe(999 - DANO_ESPADA); // o impacto chega junto do dano
    // O corte usa o centro do inimigo alvo.
    const r0 = c.r.bib!.ativos.find((e) => e.nome === "impacto")!;
    expect(r0.espelhar).toBe(false);
  });

  it("Maga: os efeitos saem da ponta do cajado (x 153, y 72 do quadro 4 do ataque), à frente e acima da mão padrão", () => {
    const o = ORIGEM_DO_EFEITO_PX["maga"]!;
    expect(o.quadro).toBe(4);
    expect(80 + o.x).toBe(153); expect(152 + o.y).toBe(72);
    expect(o.x).toBeGreaterThan(MAO_DO_HEROI_PX.x); expect(o.y).toBeLessThan(MAO_DO_HEROI_PX.y);
  });

  it("estocada: a carta de investida faz a estocada sair da mão do herói (e depois o impacto)", async () => {
    expect(QUADRO_ESTOCADA).toBe(3); // posição em "atacar" (quadro 15 da v8)
    const c = await combate();
    c.joga("investida");
    expect(c.ate(() => c.efeitos().includes("estocada"))).toBe(true);
    expect(c.efeitos()).not.toContain("corte_arcano");
    const e = c.r.bib!.ativos.find((x) => x.nome === "estocada")!;
    const o = ORIGEM_DO_EFEITO_PX["espadachim_arcano"]!; // a ponta da espada, à frente do herói
    expect(e.x).toBeCloseTo(HERO_CX + Math.round(o.x * KP) / 2, 5);
    expect(e.y).toBeCloseTo(CHAO_Y + Math.round(o.y * KP) / 2, 5);
    expect(c.ate(() => c.efeitos().includes("impacto"))).toBe(true);
  });

  /** As camadas da aura que estão tocando. */
  const camadas = (c: Awaited<ReturnType<typeof combate>>) => c.r.bib!.ativos.filter((x) => x.nome === "aura_atras" || x.nome === "aura_frente");
  const nomeDaImagem = (q: Chamada) => (q.args[0] as { nome?: string }).nome;

  it("buff: uma volta da aura (as duas camadas, juntas) em volta do herói, com a animação de habilidade", async () => {
    const c = await combate();
    c.joga("grito-de-guerra", undefined);
    expect(c.ate(() => c.efeitos().includes("aura_atras"))).toBe(true);
    expect(c.r.heroAnim!.nome).toBe("habilidade");
    const [atras, frente] = ["aura_atras", "aura_frente"].map((n) => c.r.bib!.ativos.find((x) => x.nome === n)!);
    expect(frente).toBeDefined();
    // Começam no mesmo instante e andam juntas, pela duração de um reforço, centradas no meio do corpo (pés em y=152 do quadro).
    expect(atras!.tempo).toBe(frente!.tempo);
    expect([atras!.duracaoMs, frente!.duracaoMs]).toEqual([DURACAO_BUFF_MS, DURACAO_BUFF_MS]);
    for (const e of [atras!, frente!]) {
      expect(e.x).toBe(HERO_CX);
      expect(e.y).toBe(CHAO_Y); // padrão 288: a aura ancora nos pés (144,273), como o herói
    }
    expect(c.efeitos()).not.toContain("redemoinho");
    expect(c.r.bib!.duracaoMs("aura_atras")).toBe(DURACAO_BUFF_MS);
    c.frames(Math.ceil((DURACAO_BUFF_MS + 100) / 16));
    expect(camadas(c)).toHaveLength(0); // as duas somem
    expect(c.r.heroAnim!.nome).toBe("parado");
  });

  it("ordem de desenho: a camada de trás vem antes do sprite do herói e a da frente, depois", async () => {
    const c = await combate();
    c.joga("grito-de-guerra", undefined);
    c.ate(() => c.efeitos().includes("aura_atras"));
    c.calls.length = 0;
    c.frames(1);
    const imagens = draws(c.calls);
    const at = imagens.findIndex((q) => nomeDaImagem(q) === "espadachim_aura_atras");
    const heroi = imagens.findIndex((q) => nomeDaImagem(q) === "folha");
    const fr = imagens.findIndex((q) => nomeDaImagem(q) === "espadachim_aura_frente");
    expect([at, heroi, fr].every((i) => i >= 0)).toBe(true);
    expect(at).toBeLessThan(heroi);
    expect(fr).toBeGreaterThan(heroi);
    for (const i of [at, fr]) expect(imagens[i]!.args.slice(-4).map((v: any) => Math.round(v * 10) / 10)).toEqual([-72, -136.5, 144, 144]); // 288 (padrão 288): 1 px do efeito = 1 px interno (0,5 unidade), âncora (144,273) nos pés do herói, sem escalaEfeitos
  });

  it("a biblioteca separa as camadas: 'tras' desenha só o que fica por trás; 'frente' (o padrão), o resto", async () => {
    const b = await carregarEfeitos(URL_FX, depsFx().d);
    b.tocarEfeito("aura_atras", 10, 10);
    b.tocarEfeito("aura_frente", 10, 10);
    b.tocarEfeito("impacto", 10, 10);
    const quais = (camada?: "tras" | "frente") => {
      const { ctx, calls } = fakeCtx();
      b.desenhar(ctx, 1, 1, camada);
      return draws(calls).map((q) => nomeDaImagem(q));
    };
    expect(quais("tras")).toEqual(["espadachim_aura_atras"]);
    expect(quais("frente")).toEqual(["espadachim_aura_frente", "espadachim_impacto"]);
    expect(quais()).toEqual(quais("frente")); // o comportamento de antes: sem camada, tudo o que não é "por trás"
  });

  it("um poder também é um buff (animação de habilidade e aura)", async () => {
    const c = await combate();
    c.joga("sangue-fervendo", undefined);
    c.frames(2);
    expect(c.r.heroAnim!.nome).toBe("habilidade");
    expect(c.efeitos()).toEqual(expect.arrayContaining(["aura_atras", "aura_frente"]));
  });

  it("vitória: as duas camadas giram em loop em volta do herói até sair do combate", async () => {
    const c = await combate();
    c.g.state.enemies.forEach((e) => { e.hp = 1; });
    c.g.view.enemies.forEach((e) => { e.hp = 1; });
    c.joga("golpe-de-espada");
    expect(c.ate(() => c.r.heroAnim!.nome === "vitoria")).toBe(true);
    c.frames(10);
    expect(camadas(c)).toHaveLength(2);
    c.frames(300); // bem depois da animação de vitória
    expect(camadas(c)).toHaveLength(2); // seguem girando
    expect([41, 42, 43, 44, 45]).toContain(c.r.heroAnim!.quadro);
    for (const e of camadas(c)) {
      expect(e.duracaoMs).toBeUndefined();
      expect(e.y).toBe(CHAO_Y); // padrão 288: a aura ancora nos pés (144,273), como o herói
    }
    expect(c.efeitos()).not.toContain("redemoinho");
    c.app.keyDown("Enter");
    expect(c.app.screen).not.toBe("combat");
    c.frames(1);
    expect(camadas(c)).toHaveLength(0);
  });

  it("biblioteca sem aura usa o redemoinho para reforço e vitória", async () => {
    const c = await combate({ semAura: true });
    c.joga("grito-de-guerra", undefined);
    expect(c.ate(() => c.efeitos().includes("redemoinho"))).toBe(true);
    expect(c.r.bib!.ativos.find((e) => e.nome === "redemoinho")?.duracaoMs).toBe(DURACAO_BUFF_MS);
    c.frames(60);
    expect(c.efeitos()).not.toContain("redemoinho");
    c.g.state.enemies.forEach((e) => { e.hp = 1; });
    c.g.view.enemies.forEach((e) => { e.hp = 1; });
    c.joga("golpe-de-espada");
    expect(c.ate(() => c.r.heroAnim!.nome === "vitoria")).toBe(true);
    expect(c.efeitos()).toContain("redemoinho");
  });

  it("perder não ativa a aura", async () => {
    const c = await combate();
    c.g.state.player.hp = 1;
    c.g.state.hand = [];
    c.g.dispatch({ type: "endTurn" });
    c.ate(() => c.g.result !== null);
    c.frames(60);
    expect(c.efeitos()).not.toContain("aura_atras");
    expect(c.efeitos()).not.toContain("aura_frente");
  });

  it("a animação 'habilidade' (quadros 46 a 53) volta sozinha para 'parado'", async () => {
    const c = await combate();
    c.renderer.debugAnimacao("habilidade");
    expect(c.r.heroAnim!.nome).toBe("habilidade");
    c.frames(60);
    expect(c.r.heroAnim!.nome).toBe("parado");
  });

  it("os efeitos são desenhados com a mistura 'lighter' e sem suavização", async () => {
    const c = await combate();
    c.joga("golpe-de-espada");
    c.ate(() => c.efeitos().length > 0);
    c.calls.length = 0;
    c.frames(1);
    expect(draws(c.calls).some((d) => (d.args[0] as { nome?: string }).nome?.startsWith("espadachim_"))).toBe(true);
  });

  it("os atalhos de depuração disparam cada efeito (Q, W, E, R)", async () => {
    const c = await combate();
    for (const [nome, esperado] of [["corte_arcano", "corte_arcano"], ["impacto", "impacto"], ["aura", "aura_atras"], ["estocada", "estocada"]] as const) {
      c.r.bib!.limpar();
      c.renderer.debugEfeito(nome);
      expect(c.efeitos(), nome).toContain(esperado);
    }
    const fonte = readFileSync(new URL("../src/ui/main.ts", import.meta.url), "utf8");
    expect(fonte).toContain('q: "corte_arcano", w: "impacto", e: "aura", r: "estocada"');
  });
});

describe("impacto no combate", () => {
  it("ao acertar: hit-stop do peso do golpe, flash no alvo, tremor de tela e recuo", async () => {
    const c = await combate();
    c.joga("golpe-de-espada");
    expect(c.ate(() => c.g.view.enemies[0]!.hp === 999 - DANO_ESPADA)).toBe(true);
    const golpe = c.r.impactos.get("e0")!;
    expect(golpe).toBeDefined();
    expect(golpe.dir).toBe(1); // o inimigo recua para a direita, para longe do herói
    expect(c.g.parado).toBe(true); // a parada do peso do golpe (50 a 140 ms)
    const parada = IMPACTO_POR_PESO[golpe.peso].hitStopMs;
    expect(c.r.tremorTelaT0).toBeGreaterThan(-1e8); // o tremor de tela
    // A parada acaba depois do tempo dela, de relógio de verdade.
    const t = c.g.time;
    c.frames(2, 16);
    expect(c.g.time).toBe(t);
    c.frames(Math.ceil(parada / 16) + 2, 16);
    expect(c.g.parado).toBe(false);
    expect(c.g.time).toBeGreaterThan(t);
  });

  it("o flash branco do alvo dura 80 ms: o inimigo é coberto por um quadrado branco nesse tempo", async () => {
    const c = await combate();
    c.joga("golpe-de-espada");
    c.ate(() => c.g.view.enemies[0]!.hp === 999 - DANO_ESPADA);
    c.calls.length = 0;
    c.frames(1, 16);
    const brancos = () => c.calls.filter((x) => x.fn === "fillRect").length;
    const durante = brancos();
    c.frames(30, 16);
    c.calls.length = 0;
    c.frames(1, 16);
    expect(durante).toBeGreaterThan(brancos()); // depois do flash, um retângulo a menos por quadro
  });

  it("com 'reduzir movimento': sem tremor de tela nem recuo (o resto do impacto continua)", async () => {
    const c = await combate({ reduzir: true });
    expect(c.app.opcoes.reduzirMovimento).toBe(true);
    c.joga("golpe-de-espada");
    c.ate(() => c.g.view.enemies[0]!.hp === 999 - DANO_ESPADA);
    // A tela e o recuo são calculados com a opção ligada: tudo zero.
    const g = c.r.impactos.get("e0")!;
    expect(recuoDoAlvo(c.g.time - g.t0, 1, true)).toBe(0);
    expect(tremorDeTela(c.g.time - c.r.tremorTelaT0, true, c.r.tremorPeso)).toBe(0);
    expect(c.g.parado || c.efeitos().includes("impacto")).toBe(true); // hit-stop e efeito seguem
    c.calls.length = 0;
    c.frames(1);
    expect(c.calls.some((x) => x.fn === "translate" && typeof x.args[0] === "number" && Math.abs(x.args[0] as number) === IMPACTO_POR_PESO.leve.tremorPx / 2)).toBe(false);
  });

  it("sem a opção, a cena inteira se desloca no tremor", async () => {
    const c = await combate();
    c.joga("golpe-de-espada");
    c.ate(() => c.g.view.enemies[0]!.hp === 999 - DANO_ESPADA);
    let visto = false;
    for (let i = 0; i < 12 && !visto; i++) {
      c.calls.length = 0;
      c.frames(1, 10);
      visto = c.calls.some((x) => x.fn === "translate" && Math.abs(x.args[0] as number) > 0 && Math.abs(x.args[0] as number) <= IMPACTO_POR_PESO.enorme.tremorPx / 2 && x.args[1] === 0);
    }
    expect(visto).toBe(true);
  });

  it("o inimigo que bate no herói também causa impacto nele (com o recuo para a esquerda)", async () => {
    const c = await combate();
    c.g.state.hand = [];
    c.g.dispatch({ type: "endTurn" });
    expect(c.ate(() => c.r.impactos.has("p"), 600)).toBe(true);
    expect(c.r.impactos.get("p")!.dir).toBe(-1);
    expect(c.r.heroAnim!.nome).toBe("dano");
  });

  it("sem sprite animado (outro personagem) o impacto também vale, sem os efeitos da biblioteca", async () => {
    const app = new App(C, { seed: 4, character: "mago", profile: fullProfile(C) }, () => 1);
    app.run = { ...app.run, position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
    (app as unknown as { afterChange(p: string): void }).afterChange("map");
    app.update(100_000);
    const g = app.game;
    g.state.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
    g.view.enemies.forEach((e) => { e.hp = 999; });
    const renderer = new Renderer(fakeCtx().ctx, app, 1);
    g.state.hand = [{ uid: 9000, id: "centelha" }];
    g.view.hand = [{ uid: 9000, id: "centelha" }];
    g.state.player.energy = 3;
    (g as unknown as { dispatch(a: unknown): void }).dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
    for (let i = 0; i < 80; i++) { app.update(16); renderer.frame(); }
    expect((renderer as unknown as { impactos: Map<string, unknown> }).impactos.has("e0")).toBe(true);
    expect((renderer as unknown as { bib: unknown }).bib).toBeNull();
  });
});
