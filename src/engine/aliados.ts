// Sistema de Aliados: aliados invocados ficam ao lado do herói, com vida e ataque próprios (Guardião Silvestre e, depois, Necromante).
// Aqui ficam as regras de campo (limite, invocar, crescer, fortalecer, curar). O ataque dos aliados e o dano que eles recebem
// passam pela fila de ações (`actions.ts`), porque dependem de mortes, fases e ganchos.
import type { Ctx } from "./context";
import { EngineError } from "./context";
import { LIMITE_COM_SENHOR, LIMITE_DO_NECROMANTE } from "./necromante";
import { contador, somarContador, talento, umaVezPorCombate } from "./talentos";
import type { CombatAlly, CombatState, Modifier } from "./types";

/** Aliados em campo ao mesmo tempo (4 com a Floresta Antiga). */
export const LIMITE_DE_ALIADOS = 3;
export const LIMITE_COM_FLORESTA = 4;
/** Crescimento: a cada início de turno, até este número de vezes (depois o aliado é Adulto). */
export const CRESCIMENTO_MAXIMO = 3;
export const VIDA_POR_CRESCIMENTO = 2;
export const ATAQUE_POR_CRESCIMENTO = 1;
/** Campo cheio: invocar fortalece o aliado mais fraco com isto. */
export const FORTALECER_VIDA = 3;
export const FORTALECER_ATAQUE = 1;

/** Quantos aliados cabem no campo agora. */
export const limiteDeAliados = (state: CombatState): number => {
  // O Necromante tem o campo maior (5; 7 com o Senhor dos Mortos); o Guardião, 3 (4 com a Floresta Antiga).
  // Rei dos Ossos (talento final): o campo ganha 1 lugar.
  if (state.almas !== undefined) return ((state.player.statuses["lordOfDead"] ?? 0) > 0 ? LIMITE_COM_SENHOR : LIMITE_DO_NECROMANTE) + talento(state, "rei-dos-ossos");
  // Floresta Plena (talento final do Guardião): com a Floresta Antiga o campo vai a 5 (em vez de 4).
  // Floresta Plena também dá +1 lugar sem a Floresta Antiga.
  return (state.player.statuses["ancientForest"] ?? 0) > 0 ? LIMITE_COM_FLORESTA + talento(state, "floresta-plena") : LIMITE_DE_ALIADOS + (talento(state, "floresta-plena") > 0 ? 1 : 0);
};

/** Os aliados vivos, em ordem de campo (quem morre sai da lista, então é a própria lista). */
export const aliadosVivos = (state: CombatState): CombatAlly[] => (state.allies ?? []).filter((a) => a.hp > 0);

/** Primeiro aliado vivo com Provocação (o que recebe os ataques de alvo único), ou null. */
/**
 * Quem leva o ataque de alvo único que o inimigo anunciou: o aliado com Provocação, senão o aliado sorteado no anúncio (se ainda vive),
 * senão o herói (`null`).
 */
export function alvoDoAtaque(state: CombatState, enemyIndex: number): CombatAlly | null {
  const provocador = aliadoProvocador(state);
  if (provocador) return provocador;
  const uid = state.enemies[enemyIndex]?.alvoAliado;
  return uid === undefined ? null : aliadosVivos(state).find((a) => a.uid === uid) ?? null;
}

export const aliadoProvocador = (state: CombatState): CombatAlly | null => aliadosVivos(state).find((a) => a.taunt) ?? null;

/** Soma do ataque dos aliados vivos (a Ira do Guardião). */
export const ataqueDosAliados = (state: CombatState): number => aliadosVivos(state).reduce((n, a) => n + a.attack, 0);

const copia = (a: CombatAlly): CombatAlly => JSON.parse(JSON.stringify(a)) as CombatAlly;

/** O aliado com menos a oferecer (vida máxima + ataque); em empate, o que entrou primeiro. */
function maisFraco(state: CombatState): CombatAlly | undefined {
  let pior: CombatAlly | undefined;
  for (const a of aliadosVivos(state)) if (!pior || a.maxHp + a.attack < pior.maxHp + pior.attack) pior = a;
  return pior;
}

