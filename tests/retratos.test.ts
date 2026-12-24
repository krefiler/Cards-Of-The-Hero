import { fillTextJuntando } from "./helpers";
// Retratos do Espadachim Arcano: card da tela de seleção, rosto com expressões no HUD e ícones.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { fullProfile } from "../src/engine";
import { content as C } from "../src/data";
import { SPRITES } from "../src/render/catalogo";
import {
  DURACAO_ROSTO_DANO_MS, Retratos, carregarRetratos, expressaoAgora, limparCacheDeRetratos,
} from "../src/render/retratos";
import { limparCacheDeSprites, type DepsDeCarregamento, type Fonte } from "../src/render/sprites";
import { App } from "../src/ui/app";
import { SELECT_DETAIL, HERO, powerRect, characterTileRect } from "../src/ui/layout";
import { Renderer } from "../src/ui/render";
import { MemoryStore } from "../src/ui/storage";

const URL_RET = SPRITES["espadachim_arcano"]!.retratos!;
const PASTA = new URL("../public/assets/sprites/herois/espadachim_arcano/retratos/", import.meta.url);
const json = () => JSON.parse(readFileSync(new URL("espadachim_arcano_retratos.json", PASTA), "utf8"));
const tamanho = (nome: string) => {
  const b = readFileSync(new URL(nome, PASTA));
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};

/** Imagens de mentira com a medida das de verdade (lidas dos arquivos). */
function deps(over: Partial<DepsDeCarregamento> = {}) {
  const chamadas = { json: 0, imagens: [] as string[] };
  const d: DepsDeCarregamento = {
    json: async () => { chamadas.json++; return json(); },
    imagem: async (url) => {
      chamadas.imagens.push(url);
      const nome = url.split("/").pop()!;
      const t = tamanho(nome);
      return { width: t.w, height: t.h, nome } as unknown as Fonte;
    },
    ...over,
  };
  return { d, chamadas };
}

interface Chamada { fn: string; args: unknown[] }
function fakeCtx() {
  const calls: Chamada[] = [];
  const texts: string[] = [];
  const store: Record<string | symbol, unknown> = {};
  const ctx = new Proxy(store, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === "measureText") return (s: string) => ({ width: s.length * 6 });
      if (p === "fillText") return (s: string, x: number, y: number) => { fillTextJuntando(texts)(s, x, y); calls.push({ fn: "fillText", args: [s, x, y] }); };
      return (...args: unknown[]) => { calls.push({ fn: String(p), args }); };
    },
    set(t, p, v) { t[p] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls, texts, store };
}
const draws = (calls: Chamada[]) => calls.filter((c) => c.fn === "drawImage");
const imagemDe = (c: Chamada) => (c.args[0] as { nome?: string }).nome;

beforeEach(() => { limparCacheDeRetratos(); limparCacheDeSprites(); });

// ---------------------------------------------------------------- Arquivos

