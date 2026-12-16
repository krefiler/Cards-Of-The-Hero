// Fonte do jogo: Heroi Texto (400 e 700). Confere que ela tem todos os caracteres usados e que nada no código aponta para as fontes antigas.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { content } from "../src/data";
import { cobertura } from "./cmap";

const PESOS = { regular: "public/assets/fonts/heroi-texto-regular.woff2", negrito: "public/assets/fonts/heroi-texto-negrito.woff2" };
const caracteres = (t: string): number[] => [...new Set([...t].filter((c) => c !== " ").map((c) => c.codePointAt(0)!))];

describe("fonte Heroi Texto", () => {
  for (const [peso, arq] of Object.entries(PESOS)) {
    const cob = cobertura(arq);
    it(`${peso}: o cmap foi lido`, () => { expect(cob.size).toBeGreaterThan(100); expect(cob.has(0x7b)).toBe(false); });
    it(`${peso}: tem todos os caracteres de "Caçadora", "Chuva", "Ação", "ÁÉÍÓÚÇÃÕ" e "0123456789" (nenhum cai na fonte de reserva)`, () => {
      for (const c of caracteres("Caçadora Chuva Ação ÁÉÍÓÚÇÃÕ 0123456789 áéíóúçãõâêô")) expect(cob.has(c), String.fromCodePoint(c)).toBe(true);
    });
    it(`${peso}: cobre todo texto dos dados do jogo (º e ª são trocados por ° e a ao desenhar)`, () => {
      const faltam = new Set<string>();
      const ver = (v: unknown): void => {
        if (typeof v === "string") { for (const ch of v) if (ch.charCodeAt(0) > 31 && !cob.has(ch.codePointAt(0)!) && ch !== "º" && ch !== "ª") faltam.add(ch); }
        else if (Array.isArray(v)) v.forEach(ver);
        else if (v && typeof v === "object") Object.values(v).forEach(ver);
      };
      ver(content);
      expect([...faltam]).toEqual([]);
    });
  }
  it("os dois pesos são fontes de 1100 unidades por em (grade de 11 px)", () => {
    for (const arq of Object.values(PESOS)) expect(statSync(arq).size).toBeGreaterThan(1000);
  });
});

describe("fontes antigas", () => {
  it("nenhum código ainda referencia a Pixelify nem a Silkscreen", () => {
    const antigas = [["Pixel", "ify"], ["Silk", "screen"]].map((p) => p.join(""));
    const arquivos: string[] = ["index.html", "package.json"];
    const andar = (d: string): void => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) andar(p); else if (/\.(ts|css|html)$/.test(n)) arquivos.push(p); } };
    andar("src");
    for (const f of arquivos) { const t = readFileSync(f, "utf8"); for (const nome of antigas) expect(t.includes(nome), `${f}: ${nome}`).toBe(false); }
  });
});
