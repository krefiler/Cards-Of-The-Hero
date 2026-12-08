// Vitória acumulada por andar: genérico, perfil máximo, tronco + o ramo até o andar k (1 a 7), sempre a 1ª opção de cada andar.
// Uso: tsx src/tools/andares.ts guardiao 300 saida/ [ramo ...]     (um JSON por ramo; sem os ramos, faz todos)
import { mkdirSync, writeFileSync } from "node:fs";
import { content } from "../data";
import { talentsOf } from "../engine";
import { perfilComBuild, ramo } from "./isolado";
import { simular } from "./realista";

function main(): void {
  const [character = "guardiao", runs = "300", dir = "relatorios/talentos/andares", ...pedidos] = process.argv.slice(2);
  const tronco = talentsOf(content, character).filter((t) => t.branch === "tronco").map((t) => t.id);
  const todos = content.progression.trees!.find((t) => t.character === character)!.branches.map((b) => b.id);
  mkdirSync(dir, { recursive: true });
  for (const b of pedidos.length > 0 ? pedidos : todos) {
    const andares = [];
    for (let k = 1; k <= 7; k++) {
      const c = simular(content, character, "generico", "maximo", Number(runs), 6000, perfilComBuild(character, [...tronco, ...ramo(character, b, k)]));
      andares.push({ andar: k, venceAto: c.venceAto.map((v) => Math.round((100 * v) / c.runs)), runs: c.runs });
    }
    writeFileSync(`${dir}/${b}.json`, JSON.stringify({ ramo: b, andares }));
    console.log(b, andares.map((a) => `${a.andar}:${a.venceAto[2]}`).join(" "));
  }
}

if (process.argv[1]?.endsWith("andares.ts")) main();
