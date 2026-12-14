// Instabilidade e Detonação (Alquimista Errante). Só o Alquimista usa: nas outras classes `state.instabilidade` é null
// e nada aqui acontece.
import { aoDetonarDasArvores, detonacaoExtra } from "./arvores3";
import { detonationHooks, type Ctx } from "./context";
import type { CombatState, GameAction } from "./types";

/** Instabilidade em que o herói Detona sozinho. */
export const LIMITE_DE_INSTABILIDADE = 5;
/** Limite com a Pedra Filosofal. */
export const LIMITE_COM_PEDRA = 4;
/** Dano da Detonação a cada inimigo vivo, e o que a Pedra Filosofal soma. */
export const DANO_DA_DETONACAO = 10;
export const DANO_EXTRA_DA_PEDRA = 5;
/** Instabilidade a partir da qual as cartas "Volátil:" valem. */
export const INSTABILIDADE_VOLATIL = 3;

/** A classe joga com Instabilidade nesta luta? */
export const temInstabilidade = (state: CombatState): boolean => state.instabilidade !== null;

const temPedra = (state: CombatState): boolean => (state.player.statuses["philosopherStone"] ?? 0) > 0;

/** Instabilidade em que a Detonação acontece agora. */
export const limiteDeInstabilidade = (state: CombatState): number => (temPedra(state) ? LIMITE_COM_PEDRA : LIMITE_DE_INSTABILIDADE);

/** Dano que cada inimigo recebe de uma Detonação automática agora. */
export const danoDaDetonacao = (state: CombatState): number => DANO_DA_DETONACAO + (temPedra(state) ? DANO_EXTRA_DA_PEDRA : 0);

/**
 * Detona: anota o evento, zera a Instabilidade e devolve o dano a cada inimigo vivo (dano direto, sem Força nem
 * Vulnerável) seguido dos ganchos "ao Detonar" dos status do herói.
 */
function detonar(ctx: Ctx, dano: number): GameAction[] {
  const { state } = ctx;
  const antes = state.instabilidade ?? 0;
  state.instabilidade = 0;
  ctx.events.push({ type: "detonation", damage: dano });
  if (antes > 0) ctx.events.push({ type: "instability", amount: -antes, total: 0 });
  const total = dano > 0 ? dano + detonacaoExtra(state) : 0; // Detonação Forte
  const golpes: GameAction[] = state.enemies.flatMap((e, i): GameAction[] =>
    e.hp > 0 && total > 0 ? [{ type: "damage", source: "player", target: i, amount: total, raw: true }] : []);
  return [...golpes, ...detonationHooks(ctx), ...aoDetonarDasArvores(ctx)];
}

/**
 * Muda a Instabilidade em `amount` (nunca abaixo de 0). Se subir até o limite, o herói Detona e volta a 0.
 * Devolve as ações da Detonação (se houve). Sem Instabilidade na luta, não faz nada.
 */
export function changeInstability(ctx: Ctx, amount: number): GameAction[] {
  const { state } = ctx;
  if (state.instabilidade === null) return [];
  const antes = state.instabilidade;
  const limite = limiteDeInstabilidade(state);
  if (amount > 0 && antes + amount >= limite) {
    if (limite > antes) ctx.events.push({ type: "instability", amount: limite - antes, total: limite });
    state.instabilidade = limite;
    return detonar(ctx, danoDaDetonacao(state));
  }
  state.instabilidade = Math.max(0, antes + amount);
  if (state.instabilidade !== antes) ctx.events.push({ type: "instability", amount: state.instabilidade - antes, total: state.instabilidade });
  return [];
}

/** Zera a Instabilidade sem Detonar ("gaste toda a Instabilidade"); devolve quanto havia. */
export function spendInstability(ctx: Ctx): number {
  const { state } = ctx;
  const antes = state.instabilidade ?? 0;
  if (antes > 0) {
    state.instabilidade = 0;
    ctx.events.push({ type: "instability", amount: -antes, total: 0 });
  }
  return antes;
}

/** "Detone agora": `porPonto` de dano a todos por ponto de Instabilidade; zera e dispara "ao Detonar". */
export function detonateNow(ctx: Ctx, porPonto: number): GameAction[] {
  const pontos = ctx.state.instabilidade ?? 0;
  if (pontos <= 0) return [];
  return detonar(ctx, porPonto * pontos);
}

/** A Instabilidade do herói (0 se a classe não a usa). */
export const instabilidadeDe = (state: CombatState): number => state.instabilidade ?? 0;
