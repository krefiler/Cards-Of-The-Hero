// Efeitos visuais do Guerreiro: catálogo, arquivos, que carta dispara qual efeito e o corte de Fúria.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { content as C } from "../src/data";
import { SPRITES } from "../src/render/catalogo";
import { applyEvent, initialView } from "../src/ui/view";
import { createCombat } from "../src/engine";

const DIR = new URL("../public/assets/sprites/herois/guerreiro/", import.meta.url);
const json = JSON.parse(readFileSync(new URL("efeitos/guerreiro_efeitos.json", DIR), "utf8"));
const carta = (id: string) => C.cards[id]!;

describe("Guerreiro: efeitos", () => {
  it("o catálogo aponta a folha e os efeitos", () => {
    expect(SPRITES["guerreiro"]!.efeitos).toBe("/assets/sprites/herois/guerreiro/efeitos/288/guerreiro_efeitos_288.json");
    expect(SPRITES["guerreiro"]!.retratos).toBe("/assets/sprites/herois/guerreiro/retratos/guerreiro_retratos.json");
    expect(SPRITES["guerreiro"]!.rostoCombate).toBe("/assets/sprites/herois/guerreiro/retratos/guerreiro_rosto_expressoes_pixel_48.png");
  });

  it("as nove folhas existem com os quadros declarados", () => {
    expect(Object.keys(json.efeitos).sort()).toEqual(["armadura", "aura_atras", "aura_frente", "corte", "corte_furia", "escudo", "explosao_furia", "furia", "impacto_escudo"]);
    for (const e of Object.values(json.efeitos) as { arquivo: string; quadros: number[] }[]) {
      expect(readFileSync(new URL(`efeitos/${e.arquivo}`, DIR)).readUInt32BE(16)).toBe(e.quadros.length * 192);
    }
  });

  it("cada carta dispara o efeito combinado", () => {
    const quais: Record<string, string[]> = {
      corte: ["golpe", "pancada", "retaliar", "desarmar", "investida", "vinganca", "golpe-pesado"],
      corte_furia: ["golpe-de-furia", "contragolpe"],
      impacto_escudo: ["escudada", "esmagar-bastiao"],
      armadura: ["erguer-escudo", "placa-de-aco", "fortaleza"],
      furia: ["grito-de-guerra", "brado", "ira-contida"],
      explosao_furia: ["explosao-de-furia", "furia-final"],
    };
    for (const [efeito, ids] of Object.entries(quais)) for (const id of ids) expect(carta(id).efeito, id).toBe(efeito);
  });

  it("a jogada leva a Fúria que o herói tinha (para o Golpe Pesado virar corte de Fúria)", () => {
    const s = createCombat(C, { seed: 1, character: "guerreiro", encounter: "goblin" }).state;
    const v = initialView(s);
    v.player.statuses["furia"] = 3;
    const passo = applyEvent(v, { type: "cardPlayed", card: { uid: 1, id: "golpe-pesado" }, targetIndex: 0 } as never, C);
    if (!Array.isArray(passo.fx)) throw new Error("sem fx");
    expect(passo.fx.find((f) => f.type === "cardPlay")).toMatchObject({ furia: 3 });
  });
});
