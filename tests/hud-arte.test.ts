// Arte da HUD: 9-slice, manifesto e peças opcionais (sem a peça, quem chama desenha como antes).
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ArteDaHud, PECAS_EM_NOVE_FATIAS, PECAS_PREVISTAS, desenharNoveFatias } from "../src/render/hud";

const PUBLIC = new URL("../public", import.meta.url).pathname;

function ctxFalso() {
  const chamadas: { args: number[]; suave: boolean }[] = [];
  const ctx = {
    imageSmoothingEnabled: true,
    drawImage(_img: unknown, ...args: number[]) { chamadas.push({ args, suave: ctx.imageSmoothingEnabled }); },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, chamadas, estado: ctx };
}
const imagem = (w: number, h: number) => ({ width: w, height: h });

describe("9-slice", () => {
  it("desenha 9 fatias: cantos no tamanho da arte, bordas e miolo esticados", () => {
    const { ctx, chamadas } = ctxFalso();
    desenharNoveFatias(ctx, imagem(24, 16), { t: 4, r: 6, b: 4, l: 6 }, 10, 20, 60, 30, 2);
    expect(chamadas).toHaveLength(9);
    // Canto de cima à esquerda: 6x4 px da imagem viram 3x2 unidades.
    expect(chamadas[0]!.args).toEqual([0, 0, 6, 4, 10, 20, 3, 2]);
    // Miolo: tudo o que sobra, nos dois sentidos.
    expect(chamadas[4]!.args).toEqual([6, 4, 12, 8, 13, 22, 54, 26]);
    // Canto de baixo à direita.
    expect(chamadas[8]!.args).toEqual([18, 12, 6, 4, 67, 48, 3, 2]);
  });

  it("sempre sem suavização, e devolve a configuração do contexto", () => {
    const { ctx, chamadas, estado } = ctxFalso();
    estado.imageSmoothingEnabled = true;
    desenharNoveFatias(ctx, imagem(24, 16), 4, 0, 0, 100, 40);
    expect(chamadas.every((c) => c.suave === false)).toBe(true);
    expect(estado.imageSmoothingEnabled).toBe(true);
  });

  it("destino menor que os cantos: eles encolhem juntos e nada passa do retângulo", () => {
    const { ctx, chamadas } = ctxFalso();
    desenharNoveFatias(ctx, imagem(24, 24), 8, 5, 5, 6, 6, 2); // cantos de 4 unidades num destino de 6
    for (const c of chamadas) {
      const [, , , , dx, dy, dw, dh] = c.args as [number, number, number, number, number, number, number, number];
      expect(dx).toBeGreaterThanOrEqual(5 - 1e-9);
      expect(dy).toBeGreaterThanOrEqual(5 - 1e-9);
      expect(dx + dw).toBeLessThanOrEqual(11 + 1e-9);
      expect(dy + dh).toBeLessThanOrEqual(11 + 1e-9);
    }
  });
});

describe("manifesto da HUD", () => {
  const fonte = (tem: string[]) => ({ get: (c: string | undefined) => (c && tem.includes(c) ? imagem(24, 16) : null) });

  it("sem manifesto, nenhuma peça existe (o jogo desenha como antes)", () => {
    const hud = new ArteDaHud(fonte(["/assets/hud/painel.png"]));
    expect(hud.tem("painel")).toBe(false);
    const { ctx, chamadas } = ctxFalso();
    expect(hud.desenhar(ctx, "painel", 0, 0, 10, 10)).toBe(false);
    expect(chamadas).toHaveLength(0);
  });

  it("peça inativa, sem arquivo ou ainda carregando não desenha", () => {
    const hud = new ArteDaHud(fonte(["/assets/hud/painel.png"]));
    hud.definir({ pecas: { painel: { arquivo: "painel.png", borda: 3, ativa: false }, barra_moldura: { arquivo: "barra.png", borda: 3 } } });
    expect(hud.tem("painel")).toBe(false);
    expect(hud.tem("barra_moldura")).toBe(false); // a imagem ainda não chegou
    expect(hud.tem("inexistente")).toBe(false);
  });

  it("peça com borda sai em 9 fatias; sem borda, inteira e esticada", () => {
    const hud = new ArteDaHud(fonte(["/assets/hud/painel.png", "/assets/hud/icone.png"]));
    hud.definir({ pecas: { painel: { arquivo: "painel.png", borda: 4 }, icone_ouro: { arquivo: "icone.png" } } });
    const a = ctxFalso();
    expect(hud.desenhar(a.ctx, "painel", 0, 0, 50, 30)).toBe(true);
    expect(a.chamadas).toHaveLength(9);
    const b = ctxFalso();
    expect(hud.desenhar(b.ctx, "icone_ouro", 3, 4, 8, 8)).toBe(true);
    expect(b.chamadas).toEqual([{ args: [3, 4, 8, 8], suave: false }]);
    const c = ctxFalso();
    expect(hud.desenharNoTamanho(c.ctx, "icone_ouro", 1, 1)).toBe(true);
    expect(c.chamadas[0]!.args).toEqual([1, 1, 12, 8]); // 24x16 px a 2 px por unidade
  });

  it("carregar lê o manifesto; um erro ou 404 deixa tudo como está", async () => {
    const ok = new ArteDaHud(fonte(["/assets/hud/p.png"]));
    await ok.carregar(async () => ({ ok: true, json: async () => ({ pecas: { painel: { arquivo: "p.png", borda: 2 } } }) }));
    expect(ok.tem("painel")).toBe(true);
    const ruim = new ArteDaHud(fonte([]));
    await ruim.carregar(async () => { throw new Error("rede"); });
    await ruim.carregar(async () => ({ ok: false, json: async () => ({}) }));
    expect(ruim.tem("painel")).toBe(false);
  });

  it("o hud.json do projeto lista todas as peças previstas, cada 9-slice com borda, e só ativa as que têm arquivo", () => {
    const m = JSON.parse(readFileSync(`${PUBLIC}/assets/hud/hud.json`, "utf8"));
    expect(Object.keys(m.pecas).sort()).toEqual([...PECAS_PREVISTAS].sort());
    for (const nome of PECAS_EM_NOVE_FATIAS) expect(m.pecas[nome].borda, nome).toBeGreaterThan(0);
    for (const [nome, p] of Object.entries(m.pecas) as [string, { arquivo: string; ativa?: boolean }][]) {
      if (p.ativa !== false) expect(existsSync(`${PUBLIC}/assets/hud/${p.arquivo}`), nome).toBe(true);
    }
  });
});
