// Jornada do jogador: um perfil novo joga runs com os nove heróis (um de cada vez, em rodízio), ganhando XP, comprando talentos e cumprindo
// marcos (relíquias e Santuário) como no jogo. Os heróis começam todos liberados (só as relíquias de marco ficam travadas até o marco). Cada herói sempre tenta a maior Ascensão liberada (vencer libera a seguinte), então a jornada
// tem as derrotas. Mede o nível de cada herói na 1ª tentativa de cada Ascensão e quantos níveis cada run rendeu.
// Uso: tsx src/tools/jornada.ts [--semente 1] [--herois guerreiro,mago] [--ate 8] [--max-runs 80]   (imprime um JSON)
import { content as realContent } from "../data";
import {
  activeModifiers, combatOptions, createProfile, createRun, evaluateCombatEnd, evaluateRunEnd, finishCombat, levelFromXp, lockedIds,
  type Content, type Profile, type RunState,
} from "../engine";
import { OPCOES_DO_ROBO } from "./bot";
import { botStepEspecialista, lutaEspecialista } from "./especialista";
import { gastarNaArvore } from "./realista";

/** Ramo que o especialista leva em cada herói (o melhor de cada um nas medições da curva). */
export const RAMO_DA_JORNADA: Record<string, string> = {
  assassino: "sangria", guardiao: "bosque", guerreiro: "furia", necromante: "ossario", alquimista: "toxicologia", elfa: "cacadora", mago: "criomante", espadachim: "fluxo", bruxa_astral: "cheia",
};

export interface RunDaJornada { heroi: string; asc: number; venceu: boolean; xp: number; antes: number; depois: number }
export interface Jornada {
  semente: number;
  /** Nível do herói na 1ª tentativa de cada Ascensão (índice = Ascensão; undefined se não chegou). */
  nivelNaPrimeira: Record<string, (number | null)[]>;
  runs: RunDaJornada[];
}

/** Joga uma run inteira com o especialista, avaliando os marcos de fim de combate e de fim de run no perfil. */
function jogar(content: Content, perfil: Profile, heroi: string, asc: number, seed: number): { perfil: Profile; venceu: boolean; xp: number } {
  let p = perfil;
  let run: RunState = createRun(content, { seed, character: heroi, modifiers: activeModifiers(content, p, heroi), ascension: asc, locked: lockedIds(content, p).filter((id) => id in content.relics) });
  for (let i = 0; i < 6000 && run.phase !== "dead" && run.phase !== "won"; i++) {
    if (run.phase === "combat") {
      const opts = combatOptions(content, run);
      let luta: ReturnType<typeof lutaEspecialista>;
      try {
        luta = lutaEspecialista(content, opts);
      } catch (e) {
        if (!(e instanceof Error) || e.message !== "Combate não terminou") throw e;
        run = { ...run, phase: "dead" };
        break;
      }
      run = finishCombat(content, run, luta.state);
      p = evaluateCombatEnd(content, p, { run, combat: luta.state }).profile;
    } else run = botStepEspecialista(content, run);
  }
  const venceu = run.phase === "won";
  const fim = evaluateRunEnd(content, p, { run, won: venceu });
  return { perfil: fim.profile, venceu, xp: fim.summary.xp };
}

export function jornada(content: Content, semente: number, herois: string[], ate = 8, maxRuns = 80): Jornada {
  OPCOES_DO_ROBO.veterano = true;
  let p = createProfile();
  const nivelNaPrimeira: Record<string, (number | null)[]> = Object.fromEntries(herois.map((h) => [h, Array(ate + 1).fill(null)]));
  const runs: RunDaJornada[] = [];
  const feito = new Set<string>();
  const jogadas: Record<string, number> = {};
  let seed = semente * 100000;
  while (feito.size < herois.length) {
    for (const h of herois) {
      if (feito.has(h)) continue;
      p = gastarNaArvore(content, p, h, "especialista", RAMO_DA_JORNADA[h]);
      const asc = Math.min(p.ascension[h] ?? 0, ate);
      const antes = levelFromXp(content, p.xp[h] ?? 0);
      if (nivelNaPrimeira[h]![asc] === null) nivelNaPrimeira[h]![asc] = antes;
      const r = jogar(content, p, h, asc, ++seed);
      p = r.perfil;
      const depois = levelFromXp(content, p.xp[h] ?? 0);
      runs.push({ heroi: h, asc, venceu: r.venceu, xp: r.xp, antes, depois });
      jogadas[h] = (jogadas[h] ?? 0) + 1;
      // Termina ao vencer a última Ascensão pedida (ou no limite de runs).
      if ((r.venceu && asc >= ate) || jogadas[h]! >= maxRuns) feito.add(h);
    }
  }
  return { semente, nivelNaPrimeira, runs };
}

const arg = (nome: string) => { const i = process.argv.indexOf(nome); return i >= 0 ? process.argv[i + 1] : undefined; };
if (process.argv[1]?.endsWith("jornada.ts")) {
  const herois = (arg("--herois") ?? Object.keys(RAMO_DA_JORNADA).join(",")).split(",");
  console.log(JSON.stringify(jornada(realContent, Number(arg("--semente") ?? 1), herois, Number(arg("--ate") ?? 8), Number(arg("--max-runs") ?? 80))));
}
