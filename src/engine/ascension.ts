// Ascensão: os modificadores de dificuldade vêm de `data/ascension.json` e se acumulam (o nível N inclui os níveis 1 a N).
// Este módulo só combina as regras em números prontos; quem as aplica são os pontos de entrada de sempre:
// `spawnEnemy` (a mesma escala dos inimigos por ato), a geração do mapa, a criação da run, a recompensa e a fogueira.
import type { AscensionLevel, Content, EncounterKind } from "./types";

export interface AscensionMods {
  /** Elites a mais em cada mapa. */
  extraElites: number;
  /** Multiplicador de vida dos inimigos, por tipo de luta. */
  enemyHp: Record<EncounterKind, number>;
  /** Multiplicador de dano dos inimigos, por tipo de luta. */
  enemyDamage: Record<EncounterKind, number>;
  /** Fração da vida máxima com que a run começa. */
  startHp: number;
  /** Espaços de poção a mais (negativo = a menos). */
  potionSlots: number;
  /** Máximo de remoções por visita à loja (Infinity = sem limite). */
  removalsPerShop: number;
  /** Soma à fração de vida curada depois do chefe de um ato. */
  actHeal: number;
  /** Cartas (maldições) que entram no baralho inicial. */
  startCards: string[];
  goldMult: number;
  /** Soma à fração de vida que a fogueira cura (negativo = cura menos). */
  campfireHeal: number;
  playerMaxHp: number;
}

/** Os níveis 1 a `level` (o nível é limitado ao que existe nos dados). */
export function ascensionLevels(content: Content, level: number): AscensionLevel[] {
  return content.ascension.slice(0, Math.max(0, Math.min(level, content.ascension.length)));
}

/** Combina as regras dos níveis 1 a `level`: somas para quantidades e deslocamentos, produtos para multiplicadores. */
export function ascensionMods(content: Content, level: number): AscensionMods {
  const mods: AscensionMods = {
    extraElites: 0, enemyHp: { normal: 1, elite: 1, boss: 1 }, enemyDamage: { normal: 1, elite: 1, boss: 1 }, startHp: 1, potionSlots: 0, removalsPerShop: Infinity, actHeal: 0, startCards: [], goldMult: 1,
    campfireHeal: 0, playerMaxHp: 1,
  };
  for (const lv of ascensionLevels(content, level)) {
    for (const m of lv.modifiers) {
      switch (m.type) {
        case "extraElites": mods.extraElites += m.amount; break;
        case "enemyHp": mods.enemyHp[m.kind] *= m.mult; break;
        case "enemyDamage":
          for (const k of m.kind ? [m.kind] : (["normal", "elite", "boss"] as const)) mods.enemyDamage[k] *= m.mult;
          break;
        case "startHp": mods.startHp *= m.mult; break;
        case "potionSlots": mods.potionSlots += m.delta; break;
        case "removalsPerShop": mods.removalsPerShop = Math.min(mods.removalsPerShop, m.max); break;
        case "actHeal": mods.actHeal += m.delta; break;
        case "startCard": mods.startCards.push(m.card); break;
        case "goldMult": mods.goldMult *= m.mult; break;
        case "campfireHeal": mods.campfireHeal += m.delta; break;
        case "playerMaxHp": mods.playerMaxHp *= m.mult; break;
      }
    }
  }
  return mods;
}

/** O que a dificuldade base e a Ascensão somam à escala de um inimigo da luta `kind` (entra em `spawnEnemy`, junto da escala por ato). */
export function enemyAscension(content: Content, level: number, kind: EncounterKind): { hp: number; dmg: number } {
  const mods = ascensionMods(content, level);
  // A dificuldade base (run.enemyScale) vale em qualquer nível, até no 0; a Ascensão multiplica por cima.
  const base = content.run.enemyScale;
  return { hp: (base?.hp[kind] ?? 1) * mods.enemyHp[kind], dmg: (base?.damage[kind] ?? 1) * mods.enemyDamage[kind] };
}
