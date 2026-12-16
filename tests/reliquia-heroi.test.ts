// A relíquia inicial de cada herói com arte (retratos/*_reliquia_84.png) cita o arquivo no campo `sprite` e ele existe.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { content as C } from "../src/data";

const raiz = new URL("../public", import.meta.url).pathname;
const largura = (f: string) => readFileSync(raiz + f).readUInt32BE(16);

describe("relíquia inicial dos heróis", () => {
  it("as seis com arte apontam para um PNG de 84 px que existe", () => {
    const ids = ["guardiao", "alquimista", "necromante", "elfa", "assassino", "bruxa_astral"];
    for (const h of ids) {
      const def = C.relics[C.characters[h]!.startingRelic!]!;
      expect(def.sprite, h).toMatch(/_reliquia_84\.png$/);
      expect(existsSync(raiz + def.sprite!), h).toBe(true);
      expect(largura(def.sprite!), h).toBe(84);
    }
  });
});
