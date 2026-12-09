// Diagnóstico das runs completas (3 atos): onde o robô morre, com que vida entra nos chefes, o que carrega a cada ato e
// quais encontros mais matam. Só mede; não muda nenhum dado.
// Uso: npx tsx src/tools/diagnostico.ts [--runs N] [--herois a,b,c] [--politica antiga|nova] [--cura-fogueira F] [--hp herói=N,...]
import { content as realContent } from "../data";
import { combatOptions, createRun, finishCombat, type Content, type RunState } from "../engine";
import { botStep, botStepAntigo, danoDoInimigo, danoMedioDoAto, runBotCombat } from "./bot";

export interface Luta {
  ato: number; andar: number; tipo: string; encontro: string;
  vidaAntes: number; vidaMax: number; vidaDepois: number; turnos: number; venceu: boolean;
}
export interface Entrada { ato: number; baralho: number; melhoradas: number; reliquias: number; ouro: number; pocoes: number; vida: number }
export interface RunMedida { lutas: Luta[]; entradas: Entrada[]; venceu: boolean; atoFinal: number; run: RunState }

/** Joga uma run inteira com o robô, anotando cada luta e o que o herói carrega ao entrar em cada ato. */
export function medirRun(content: Content, seed: number, character: string, passo: (c: Content, r: RunState) => RunState = botStep, maxPassos = 6000): RunMedida {
  let run = createRun(content, { seed, character });
  const lutas: Luta[] = [], entradas: Entrada[] = [];
  let atoVisto = 0;
  for (let i = 0; i < maxPassos && run.phase !== "dead" && run.phase !== "won"; i++) {
    if (run.act !== atoVisto) {
      atoVisto = run.act;
      entradas.push({
        ato: run.act, baralho: run.deck.length, melhoradas: run.deck.filter((c) => c.id.endsWith("+")).length,
        reliquias: run.relics.length, ouro: run.gold, pocoes: run.potions.length, vida: run.hp / run.maxHp,
      });
    }
    if (run.phase === "combat") {
      const opts = combatOptions(content, run);
      const luta = runBotCombat(content, opts);
      lutas.push({
        ato: run.act, andar: run.position?.floor ?? 0, tipo: opts.kind ?? "normal", encontro: opts.encounter,
        vidaAntes: run.hp, vidaMax: run.maxHp, vidaDepois: Math.max(0, luta.state.player.hp), turnos: luta.turns, venceu: luta.result === "won",
      });
      run = finishCombat(content, run, luta.state);
    } else run = passo(content, run);
  }
  return { lutas, entradas, venceu: run.phase === "won", atoFinal: run.act, run };
}

const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const pc = (n: number, d: number) => (d ? `${((100 * n) / d).toFixed(1)}%` : "-");

