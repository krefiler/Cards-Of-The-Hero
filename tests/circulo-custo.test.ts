// O círculo de custo da carta tem a cor do tipo dela (a arte existe, com a versão HD).
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { circuloDoTipo } from "../src/ui/render";

describe("círculo de custo por tipo", () => {
  const casos = [["attack", "ataque"], ["skill", "habilidade"], ["power", "poder"], ["status", "estado"], ["curse", "maldicao"]] as const;
  for (const [tipo, nome] of casos) {
    it(`${tipo} usa circulo_custo_${nome}`, () => {
      const caminho = circuloDoTipo(tipo);
      expect(caminho).toBe(`/assets/hud/combate/circulo_custo_${nome}.png`);
      expect(existsSync(`public${caminho}`)).toBe(true);
      expect(existsSync(`public${caminho.replace(".png", "_hd.png")}`)).toBe(true);
    });
  }
});
