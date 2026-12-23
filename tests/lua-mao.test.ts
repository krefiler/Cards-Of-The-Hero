import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  carregarLuaDaMao, desenharLuaNaMao, flutuacaoDaLua, pontoDaLua, posicoesDaOrbita, quadroDaLua, tiraDaFase, transicaoDaLua,
  LUA_QUADRO_PX, TROCA_DA_LUA_MS, type LuaDaMao, type OpcoesDaLua,
} from "../src/render/lua-mao";
import { SPRITES, alternativaDe, carregarComAlternativa } from "../src/render/catalogo";

const RAIZ = new URL("../public", import.meta.url).pathname;

const tira = (nome: string) => ({ width: 6 * LUA_QUADRO_PX, height: LUA_QUADRO_PX, nome }) as never;
const lua = (visivel = true): LuaDaMao => ({
  pontos: [{ x: 200, y: 80, visivel }, { x: 210, y: 90, visivel: true }, { x: 0, y: 0, visivel: false }],
  tiras: [tira("crescente"), tira("cheia"), tira("minguante")],
});

function ctxFalso() {
  const chamadas: { img: { nome?: string }; args: number[]; alfa: number }[] = [];
  const ctx = {
    globalAlpha: 1, imageSmoothingEnabled: true,
    save() {}, restore() {},
    drawImage(img: { nome?: string }, ...args: number[]) { chamadas.push({ img, args, alfa: ctx.globalAlpha }); },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, chamadas };
}

const base: OpcoesDaLua = { escala: 1, pixelsPorUnidade: 2, pixelFisico: 2, ancora: { x: 144, y: 273 }, quadro: 0, tempoMs: 0, fase: 1 };