export function relatorio(content: Content, character: string, n: number, passo?: (c: Content, r: RunState) => RunState): string[] {
  const runs = Array.from({ length: n }, (_, i) => medirRun(content, i + 1, character, passo));
  const out: string[] = [];
  const nome = content.characters[character]!.name;
  const chefes = (ato: number) => runs.flatMap((r) => r.lutas.filter((l) => l.ato === ato && l.tipo === "boss"));
  const venceChefe = (ato: number) => runs.filter((r) => r.lutas.some((l) => l.ato === ato && l.tipo === "boss" && l.venceu)).length;
  out.push(`## ${nome} (${n} runs)`);
  out.push(`Vence Ato 1: ${pc(venceChefe(1), n)}  Ato 2: ${pc(venceChefe(2), n)}  Ato 3 (run): ${pc(runs.filter((r) => r.venceu).length, n)}`);
  // Mortes por ato e tipo.
  const mortes = runs.filter((r) => !r.venceu).map((r) => r.lutas[r.lutas.length - 1]!).filter((l) => l && !l.venceu);
  const porAto = [1, 2, 3].map((a) => {
    const m = mortes.filter((l) => l.ato === a);
    return `A${a}: normal ${m.filter((l) => l.tipo === "normal").length}, elite ${m.filter((l) => l.tipo === "elite").length}, chefe ${m.filter((l) => l.tipo === "boss").length}`;
  });
  out.push(`Mortes — ${porAto.join(" | ")}`);
  for (const a of [1, 2, 3]) {
    const m = mortes.filter((l) => l.ato === a);
    const andares = new Map<number, number>();
    for (const l of m) andares.set(l.andar, (andares.get(l.andar) ?? 0) + 1);
    out.push(`  andares A${a}: ${[...andares].sort((x, y) => x[0] - y[0]).map(([f, c]) => `${f}:${c}`).join(" ")}`);
  }
  out.push(`Vida ao entrar no chefe — ${[1, 2, 3].map((a) => `A${a} ${(100 * media(chefes(a).map((l) => l.vidaAntes / l.vidaMax))).toFixed(0)}% (n=${chefes(a).length})`).join(" | ")}`);
  for (const a of [1, 2, 3]) {
    const es = runs.flatMap((r) => r.entradas.filter((e) => e.ato === a));
    if (!es.length) continue;
    out.push(`Entra no Ato ${a} (n=${es.length}): baralho ${media(es.map((e) => e.baralho)).toFixed(1)}, melhoradas ${media(es.map((e) => e.melhoradas)).toFixed(1)}, relíquias ${media(es.map((e) => e.reliquias)).toFixed(1)}, ouro ${media(es.map((e) => e.ouro)).toFixed(0)}, poções ${media(es.map((e) => e.pocoes)).toFixed(1)}, vida ${(100 * media(es.map((e) => e.vida))).toFixed(0)}%`);
  }
  return out;
}

/** Os encontros que mais matam (somando todos os heróis), com o dano médio que causam por turno e por luta. */
export function maisLetais(content: Content, personagens: string[], n: number, passo?: (c: Content, r: RunState) => RunState): string[] {
  const por = new Map<string, { lutas: number; mortes: number; dano: number; turnos: number; ato: number; tipo: string }>();
  for (const ch of personagens) {
    for (let s = 1; s <= n; s++) {
      for (const l of medirRun(content, s, ch, passo).lutas) {
        const k = l.encontro;
        const e = por.get(k) ?? { lutas: 0, mortes: 0, dano: 0, turnos: 0, ato: l.ato, tipo: l.tipo };
        e.lutas++; if (!l.venceu) e.mortes++;
        e.dano += l.vidaAntes - l.vidaDepois; e.turnos += l.turnos;
        por.set(k, e);
      }
    }
  }
  return [...por].sort((a, b) => b[1].mortes - a[1].mortes).slice(0, 8).map(([k, e]) =>
    `${k} (A${e.ato}, ${e.tipo}): ${e.mortes} mortes em ${e.lutas} lutas (${pc(e.mortes, e.lutas)}), PV perdidos por turno ${(e.dano / Math.max(1, e.turnos)).toFixed(1)}, por luta ${(e.dano / e.lutas).toFixed(1)}`);
}

/** Os números dos inimigos de cada encontro: vida total e dano por turno (média do ciclo, última fase), por ato. */
export function tabelaDeEncontros(content: Content): string[] {
  const out: string[] = [];
  content.acts.forEach((a, i) => {
    const grupos: [string, string[]][] = [["fácil", a.easy], ["difícil", a.hard], ["elite", a.elites], ["chefe", [a.boss]]];
    out.push(`Ato ${i + 1} (${a.floors} andares, fogueira ${Math.round(a.campfireHeal * 100)}%, ouro normal ${a.gold.normal.join("-")}, elite ${a.gold.elite.join("-")}, chefe ${a.gold.boss.join("-")})`);
    for (const [nome, ids] of grupos) {
      const linhas = ids.map((id) => {
        const inimigos = content.encounters[id]!.enemies;
        const hp = inimigos.reduce((t, e) => t + content.enemies[e]!.maxHp, 0);
        const dano = inimigos.reduce((t, e) => t + danoDoInimigo(content, e).dano, 0);
        return `${id} ${hp}PV/${dano.toFixed(1)}d`;
      });
      out.push(`  ${nome}: ${linhas.join(", ")}`);
    }
  });
  return out;
}

