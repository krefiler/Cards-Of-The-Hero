// Ícones de status e de Poderes, e o tempo das dicas. Puro (sem canvas): a tela só desenha o que sai daqui.
import { STATUSES, type CardDef, type CardInstance, type Content } from "../engine";
import type { Rect } from "./layout";

/** Símbolos de 7x7 pixels (1 = pixel aceso). */
export const GLYPHS: Record<string, string[]> = {
  flame: ["0001000", "0011000", "0011100", "0111110", "0111110", "0111110", "0011100"],
  snow: ["1001001", "0101010", "0011100", "1111111", "0011100", "0101010", "1001001"],
  bolt: ["0000110", "0001100", "0011000", "0111110", "0001100", "0011000", "0110000"],
  target: ["0011100", "0100010", "1001001", "1010101", "1001001", "0100010", "0011100"],
  up: ["0001000", "0011100", "0111110", "1011101", "0001000", "0001000", "0001000"],
  down: ["0001000", "0001000", "0001000", "1011101", "0111110", "0011100", "0001000"],
  crack: ["1111111", "1101011", "1110111", "0111110", "0110110", "0011100", "0001000"],
  drop: ["0001000", "0001000", "0011100", "0111110", "0111110", "0111110", "0011100"],
  spikes: ["1010101", "0111110", "1111111", "0111110", "1111111", "0111110", "1010101"],
  star: ["0001000", "0001000", "1111111", "0011100", "0111110", "0110110", "1100011"],
  shield: ["1111111", "1111111", "1111111", "0111110", "0011100", "0001000", "0000000"],
  eye: ["0000000", "0011100", "0100010", "1011101", "0100010", "0011100", "0000000"],
  arrow: ["0000111", "0000011", "0000101", "0001000", "0010000", "0100000", "1000000"],
};

export interface StatusStyle {
  glyph: string;
  /** Cor do símbolo e da moldura (o fundo é sempre o azul escuro do jogo, para o contraste). */
  color: string;
}