/** Cresce o aliado um passo (+2 de vida e +1 de ataque). Devolve false se ele já é Adulto. */
export function crescerAliado(ctx: Ctx, ally: CombatAlly): boolean {
  if (ally.noGrowth || ally.stage >= CRESCIMENTO_MAXIMO) return false;
  ally.stage += 1;
  ally.maxHp += VIDA_POR_CRESCIMENTO;
  ally.hp += VIDA_POR_CRESCIMENTO;
  ally.attack += ATAQUE_POR_CRESCIMENTO;
  ctx.events.push({ type: "allyChange", ally: copia(ally), cause: "grow" });
  const { state } = ctx;
  // Raízes Compartilhadas: quando um aliado vira Adulto, 3 de bloqueio. Polinização: quando um aliado cresce, cura 1 (até 3 por turno).
  const adulto = talento(state, "raizes-compartilhadas");
  if (adulto > 0 && ally.stage >= CRESCIMENTO_MAXIMO) {
    state.player.block += adulto;
    ctx.events.push({ type: "block", target: "player", amount: adulto, total: state.player.block });
  }
  if (talento(state, "polinizacao") > 0 && contador(state, "polinizacao") < 1 && state.player.hp < state.player.maxHp) {
    somarContador(state, "polinizacao", 1);
    state.player.hp += 1;
    ctx.events.push({ type: "heal", target: "player", amount: 1, hp: state.player.hp });
  }
  return true;
}

/** Início de cada turno do jogador: todo aliado vivo cresce. */
export function crescerTodos(ctx: Ctx): void {
  for (const a of aliadosVivos(ctx.state)) crescerAliado(ctx, a);
}

/** "Um aliado cresce agora": o que ainda tem mais passos a crescer (em empate, o primeiro). */
export function crescerUm(ctx: Ctx): void {
  let alvo: CombatAlly | undefined;
  for (const a of aliadosVivos(ctx.state)) if (!a.noGrowth && a.stage < CRESCIMENTO_MAXIMO && (!alvo || a.stage < alvo.stage)) alvo = a;
  if (alvo) crescerAliado(ctx, alvo);
}

/** Todos os aliados ganham vida (máxima e atual) e ataque. */
export function fortalecerAliados(ctx: Ctx, hp: number, attack: number): void {
  for (const a of aliadosVivos(ctx.state)) {
    a.maxHp += hp;
    a.hp += hp;
    a.attack += attack;
    ctx.events.push({ type: "allyChange", ally: copia(a), cause: "buff" });
  }
}

/** Cura cada aliado vivo em até `amount` (sem passar do máximo). */
export function curarAliados(ctx: Ctx, amount: number): void {
  for (const a of aliadosVivos(ctx.state)) {
    const ganho = Math.min(a.maxHp - a.hp, amount);
    if (ganho <= 0) continue;
    a.hp += ganho;
    ctx.events.push({ type: "allyChange", ally: copia(a), cause: "heal" });
  }
}

/** Passos de crescimento que o primeiro aliado de cada combate ganha na hora (melhoria entre runs "Primeiro Broto"). */
function crescimentoDoPrimeiro(state: CombatState): number {
  let n = 0;
  state.modifiers.forEach((m: Modifier, i) => {
    if (m.type !== "firstAllyGrowth") return;
    const key = `firstAllyGrowth:${i}`;
    if (state.modsUsed.includes(key)) return;
    state.modsUsed.push(key);
    n += m.amount;
  });
  return n;
}

/**
 * Invoca `count` aliados. Com o campo cheio, em vez de entrar um novo, o aliado mais fraco é fortalecido
 * (ou nada acontece, se `ifRoom`).
 */