describe("a lua na mão da Bruxa", () => {
  it("desenha a tira da fase atual, no ponto do quadro, 1:1 (64 px de arte = 32 unidades)", () => {
    for (const [fase, nome] of [[0, "crescente"], [1, "cheia"], [2, "minguante"]] as const) {
      const { ctx, chamadas } = ctxFalso();
      expect(desenharLuaNaMao(ctx, lua(), 100, 200, { ...base, fase })).toBe(1);
      expect(chamadas).toHaveLength(1);
      expect(chamadas[0]!.img.nome).toBe(nome);
      const [sx, sy, sw, sh, dx, dy, dw, dh] = chamadas[0]!.args;
      expect([sx, sy, sw, sh]).toEqual([0, 0, 64, 64]); // o primeiro quadro da tira
      expect([dw, dh]).toEqual([32, 32]);
      // centro = chão + (ponto - âncora) em pixels da arte (÷2 por unidade): x 100 + 56/2, y 200 + (80-273)/2
      expect(dx! + 16).toBeCloseTo(100 + (200 - 144) / 2, 5);
      expect(dy! + 16).toBeCloseTo(200 + (80 - 273) / 2, 5);
    }
    expect(tiraDaFase(lua(), 0)).toMatchObject({ nome: "crescente" });
    expect(tiraDaFase(lua(), 7)).toMatchObject({ nome: "cheia" }); // fase desconhecida cai na cheia
  });

  it("segue a mão: outro quadro, outro ponto", () => {
    const { ctx, chamadas } = ctxFalso();
    desenharLuaNaMao(ctx, lua(), 100, 200, { ...base, quadro: 1 });
    expect(chamadas[0]!.args[4]! + 16).toBeCloseTo(100 + (210 - 144) / 2, 5);
  });

  it("visivel = false (ou um quadro sem ponto) não desenha nada", () => {
    for (const quadro of [2, 99]) {
      const { ctx, chamadas } = ctxFalso();
      expect(desenharLuaNaMao(ctx, lua(), 100, 200, { ...base, quadro })).toBe(0);
      expect(chamadas).toHaveLength(0);
    }
    const { ctx, chamadas } = ctxFalso();
    expect(desenharLuaNaMao(ctx, lua(false), 100, 200, base)).toBe(0);
    expect(chamadas).toHaveLength(0);
    expect(pontoDaLua(lua(), 2)).toBeUndefined();
    expect(pontoDaLua(lua(), 0)).toEqual({ x: 200, y: 80, visivel: true });
  });

  it("o brilho anda pelos 6 quadros da tira; a flutuação é de 1 a 2 px e some com Reduzir movimento", () => {
    expect([0, 125, 250, 750, 1000].map((t) => quadroDaLua(t))).toEqual([0, 1, 2, 0, 2]);
    expect(quadroDaLua(500, true)).toBe(0);
    const f = Array.from({ length: 40 }, (_, i) => flutuacaoDaLua(i * 100));
    expect(Math.max(...f)).toBeLessThanOrEqual(2);
    expect(Math.min(...f)).toBeGreaterThanOrEqual(-2);
    expect(new Set(f).size).toBeGreaterThan(1);
    expect(Array.from({ length: 40 }, (_, i) => flutuacaoDaLua(i * 100, true)).every((v) => v === 0)).toBe(true);
  });

  it("troca de fase: a antiga some e a nova aparece em ~0,3 s; com Reduzir movimento, troca direta", () => {
    expect(transicaoDaLua(null, 1, 0)).toEqual([{ fase: 1, alfa: 1 }]);
    expect(transicaoDaLua(0, 1, 0)).toEqual([{ fase: 0, alfa: 1 }, { fase: 1, alfa: 0 }]);
    const meio = transicaoDaLua(0, 1, TROCA_DA_LUA_MS / 2);
    expect(meio[0]).toEqual({ fase: 0, alfa: 0.5 });
    expect(meio[1]).toEqual({ fase: 1, alfa: 0.5 });
    expect(transicaoDaLua(0, 1, TROCA_DA_LUA_MS)).toEqual([{ fase: 1, alfa: 1 }]);
    expect(transicaoDaLua(0, 1, 50, true)).toEqual([{ fase: 1, alfa: 1 }]);
    // no desenho: as duas luas, cada uma com a sua opacidade
    const { ctx, chamadas } = ctxFalso();
    expect(desenharLuaNaMao(ctx, lua(), 100, 200, { ...base, fase: 2, de: 1, desdeMs: 1000, tempoMs: 1150 })).toBe(2);
    expect(chamadas.map((c) => [c.img.nome, c.alfa])).toEqual([["cheia", 0.5], ["minguante", 0.5]]);
  });

  it("Eclipse Total: no lugar da lua grande, as 3 luas menores (uma de cada fase) orbitando a mão", () => {
    const { ctx, chamadas } = ctxFalso();
    expect(desenharLuaNaMao(ctx, lua(), 100, 200, { ...base, eclipse: true, tempoMs: 700 })).toBe(3);
    expect(chamadas.map((c) => c.img.nome).sort()).toEqual(["cheia", "crescente", "minguante"]);
    for (const c of chamadas) expect([c.args[6], c.args[7]]).toEqual([16, 16]); // metade da lua grande
    const a = posicoesDaOrbita(0), b = posicoesDaOrbita(900);
    expect(a).not.toEqual(b); // gira
    expect(posicoesDaOrbita(0, true)).toEqual(posicoesDaOrbita(1234, true)); // parada com Reduzir movimento
  });

  it("o clarão de dano e o contorno incluem a lua (silhueta branca / da cor do contorno), 8 direções no contorno", () => {
    const pintadas: string[] = [];
    const criarCanvas = () => {
      const g = { clearRect() {}, drawImage() {}, fillRect() {}, set fillStyle(v: string) { pintadas.push(v); }, globalCompositeOperation: "source-over" };
      return { width: 64, height: 64, nome: "silhueta", getContext: () => g } as never;
    };
    const a = ctxFalso();
    desenharLuaNaMao(a.ctx, lua(), 100, 200, { ...base, flash: true, criarCanvas });
    expect(pintadas).toContain("#ffffff");
    expect(a.chamadas.map((c) => c.img.nome)).toEqual(["silhueta"]); // no lugar da lua colorida
    const b = ctxFalso();
    desenharLuaNaMao(b.ctx, lua(), 100, 200, { ...base, contorno: { cor: "#ffcd75", px: 1 }, criarCanvas });
    expect(pintadas).toContain("#ffcd75");
    expect(b.chamadas).toHaveLength(9); // 8 deslocamentos + a lua
  });

  it("sem arquivos, nada quebra: carregarLuaDaMao devolve null (JSON ausente, tira ausente ou curta, JSON inválido)", async () => {
    const ok = { json: async () => [{ x: 1, y: 2, visivel: true }], imagem: async () => tira("x") };
    expect(await carregarLuaDaMao("/lua.json", "/lua/", ok as never)).not.toBeNull();
    expect(await carregarLuaDaMao("/lua.json", "/lua/", { ...ok, json: async () => { throw new Error("404"); } } as never)).toBeNull();
    expect(await carregarLuaDaMao("/lua.json", "/lua/", { ...ok, imagem: async () => { throw new Error("404"); } } as never)).toBeNull();
    expect(await carregarLuaDaMao("/lua.json", "/lua/", { ...ok, imagem: async () => ({ width: 64, height: 64 }) } as never)).toBeNull();
    expect(await carregarLuaDaMao("/lua.json", "/lua/", { ...ok, json: async () => ({ nao: "lista" }) } as never)).toBeNull();
    expect(await carregarLuaDaMao("/lua.json", "/lua/", { ...ok, json: async () => [{ x: 1 }] } as never)).toBeNull();
  });

  it("os arquivos reais da lua: 54 pontos (um por quadro da folha), 3 tiras de 6 quadros de 64x64, o catálogo aponta para eles", async () => {
    const c = SPRITES["bruxa_astral"]!.luaNaMao!;
    const png = (n: string) => { const b = readFileSync(`${RAIZ}${c.pasta}${n}.png`); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
    const l = await carregarLuaDaMao(c.json, c.pasta, { json: async (u: string) => JSON.parse(readFileSync(RAIZ + u, "utf8")), imagem: async (u: string) => { const b = readFileSync(RAIZ + u); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) } as never; } });
    expect(l).not.toBeNull();
    expect(l!.pontos).toHaveLength(54);
    for (const n of ["lua_crescente", "lua_cheia", "lua_minguante"]) expect(png(n)).toEqual({ width: 384, height: 64 });
    const folha = JSON.parse(readFileSync(`${RAIZ}${SPRITES["bruxa_astral"]!.folha}`, "utf8"));
    const maior = Math.max(...Object.values<{ quadros: number[] }>(folha.animacoes).flatMap((a) => a.quadros));
    expect(l!.pontos.length).toBeGreaterThan(maior);
    expect(l!.pontos.some((p) => p.visivel)).toBe(true);
    expect(l!.pontos.some((p) => !p.visivel)).toBe(true);
  });
});

