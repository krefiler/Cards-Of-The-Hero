import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { carregarEfeitos, PES_288, EFEITOS_NOS_PES_288, nomeDoGelo } from "../src/render/efeitos";
import { SPRITES } from "../src/render/catalogo";

const RAIZ = new URL("../public", import.meta.url).pathname;
const lerJson = (url: string) => JSON.parse(readFileSync(RAIZ + url, "utf8"));
type DepsDeCarregamento = NonNullable<Parameters<typeof carregarEfeitos>[1]>;
const deps = (): DepsDeCarregamento => ({
  json: async (url: string) => lerJson(url),
  imagem: async (url: string) => {
    const b = readFileSync(RAIZ + url);
    return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) } as never;
  },
});

describe("bibliotecas de efeitos no padrão 288", () => {
  for (const h of ["maga", "guerreiro", "espadachim_arcano", "assassino", "alquimista_errante", "elfa"]) {
    it(`${h}: sem frame no topo, frame por efeito, a 1 px por pixel e sem escalaEfeitos`, async () => {
      expect(SPRITES[h]!.efeitos).toMatch(/\/efeitos\/288\/.*_288\.json$/);
      expect(SPRITES[h]!.escalaEfeitos).toBeUndefined();
      const b = await carregarEfeitos(SPRITES[h]!.efeitos!, deps());
      expect(b.escalaPropria).toBe(true);
      for (const n of b.nomes) {
        const f = b.frameDe(n);
        expect([144, 288, 384]).toContain(f.largura); // 384: só o congelado_g da Maga
        expect(f.altura).toBe(f.largura);
      }
      const aura = b.nomes.includes("aura_atras") ? "aura_atras" : "aura_alquimica";
      expect(b.frameDe(aura)).toEqual({ largura: 288, altura: 288 });
      b.tocarEfeito(aura, 10, 20);
      expect(b.ativos[0]!.origem).toEqual(PES_288);
    });
  }

  it("projéteis de 144 têm o centro (72,72) por origem; impactos com apoio pés, a linha dos pés (144,273); a estocada nasce à esquerda", async () => {
    const m = await carregarEfeitos(SPRITES["maga"]!.efeitos!, deps());
    expect(m.frameDe("projetil_fogo")).toEqual({ largura: 144, altura: 144 });
    m.tocarEfeito("projetil_fogo", 0, 0); m.tocarEfeito("impacto_fogo", 0, 0);
    expect(m.ativos.map((e) => e.origem)).toEqual([{ x: 72, y: 72 }, { x: 144, y: 273 }]);
    expect(m.apoioDe("impacto_fogo")).toBe("pes");
    expect(m.apoioDe("projetil_fogo")).toBe("centro");
    const a = await carregarEfeitos(SPRITES["espadachim_arcano"]!.efeitos!, deps());
    a.tocarEfeito("estocada", 0, 0);
    expect(a.ativos[0]!.origem).toEqual({ x: 25, y: 144 });
    expect(EFEITOS_NOS_PES_288.has("congelado_g")).toBe(true);
  });

  it("o cristal de gelo vem do tamanho do corpo: até 150 = p, 151–260 = m, acima de 260 e chefes = g", () => {
    expect(nomeDoGelo(80, false)).toBe("congelado_p");
    expect(nomeDoGelo(150, false)).toBe("congelado_p");
    expect(nomeDoGelo(151, false)).toBe("congelado_m");
    expect(nomeDoGelo(260, false)).toBe("congelado_m");
    expect(nomeDoGelo(261, false)).toBe("congelado_g");
    expect(nomeDoGelo(100, true)).toBe("congelado_g");
  });

  it("a biblioteca antiga continua com frame no topo (escalaPropria falso)", async () => {
    const b = await carregarEfeitos("/assets/sprites/herois/bruxa_astral/efeitos/bruxa_astral_efeitos.json", deps());
    expect(b.escalaPropria).toBe(false);
  });

  it("recusa efeito sem frame próprio quando não há frame no topo", async () => {
    const j = lerJson(SPRITES["maga"]!.efeitos!);
    delete j.efeitos.raio.frame;
    await expect(carregarEfeitos("/x/sem-frame.json", { ...deps(), json: async () => j })).rejects.toThrow(/raio/);
  });
});
