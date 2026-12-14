// Relíquias por fonte e duração das lutas, com o robô especialista.
// Uso: tsx src/tools/reliquias.ts --heroi necromante --ascensao 0 --perfil novo --runs 100 [--pega-tudo]
//   --pega-tudo: o robô procura elites e baús no mapa (enquanto tiver 50%+ de vida) e aceita a relíquia de chefe, como um jogador que pega tudo.
// Imprime um JSON: vitória, relíquias por fonte e ato (sem a inicial), a contagem no Ato 3 andar 12, salas visitadas e turnos médios por tipo de luta.
import { content } from "../data";
import { activeModifiers, combatOptions, createRun, enterRoom, finishCombat, nextRooms, type RunState } from "../engine";
import { OPCOES_DO_ROBO } from "./bot";
import { botStepEspecialista, lutaEspecialista } from "./especialista";
import { perfilDeProgressao, type PerfilDeProgressao } from "./realista";

const arg = (n: string) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : undefined; };
const heroi = arg("--heroi") ?? "guerreiro";
const asc = Number(arg("--ascensao") ?? 0);
const perfil = (arg("--perfil") ?? "novo") as PerfilDeProgressao;
const n = Number(arg("--runs") ?? 100);
const pegaTudo = process.argv.includes("--pega-tudo");
if (pegaTudo) OPCOES_DO_ROBO.reliquiaDeChefe = true;

const VALOR_DA_SALA: Record<string, number> = { elite: 3, treasure: 2, event: 1 };
function melhorCaminho(run: RunState, f: number, i: number, prof: number): number {
  const node = run.map.floors[f - 1]![i]!;
  const v = VALOR_DA_SALA[node.type] ?? 0;
  return prof > 0 && node.next.length > 0 ? v + Math.max(...node.next.map((j) => melhorCaminho(run, f + 1, j, prof - 1))) : v;
}

const mods = activeModifiers(content, perfilDeProgressao(content, heroi, perfil, "especialista"), heroi);
const porFonte: Record<string, number[]> = { elite: [0, 0, 0], boss: [0, 0, 0], bau: [0, 0, 0], evento: [0, 0, 0], loja: [0, 0, 0] };
const salas: Record<string, number> = { elite: 0, treasure: 0, shop: 0, event: 0 };
const turnos: Record<string, { soma: number; lutas: number; ate1: number }> = {};
let venceu = 0, noFim = 0, noAndar12 = 0, chegaram = 0;
for (let seed = 1; seed <= n; seed++) {
  let run: RunState = createRun(content, { seed, character: heroi, modifiers: mods, ascension: asc, locked: [] });
  let marcou = false;
  for (let i = 0; i < 6000 && run.phase !== "dead" && run.phase !== "won"; i++) {
    if (run.phase === "combat") {
      const opts = combatOptions(content, run);
      let luta;
      try { luta = lutaEspecialista(content, opts); } catch { run = { ...run, phase: "dead" }; break; }
      if (luta.result === "won") {
        const t = (turnos[opts.kind ?? "normal"] ??= { soma: 0, lutas: 0, ate1: 0 });
        t.soma += luta.state.turn; t.lutas++; if (luta.state.turn <= 1) t.ate1++;
      }
      run = finishCombat(content, run, luta.state);
      continue;
    }
    const antes = run;
    if (pegaTudo && antes.phase === "map" && run.hp / run.maxHp >= 0.5) {
      const opcoes = nextRooms(run.map, run.position);
      let melhor = opcoes[0]!, nota = -1;
      for (const s of opcoes) { const v = melhorCaminho(run, s.floor, s.index, 4); if (v > nota) { nota = v; melhor = s; } }
      run = enterRoom(content, run, melhor.index);
    } else run = botStepEspecialista(content, run);
    if (antes.phase === "map" && run.position) {
      const tipo = run.map.floors[run.position.floor - 1]![run.position.index]!.type;
      if (tipo in salas) salas[tipo]!++;
    }
    const ganhou = run.relics.length - antes.relics.length;
    if (ganhou > 0) {
      const fonte = antes.phase === "shop" ? "loja" : antes.phase === "treasure" ? "bau" : antes.phase === "event" ? "evento"
        : antes.position && antes.position.floor === antes.map.floors.length ? "boss" : "elite";
      porFonte[fonte]![antes.act - 1]! += ganhou;
    }
    if (!marcou && run.act === 3 && run.position && run.position.floor >= 12) { marcou = true; chegaram++; noAndar12 += run.relics.length - 1; }
  }
  if (run.phase === "won") venceu++;
  noFim += run.relics.length - 1;
}
const r2 = (x: number) => Math.round(x * 100) / 100;
console.log(JSON.stringify({
  heroi, asc, perfil, n, pegaTudo, vitoria: r2((100 * venceu) / n),
  reliquiasNoFim: r2(noFim / n), noAto3Andar12: { runs: chegaram, media: r2(noAndar12 / Math.max(1, chegaram)) },
  porFonteEAto: Object.fromEntries(Object.entries(porFonte).map(([k, v]) => [k, v.map((x) => r2(x / n))])),
  salasPorRun: Object.fromEntries(Object.entries(salas).map(([k, v]) => [k, r2(v / n)])),
  turnos: Object.fromEntries(Object.entries(turnos).map(([k, t]) => [k, { media: r2(t.soma / t.lutas), lutas: t.lutas, em1Turno: r2(t.ate1 / t.lutas) }])),
}));