describe("arquivos dos retratos", () => {
  it("o JSON tem o card de seleção, as 3 expressões e os dois ícones", () => {
    expect(json()).toEqual({
      card_selecao: { arquivo: "espadachim_arcano_card_selecao_pixel.png", largura: 272, altura: 470 },
      expressoes: { arquivo: "espadachim_arcano_rosto_expressoes_pixel.png", frame: { largura: 96, altura: 96 }, quadros: { neutro: 0, dano: 1, vitoria: 2 } },
      icone: { "32": "espadachim_arcano_icone_pixel_32.png", "48": "espadachim_arcano_icone_pixel_48.png" },
      observacao: "O quadro 'neutro' das expressoes serve de retrato do HUD.",
    });
  });

  it("os arquivos citados existem e têm as medidas certas", () => {
    expect(tamanho("espadachim_arcano_rosto_expressoes_pixel.png")).toEqual({ w: 3 * 96, h: 96 });
    expect(tamanho("espadachim_arcano_rosto_expressoes_pixel_48.png")).toEqual({ w: 3 * 48, h: 48 }); // HUD de combate: 3 quadros de 48x48
    expect(tamanho("espadachim_arcano_icone_pixel_32.png")).toEqual({ w: 32, h: 32 });
    expect(tamanho("espadachim_arcano_icone_pixel_48.png")).toEqual({ w: 48, h: 48 });
    // O card em pixel art tem 272x470, as medidas do JSON; o jogo usa a medida real da imagem.
    expect(tamanho("espadachim_arcano_card_selecao_pixel.png")).toEqual({ w: 272, h: 470 });
    expect(json().card_selecao).toMatchObject({ largura: 272, altura: 470 });
  });

  it("só ficaram os arquivos que o JSON cita (mais o próprio JSON)", () => {
    const d = json();
    const citados = [d.card_selecao.arquivo, d.expressoes.arquivo, ...Object.values(d.icone) as string[], "espadachim_arcano_retratos.json", "espadachim_arcano_rosto_expressoes_pixel_48.png"].sort();
    // Cada PNG citado pode ter o par `_hd` (a arte em alta, que o jogo usa quando existe); fora isso, nada sobra.
    const comHd = citados.flatMap((a) => (a.endsWith(".png") ? [a, a.replace(/\.png$/, "_hd.png")] : [a]));
    const achados = readdirSync(PASTA).sort();
    expect(achados.filter((a) => !comHd.includes(a))).toEqual([]);
    expect(citados.filter((a) => !achados.includes(a))).toEqual([]);
    for (const velho of ["espadachim_arcano_card_original_953x1650.png", "espadachim_arcano_card_selecao.png", "espadachim_arcano_icone_32.png",
      "espadachim_arcano_rosto_48.png", "espadachim_arcano_rosto_96.png", "espadachim_arcano_rosto_expressoes.png", "espadachim_arcano_rosto_pixel_48.png"]) {
      expect(existsSync(new URL(velho, PASTA)), velho).toBe(false);
    }
  });
});

// ---------------------------------------------------------------- Carregador

describe("carregarRetratos", () => {
  it("lê o JSON e as 4 imagens (da pasta do JSON), uma vez só", async () => {
    const { d, chamadas } = deps();
    const a = await carregarRetratos(URL_RET, d);
    const b = await carregarRetratos(URL_RET, d);
    expect(chamadas.json).toBe(1);
    const pasta = URL_RET.slice(0, URL_RET.lastIndexOf("/") + 1);
    expect(chamadas.imagens.sort()).toEqual([
      "espadachim_arcano_card_selecao_pixel.png", "espadachim_arcano_icone_pixel_32.png", "espadachim_arcano_icone_pixel_48.png",
      "espadachim_arcano_rosto_expressoes_pixel.png",
    ].map((n) => pasta + n));
    expect(a).toBeInstanceOf(Retratos);
    expect(a.card).toEqual({ largura: 272, altura: 470 });
    expect(a.rosto).toEqual({ largura: 96, altura: 96 });
    expect(a.tamanhosDeIcone.sort()).toEqual(["32", "48"]);
    expect(b.quadroDe("dano")).toBe(1);
  });

  it("recusa JSON incompleto ou tira com menos quadros, e um erro não fica no cache", async () => {
    const mal = (patch: (j: Record<string, any>) => void) => { const j = json(); patch(j); return deps({ json: async () => j }).d; };
    await expect(carregarRetratos("/a/x.json", mal((j) => { delete j["card_selecao"]; }))).rejects.toThrow(/card_selecao/);
    await expect(carregarRetratos("/b/x.json", mal((j) => { delete j["expressoes"].quadros.vitoria; }))).rejects.toThrow(/vitoria/);
    await expect(carregarRetratos("/c/x.json", mal((j) => { j["icone"] = {}; }))).rejects.toThrow(/icone/);
    await expect(carregarRetratos("/d/x.json", deps({ imagem: async () => ({ width: 96, height: 96 } as unknown as Fonte) }).d)).rejects.toThrow(/quadros/);
    let falha = true;
    const { d } = deps({ json: async () => { if (falha) throw new Error("rede"); return json(); } });
    await expect(carregarRetratos("/e/x.json", d)).rejects.toThrow("rede");
    falha = false;
    await expect(carregarRetratos("/e/x.json", d)).resolves.toBeInstanceOf(Retratos);
  });
});

// ---------------------------------------------------------------- Desenho