/** Cor e símbolo por tipo de status. Os que não estão aqui ganham um símbolo e uma cor pelo tipo (bônus ou penalidade). */
const STYLES: Record<string, StatusStyle> = {
  burn: { glyph: "flame", color: "#ff6a4d" },
  chill: { glyph: "snow", color: "#73eff7" },
  frozen: { glyph: "snow", color: "#ffffff" },
  resonance: { glyph: "star", color: "#6fa8ff" },
  shock: { glyph: "bolt", color: "#ffe14d" },
  mark: { glyph: "target", color: "#ff6b9d" },
  strength: { glyph: "up", color: "#ffa24d" },
  weak: { glyph: "down", color: "#b4cddc" },
  vulnerable: { glyph: "crack", color: "#c77dff" },
  poison: { glyph: "drop", color: "#a7f070" },
  thorns: { glyph: "spikes", color: "#41a6f6" },
  // Espadachim: o Combo e a Carga Arcana ficam discretos, na cor do arcano
  combo: { glyph: "up", color: "#73eff7" },
  arcaneCharge: { glyph: "star", color: "#41d6f6" },
  rhythm: { glyph: "up", color: "#73eff7" },
  comboMaster: { glyph: "up", color: "#ffcd75" },
  turquoiseAura: { glyph: "star", color: "#73eff7" },
  livingBlade: { glyph: "arrow", color: "#41d6f6" },
  freeNext: { glyph: "arrow", color: "#ffcd75" },
  retaliate: { glyph: "spikes", color: "#ff6a4d" },
  // Bruxa Astral: fases da lua e atordoamento
  lunarTide: { glyph: "shield", color: "#73eff7" },
  swiftOrbit: { glyph: "arrow", color: "#ffcd75" },
  cosmosMaster: { glyph: "star", color: "#ffcd75" },
  eternalMoon: { glyph: "star", color: "#b4cddc" },
  eclipseTotal: { glyph: "eye", color: "#ffcd75" },
  stunned: { glyph: "bolt", color: "#ffe14d" },
  // Guardião Silvestre: verde e laranja
  rooted: { glyph: "down", color: "#9aa32e" },
  symbiosis: { glyph: "shield", color: "#4f9a3f" },
  forestRage: { glyph: "up", color: "#e8863a" },
  eternalSeeding: { glyph: "star", color: "#e8863a" },
  motherTree: { glyph: "star", color: "#4f9a3f" },
  ancientForest: { glyph: "eye", color: "#4f9a3f" },
  eternalRoots: { glyph: "shield", color: "#9aa32e" },
  heartForest: { glyph: "drop", color: "#e8863a" },
  // Assassino: Sangramento vermelho, Sombra roxa, Esquiva azul-aço
  bleed: { glyph: "drop", color: "#d6203a" },
  umbra: { glyph: "eye", color: "#b37bff" },
  dodge: { glyph: "arrow", color: "#73c2ff" },
  counter: { glyph: "spikes", color: "#73c2ff" },
  counterBleed: { glyph: "drop", color: "#d6203a" },
  sedeDeSangue: { glyph: "drop", color: "#d6203a" },
  openVeins: { glyph: "crack", color: "#d6203a" },
  livingShadow: { glyph: "eye", color: "#b37bff" },
  bladeDance: { glyph: "arrow", color: "#b4cddc" },
  // Guerreiro: Fúria vermelha, Armadura em aço
  furia: { glyph: "flame", color: "#ff6a4d" },
  armadura: { glyph: "shield", color: "#b4cddc" },
  peleDeFerro: { glyph: "shield", color: "#ff6a4d" },
  sangueFervendo: { glyph: "flame", color: "#ffcd75" },
  inabalavel: { glyph: "shield", color: "#ffcd75" },
  // Poderes e outros bônus
  flameAura: { glyph: "flame", color: "#ffcd75" },
  overload: { glyph: "bolt", color: "#ffcd75" },
  elementalist: { glyph: "star", color: "#ffcd75" },
  hunter: { glyph: "eye", color: "#ff6b9d" },
  mira: { glyph: "target", color: "#38b764" },
  olhoTreinado: { glyph: "eye", color: "#38b764" },
  calmAim: { glyph: "shield", color: "#73eff7" },
  shadow: { glyph: "eye", color: "#b4cddc" },
  barricade: { glyph: "shield", color: "#73eff7" },
  pain: { glyph: "spikes", color: "#ff6a4d" },
  bloodthirst: { glyph: "drop", color: "#ff6a4d" },
};

export function statusStyle(id: string): StatusStyle {
  const known = STYLES[id];
  if (known) return known;
  const debuff = STATUSES[id]?.debuff ?? false;
  return debuff ? { glyph: "down", color: "#ef7d57" } : { glyph: "star", color: "#a7f070" };
}

/** O ícone (símbolo e cor) da origem de um dano: o do status, o da carta de status/maldição ou o da relíquia. */
export function iconeDaFonte(fonte: { tipo: "status" | "carta" | "relíquia"; id: string }): StatusStyle {
  if (fonte.tipo === "status") return statusStyle(fonte.id);
  if (fonte.id === "queimadura") return { glyph: "flame", color: "#ff6a4d" };
  if (fonte.tipo === "carta") return { glyph: "crack", color: "#ef7d57" };
  return { glyph: "star", color: "#f5c15c" };
}

export const CHIP_H = 11;
export const CHIP_ICON = 11;
const CHIP_GAP = 2;

export interface Chip {
  id: string;
  n: number;
  rect: Rect;
}

/**
 * Ícones de status em linhas centradas em `cx`, a partir de `y`: cada um tem o símbolo (11x11) e o número ao lado.
 * `textWidth` mede o número. Uma linha leva até `maxW` unidades.
 */
