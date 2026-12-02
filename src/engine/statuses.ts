import type { CardDef, CardInstance, Content, CombatState, EntityRef, GameAction, Statuses } from "./types";

export interface HookBase {
  state: CombatState;
  content: Content;
  /** Dono do status. */
  owner: EntityRef;
  stacks: number;
}

/**
 * Um status é um contador preso a uma criatura, mais ganchos. Os ganchos só
 * devolvem ações; a fila é quem as executa.
 */
export interface StatusDef {
  id: string;
  name: string;
  description: string;
  debuff: boolean;
  /** Cai 1 no fim do turno do dono. */
  decaysAtTurnEnd?: boolean;
  /** O bloqueio do dono não some no início do turno dele. */
  keepsBlock?: boolean;

  // Modificadores da fórmula de dano: floor((base + Σadd) × Πdealt × Πtaken)
  damageDealtAdd?(stacks: number): number;
  damageDealtMult?(stacks: number): number;
  damageTakenMult?(stacks: number): number;

  // Ganchos
  onTurnStart?(h: HookBase): GameAction[];
  onTurnEnd?(h: HookBase): GameAction[];
  /** Dispara para todos os status em jogo quando o jogador joga uma carta. */
  onCardPlayed?(h: HookBase & { card: CardInstance; def: CardDef }): GameAction[];
  /** Dispara no dono sempre que ele perde vida (por ataque que passou do bloqueio ou perda direta). */
  onHpLost?(h: HookBase & { amount: number }): GameAction[];
  /** Dispara no dono quando ele é atingido por um ataque (mesmo se o bloqueio absorver tudo). */
  onDamageTaken?(
    h: HookBase & { source: EntityRef; amount: number; blocked: number; hpLost: number },
  ): GameAction[];
}

export const STATUSES: Record<string, StatusDef> = {};

export function registerStatus(def: StatusDef): void {
  STATUSES[def.id] = def;
}

registerStatus({
  id: "strength", name: "Força", debuff: false,
  description: "Soma dano em todos os ataques.",
  damageDealtAdd: (n) => n,
});

registerStatus({
  id: "weak", name: "Fraco", debuff: true, decaysAtTurnEnd: true,
  description: "Causa 25% menos dano com ataques.",
  damageDealtMult: () => 0.75,
});

registerStatus({
  id: "vulnerable", name: "Vulnerável", debuff: true, decaysAtTurnEnd: true,
  description: "Recebe 50% mais dano de ataques.",
  damageTakenMult: () => 1.5,
});

registerStatus({
  id: "poison", name: "Veneno", debuff: true,
  description: "Perde vida no início do próprio turno (ignora bloqueio); o contador cai 1.",
  onTurnStart: ({ owner, stacks }) => [
    { type: "loseHp", target: owner, amount: stacks },
    { type: "applyStatus", target: owner, status: "poison", amount: -1 },
  ],
});

registerStatus({
  id: "ritual", name: "Ritual", debuff: false,
  description: "No fim do turno, ganha Força.",
  onTurnEnd: ({ owner, stacks }) => [{ type: "applyStatus", target: owner, status: "strength", amount: stacks }],
});

registerStatus({
  id: "thorns", name: "Espinhos", debuff: false,
  description: "Quem ataca o dono recebe esse dano de volta.",
  onDamageTaken: ({ owner, source, stacks }) =>
    source === owner ? [] : [{ type: "damage", source: owner, target: source, amount: stacks, raw: true }],
});

registerStatus({
  id: "tactical", name: "Foco Tático", debuff: false,
  description: "No início do turno, compra cartas.",
  onTurnStart: ({ stacks }) => [{ type: "draw", amount: stacks }],
});

registerStatus({
  id: "barricade", name: "Baluarte", debuff: false, keepsBlock: true,
  description: "O bloqueio não desaparece no início do turno.",
});

registerStatus({
  id: "pain", name: "Dor Fortalece", debuff: false,
  description: "Sempre que perde vida, ganha Força.",
  onHpLost: ({ owner, stacks }) => [{ type: "applyStatus", target: owner, status: "strength", amount: stacks }],
});

registerStatus({
  id: "bloodthirst", name: "Lâmina Sedenta", debuff: false,
  description: "No início do turno, ganha Força e perde vida.",
  onTurnStart: ({ owner, stacks }) => [
    { type: "applyStatus", target: owner, status: "strength", amount: stacks },
    { type: "loseHp", target: owner, amount: stacks },
  ],
});

/** Algum dos status mantém o bloqueio do dono no início do turno dele? */
export function keepsBlockAmong(statuses: Statuses): boolean {
  return Object.keys(statuses).some((id) => STATUSES[id]?.keepsBlock);
}

/** Fórmula de dano de um ataque, arredondando para baixo. Nunca negativo. */
export function calcDamage(base: number, attacker: Statuses, target: Statuses): number {
  let add = 0;
  let mult = 1;
  for (const [id, n] of Object.entries(attacker)) {
    const def = STATUSES[id];
    add += def?.damageDealtAdd?.(n) ?? 0;
    mult *= def?.damageDealtMult?.(n) ?? 1;
  }
  for (const [id, n] of Object.entries(target)) {
    mult *= STATUSES[id]?.damageTakenMult?.(n) ?? 1;
  }
  return Math.max(0, Math.floor((base + add) * mult));
}