/** Experimentos "e se" (não tocam nos dados): vida dos heróis, cura da fogueira em todos os atos, cura entre atos e vida dos inimigos por ato. */
export function comVariacoes(content: Content, v: { hp?: Record<string, number>; fogueira?: number; entreAtos?: number; inimigos?: Record<number, number> }): Content {
  const characters = { ...content.characters };
  for (const [id, hp] of Object.entries(v.hp ?? {})) characters[id] = { ...characters[id]!, maxHp: hp };
  const enemies = { ...content.enemies };
  const idsDe = (ato: number) => {
    const a = content.acts[ato - 1]!;
    return new Set([...a.easy, ...a.hard, ...a.elites, a.boss].flatMap((e) => content.encounters[e]!.enemies));
  };
  const feito = new Set<string>();
  for (const ato of Object.keys(v.inimigos ?? {}).map(Number).sort((a, b) => a - b)) {
    for (const id of idsDe(ato)) {
      if (feito.has(id)) continue;
      feito.add(id);
      enemies[id] = { ...enemies[id]!, maxHp: Math.round(enemies[id]!.maxHp * v.inimigos![ato]!) };
    }
  }
  return {
    ...content, characters, enemies,
    acts: v.fogueira === undefined ? content.acts : content.acts.map((a) => ({ ...a, campfireHeal: v.fogueira! })),
    run: v.entreAtos === undefined ? content.run : { ...content.run, actHeal: v.entreAtos },
  };
}

function main(): void {
  const arg = (nome: string) => { const i = process.argv.indexOf(nome); return i >= 0 ? process.argv[i + 1] : undefined; };
  const n = Number(arg("--runs") ?? 500);
  const parse = (t?: string) => Object.fromEntries((t ?? "").split(",").filter(Boolean).map((p) => p.split("=") as [string, string]).map(([k, x]) => [k, Number(x)]));
  const conteudo = comVariacoes(realContent, {
    hp: parse(arg("--hp")), fogueira: arg("--fogueira") ? Number(arg("--fogueira")) : undefined,
    entreAtos: arg("--entre-atos") ? Number(arg("--entre-atos")) : undefined, inimigos: parse(arg("--inimigos")),
  });
  const herois = (arg("--herois") ?? "guerreiro,mago,elfa,espadachim,bruxa_astral,alquimista,guardiao,necromante,assassino").split(",");
  const passo = arg("--politica") === "antiga" ? botStepAntigo : botStep;
  if (process.argv.includes("--resumo")) {
    const linhas = herois.map((h) => {
      const rs = Array.from({ length: n }, (_, i) => medirRun(conteudo, i + 1, h, passo));
      const v = (a: number) => rs.filter((r) => r.lutas.some((l) => l.ato === a && l.tipo === "boss" && l.venceu)).length;
      return `${h.padEnd(13)} A1 ${pc(v(1), n).padStart(6)}  A2 ${pc(v(2), n).padStart(6)}  run ${pc(rs.filter((r) => r.venceu).length, n).padStart(6)}`;
    });
    console.log(linhas.join("\n"));
    return;
  }
  for (const h of herois) console.log(relatorio(conteudo, h, n, passo).join("\n"));
  if (process.argv.includes("--letais")) {
    console.log("\n## Encontros que mais matam (todos os heróis)");
    console.log(maisLetais(conteudo, herois, Math.min(n, 200), passo).join("\n"));
  }
  console.log(tabelaDeEncontros(realContent).join("\n"));
  for (const a of [1, 2, 3]) {
    const d = danoMedioDoAto(realContent, a);
    console.log(`Dano médio por turno dos inimigos, Ato ${a}: comum ${d.comum.toFixed(1)}, elite ${d.elite.toFixed(1)}, chefe ${d.chefe.toFixed(1)}`);
  }
}
if (process.argv[1]?.endsWith("diagnostico.ts")) main();
