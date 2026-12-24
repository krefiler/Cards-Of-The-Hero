import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { content } from "../src/data";
import { SPRITES } from "../src/render/catalogo";
import { nomeDoGelo, EFEITOS_NOS_PES_288, pesDoQuadro, PES_288 } from "../src/render/efeitos";

/**
 * Todo efeito que o código chama pelo nome precisa existir no JSON da biblioteca do herói, com o PNG no disco e quadros que caibam na folha.
 * O código chama os efeitos "se a biblioteca tiver" (`bib.nomes.includes(...)`): um nome que falta não dá erro, o efeito só nunca aparece
 * (foi assim com os cristais do Congelado). Por isso a conferência é aqui.
 */
const RAIZ = new URL("../public", import.meta.url).pathname;
interface Def { arquivo: string; quadros: number[]; fps: number; loop: boolean; frame?: { largura: number; altura: number }; apoio?: string }
interface Lib { frame?: { largura: number; altura: number }; efeitos: Record<string, Def> }
const lerLib = (url: string): Lib => JSON.parse(readFileSync(RAIZ + url, "utf8"));
const larguraDoPng = (url: string): number => readFileSync(RAIZ + url).readUInt32BE(16);
const pastaDe = (url: string) => url.slice(0, url.lastIndexOf("/") + 1);

/**
 * Nomes que o código chama sem vir de uma carta (eventos de `view.ts`, status e animações do `render.ts`), por herói: o que cada herói
 * dispara. `bib.nomes.includes` os torna opcionais no código; aqui eles passam a ser obrigatórios para quem os dispara.
 */
const DISPAROS_FIXOS: Record<string, string[]> = {
  mago: ["congelado_p", "congelado_m", "congelado_g", "reacao_vapor", "reacao_explosao", "reacao_estilhaco", "ressonancia"],
  elfa: ["marca", "mira"],
  assassino: ["sangue", "esquiva", "emboscada"],
  guardiao: ["lancas_raiz"],
  alquimista: ["sublimar"],
  bruxa_astral: ["troca_fase"],
};

/**
 * O que falta hoje na arte e está avisado ao autor dela (herói → nomes). O teste exige que a lista esteja certa nos dois sentidos: nome daqui
 * que a biblioteca passa a ter faz o teste falhar (tire-o da lista), e nome novo que falta e não está aqui também.
 */
const LACUNAS_CONHECIDAS: Record<string, string[]> = {
  alquimista: ["cura"], // as cartas de cura dele disparam "cura", e a biblioteca do Alquimista não tem
  necromante: ["cura"], // idem
};

/** Nomes que as cartas do herói pedem (`efeito` e `efeitoAlvos`), com o que o código troca quando a biblioteca não os tem. */
const TROCAS: Record<string, string> = { raio_lunar: "projetil_estelar" };
function pedidosPelasCartas(id: string): string[] {
  const nomes = new Set<string>();
  for (const c of Object.values(content.cards)) {
    if (c.character !== id) continue;
    for (const n of [c.efeito, c.efeitoAlvos]) if (n) nomes.add(TROCAS[n] ?? n);
    if (c.effects.some((e) => e.type === "heal" || e.type === "healAllies")) nomes.add("cura"); // cura: o evento "heal" toca o efeito "cura" no herói
  }
  return [...nomes].sort();
}

const herois = Object.values(content.characters).flatMap((c) => {
  const lib = c.spriteAnimado ? SPRITES[c.spriteAnimado]?.efeitos : undefined;
  return lib ? [{ id: c.id, sprite: c.spriteAnimado!, url: lib }] : [];
});

describe("os efeitos que o código chama existem na biblioteca de cada herói", () => {
  it("há herói com biblioteca de efeitos para conferir", () => {
    expect(herois.length).toBeGreaterThanOrEqual(9);
  });

  for (const h of herois) {
    describe(h.id, () => {
      const lib = lerLib(h.url);
      const pasta = pastaDe(h.url);

      it("todo efeito pedido pelas cartas e pelos eventos está no JSON", () => {
        const pedidos = [...new Set([...pedidosPelasCartas(h.id), ...(DISPAROS_FIXOS[h.id] ?? [])])].sort();
        const faltam = pedidos.filter((n) => !(n in lib.efeitos));
        expect(faltam, `${h.id} (${h.url}) não tem: ${faltam.join(", ")}`).toEqual(LACUNAS_CONHECIDAS[h.id] ?? []);
      });

      it("cada efeito do JSON tem o PNG no disco e os quadros cabem na folha", () => {
        for (const [nome, e] of Object.entries(lib.efeitos)) {
          const f = e.frame ?? lib.frame!;
          expect(existsSync(RAIZ + pasta + e.arquivo), `${nome}: falta ${e.arquivo}`).toBe(true);
          const quadrosDaFolha = Math.floor(larguraDoPng(pasta + e.arquivo) / f.largura);
          expect(Math.max(...e.quadros) + 1, `${nome}: usa o quadro ${Math.max(...e.quadros)}, a folha tem ${quadrosDaFolha}`).toBeLessThanOrEqual(quadrosDaFolha);
          expect(e.quadros.length, `${nome}: ${e.quadros.length} quadros no JSON, ${quadrosDaFolha} na folha`).toBe(quadrosDaFolha);
        }
      });
    });
  }
});