export function invocarAliados(ctx: Ctx, ally: string, count: number, extraHp = 0, ifRoom = false): void {
  const { state, content } = ctx;
  const def = content.allies[ally];
  if (!def) throw new EngineError(`Aliado desconhecido: ${ally}`);
  for (let i = 0; i < count; i++) {
    if (aliadosVivos(state).length >= limiteDeAliados(state)) {
      if (ifRoom || def.noGrowth) return; // campo cheio: o aliado do Necromante simplesmente não entra
      const fraco = maisFraco(state);
      if (fraco) {
        const vida = talento(state, "bosque-denso") || FORTALECER_VIDA; // Bosque Denso: +6 de vida em vez de +3
        fraco.maxHp += vida;
        fraco.hp += vida;
        fraco.attack += FORTALECER_ATAQUE;
        ctx.events.push({ type: "allyChange", ally: copia(fraco), cause: "buff" });
      }
      continue;
    }
    const raiva = (state.player.statuses["forestRage"] ?? 0) + (state.player.statuses["lordOfDead"] ?? 0);
    const ossos = 3 * (state.player.statuses["hardenedBones"] ?? 0); // Ossos Endurecidos: os novos aliados surgem com mais vida
    // Talentos do Necromante: Medula Densa (Esqueletos +1 de vida), Ossada Reforçada (todos +2), Esqueleto Afiado (+1 de ataque).
    const esqueleto = def.id === "esqueleto";
    // Do Guardião: Musgo Leal (Guardião de Musgo +4 de vida), Raiz Funda e Espinheiro (Raiz Espinhosa com mais Espinhos).
    const vidaTalento = (esqueleto ? talento(state, "medula-densa") : 0) + talento(state, "ossada-reforcada")
      + (def.id === "guardiao-de-musgo" ? talento(state, "musgo-leal") : 0);
    const espinhos = (def.thorns ?? 0) + (def.id === "raiz-espinhosa" ? talento(state, "raiz-funda") + talento(state, "espinheiro") : 0);
    const vida = def.maxHp + extraHp + ossos + vidaTalento;
    const novo: CombatAlly = {
      uid: state.nextUid++, defId: def.id, name: def.name, hp: vida, maxHp: vida,
      attack: def.attack + raiva + (esqueleto ? talento(state, "esqueleto-afiado") : 0), stage: 0,
      // Cavaleiro Jurado: o primeiro Cavaleiro Ossudo de cada combate surge com Provocação.
      taunt: def.taunt === true || (def.id === "cavaleiro-ossudo" && state.kind !== "normal" && state.kind !== undefined && umaVezPorCombate(state, "cavaleiro-jurado")), thorns: espinhos, statuses: {},
      ...(def.temporary !== undefined ? { turns: def.temporary } : {}),
      ...(def.ignoresBlock ? { ignoresBlock: true } : {}),
      ...(def.noGrowth ? { noGrowth: true } : {}),
    };
    state.allies.push(novo);
    ctx.events.push({ type: "allySummon", ally: copia(novo) });
    // Rei dos Ossos: invocar um Esqueleto dá 1 de bloqueio. Exército em Fúria: o 4º aliado invocado do combate dá 1 de energia.
    if (false && esqueleto && talento(state, "rei-dos-ossos") > 0) { // Rei dos Ossos não dá mais bloqueio (só o lugar extra)
      state.player.block += talento(state, "rei-dos-ossos");
      ctx.events.push({ type: "block", target: "player", amount: talento(state, "rei-dos-ossos"), total: state.player.block });
    }
    if (somarContador(state, "invocados", 1) === 6 && talento(state, "exercito-em-furia") > 0) { // Exército em Fúria: o 6º aliado invocado
      state.player.energy += 1;
      ctx.events.push({ type: "energy", amount: 1, total: state.player.energy });
    }
    // Árvore-Mãe: já surge Adulto. Primeiro Broto: o primeiro aliado do combate cresce na hora.
    if (def.noGrowth) continue; // os aliados do Necromante não crescem
    const passos = (state.player.statuses["motherTree"] ?? 0) > 0 ? CRESCIMENTO_MAXIMO : crescimentoDoPrimeiro(state);
    for (let p = 0; p < passos; p++) crescerAliado(ctx, novo);
    if ((state.player.statuses["motherTree"] ?? 0) > 0) crescimentoDoPrimeiro(state); // consome o "primeiro aliado" mesmo assim
  }
}