export function layoutChips(statuses: Record<string, number>, cx: number, y: number, textWidth: (s: string) => number, maxW = 62): Chip[] {
  const items = Object.entries(statuses).filter(([, n]) => n !== 0).map(([id, n]) => ({ id, n, w: CHIP_ICON + 2 + Math.ceil(textWidth(String(n))) }));
  const rows: (typeof items)[] = [[]];
  let used = 0;
  for (const item of items) {
    if (used + item.w > maxW && rows[rows.length - 1]!.length > 0) {
      rows.push([]);
      used = 0;
    }
    rows[rows.length - 1]!.push(item);
    used += item.w + CHIP_GAP;
  }
  const out: Chip[] = [];
  rows.forEach((row, ri) => {
    let x = Math.round(cx - (row.reduce((sum, c) => sum + c.w + CHIP_GAP, 0) - CHIP_GAP) / 2);
    for (const c of row) {
      out.push({ id: c.id, n: c.n, rect: { x, y: y + ri * (CHIP_H + 1), w: c.w, h: CHIP_H } });
      x += c.w + CHIP_GAP;
    }
  });
  return out;
}

// ---------- Poderes ativos ----------

export interface PowerIcon {
  /** Id da carta (uma entrada por Poder diferente). */
  card: string;
  name: string;
  description: string;
  /** Cópias jogadas. */
  copies: number;
  /** Status que o Poder mantém no herói (se for o caso) e o contador atual dele. */
  status: string | null;
  stacks: number;
  style: StatusStyle;
}

/** Um ícone por Poder diferente, na ordem em que entraram em jogo. */
export function powerIcons(content: Content, powers: readonly CardInstance[], playerStatuses: Record<string, number>): PowerIcon[] {
  const out: PowerIcon[] = [];
  for (const p of powers) {
    const def = content.cards[p.id];
    if (!def) continue;
    const existing = out.find((o) => o.card === def.id);
    if (existing) {
      existing.copies++;
      continue;
    }
    const effect = def.effects.find((e) => e.type === "applyStatus" && (e.to ?? "target") === "self");
    const status = effect && effect.type === "applyStatus" ? effect.status : null;
    out.push({
      card: def.id, name: def.name, description: def.description ?? "", copies: 1, status,
      stacks: status ? playerStatuses[status] ?? 0 : 0,
      style: status ? statusStyle(status) : { glyph: "star", color: "#c77dff" },
    });
  }
  return out;
}

/** Contador a mostrar sobre o ícone do Poder: o do status que ele mantém, ou as cópias (só se passa de 1). */
export function powerCounter(icon: PowerIcon): number | null {
  const n = icon.status ? Math.max(icon.stacks, icon.copies) : icon.copies;
  return n > 1 ? n : null;
}

// ---------- Destino da carta jogada ----------

export type CardDestination = "discard" | "exhaust" | "power";

/** Para onde a carta vai depois de jogada: a barra de Poderes, a pilha de exaustão ou o descarte. */
export function destinationOf(def: CardDef): CardDestination {
  if (def.type === "power") return "power";
  return def.keywords?.includes("exhaust") ? "exhaust" : "discard";
}

/** Duração da viagem da carta jogada até o destino (ms). */
export const PLAY_FLIGHT_MS = 400;

// ---------- Dicas ----------

/** Atraso até a dica aparecer e tempo até ela sumir sozinha (ms). */
export const TOOLTIP_DELAY_MS = 300;
export const TOOLTIP_LIFE_MS = 4500;

/** Controla uma dica: aparece depois do atraso, some sozinha, e recomeça ao mudar de elemento. */
export class TooltipTimer {
  private key: string | null = null;
  private since = 0;

  /** `key`: o elemento sob o mouse (ou null). Devolve se a dica deve estar na tela agora. */
  update(key: string | null, now: number): boolean {
    if (key !== this.key) {
      this.key = key;
      this.since = now;
    }
    if (key === null) return false;
    const age = now - this.since;
    return age >= TOOLTIP_DELAY_MS && age < TOOLTIP_DELAY_MS + TOOLTIP_LIFE_MS;
  }
}
