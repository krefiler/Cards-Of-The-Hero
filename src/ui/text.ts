// Textos de interface derivados dos dados do jogo. Puro, sem DOM.
import { STATUSES, getIntent, type CardDef, type CombatState, type Content, type Keyword } from "../engine";

export const KEYWORD_NAMES: Record<Keyword, string> = {
  exhaust: "Exaurir", ethereal: "Etérea", innate: "Inata", retain: "Reter",
};

export function statusName(id: string): string {
  return STATUSES[id]?.name ?? id;
}

export function statusAbbr(id: string): string {
  return statusName(id).slice(0, 3).toUpperCase();
}

/** Linhas curtas para desenhar dentro da carta. */
export function cardSummary(def: CardDef): string[] {
  const lines: string[] = [];
  for (const e of def.effects) {
    if (e.type === "damage") lines.push(`${e.amount}${(e.hits ?? 1) > 1 ? `x${e.hits}` : ""} dano`);
    else if (e.type === "block") lines.push(`${e.amount} bloq`);
    else if (e.type === "draw") lines.push(`+${e.amount} carta${e.amount > 1 ? "s" : ""}`);
    else if (e.type === "gainEnergy") lines.push(`+${e.amount} energia`);
    else lines.push(`${statusName(e.status)} ${e.amount}`);
  }
  for (const k of def.keywords ?? []) lines.push(KEYWORD_NAMES[k]);
  return lines;
}

export interface IntentInfo {
  kind: "attack" | "defend" | "buff" | "debuff";
  label: string;
  /** Descrição por extenso, para a linha de informação. */
  description: string;
}

/** O que mostrar acima de um inimigo, calculado pelo motor (com Força, Fraco etc. já aplicados). */
export function intentInfo(content: Content, state: CombatState, index: number): IntentInfo {
  const intent = getIntent(content, state, index);
  const enemy = state.enemies[index]!;
  const action = content.enemies[enemy.defId]!.actions.find((a) => a.id === intent.action)!;
  const parts: string[] = [];
  const long: string[] = [];
  if (intent.hits > 0) {
    parts.push(intent.hits > 1 ? `${intent.damage}x${intent.hits}` : `${intent.damage}`);
    long.push(`ataca por ${intent.damage}${intent.hits > 1 ? ` (${intent.hits} vezes)` : ""}`);
  }
  if (intent.block > 0) {
    parts.push(`+${intent.block}`);
    long.push(`ganha ${intent.block} de bloqueio`);
  }
  for (const e of action.effects) {
    if (e.type !== "applyStatus") continue;
    const self = e.to === "self";
    parts.push(`${statusAbbr(e.status)}${self ? "+" : ""}${e.amount}`);
    long.push(`${self ? "ganha" : "aplica"} ${e.amount} de ${statusName(e.status)}`);
  }
  return { kind: intent.kind, label: parts.join(" "), description: long.join(", ") };
}