describe("desenhar", () => {
  async function ret() {
    return carregarRetratos(URL_RET, deps().d);
  }

  it("o card sai sem suavização, em escala inteira, com a medida real (272x470 px = 136 x 235 unidades)", async () => {
    const r = await ret();
    const { ctx, calls, store } = fakeCtx();
    const t = r.desenharCard(ctx, 10, 20, 1, 2);
    const d = draws(calls)[0]!.args as number[];
    expect(imagemDe(draws(calls)[0]!)).toBe("espadachim_arcano_card_selecao_pixel.png");
    expect(d.slice(1, 5)).toEqual([0, 0, 272, 470]);
    expect(d.slice(5)).toEqual([10, 20, 136, 235]);
    expect(t).toEqual({ w: 136, h: 235 });
    expect(store["imageSmoothingEnabled"]).toBe(false);
    expect(calls.map((c) => c.fn)).toEqual(expect.arrayContaining(["save", "drawImage", "restore"]));
    // 2x dobra.
    const dois = fakeCtx();
    expect(r.desenharCard(dois.ctx, 0, 0, 2, 2)).toEqual({ w: 272, h: 470 });
  });

  it("o rosto: o quadro N da tira fica em x = N × 96, e mede 48 unidades (96 px)", async () => {
    const r = await ret();
    for (const [expr, n] of [["neutro", 0], ["dano", 1], ["vitoria", 2]] as const) {
      const { ctx, calls } = fakeCtx();
      const t = r.desenharRosto(ctx, expr, 100, 102, 1, 2);
      expect(draws(calls)[0]!.args.slice(1)).toEqual([n * 96, 0, 96, 96, 100, 102, 48, 48]);
      expect(t).toEqual({ w: 48, h: 48 });
    }
    expect(r.desenharRosto(fakeCtx().ctx, "dano", 0, 0, 1, 2)).toEqual({ w: 48, h: 48 });
    const menor = fakeCtx();
    // "Escala menor" só existe como o próprio pixel interno: a escala é sempre um inteiro >= 1.
    expect(() => r.desenharRosto(menor.ctx, "neutro", 0, 0, 0.5, 2)).toThrow(/inteiro/);
  });

  it("os ícones de 32 e 48 px", async () => {
    const r = await ret();
    const a = fakeCtx();
    expect(r.desenharIcone(a.ctx, "32", 5, 6, 1, 2)).toEqual({ w: 16, h: 16 });
    expect(imagemDe(draws(a.calls)[0]!)).toBe("espadachim_arcano_icone_pixel_32.png");
    const b = fakeCtx();
    expect(r.desenharIcone(b.ctx, "48", 5, 6, 1, 2)).toEqual({ w: 24, h: 24 });
    expect(imagemDe(draws(b.calls)[0]!)).toBe("espadachim_arcano_icone_pixel_48.png");
    expect(() => r.desenharIcone(a.ctx, "64" as never, 0, 0)).toThrow(/ícone/);
  });

  it("a posição vai para um pixel interno inteiro, e escala não inteira é recusada", async () => {
    const r = await ret();
    const { ctx, calls } = fakeCtx();
    r.desenharRosto(ctx, "neutro", 10.3, 20.1, 1, 2);
    expect((draws(calls)[0]!.args as number[]).slice(5, 7)).toEqual([10.5, 20]);
    for (const ruim of [1.5, 0, -1, Number.NaN]) expect(() => r.desenharCard(ctx, 0, 0, ruim, 2)).toThrow(/inteiro/);
  });
});

describe("expressaoAgora", () => {
  it("neutro por padrão, dano por ~600 ms depois de perder vida, vitória quando o combate acaba bem", () => {
    expect(DURACAO_ROSTO_DANO_MS).toBe(600);
    expect(expressaoAgora({ vitoria: false, morto: false, msDesdeODano: 1e9 })).toBe("neutro");
    expect(expressaoAgora({ vitoria: false, morto: false, msDesdeODano: 0 })).toBe("dano");
    expect(expressaoAgora({ vitoria: false, morto: false, msDesdeODano: 599 })).toBe("dano");
    expect(expressaoAgora({ vitoria: false, morto: false, msDesdeODano: 600 })).toBe("neutro");
    expect(expressaoAgora({ vitoria: false, morto: false, msDesdeODano: -5 })).toBe("neutro");
    expect(expressaoAgora({ vitoria: true, morto: false, msDesdeODano: 10 })).toBe("vitoria"); // vitória vence o dano
    expect(expressaoAgora({ vitoria: false, morto: true, msDesdeODano: 1e9 })).toBe("dano"); // derrota: fica no rosto de dor
  });
});

// ---------------------------------------------------------------- Nas telas

const retDeps = () => deps().d;

function tela() {
  const { ctx, calls, texts } = fakeCtx();
  return { ctx, calls, texts };
}