describe("os cristais do Congelado", () => {
  const maga = lerLib(SPRITES["maga"]!.efeitos!);
  it("p e m são de 288 e g é de 384, 8 quadros a 8 fps em loop, apoiados nos pés", () => {
    for (const [n, lado] of [["congelado_p", 288], ["congelado_m", 288], ["congelado_g", 384]] as const) {
      const e = maga.efeitos[n]!;
      expect(e.frame, n).toEqual({ largura: lado, altura: lado });
      expect(e.quadros, n).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
      expect([e.fps, e.loop, e.apoio], n).toEqual([8, true, "pes"]);
      expect(existsSync(RAIZ + pastaDe(SPRITES["maga"]!.efeitos!) + e.arquivo.replace(".png", "_hd.png")), `${n}: falta o _hd`).toBe(true);
    }
  });
  it("o nome do gelo de cada tamanho de corpo existe na biblioteca da Maga", () => {
    for (const [alt, chefe] of [[80, false], [200, false], [300, false], [100, true]] as const) expect(maga.efeitos[nomeDoGelo(alt, chefe)]).toBeDefined();
  });
  it("a âncora sai do tamanho do quadro: 288 → (144, 273), 384 → (192, 369)", () => {
    expect(pesDoQuadro({ largura: 288, altura: 288 })).toEqual({ x: 144, y: 273 });
    expect(pesDoQuadro({ largura: 384, altura: 384 })).toEqual({ x: 192, y: 369 });
    expect(PES_288).toEqual({ x: 144, y: 273 });
    for (const n of ["congelado_p", "congelado_m", "congelado_g"]) expect(EFEITOS_NOS_PES_288.has(n)).toBe(true);
  });
});

// ---------------------------------------------------------------- Desenho dos cristais
import { carregarEfeitos, limparCacheDeEfeitos, SAIDA_DO_EFEITO_MS } from "../src/render/efeitos";

