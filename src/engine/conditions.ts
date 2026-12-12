import { entity } from "./context";
import { FASE_POR_NOME, faseAtiva } from "./lua";
import { STATUSES } from "./statuses";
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
    case "combo":
      // O Combo é o de antes da carta que está sendo jogada (o motor só o soma depois de converter os efeitos).
      return state.combo >= cond.min;
    case "fase": {
      // Sem Fases da Lua, a condição é falsa — inclusive a negada. Com Eclipse Total, as três fases contam como ativas.
      if (state.fase === null) return false;
      return faseAtiva(state, FASE_POR_NOME[cond.fase]) !== (cond.not === true);
    }
    case "instability":
      // A Instabilidade é a de antes da carta que está sendo jogada (o +1 da Poção só entra depois dos efeitos).
      return state.instabilidade !== null && state.instabilidade >= cond.min;
    case "souls":
      // As Almas são as de antes da carta que está sendo jogada (gastar e ganhar só valem depois dos efeitos virarem ações).
      return state.almas !== undefined && state.almas >= cond.min - (state.almasDesconto ?? 0);
    case "ambush":
      // Emboscada: a carta em jogo consumiu Sombra (o motor marca isso só enquanto converte os efeitos dela).
      return state.emboscada === true;
    case "targetHpBelowHalf": {
      if (target === undefined) return false;
      const e = entity(state, target);
      const max = target === "player" ? state.player.maxHp : state.enemies[target]!.maxHp;
      return e.hp * 2 < max;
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
  // "Sua próxima carta custa 0": um status que paga a carta (o motor o gasta ao jogá-la).
  if (freePlayStatus(hero.statuses) !== null) return 0;
  const alt = def.costIf;
  if (!alt) return def.cost;
  const c = alt.if;
  const holds =
    c.type === "hpBelowHalf" ? hero.hp * 2 < hero.maxHp
    : c.type === "hasStatus" && c.who === "self" ? (hero.statuses[c.status] ?? 0) >= (c.min ?? 1)
    : false;
  return holds ? alt.cost : def.cost;
}

/** Id do status que faz a próxima carta custar 0 (se o herói tem um), ou null. */
export function freePlayStatus(statuses: Statuses): string | null {
  return Object.keys(statuses).find((id) => (statuses[id] ?? 0) > 0 && STATUSES[id]?.playsFree) ?? null;
}