async function selecao() {
  const app = new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore(), profile: fullProfile(C) }, () => 9);
  app.pressTitle(app.titleButtons.findIndex((b) => b.id === "new"));
  app.keyDown("5"); // seleciona o Espadachim (o painel da direita mostra o card dele)
  const { ctx, calls, texts } = tela();
  const renderer = new Renderer(ctx, app, 1, undefined, undefined, (u, r) => carregarRetratos(u, retDeps(), r));
  const frame = () => { app.update(16); renderer.frame(); };
  frame();
  await new Promise((r) => setTimeout(r, 20));
  calls.length = 0;
  texts.length = 0;
  frame();
  return { app, renderer, calls, texts, frame };
}

describe("tela de seleção de herói", () => {
  it("sem o sprite animado, o herói grande à esquerda é o card em pixel art (1x), e o nome e a mecânica vêm do jogo", async () => {
    const s = await selecao();
    const cards = draws(s.calls).filter((c) => imagemDe(c) === "espadachim_arcano_card_selecao_pixel.png");
    expect(cards).toHaveLength(1);
    const d = cards[0]!.args as number[];
    expect(d.slice(1, 5)).toEqual([0, 0, 272, 470]); // a medida real, sem esticar
    expect([d[7], d[8]]).toEqual([68, 117.5]);
    // O card fica na área do herói (à esquerda do painel e abaixo da faixa de retratos), com os pés no chão.
    expect(d[5]! + d[7]!).toBeLessThanOrEqual(SELECT_DETAIL.x);
    expect(d[6]).toBeGreaterThanOrEqual(characterTileRect(0).y + characterTileRect(0).h);
    expect(Math.abs(d[6]! + d[8]! - 229)).toBeLessThanOrEqual(1);
    // Texto: nome da classe e mecânica, do jogo.
    const ch = C.characters["espadachim"]!;
    expect(s.texts).toContain(ch.name);
    expect(s.texts.some((t) => t.startsWith(ch.description!.slice(0, 12)))).toBe(true);
    expect(C.characters["espadachim"]!.description).toMatch(/Combo/);
    expect(s.texts).toEqual(expect.arrayContaining(["Baralho", "Talentos", "Feitos", "Baralho inicial"]));
  });

  it("os retratos da faixa usam o rosto de 48 px em 2x (96 px) dentro de quadrados de 48 unidades", async () => {
    const s = await selecao();
    const rostos = draws(s.calls).filter((c) => imagemDe(c) === "espadachim_arcano_rosto_expressoes_pixel_48.png");
    expect(rostos).toHaveLength(1); // só o Espadachim (o 5º retrato) tem esta tira
    const t = characterTileRect(4);
    expect((rostos[0]!.args as number[]).slice(5)).toEqual([t.x, t.y, 48, 48]); // 48 px de arte x 2 = 96 px = 48 unidades: o quadrado inteiro
  });

  it("enquanto os retratos não chegam (ou se falharem), a página é a de antes, sem imagens", async () => {
    const app = new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore(), profile: fullProfile(C) }, () => 9);
    app.pressTitle(app.titleButtons.findIndex((b) => b.id === "new"));
    const { ctx, calls, texts } = tela();
    const renderer = new Renderer(ctx, app, 1, undefined, undefined, () => Promise.reject(new Error("sem rede")));
    renderer.frame();
    await new Promise((r) => setTimeout(r, 20));
    renderer.frame();
    expect(draws(calls)).toHaveLength(0);
    expect(texts).toContain("Guerreiro"); // o painel do selecionado, sem imagem: faixa com o nome
    expect(texts).toContain("Baralho inicial");
  });
});

/** Carregamento de mentira que lê os arquivos reais de outra pasta de retratos (o JSON e o tamanho das imagens). */
function depsDaPasta(pasta: URL, arquivoJson: string): DepsDeCarregamento {
  return {
    json: async () => JSON.parse(readFileSync(new URL(arquivoJson, pasta), "utf8")),
    imagem: async (url) => {
      const nome = url.split("/").pop()!;
      const b = readFileSync(new URL(nome, pasta));
      return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), nome } as unknown as Fonte;
    },
  };
}

