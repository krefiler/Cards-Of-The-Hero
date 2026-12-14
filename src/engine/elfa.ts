// Marca e Mira (Elfa). Só a Elfa usa a Mira (`state.mira`); a Marca é um status de inimigo que outros efeitos também podem aplicar.
// - Marca (inimigo, máximo 10): dura até ser detonada ou até o fim do combate. Cada carta de ataque que atinge o alvo marcado
//   causa +1 de dano por Marca, uma vez por carta (no primeiro golpe). Ataques "aleatórios" da Elfa vão para quem tem mais Marca.
// - Mira (herói, máximo 10, dura o combate): no fim do turno, +1 por carta com Reter na mão. O próximo ataque gasta toda a Mira e
//   causa +3 de dano por Mira no primeiro golpe.
// Os ganchos devolvem ações para a fila, como os dos status.
import type { Ctx } from "./context";
import { idBase, talento, umaVezPorCombate, umaVezPorTurno } from "./talentos";
import { nextInt } from "./rng";
import type { CardDef, CombatState, Content, EntityRef, GameAction } from "./types";

export const MARCA_MAXIMA = 10;
export const MIRA_MAXIMA = 10;
export const MIRA_MAXIMA_FIRME = 15;
/** Dano a mais por ponto de Mira gasto (4 com Pontaria). */
export const DANO_POR_MIRA = 5;
export const DANO_POR_MIRA_PONTARIA = 8;

export const miraDe = (s: Pick<CombatState, "player">): number => s.player.statuses["mira"] ?? 0;
export const miraMaxima = (s: Pick<CombatState, "modifiers">): number => (talento(s, "mira-maxima") > 0 ? MIRA_MAXIMA_FIRME : MIRA_MAXIMA);
export const danoPorMira = (s: Pick<CombatState, "modifiers">): number => (talento(s, "pontaria") > 0 ? DANO_POR_MIRA_PONTARIA : DANO_POR_MIRA);

const marcaDe = (s: CombatState, i: number): number => s.enemies[i]?.statuses["mark"] ?? 0;

/** Limita o que um status ganha ao máximo dele (Marca 10 no inimigo; Mira 10 ou 15 no herói). */
export function limitarGanhoDaElfa(s: CombatState, alvo: EntityRef, status: string, amount: number): number {
  if (status === "mark" && alvo !== "player") return Math.max(0, Math.min(amount, MARCA_MAXIMA - (s.enemies[alvo]?.statuses["mark"] ?? 0)));
  if (status === "mira" && alvo === "player") return Math.max(0, Math.min(amount, miraMaxima(s) - miraDe(s)));
  return amount;
}

/** O inimigo vivo com mais Marca (empate sorteia; sem Marca em ninguém, sorteia entre todos). */
export function alvoComMaisMarca(ctx: Ctx): number | null {
  const s = ctx.state;
  const vivos = s.enemies.flatMap((e, i) => (e.hp > 0 ? [i] : []));
  if (vivos.length === 0) return null;
  const maior = Math.max(...vivos.map((i) => marcaDe(s, i)));
  const topo = vivos.filter((i) => marcaDe(s, i) === maior);
  return topo[nextInt(s.rng, topo.length)]!;
}

/** O inimigo vivo com mais Marca, sem sorteio (o primeiro em caso de empate) — para Golpe na Presa. */
export function maisMarcado(s: CombatState): number | null {
  let melhor: number | null = null;
  s.enemies.forEach((e, i) => { if (e.hp > 0 && marcaDe(s, i) > 0 && (melhor === null || marcaDe(s, i) > marcaDe(s, melhor))) melhor = i; });
  return melhor;
}

// ---------- Dano ----------

/**
 * Bônus extra da Marca para o golpe: Ferida Exposta (o 1º ataque de cada turno soma +1 por Marca de novo) e Golpe na Presa
 * (+2 contra o inimigo com mais Marca). Vale só no primeiro golpe da carta no alvo (quem chama já checou).
 */
