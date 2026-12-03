// Melhorias entre runs como modificadores em dados (`Modifier`). Funções puras: nada aqui conhece um personagem ou uma carta.
import { STATUSES } from "./statuses";
import type { CardDef, Effect, Modifier } from "./types";

/** Multiplica o `amount` do modificador pelo nível comprado (os sem `amount`, como a Herança, ficam como estão). */
export function scaleModifier(m: Modifier, level: number): Modifier {
  return "amount" in m ? { ...m, amount: m.amount * level } : { ...m };
}

/** Soma o `amount` dos modificadores de um tipo. */
export function sumModifiers(mods: readonly Modifier[], type: Modifier["type"]): number {
  return mods.reduce((sum, m) => (m.type === type && "amount" in m ? sum + m.amount : sum), 0);
}

/** Bônus de vida máxima somado e limitado a `cap` × a vida inicial do personagem (arredondado para baixo). */
export function cappedHpBonus(mods: readonly Modifier[], baseMaxHp: number, cap: number): number {
  return Math.min(sumModifiers(mods, "maxHp"), Math.floor(baseMaxHp * cap + 1e-9));
}

/**
 * A carta com os modificadores aplicados (dano, bloqueio e status a mais). A carta melhorada (`<id>+`) usa os
 * bônus da carta base. Sem nenhum modificador que valha, devolve a própria carta.
 */
export function modifiedCard(def: CardDef, mods: readonly Modifier[]): CardDef {
  const base = def.upgradeOf ?? def.id;
  type CardMod = Extract<Modifier, { type: "cardDamage" | "cardBlock" | "cardStatus" }>;
  const own = mods.filter((m): m is CardMod => (m.type === "cardDamage" || m.type === "cardBlock" || m.type === "cardStatus") && m.card === base);
  if (own.length === 0) return def;
  const effects = def.effects.map((e): Effect => {
    const start = (e as { amount?: number }).amount;
    if (start === undefined) return e;
    let amount = start;
    for (const m of own) {
      if (e.type === "damage" && m.type === "cardDamage") amount += m.amount;
      else if (e.type === "block" && m.type === "cardBlock") amount += m.amount;
      else if (e.type === "applyStatus" && m.type === "cardStatus" && (m.status === undefined || m.status === e.status) && start > 0) amount += m.amount;
    }
    return amount === start ? e : ({ ...e, amount } as Effect);
  });
  return effects.every((e, i) => e === def.effects[i]) ? def : { ...def, effects };
}

/** Quanto a "primeira vez" do status soma agora, e marca os bônus usados. `used` é a lista guardada no combate. */
export function takeFirstStatusBonus(mods: readonly Modifier[], used: string[], status: string): number {
  let bonus = 0;
  mods.forEach((m, i) => {
    if (m.type !== "firstStatusBonus") return;
    const matches = m.status === status || (m.element === true && STATUSES[status]?.element === true);
    const key = `fsb:${i}`;
    if (!matches || used.includes(key)) return;
    used.push(key);
    bonus += m.amount;
  });
  return bonus;
}

/** Efeitos de uma relíquia com os bônus `relicAmount` somados (cura, compra, bloqueio, energia). */
export function relicEffects(relicId: string, effects: Effect[], mods: readonly Modifier[]): Effect[] {
  const extra = mods.reduce((sum, m) => (m.type === "relicAmount" && m.relic === relicId ? sum + m.amount : sum), 0);
  if (extra === 0) return effects;
  return effects.map((e): Effect =>
    (e.type === "heal" && e.amount !== undefined) || e.type === "draw" || e.type === "block" || e.type === "gainEnergy"
      ? ({ ...e, amount: (e as { amount: number }).amount + extra } as Effect)
      : e);
}