async function combate(personagem = "espadachim", arquivoDoRosto = "espadachim_arcano_rosto_expressoes_pixel_48.png", d: DepsDeCarregamento = retDeps()) {
  const app = new App(C, { seed: 4, character: personagem, profile: fullProfile(C) }, () => 1);
  app.run = { ...app.run, relics: [], position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
  (app as unknown as { afterChange(p: string): void }).afterChange("map");
  app.update(100_000);
  const g = app.game as unknown as {
    state: { hand: { uid: number; id: string }[]; player: { hp: number; energy: number }; enemies: { hp: number; maxHp: number }[] };
    view: { hand: unknown[]; enemies: { hp: number }[] }; result: string | null; dispatch(a: unknown): void;
  };
  g.state.enemies.forEach((e) => { e.hp = e.maxHp = 999; });
  g.view.enemies.forEach((e) => { e.hp = 999; });
  const { ctx, calls } = tela();
  const renderer = new Renderer(ctx, app, 1, undefined, undefined, (u, r) => carregarRetratos(u, d, r));
  const frames = (n: number, ms = 16) => { for (let i = 0; i < n; i++) { app.update(ms); renderer.frame(); } };
  frames(1);
  await new Promise((r) => setTimeout(r, 20));
  frames(1);
  /** A expressão desenhada no último quadro (0 neutro, 1 dano, 2 vitória), ou -1 se não há rosto. */
  const rosto = (): number => {
    calls.length = 0;
    frames(1, 1);
    const d = draws(calls).find((c) => imagemDe(c) === arquivoDoRosto);
    return d ? (d.args[1] as number) / 48 : -1;
  };
  return { app, g, renderer, calls, frames, rosto };
}

describe("HUD de combate: o rosto do Necromante", () => {
  it("o Necromante mostra o rosto neutro no canto, como os outros heróis", async () => {
    const c = await combate("necromante", "necromante_rosto_expressoes_pixel_48.png", depsDaPasta(new URL("../public/assets/sprites/herois/necromante/retratos/", import.meta.url), "necromante_retratos.json"));
    expect(c.rosto()).toBe(0);
  });
});

describe("HUD de combate: o rosto no canto superior esquerdo", () => {
  it("fica no canto de cima à esquerda, a 8 px da borda, 48x48 em 1x, com moldura de 2 px; o 96 não é mais usado", async () => {
    const c = await combate();
    expect(c.rosto()).toBe(0); // neutro por padrão
    const imagens = draws(c.calls).map(imagemDe);
    expect(imagens).not.toContain("espadachim_arcano_rosto_expressoes_pixel.png"); // a tira de 96 só serve para outras telas
    const d = draws(c.calls).find((x) => imagemDe(x) === "espadachim_arcano_rosto_expressoes_pixel_48.png")!.args as number[];
    expect(d.slice(1, 5)).toEqual([0, 0, 48, 48]); // quadro neutro da tira de 48x48
    expect(d.slice(5)).toEqual([10.5, 7.5, 24, 24]); // 48 px sem escala (1x): 24 unidades de 2 px; a moldura de 2 px começa em 4 unidades = 8 px
    const r = c.renderer.rostoRect();
    expect([r.x, r.y, r.w, r.h]).toEqual([10.5, 7.5, 24, 24]);
    const moldura = c.calls.filter((x) => x.fn === "fillRect" && x.args[0] === 6.5 && x.args[1] === 3.5 && x.args[2] === 32 && x.args[3] === 32);
    expect(moldura).toHaveLength(1); // 2 px de cada lado em volta do rosto
    // Nada de rosto perto da barra de vida do herói.
    expect(r.x + r.w).toBeLessThan(HERO.x);
    expect(r.y + r.h).toBeLessThan(HERO.y);
  });

  it("empurra o texto do turno para a direita do rosto e os poderes ficam à direita do herói", async () => {
    const c = await combate();
    c.rosto(); // limpa as chamadas e desenha um quadro já com os retratos carregados
    const r = c.renderer.rostoRect();
    // O texto é desenhado caractere a caractere: o "T" de "Turno" é o que vem antes de "u", "r", "n", "o".
    const letras = c.calls.filter((x) => x.fn === "fillText");
    const turno = letras.filter((x, i) => x.args[0] === "T" && "urno".split("").every((ch, k) => letras[i + 1 + k]?.args[0] === ch));
    expect(turno.length).toBeGreaterThan(0);
    for (const t of turno) expect(t.args[1] as number).toBeGreaterThan(r.x + r.w + 1); // depois da moldura do rosto
    // Sem a faixa de cima: o ouro é um número junto da energia (não mais "Ouro N" no centro).
    expect(letras.some((x, i) => x.args[0] === "O" && "uro".split("").every((ch, k) => letras[i + 1 + k]?.args[0] === ch))).toBe(false);
    expect(powerRect(0).x).toBeGreaterThan(r.x + r.w + 1); // os poderes ficam à direita do herói, longe do rosto
  });

  it("dano: o rosto de dor por ~600 ms depois de perder vida, e volta ao neutro", async () => {
    const c = await combate();
    expect(c.rosto()).toBe(0);
    c.g.state.hand = [];
    c.g.dispatch({ type: "endTurn" });
    let viuDano = false;
    for (let i = 0; i < 400 && !viuDano; i++) { c.frames(1, 16); viuDano = c.rosto() === 1; }
    expect(viuDano).toBe(true);
    c.frames(60, 16); // ~1 s
    expect(c.rosto()).toBe(0);
  });

  it("vitória: o rosto de vitória quando o combate acaba, e fica até sair do combate", async () => {
    const c = await combate();
    c.g.state.enemies.forEach((e) => { e.hp = 1; });
    c.g.view.enemies.forEach((e) => { e.hp = 1; });
    c.g.state.hand = [{ uid: 9000, id: "golpe-de-espada" }];
    c.g.view.hand = [{ uid: 9000, id: "golpe-de-espada" }];
    c.g.state.player.energy = 3;
    c.g.dispatch({ type: "playCard", handIndex: 0, targetIndex: 0 });
    for (let i = 0; i < 400 && c.rosto() !== 2; i++) c.frames(1, 16);
    expect(c.rosto()).toBe(2);
    c.frames(200, 16);
    expect(c.rosto()).toBe(2);
  });

  it("outros personagens não têm rosto no HUD", async () => {
    const app = new App(C, { seed: 4, character: "mago", profile: fullProfile(C) }, () => 1);
    app.run = { ...app.run, position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
    (app as unknown as { afterChange(p: string): void }).afterChange("map");
    app.update(100_000);
    const { ctx, calls } = tela();
    const renderer = new Renderer(ctx, app, 1, undefined, undefined, (u, r) => carregarRetratos(u, retDeps(), r));
    renderer.frame();
    await new Promise((r) => setTimeout(r, 20));
    renderer.frame();
    expect(draws(calls).some((x) => imagemDe(x)?.startsWith("espadachim_arcano_rosto_expressoes"))).toBe(false);
  });
});

describe("ícone do herói em listas e menus", () => {
  it("a tela de personagem mostra o retrato do Espadachim na grade", async () => {
    const app = new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore(), profile: fullProfile(C) }, () => 9);
    app.pressTitle(app.titleButtons.findIndex((b) => b.id === "characters"));
    const { ctx, calls } = tela();
    const renderer = new Renderer(ctx, app, 1, undefined, undefined, (u, r) => carregarRetratos(u, retDeps(), r));
    renderer.frame();
    await new Promise((r) => setTimeout(r, 20));
    calls.length = 0;
    renderer.frame();
    const retratos = draws(calls).filter((c) => (imagemDe(c) ?? "").startsWith("espadachim_arcano"));
    expect(retratos.length).toBeGreaterThanOrEqual(1);
  });

  it("o resumo da run mostra o herói em tamanho grande, sem o ícone de 48 px", async () => {
    const app = new App(C, { seed: 7, character: "guerreiro", chooseCharacter: true, title: true, storage: new MemoryStore(), profile: fullProfile(C) }, () => 9);
    app.pressTitle(app.titleButtons.findIndex((b) => b.id === "new"));
    app.keyDown("5");
    app.keyDown("Enter");
    app.pressTitle(app.titleButtons.findIndex((b) => b.id === "abandon"));
    app.pressTitle(app.titleButtons.findIndex((b) => b.id === "abandon"));
    expect(app.screen).toBe("summary");
    const { ctx, calls } = tela();
    const renderer = new Renderer(ctx, app, 1, undefined, undefined, (u, r) => carregarRetratos(u, retDeps(), r));
    renderer.frame();
    await new Promise((r) => setTimeout(r, 20));
    calls.length = 0;
    renderer.frame();
    const icones = draws(calls).filter((c) => imagemDe(c) === "espadachim_arcano_icone_pixel_48.png");
    expect(icones).toHaveLength(0);
  });
});