export function bonusExtraDaMarca(s: CombatState, alvo: EntityRef, marca: number): number {
  let extra = 0;
  if (marca > 0 && talento(s, "ferida-exposta") > 0 && umaVezPorTurno(s, "ferida-exposta")) extra += marca * talento(s, "ferida-exposta");
  if (marca > 0 && typeof alvo === "number" && talento(s, "golpe-na-presa") > 0 && maisMarcado(s) === alvo) extra += 2;
  return extra;
}

/**
 * Gasta toda a Mira no primeiro golpe de uma carta de ataque e devolve o dano a mais. Olho de Falcão guarda metade (para baixo);
 * Olho Treinado marca o alvo (1 por 2 de Mira gasta); Tiro Duplo faz o golpe acertar mais uma vez (sem bônus) com 6 ou mais.
 */
export function gastarMira(ctx: Ctx, alvo: EntityRef, golpe: GameAction & { type: "damage" }): { bonus: number; extras: GameAction[] } {
  const s = ctx.state;
  const nada = { bonus: 0, extras: [] };
  if (!s.mira) return nada;
  ctx.cardHits ??= [];
  if (ctx.cardHits.includes("mira")) return nada;
  const tem = miraDe(s);
  if (tem <= 0) return nada;
  ctx.cardHits.push("mira");
  const guarda = talento(s, "olho-de-falcao") > 0 ? Math.floor(tem / 2) : 0;
  if (guarda > 0) s.player.statuses["mira"] = guarda;
  else delete s.player.statuses["mira"];
  ctx.events.push({ type: "status", target: "player", status: "mira", amount: guarda - tem, total: guarda });
  const extras: GameAction[] = [];
  const olho = s.player.statuses["olhoTreinado"] ?? 0;
  if (olho > 0 && typeof alvo === "number") {
    const marcas = Math.floor(tem / 2) * olho;
    if (marcas > 0) extras.push({ type: "applyStatus", target: alvo, status: "mark", amount: marcas, source: "player" });
  }
  if (tem >= 5 && talento(s, "tiro-duplo") > 0) {
    const { card: _c, hits: _h, ...resto } = golpe;
    extras.push({ ...resto, target: alvo, random: false, porMarca: false } as GameAction);
  }
  return { bonus: tem * danoPorMira(s), extras };
}

// ---------- Turno ----------

/** Fim do turno do herói: +1 de Mira por carta com Reter na mão; Céu de Flechas dá 4 de dano a todos com 3 ou mais ataques no turno. */
export function fimDoTurnoDaElfa(ctx: Ctx): GameAction[] {
  const s = ctx.state;
  if (!s.mira) return [];
  const out: GameAction[] = [];
  const retidas = s.hand.filter((c) => ctx.content.cards[c.id]?.keywords?.includes("retain")).length;
  if (retidas > 0) out.push({ type: "applyStatus", target: "player", status: "mira", amount: retidas, source: "player" });
  if (talento(s, "ceu-de-flechas") > 0 && s.stats.attacksThisTurn >= 3) {
    s.enemies.forEach((e, i) => { if (e.hp > 0) out.push({ type: "damage", source: "player", target: i, amount: 6 }); });
  }
  return out;
}

// ---------- Cartas ----------

/** Talentos que mudam a carta que vai ser jogada (Detonação Forte, Ricochete Firme). */
export function cartaDaElfa(s: Pick<CombatState, "modifiers">, def: CardDef): CardDef {
  const base = idBase(def);
  if (base === "detonar-marca" && talento(s, "detonacao-forte") > 0) {
    return { ...def, effects: def.effects.map((e) => (e.type === "damage" && e.scaleTargetStatus ? { ...e, scaleTargetStatus: { ...e.scaleTargetStatus, mult: e.scaleTargetStatus.mult + 1 } } : e)) };
  }
  if (base === "tiro-ricocheteante" && talento(s, "ricochete-firme") > 0) {
    return { ...def, effects: def.effects.map((e) => (e.type === "damage" && e.others ? { ...e, others: 1 } : e)) };
  }
  return def;
}

