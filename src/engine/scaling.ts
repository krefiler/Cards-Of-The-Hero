// Escala por ato: fórmula única, aplicada só a inimigos reaproveitados de um ato anterior.
//   vida × (1 + 0,25 × (ato − 1))     dano × (1 + 0,15 × (ato − 1))
import type { CombatEnemy, EnemyDef } from "./types";

export const HP_PER_ACT = 0.25;
export const DMG_PER_ACT = 0.15;

/** Multiplicadores do ato `act` (1 no ato 1). */
export function actScale(act: number): { hp: number; dmg: number } {
  return { hp: 1 + HP_PER_ACT * (act - 1), dmg: 1 + DMG_PER_ACT * (act - 1) };
}

/** Arredonda para baixo, ignorando o ruído de ponto flutuante (ex.: 1,15 × 20 = 22,999…). */
export function scaleDown(value: number, factor: number): number {
  return Math.floor(value * factor + 1e-9);
}

/** Inimigo novo para a luta no ato `act`. O que veio de um ato anterior ganha a escala; o do próprio ato não. A Ascensão vale para todos. */
export function spawnEnemy(
  def: EnemyDef, act: number, uid: number, turn: number, ascension: { hp: number; dmg: number } = { hp: 1, dmg: 1 },
): CombatEnemy {
  const reused = (def.act ?? 1) < act;
  const base = reused ? actScale(act) : { hp: 1, dmg: 1 };
  // Escala por ato e Ascensão entram pelo mesmo ponto: os multiplicadores se acumulam.
  const scale = { hp: base.hp * ascension.hp, dmg: base.dmg * ascension.dmg };
  const hp = scaleDown(def.maxHp, scale.hp);
  return {
    uid, defId: def.id, name: def.name, hp, maxHp: hp, block: 0, statuses: {}, phase: 0, phaseStart: 0,
    summoned: false, spawnTurn: turn, dmgScale: scale.dmg, nextAction: "", history: [],
  };
}
