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
  const anexos = mods.flatMap((m) => (m.type === "cardAppend" && m.card === base ? [m.effect] : []));
  const desconto = sumModifiers(mods, "bloodDiscount"); // Sangue Frio: as cartas de Sangue cobram menos vida
  if (own.length === 0 && anexos.length === 0 && !(desconto > 0 && def.effects.some((e) => e.type === "loseHp"))) return def;
  const ajusta = (e: Effect): Effect => {
    if (e.type === "repeat") {
      const dentro = e.effects.map(ajusta); // Lâmina Suja: o bônus vale em cada golpe repetido
      return dentro.every((x, i) => x === e.effects[i]) ? e : { ...e, effects: dentro };
    }
    const start = (e as { amount?: number }).amount;
    if (start === undefined) return e;
    if (e.type === "loseHp" && desconto > 0) return start - desconto === start ? e : { ...e, amount: Math.max(0, start - desconto) };
    let amount = start;
    for (const m of own) {
      if (e.type === "damage" && m.type === "cardDamage") amount += m.amount;
      else if (e.type === "block" && m.type === "cardBlock") amount += m.amount;
      else if (e.type === "applyStatus" && m.type === "cardStatus" && (m.status === undefined || m.status === e.status) && start > 0) amount += m.amount;
    }
    return amount === start ? e : ({ ...e, amount } as Effect);
  };
  const efeitos = def.effects.map(ajusta);
  const effects = [...efeitos, ...anexos];
  return effects.length === def.effects.length && effects.every((e, i) => e === def.effects[i]) ? def : { ...def, effects };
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
  const own = mods.filter((m): m is Extract<Modifier, { type: "relicAmount" }> => m.type === "relicAmount" && m.relic === relicId);
  const compras = mods.reduce((sum, m) => (m.type === "relicDraw" && m.relic === relicId ? sum + m.amount : sum), 0);
  const invocar = mods.reduce((sum, m) => (m.type === "relicSummon" && m.relic === relicId ? sum + m.amount : sum), 0);
  if (own.length === 0 && compras === 0 && invocar === 0) return effects;
  const comInvocacao = invocar === 0 ? effects : effects.map((e): Effect => (e.type === "summonAlly" ? { ...e, count: (e.count ?? 1) + invocar } : e));
  const base = own.length === 0 ? comInvocacao : comInvocacao.map((e): Effect => {
    // Sem `effect`, vale para cura, compra, bloqueio e energia; com `effect`, só para esse tipo de efeito.
    const extra = own.reduce((sum, m) => (m.effect === undefined
      ? (e.type === "heal" && e.amount !== undefined) || e.type === "draw" || e.type === "block" || e.type === "gainEnergy"
      : m.effect === e.type) ? sum + m.amount : sum, 0);
    if (extra === 0) return e;
    // Aliados invocados: o bônus vira vida a mais (Semente Forte), não quantidade.
    if (e.type === "summonAlly") return { ...e, hp: (e.hp ?? 0) + extra };
    return { ...e, amount: (e as { amount: number }).amount + extra } as Effect;
  });
  return compras > 0 ? [...base, { type: "draw", amount: compras }] : base;
}

/** Marca como usado e devolve o bônus "uma vez por combate" do tipo dado (soma de `amount`), ou 0 se já foi usado. */
export function takeOncePerCombat(mods: readonly Modifier[], used: string[], type: "firstAttackCombo" | "firstPhaseDraw" | "firstPotionPoison" | "firstSacrificeDraw"): number {
  let bonus = 0;
  mods.forEach((m, i) => {
    if (m.type !== type) return;
    const key = `${type}:${i}`;
    if (used.includes(key)) return;
    used.push(key);
    bonus += m.amount;
  });
  return bonus;
}