type Deps = NonNullable<Parameters<typeof carregarEfeitos>[1]>;
const depsReais = (semHd = false): Deps => ({
  json: async (url: string) => lerLib(url),
  imagem: async (url: string) => {
    if (semHd && url.includes("_hd")) throw new Error("sem arquivo");
    const b = readFileSync(RAIZ + url);
    return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), url } as never;
  },
}) as never;
function ctxFalso() {
  const chamadas: { fn: string; args: unknown[] }[] = [];
  const guardado: Record<string | symbol, unknown> = {};
  const ctx = new Proxy(guardado, {
    get(t, p) { if (p in t) return t[p]; return (...args: unknown[]) => { chamadas.push({ fn: String(p), args }); }; },
    set(t, p, v) { t[p] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, chamadas };
}
const desenhos = (c: { fn: string }[]) => c.filter((x) => x.fn === "drawImage") as { fn: string; args: number[] }[];

describe("o desenho dos cristais do Congelado", () => {
  const url = SPRITES["maga"]!.efeitos!;

  it("a origem sai do tamanho do quadro: p e m em (144, 273), g em (192, 369)", async () => {
    const b = await carregarEfeitos(url, depsReais());
    for (const n of ["congelado_p", "congelado_m", "congelado_g"]) b.tocarEfeito(n, 100, 200);
    expect(b.ativos.map((e) => e.origem)).toEqual([{ x: 144, y: 273 }, { x: 144, y: 273 }, { x: 192, y: 369 }]);
  });

  it("o grande cai com os pés no ponto: o quadro de 384 desenha de (-192, -369), sem 48 px para o lado nem 96 para baixo", async () => {
    const b = await carregarEfeitos(url, depsReais());
    b.tocarEfeito("congelado_g", 100, 200);
    const { ctx, chamadas } = ctxFalso();
    b.desenhar(ctx, 1, 1, "frente", { livre: true, pixelFisico: 1 });
    const d = desenhos(chamadas)[0]!.args;
    expect(d.slice(5)).toEqual([-192, -369, 384, 384]);
  });

  it("entra crescendo do chão em 0,25 s (a altura de 0 a inteira, os pés parados) e depois fica inteiro", async () => {
    const b = await carregarEfeitos(url, depsReais(true));
    b.tocarEfeito("congelado_p", 100, 200, { duracaoMs: 600_000, entradaMs: 250 });
    const alturaEm = (ms: number) => {
      const novo = ctxFalso();
      b.desenhar(novo.ctx, 1, 1, "frente", { livre: true, pixelFisico: 1 });
      const a = desenhos(novo.chamadas)[0]!.args;
      return { y: a[6]!, h: a[8]!, base: a[6]! + a[8]!, ms };
    };
    const t0 = alturaEm(0);
    b.atualizar(125);
    const meio = alturaEm(125);
    b.atualizar(125);
    const fim = alturaEm(250);
    expect(t0.h).toBeLessThan(meio.h);
    expect(meio.h).toBeLessThan(fim.h);
    expect(fim.h).toBe(288);
    expect(fim.y).toBe(-273);
    for (const x of [meio, fim]) expect(x.y / x.h).toBeCloseTo(-273 / 288, 1); // a linha dos pés (y = 0) não sai do lugar: a altura só cresce a partir dela
    expect(t0.y).toBeLessThanOrEqual(0);
  });

  it("sair(): encolhe e apaga em SAIDA_DO_EFEITO_MS e então some", async () => {
    const b = await carregarEfeitos(url, depsReais(true));
    const e = b.tocarEfeito("congelado_p", 100, 200, { duracaoMs: 600_000 });
    e.sair();
    b.atualizar(SAIDA_DO_EFEITO_MS / 2);
    const { ctx, chamadas } = ctxFalso();
    const guardado = ctx as unknown as Record<string, unknown>;
    b.desenhar(ctx, 1, 1, "frente", { livre: true, pixelFisico: 1 });
    expect(desenhos(chamadas)[0]!.args[8]).toBeLessThan(288);
    expect(guardado["globalAlpha"]).toBeLessThan(1);
    b.atualizar(SAIDA_DO_EFEITO_MS);
    expect(b.ativos).toHaveLength(0);
  });

  it("o efeito de um inimigo só sai na vez dele (depois do sprite, antes da barra), nunca na passada geral", async () => {
    const b = await carregarEfeitos(url, depsReais(true));
    b.tocarEfeito("congelado_p", 100, 200, { duracaoMs: 600_000, inimigo: 7 });
    const geral = ctxFalso();
    b.desenhar(geral.ctx, 1, 1, "frente", { livre: true, pixelFisico: 1 });
    expect(desenhos(geral.chamadas)).toHaveLength(0);
    const outro = ctxFalso();
    b.desenhar(outro.ctx, 1, 1, "frente", { livre: true, pixelFisico: 1, inimigo: 8 });
    expect(desenhos(outro.chamadas)).toHaveLength(0);
    const dele = ctxFalso();
    b.desenhar(dele.ctx, 1, 1, "frente", { livre: true, pixelFisico: 1, inimigo: 7 });
    expect(desenhos(dele.chamadas)).toHaveLength(1);
  });

  it("usa o _hd quando a tela dá 2 pixels por pixel da arte, e o normal quando não (ou quando o _hd não existe)", async () => {
    const b = await carregarEfeitos(url, depsReais());
    b.tocarEfeito("congelado_p", 100, 200);
    const grande = ctxFalso(), pequena = ctxFalso();
    b.desenhar(grande.ctx, 1, 1, "frente", { livre: true, pixelFisico: 2 }); // 2 px de tela por pixel da arte
    b.desenhar(pequena.ctx, 1, 1, "frente", { livre: true, pixelFisico: 1 });
    const g = desenhos(grande.chamadas)[0]!.args as unknown as [{ url: string }, number, number, number, number, ...number[]];
    const p = desenhos(pequena.chamadas)[0]!.args as unknown as [{ url: string }, number, number, number, number, ...number[]];
    expect(g[0].url).toMatch(/congelado_p_hd\.png$/);
    expect([g[3], g[4]]).toEqual([576, 576]); // o quadro do _hd tem o dobro
    expect(p[0].url).toMatch(/congelado_p\.png$/);
    expect([p[3], p[4]]).toEqual([288, 288]);
    limparCacheDeEfeitos();
    const semHd = await carregarEfeitos(url, depsReais(true));
    semHd.tocarEfeito("congelado_p", 100, 200);
    const s = ctxFalso();
    semHd.desenhar(s.ctx, 1, 1, "frente", { livre: true, pixelFisico: 2 });
    expect((desenhos(s.chamadas)[0]!.args as unknown as [{ url: string }])[0].url).toMatch(/congelado_p\.png$/);
  });
});
