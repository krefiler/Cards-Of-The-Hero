// Fases da Lua (Bruxa Astral). Só a Bruxa usa: nas outras classes `state.fase` é null e nada aqui acontece.
import type { CombatState } from "./types";

/** 0 = Crescente, 1 = Cheia, 2 = Minguante. */
export const CRESCENTE = 0;
export const CHEIA = 1;
export const MINGUANTE = 2;
export const NOMES_DAS_FASES = ["Crescente", "Cheia", "Minguante"] as const;
/** Condição de carta (`fase`) → número da fase. */
export const FASE_POR_NOME = { crescente: CRESCENTE, cheia: CHEIA, minguante: MINGUANTE } as const;

/** Compra extra no início do turno em que a fase é Crescente. */
export const CARTAS_DA_CRESCENTE = 1;
/** Dano extra de cada golpe (como a Força) enquanto a fase é Cheia. */
export const DANO_DA_CHEIA = 3;
/** Bloqueio ganho ao encerrar o turno em Minguante. */
export const BLOQUEIO_DA_MINGUANTE = 5;

/** A fase seguinte do ciclo. */
export const proximaFase = (fase: number): number => (fase + 1) % 3;

/** A classe joga com Fases da Lua nesta luta? */
export const temFases = (state: CombatState): boolean => state.fase !== null;

/** O passivo da fase `fase` vale agora? (a fase atual, ou qualquer uma com o Eclipse Total) */
export function faseAtiva(state: CombatState, fase: number): boolean {
  if (state.fase === null) return false;
  return state.fase === fase || (state.player.statuses["eclipseTotal"] ?? 0) > 0;
}
