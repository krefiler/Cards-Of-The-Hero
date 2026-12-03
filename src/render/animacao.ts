// Que animação e que efeito cada carta jogada dispara no herói. A regra vale para qualquer carta; uma carta pode
// escolher a dela no campo `animacao` dos dados.
import { STATUSES, type CardDef } from "../engine";

export type TipoDeJogada = "ataque" | "estocada" | "defesa" | "buff" | "habilidade" | "investida" | "dimensional";

/**
 * - `ataque`: golpe comum (herói ataca, corte arcano sobre o alvo, impacto ao dar o dano);
 * - `estocada`: investida (a estocada sai do herói; impacto ao dar o dano);
 * - `defesa`: carta que dá Bloqueio (herói se defende, com o escudo);
 * - `buff`: reforça o próprio herói (animação de habilidade e o redemoinho em volta dele);
 * - `habilidade`: carta especial (animação de habilidade);
 * - `investida`: golpe especial feito com a animação de habilidade (a estocada sai do herói, depois o impacto);
 * - `dimensional`: golpe especial em todos, com a animação de habilidade e o corte dimensional sobre cada alvo.
 * Cartas sem nada disso (comprar, energia...) não animam o herói.
 */
export function tipoDeJogada(def: CardDef): TipoDeJogada | null {
  if (def.animacao) return def.animacao;
  if (def.type === "attack") return "ataque";
  if (def.effects.some((e) => e.type === "block")) return "defesa";
  if (def.type === "power") return "buff";
  // Habilidade que reforça o próprio herói (ex.: Rugido): um buff.
  if (def.effects.some((e) => e.type === "applyStatus" && e.to === "self" && !STATUSES[e.status]?.debuff)) return "buff";
  return null;
}
