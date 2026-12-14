// Ressonância, Congelado e os talentos da Maga (a árvore de Piromante, Criomante e Tempestade).
// - Ressonância (herói, máximo 10, zera no fim do combate): cada reação elemental dá 2. Cartas "Ressonância X:" gastam X para o efeito extra.
// - Congelado (inimigo): Gelado de 6 ou mais (10 em chefes) num alvo sem outro elemento zera o Gelado e o inimigo perde a próxima ação.
// - Reações proporcionais: base + a soma dos contadores consumidos (veja `reactions.json`).
// Os ganchos devolvem ações para a fila, como os dos status.
import type { Ctx } from "./context";
import { idBase, talento, umaVezPorTurno } from "./talentos";
import { nextInt } from "./rng";
import type { CardDef, CombatState, EntityRef, GameAction } from "./types";

export const RESSONANCIA_MAXIMA = 10;
export const RESSONANCIA_POR_REACAO = 3;
/** Gelado que congela um inimigo comum e um chefe (com Congelar Cedo: 5 e 9). */
export const CONGELA_COMUM = 5;
export const CONGELA_CHEFE = 9;

export const ressonanciaDe = (s: Pick<CombatState, "player">): number => s.player.statuses["resonance"] ?? 0;

/** Cartas de Raio: as que aplicam Choque ou jogam com ele (para Rapidez). */
const CARTAS_DE_RAIO = new Set(["faisca", "raio-condutor", "cadeia-de-raios", "carga-estatica", "trovao", "tempestade"]);

/** A Ressonância não passa do máximo. */
export function limitarRessonancia(s: CombatState, amount: number): number {
  return Math.max(0, Math.min(amount, RESSONANCIA_MAXIMA - ressonanciaDe(s)));
}

/** Gelado necessário para congelar este alvo (com Congelar Cedo, 1 a menos). */
export function limiteDoCongelado(s: CombatState): number {
  const base = s.kind === "boss" ? CONGELA_CHEFE : CONGELA_COMUM;
  return talento(s, "congelar-cedo") > 0 && s.kind !== "boss" ? base - 1 : base; // Congelar Cedo não vale contra chefes
}

/**
 * Gelado acabou de ser aplicado a `alvo` (e não houve reação): se chegou ao limite, congela. Devolve as ações: tirar o Gelado, pôr o
 * Congelado e os talentos de quando congela (Gelo Protetor: 6 de bloqueio; Zero Absoluto: 1 de energia, 1 vez por turno ímpar).
 */
export function congelarSeChegou(s: CombatState, alvo: EntityRef, origem: EntityRef | undefined): GameAction[] {
  if (alvo === "player") return [];
  const e = s.enemies[alvo];
  if (!e || e.hp <= 0 || (e.statuses["chill"] ?? 0) < limiteDoCongelado(s)) return [];
  if (Object.keys(e.statuses).some((id) => id !== "chill" && (e.statuses[id] ?? 0) > 0 && ["burn", "shock"].includes(id))) return [];
  const out: GameAction[] = [
    { type: "removeStatus", target: alvo, statuses: ["chill"] },
    { type: "applyStatus", target: alvo, status: "frozen", amount: 1, source: origem ?? "player" },
  ];
  if (talento(s, "gelo-protetor") > 0) out.push({ type: "gainBlock", target: "player", amount: talento(s, "gelo-protetor") });
  // Zero Absoluto: com amount 2 ou mais vale em todo turno (com 1, só nos turnos ímpares).
  if (talento(s, "zero-absoluto") > 0 && (talento(s, "zero-absoluto") >= 2 || s.turn % 2 === 1) && umaVezPorTurno(s, "zero-absoluto")) out.push({ type: "gainEnergy", amount: Math.max(1, talento(s, "zero-absoluto") - 1) }); // amount 3: 2 de energia
  return out;
}

// ---------- Dano ----------

/** Dano a mais do golpe do herói: Quebra-Gelo (+4 contra inimigo Congelado). */
export function bonusContraCongelado(s: CombatState, alvo: EntityRef): number {
  if (alvo === "player" || talento(s, "quebra-gelo") <= 0) return 0;
  return (s.enemies[alvo]?.statuses["frozen"] ?? 0) > 0 ? talento(s, "quebra-gelo") : 0;
}

/** Dano a mais de uma reação (talentos): Vapor Fervente (+4), Estilhaço Afiado (+4) e Explosão Elétrica (+3). */
export function bonusDeReacao(s: CombatState, id: string): number {
  if (id === "vapor") return 4 * talento(s, "vapor-fervente");
  if (id === "estilhaco") return 4 * talento(s, "estilhaco-afiado");
  if (id === "explosao") return 3 * talento(s, "explosao-eletrica");
  return 0;
}

/**
 * Uma reação aconteceu: +2 de Ressonância (Pavio Curto: +1 na 1ª reação de cada turno). Só quem joga com Ressonância ganha.
 */
export function ressonanciaDaReacao(s: CombatState): GameAction[] {
  if (!s.ressonancia) return [];
  const extra = umaVezPorTurno(s, "pavio-curto") ? 1 : 0;
  return [{ type: "applyStatus", target: "player", status: "resonance", amount: RESSONANCIA_POR_REACAO + extra, source: "player" }];
}

/**
 * O Choque de `alvo` foi gasto por um golpe: Sobretensão soma +2 ao bônus, Correntes passa 1 Choque a outro inimigo e Tempestade
 * Viva devolve o Choque (o primeiro de cada turno). Devolve o bônus a somar ao dano e põe as ações na fila.
 */