/** Custo da carta com os talentos da Elfa: Flecha Ágil (a 1ª Flecha Marcante do turno custa 0), Tempestade Leve (custa 2) e Flechas Leves (Chuva custa 1). */
export function custoDaElfa(s: CombatState, def: CardDef, custo: number): number {
  if (!s.mira) return custo;
  const base = idBase(def);
  if (base === "flecha-marcante" && talento(s, "flecha-agil") > 0 && s.turn % 2 === 1 && !s.turnUsed.includes("tal:flecha-agil")) return 0; // Flecha Ágil: turnos ímpares
  if (base === "tempestade-de-flechas" && talento(s, "tempestade-leve") > 0) return Math.min(custo, 2);
  if (base === "chuva-de-flechas" && talento(s, "flechas-leves") > 0) return Math.min(custo, 1);
  return custo;
}

/** Marca o uso de "uma vez por turno" da carta que acaba de ser jogada (Flecha Ágil). Chamar antes de o custo mudar. */
export function gastarTalentosDaElfa(s: CombatState, def: CardDef): void {
  if (!s.mira) return;
  if (idBase(def) === "flecha-marcante") umaVezPorTurno(s, "flecha-agil");
}

/**
 * Ações a mais da carta jogada: Sentença e Marca Duradoura (a detonação deixa Marca no alvo), Detonação em Cadeia (dano aos outros
 * marcados), Ventos Favoráveis (ataque em área aplica 1 Marca) e Nuvem de Flechas (o 3º ataque do turno causa 3 a todos).
 */
export function extrasDaElfa(s: CombatState, def: CardDef, targets: EntityRef[]): GameAction[] {
  if (!s.mira) return [];
  const out: GameAction[] = [];
  const base = idBase(def);
  const alvo = targets[0];
  if (base === "detonar-marca" && typeof alvo === "number") {
    const marcas = marcaDe(s, alvo);
    if (talento(s, "deto-em-cadeia") > 0 && marcas > 0) {
      s.enemies.forEach((e, i) => { if (i !== alvo && e.hp > 0 && marcaDe(s, i) > 0) out.push({ type: "damage", source: "player", target: i, amount: 2 * marcaDe(s, i), card: false }); });
    }
    let deixa = talento(s, "sentenca");
    if (marcas > 0 && umaVezPorCombate(s, "marca-que-fica")) deixa = Math.max(deixa, 2);
    if (deixa > 0 && marcas > 0) out.push({ type: "applyStatus", target: alvo, status: "mark", amount: deixa, source: "player" });
  }
  if (def.type === "attack" && def.target === "allEnemies" && talento(s, "ventos-favoraveis") > 0) {
    s.enemies.forEach((e, i) => { if (e.hp > 0) out.push({ type: "applyStatus", target: i, status: "mark", amount: 1, source: "player" }); });
  }
  if (def.type === "attack" && s.stats.attacksThisTurn === 3 && talento(s, "nuvem-de-flechas") > 0) {
    s.enemies.forEach((e, i) => { if (e.hp > 0) out.push({ type: "damage", source: "player", target: i, amount: 5, card: false }); });
  }
  return out;
}

/** Rastreadora: quando um inimigo marcado morre, metade da Marca dele passa para outro inimigo vivo (o com mais Marca). */
export function aoMorrerMarcado(ctx: Ctx, morto: number): GameAction[] {
  const s = ctx.state;
  if (!s.mira || talento(s, "rastreadora") <= 0) return [];
  const metade = Math.floor(marcaDe(s, morto) / 2);
  if (metade <= 0) return [];
  const vivos = s.enemies.flatMap((e, i) => (i !== morto && e.hp > 0 ? [i] : []));
  if (vivos.length === 0) return [];
  const alvo = vivos.reduce((a, b) => (marcaDe(s, b) > marcaDe(s, a) ? b : a));
  return [{ type: "applyStatus", target: alvo, status: "mark", amount: metade, source: "player" }];
}

export type { Content };
