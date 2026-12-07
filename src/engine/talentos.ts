// Talentos da árvore nova (hoje, a do Necromante): o dado só diz `{ type: "talent", id, amount }` e o motor lê o `id` onde o efeito acontece.
// Aqui ficam só as leituras e as marcas de "uma vez por combate / por turno"; o efeito de cada talento mora no ponto do motor que ele muda.
import type { CardDef, CombatState, Content } from "./types";

/** Soma dos níveis do talento `id` que o herói leva para este combate (0 se não tem). */
export const talento = (state: Pick<CombatState, "modifiers">, id: string): number =>
  state.modifiers.reduce((n, m) => (m.type === "talent" && m.id === id ? n + m.amount : n), 0);

/** Uma vez por combate: devolve true na primeira vez que o talento (que o herói tem) é usado, e false depois. */
export function umaVezPorCombate(state: CombatState, id: string): boolean {
  if (talento(state, id) <= 0 || state.modsUsed.includes(`tal:${id}`)) return false;
  state.modsUsed.push(`tal:${id}`);
  return true;
}

/** Já usou o talento (uma vez por combate) sem gastar a vez? */
export const jaUsadoNoCombate = (state: CombatState, id: string): boolean => state.modsUsed.includes(`tal:${id}`);

/** Uma vez por turno: true na primeira vez neste turno (a lista `turnUsed` zera a cada turno). */
export function umaVezPorTurno(state: CombatState, id: string): boolean {
  if (talento(state, id) <= 0 || state.turnUsed.includes(`tal:${id}`)) return false;
  state.turnUsed.push(`tal:${id}`);
  return true;
}

export const contador = (state: CombatState, nome: string): number => state.contadores?.[nome] ?? 0;

export function somarContador(state: CombatState, nome: string, delta: number): number {
  state.contadores = { ...state.contadores, [nome]: contador(state, nome) + delta };
  return state.contadores[nome]!;
}

/** O id da carta sem o sufixo da versão melhorada. */
export const idBase = (def: Pick<CardDef, "id" | "upgradeOf">): string => def.upgradeOf ?? def.id;

/** A carta tem efeito de Sangue (perda de vida) que vale agora? */
export const temSangue = (def: CardDef): boolean => def.effects.some((e) => e.type === "loseHp" && e.amount > 0);

/** Almas que a carta cobraria (o menor "Almas X" entre as condições dela), ou null se ela não gasta Almas. */
export function custoEmAlmas(def: CardDef): number | null {
  const custos = def.effects.flatMap((e) => (e.if?.type === "souls" ? [e.if.min] : []));
  return custos.length === 0 ? null : Math.min(...custos);
}

export type { Content };
