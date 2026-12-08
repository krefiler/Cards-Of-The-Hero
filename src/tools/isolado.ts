// Isola o efeito de cada parte de uma árvore: robô genérico, perfil máximo (nível 30), com a build escolhida.
// Uso: tsx src/tools/isolado.ts guardiao 300 saida/     (um JSON por build)
import { mkdirSync, writeFileSync } from "node:fs";
import { content } from "../data";
import { buyTalent, talentsOf, type Profile } from "../engine";
import { perfilDeProgressao, simular } from "./realista";

/** Os talentos de um ramo, do andar 1 ao `ate`, pegando em cada andar a opção `slot`. `trocas` muda a opção de andares específicos. */
export function ramo(character: string, branch: string, ate = 7, trocas: Record<number, number> = {}): string[] {
  const ids: string[] = [];
  for (let f = 1; f <= ate; f++) {
    const t = talentsOf(content, character).find((x) => x.branch === branch && x.floor === f && (x.slot ?? 0) === (trocas[f] ?? 0));
    if (t) ids.push(t.id);
  }
  return ids;
}

/** Perfil máximo do genérico com só estes talentos comprados (na ordem dada, respeitando as regras da árvore). */
export function perfilComBuild(character: string, ids: string[]): Profile {
  const p = perfilDeProgressao(content, character, "maximo", "generico");
  delete p.talents[character];
  let atual = p;
  for (const id of ids) {
    const t = talentsOf(content, character).find((x) => x.id === id)!;
    for (let n = 0; n < t.costs.length; n++) atual = buyTalent(content, atual, character, id);
  }
  return atual;
}

function main(): void {
  const [character = "guardiao", runs = "300", dir = "relatorios/talentos/isolado"] = process.argv.slice(2);
  const tronco = talentsOf(content, character).filter((t) => t.branch === "tronco").map((t) => t.id);
  const ramos = content.progression.trees!.find((t) => t.character === character)!.branches.map((b) => b.id);
  const [r1, r2, r3] = ramos as [string, string, string];
  const builds: Record<string, string[]> = {
    A_tronco: tronco,
    [`B_${r1}`]: [...tronco, ...ramo(character, r1)],
    [`C_${r2}`]: [...tronco, ...ramo(character, r2)],
    [`D_${r3}`]: [...tronco, ...ramo(character, r3)],
    [`E_${r2}_sem_final`]: [...tronco, ...ramo(character, r2, 6)],
    [`F_${r2}_outra_opcao_do_6`]: [...tronco, ...ramo(character, r2, 7, { 6: 1 })],
  };
  mkdirSync(dir, { recursive: true });
  for (const [nome, ids] of Object.entries(builds)) {
    const c = simular(content, character, "generico", "maximo", Number(runs), 6000, perfilComBuild(character, ids));
    writeFileSync(`${dir}/${nome}.json`, JSON.stringify({ ...c, build: ids }));
    console.log(nome, c.venceAto.map((v) => `${Math.round((100 * v) / c.runs)}%`).join(" / "));
  }
}

if (process.argv[1]?.endsWith("isolado.ts")) main();