describe("arquivos novos que faltam: vale o conjunto de antes, sem erro", () => {
  it("o catálogo guarda a folha e os efeitos de antes, e alternativaDe os acha", () => {
    const b = SPRITES["bruxa_astral"]!;
    expect(b.folha).toMatch(/bruxa_astral_288_v3\.json$/);
    expect(b.efeitos).toMatch(/efeitos\/288\/bruxa_astral_efeitos_288\.json$/);
    expect(alternativaDe(b.folha)).toMatch(/bruxa_astral_288_v2\.json$/);
    expect(alternativaDe(b.efeitos)).toMatch(/efeitos\/bruxa_astral_efeitos\.json$/);
    expect(alternativaDe(SPRITES["maga"]!.folha)).toBeUndefined();
  });

  it("carregarComAlternativa: usa o novo; se falhar, o de antes; se os dois falharem, o erro", async () => {
    const b = SPRITES["bruxa_astral"]!;
    const pedidos: string[] = [];
    expect(await carregarComAlternativa(b.folha, async (u) => { pedidos.push(u); return u; })).toBe(b.folha);
    expect(pedidos).toEqual([b.folha]);
    pedidos.length = 0;
    const r = await carregarComAlternativa(b.folha, async (u) => { pedidos.push(u); if (u === b.folha) throw new Error("falta"); return u; });
    expect(r).toBe(b.anterior!.folha);
    expect(pedidos).toEqual([b.folha, b.anterior!.folha]);
    await expect(carregarComAlternativa(b.folha, async () => { throw new Error("falta tudo"); })).rejects.toThrow("falta tudo");
    await expect(carregarComAlternativa(SPRITES["maga"]!.folha, async () => { throw new Error("sem alternativa"); })).rejects.toThrow("sem alternativa");
  });
});
