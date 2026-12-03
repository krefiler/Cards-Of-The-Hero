import { entity } from "./context";
import type { CardDef, CombatState, Condition, Content, EntityRef, Statuses } from "./types";

/** Avalia uma condição de efeito. `target` é o alvo da carta (se houver). */
export function evalCondition(
  content: Content, state: CombatState, cond: Condition, actor: EntityRef, target?: EntityRef,
): boolean {
  switch (cond.type) {
    case "hpBelowHalf": {
      const e = actor === "player" ? state.player : state.enemies[actor]!;
      return e.hp * 2 < e.maxHp;
    }
    case "hasStatus": {
      const ref = cond.who === "self" ? actor : target;
      return ref !== undefined && (entity(state, ref).statuses[cond.status] ?? 0) >= (cond.min ?? 1);
    }
    case "intendsAttack": {
      if (target === undefined || target === "player") return false;
      const enemy = state.enemies[target]!;
      const action = content.enemies[enemy.defId]!.actions.find((a) => a.id === enemy.nextAction);
      return action?.intent === "attack";
    }
  }
}

/** Custo de energia agora: o da carta, ou o alternativo se a condição de `costIf` vale. */
export function cardCostFor(def: CardDef, hero: { hp: number; maxHp: number; statuses: Statuses }): number {
  const alt = def.costIf;
  if (!alt) return def.cost;
  const c = alt.if;
  const holds =
    c.type === "hpBelowHalf" ? hero.hp * 2 < hero.maxHp
    : c.type === "hasStatus" && c.who === "self" ? (hero.statuses[c.status] ?? 0) > 0
    : false;
  return holds ? alt.cost : def.cost;
}
