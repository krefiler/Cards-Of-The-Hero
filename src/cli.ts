// Combate por linha de comando: o robô joga e o log aparece no terminal.
// Uso: npm run play -- [semente] [encontro]
import { content } from "./data";
import type { CombatEvent, CombatState } from "./engine";
import { runBotCombat } from "./tools/bot";

const seed = Number(process.argv[2] ?? 1);
const encounter = process.argv[3] ?? "duo-inicial";
const cardName = (id: string) => content.cards[id]?.name ?? id;

function format(ev: CombatEvent, s: CombatState): string | null {
  const who = (t: "player" | number) => (t === "player" ? "Jogador" : s.enemies[t]!.name);
  switch (ev.type) {
    case "combatStart": return `Combate (semente ${ev.seed})`;
    case "turnStart": return `\n== Turno ${ev.turn} ==`;
    case "shuffle": return "  (descarte embaralhado na compra)";
    case "cardPlayed": return `  Joga ${cardName(ev.card.id)}${ev.targetIndex !== undefined ? ` em ${s.enemies[ev.targetIndex]!.name}` : ""}`;
    case "damage": return `    ${who(ev.target)} sofre ${ev.hpLost} (bloqueou ${ev.blocked}) → ${ev.hp} PV`;
    case "block": return `    ${who(ev.target)} ganha ${ev.amount} de bloqueio`;
    case "hpLoss": return `    ${who(ev.target)} perde ${ev.amount} de vida → ${ev.hp} PV`;
    case "status": return `    ${who(ev.target)}: ${ev.status} ${ev.amount > 0 ? "+" : ""}${ev.amount} (total ${ev.total})`;
    case "exhaust": return `    ${cardName(ev.card.id)} exaurida`;
    case "death": return `    ${who(ev.target)} morreu`;
    case "enemyAction": return `  ${s.enemies[ev.enemy]!.name} usa ${ev.action}`;
    case "combatEnd": return `\nResultado: ${ev.result === "won" ? "vitória" : "derrota"}`;
    default: return null;
  }
}

const r = runBotCombat(content, { seed, character: "guerreiro", encounter });
for (const ev of r.events) {
  const line = format(ev, r.state);
  if (line) console.log(line);
}
console.log(`Turnos: ${r.turns} | PV final: ${r.hp}`);