export function aoGastarChoque(ctx: Ctx, alvo: EntityRef, tinha: number): number {
  const s = ctx.state;
  if (!s.ressonancia || alvo === "player") return 0;
  const acoes: GameAction[] = [];
  if (talento(s, "correntes") > 0) {
    const outros = s.enemies.flatMap((e, i) => (i !== alvo && e.hp > 0 ? [i] : []));
    if (outros.length > 0) acoes.push({ type: "applyStatus", target: outros[nextInt(s.rng, outros.length)]!, status: "shock", amount: 1, source: "player" });
  }
  if (umaVezPorTurno(s, "tempestade-viva")) acoes.push({ type: "applyStatus", target: alvo, status: "shock", amount: tinha, source: "player" });
  if (acoes.length > 0) ctx.queue.unshift(...acoes);
  return talento(s, "sobretensao");
}

// ---------- Brasa ----------

/** Brasa a mais ao aplicar: Brasa Insistente (a 1ª aplicação de cada turno soma +1). */
export function brasaInsistente(s: CombatState): number {
  return umaVezPorTurno(s, "brasa-insistente") ? 1 : 0;
}

/** Dano a mais da Brasa no fim do turno do inimigo: Calor Intenso (+1). */
export const calorIntenso = (s: Pick<CombatState, "modifiers">): number => talento(s, "calor-intenso");

/** Coração de Fogo: a Brasa que você aplicou neste turno não cai no fim do turno do inimigo. Marca o inimigo. */
export function marcarCoracaoDeFogo(s: CombatState, alvo: EntityRef): void {
  if (alvo === "player" || talento(s, "coracao-de-fogo") <= 0) return;
  const chave = `cf:${alvo}`;
  if (!s.turnUsed.includes(chave)) s.turnUsed.push(chave);
}

export const brasaNaoCai = (s: Pick<CombatState, "turnUsed">, owner: EntityRef): boolean => s.turnUsed.includes(`cf:${owner}`);

/** Contágio: ao morrer com Brasa, o inimigo passa metade dela a outro inimigo vivo. */
export function aoMorrerComBrasa(ctx: Ctx, morto: number): GameAction[] {
  const s = ctx.state;
  if (!s.ressonancia || talento(s, "contagio") <= 0) return [];
  const metade = Math.floor((s.enemies[morto]?.statuses["burn"] ?? 0) / 2);
  const outros = s.enemies.flatMap((e, i) => (i !== morto && e.hp > 0 ? [i] : []));
  if (metade <= 0 || outros.length === 0) return [];
  return [{ type: "applyStatus", target: outros[nextInt(s.rng, outros.length)]!, status: "burn", amount: metade, source: "player" }];
}

// ---------- Turno ----------

/** Fim do turno do herói: Cinzas (2 de bloqueio por inimigo com Brasa, até 6). */
export function fimDoTurnoDaMaga(ctx: Ctx): GameAction[] {
  const s = ctx.state;
  if (!s.ressonancia || talento(s, "cinzas") <= 0) return [];
  const n = s.enemies.filter((e) => e.hp > 0 && (e.statuses["burn"] ?? 0) > 0).length;
  return n > 0 ? [{ type: "gainBlock", target: "player", amount: Math.min(6, 2 * n) }] : [];
}

/** Início do turno do herói: Pele Glacial (2 ou mais inimigos com Gelado: 4 de bloqueio). */
export function inicioDoTurnoDaMaga(s: CombatState): GameAction[] {
  if (!s.ressonancia || talento(s, "pele-glacial") <= 0) return [];
  const n = s.enemies.filter((e) => e.hp > 0 && (e.statuses["chill"] ?? 0) > 0).length;
  return n >= 2 ? [{ type: "gainBlock", target: "player", amount: 4 }] : [];
}

/** Inverno Longo: o Gelado dos inimigos só cai nos turnos pares. */
export function geloNaoCai(s: CombatState): boolean {
  return s.ressonancia === true && talento(s, "inverno-longo") > 0 && s.turn % 2 === 1;
}

// ---------- Cartas ----------

/** Custo com os talentos: Rapidez (a 1ª carta de Raio de custo 3 de cada turno custa 1 a menos). */
export function custoDaMaga(s: CombatState, def: CardDef, custo: number): number {
  if (!s.ressonancia) return custo;
  if (talento(s, "rapidez") > 0 && CARTAS_DE_RAIO.has(idBase(def)) && custo >= 3 && !s.turnUsed.includes("tal:rapidez")) return custo - 1;
  return custo;
}

/** Marca o uso de Rapidez da carta que acaba de ser jogada. */
export function gastarTalentosDaMaga(s: CombatState, def: CardDef): void {
  if (!s.ressonancia) return;
  if (CARTAS_DE_RAIO.has(idBase(def)) && def.cost >= 3) umaVezPorTurno(s, "rapidez");
}

/** Ações a mais da carta jogada: Estático (a 1ª carta de custo 0 de cada turno aplica 1 Choque ao alvo). */
export function extrasDaMaga(s: CombatState, def: CardDef, targets: EntityRef[], custoPago: number): GameAction[] {
  if (!s.ressonancia) return [];
  const out: GameAction[] = [];
  if (custoPago === 0 && def.target !== "self" && umaVezPorTurno(s, "estatico")) {
    for (const t of targets) if (t !== "player") out.push({ type: "applyStatus", target: t, status: "shock", amount: 1, source: "player" });
  }
  return out;
}
