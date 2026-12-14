// Talentos das árvores da Bruxa Astral, do Alquimista e do Espadachim: os efeitos que pedem código (o dado só diz
// { type: "talent", id }). Cada função é chamada no ponto do motor que o talento muda; sem o talento, nada acontece.
import type { Ctx } from "./context";
import { CHEIA, CRESCENTE, MINGUANTE, faseAtiva } from "./lua";
import { nextInt } from "./rng";
import { idBase, talento, umaVezPorCombate, umaVezPorTurno } from "./talentos";
import type { CardDef, CombatState, EntityRef, GameAction, Modifier } from "./types";

type CardCost = Extract<Modifier, { type: "cardCost" }>;

const FASES = { crescente: CRESCENTE, cheia: CHEIA, minguante: MINGUANTE } as const;

/** O modificador de custo vale para esta carta agora? (carta ou palavra-chave, fase, e "1 vez por combate" ainda não usada) */
function custoVale(s: CombatState, def: CardDef, m: CardCost, i: number): boolean {
  if (m.card !== undefined && m.card !== idBase(def)) return false;
  if (m.keyword !== undefined && !(def.keywords ?? []).includes(m.keyword as never)) return false;
  if (m.fase !== undefined && !faseAtiva(s, FASES[m.fase])) return false;
  if (m.once === "combat" && s.modsUsed.includes("cost:" + i)) return false;
  return true;
}

/** Custo com os modificadores genéricos: cardCost ("custa N a menos") e conditionShift no custo alternativo (costIf com status do herói). */
export function custoGenerico(s: CombatState, def: CardDef, custo: number): number {
  let c = custo;
  const alt = def.costIf;
  if (alt && alt.if.type === "hasStatus" && alt.if.who === "self" && c > alt.cost) {
    const cond = alt.if;
    const n = s.modifiers.reduce((t, m) => (m.type === "conditionShift" && m.condition === "hasStatus" && m.status === cond.status && (m.card === undefined || m.card === idBase(def)) ? t + m.amount : t), 0);
    if (n > 0 && (s.player.statuses[cond.status] ?? 0) >= Math.max(1, (cond.min ?? 1) - n)) c = alt.cost;
  }
  s.modifiers.forEach((m, i) => {
    if (m.type !== "cardCost" || !custoVale(s, def, m, i)) return;
    c = Math.max(0, c - m.amount);
  });
  return c;
}

/** Ao jogar a carta: marca os cardCost "1 vez por combate" que baixaram o custo dela. */
export function gastarCustoGenerico(s: CombatState, def: CardDef, custoBase: number): void {
  s.modifiers.forEach((m, i) => {
    if (m.type !== "cardCost" || m.once !== "combat" || !custoVale(s, def, m, i)) return;
    if (custoBase > 0) s.modsUsed.push("cost:" + i);
  });
}

/** Status do herói no início do combate (modificador combatStatus). */
export function statusDoInicio(s: CombatState): GameAction[] {
  return s.modifiers.flatMap((m): GameAction[] => (m.type === "combatStatus" ? [{ type: "applyStatus", target: "player", status: m.status, amount: m.amount, source: "player" }] : []));
}

const somaDano = (efeitos: GameAction[], n: number): GameAction[] =>
  efeitos.map((a) => (a.type === "damage" && a.source === "player" ? { ...a, amount: a.amount + n } : a));

/**
 * Carta jogada (antes do Combo subir): Miasma, Céu Limpo, Golpe de Mestre, Postura de Duelo, Lâmina Defensiva,
 * Fluxo Arcano e Descarga Segura. Recebe as ações da carta e devolve as ações com os talentos.
 */
export function cartaDasArvores(s: CombatState, def: CardDef, jogada: CardDef, custo: number, efeitos: GameAction[]): GameAction[] {
  let out = efeitos;
  const ataque = def.type === "attack";
  // Guarda Ativa: a 1ª carta de bloqueio de cada turno dá +2 de bloqueio.
  if (jogada.effects.some((e) => e.type === "block") && talento(s, "es-guarda-ativa") > 0 && umaVezPorTurno(s, "es-guarda-ativa")) out = [...out, { type: "gainBlock", target: "player", amount: 2 * talento(s, "es-guarda-ativa") }];
  // Miasma: a 1ª carta que aplica Veneno em cada turno aplica +2 Veneno.
  if (talento(s, "aq-miasma") > 0 && out.some((a) => a.type === "applyStatus" && a.status === "poison" && a.target !== "player" && a.amount > 0) && umaVezPorTurno(s, "aq-miasma")) {
    const n = 1 * talento(s, "aq-miasma");
    out = out.map((a) => (a.type === "applyStatus" && a.status === "poison" && a.target !== "player" && a.amount > 0 ? { ...a, amount: a.amount + n } : a));
  }
  // Céu Limpo: na Lua Crescente, a 1ª carta de custo 0 de cada turno dá 3 de bloqueio.
  if (custo === 0 && faseAtiva(s, CRESCENTE) && talento(s, "ba-ceu-limpo") > 0 && umaVezPorTurno(s, "ba-ceu-limpo")) out = [...out, { type: "gainBlock", target: "player", amount: 3 * talento(s, "ba-ceu-limpo") }];
  if (ataque) {
    // Golpe de Mestre: com Combo 5 ou mais (contando esta carta), cada golpe causa +3.
    if (talento(s, "es-golpe-de-mestre") > 0 && s.combo + 1 >= 5) out = somaDano(out, 2 * talento(s, "es-golpe-de-mestre"));
    // Postura de Duelo: com 15 ou mais de bloqueio, cada golpe causa +2.
    if (talento(s, "es-postura-de-duelo") > 0 && s.player.block >= 15) out = somaDano(out, 2 * talento(s, "es-postura-de-duelo"));
    // Lâmina Defensiva: cada ataque dá 1 de bloqueio (até 3 por turno).
    if (talento(s, "es-lamina-defensiva") > 0) {
      const usados = s.turnUsed.filter((x) => x === "tal:es-lamina-defensiva").length;
      if (usados < 3) { s.turnUsed.push("tal:es-lamina-defensiva"); out = [...out, { type: "gainBlock", target: "player", amount: talento(s, "es-lamina-defensiva") }]; }
    }
    // Fluxo Arcano: o 1º ataque de cada turno dá 1 de Carga Arcana.
    if (talento(s, "es-fluxo-arcano") > 0 && s.modsUsed.filter((x) => x === "tal:es-fluxo-arcano:n").length < 5 && umaVezPorTurno(s, "es-fluxo-arcano") && s.modsUsed.push("tal:es-fluxo-arcano:n")) out = [...out, { type: "applyStatus", target: "player", status: "arcaneCharge", amount: talento(s, "es-fluxo-arcano"), source: "player" }];
  }
  // Descarga Segura: Descarga Arcana dá 1 de bloqueio por Carga gasta (até 10).
  if (idBase(def) === "descarga-arcana" && talento(s, "es-descarga-segura") > 0) {
    const carga = Math.min(10, s.player.statuses["arcaneCharge"] ?? 0);
    if (carga > 0) out = [...out, { type: "gainBlock", target: "player", amount: carga }];
  }
  return out;
}

/** Poção jogada (depois do Catalisador): Mão Leve e Mestre Boticário, na 1ª Poção de cada turno. */
export function pocaoDasArvores(s: CombatState, efeitos: GameAction[]): GameAction[] {
  let out = efeitos;
  if (talento(s, "aq-mao-leve") > 0 && umaVezPorTurno(s, "aq-mao-leve")) out = [...out, { type: "gainBlock", target: "player", amount: 2 * talento(s, "aq-mao-leve") }];
  if (talento(s, "aq-mestre-boticario") > 0 && umaVezPorTurno(s, "aq-mestre-boticario")) {
    const n = 2 * talento(s, "aq-mestre-boticario");
    // Uma vez só: +3 no 1º golpe (ou no 1º bloqueio, se a Poção não causa dano). Não dobra com o Catalisador.
    const i = out.findIndex((a) => a.type === "damage" && a.source === "player");
    const j = i >= 0 ? i : out.findIndex((a) => a.type === "gainBlock" && a.target === "player");
    if (j >= 0) out = out.map((a, k) => (k === j ? { ...a, amount: (a as { amount: number }).amount + n } as GameAction : a));
    else out = [...out, { type: "gainBlock", target: "player", amount: n }];
  }
  return out;
}

/** Depois de o Combo subir com a carta: Corrente de Golpes (ao chegar a 4 de Combo, compra 1, 1 vez por turno). */
export function comboDasArvores(s: CombatState): GameAction[] {
  return s.combo >= 7 && talento(s, "es-corrente-de-golpes") > 0 && umaVezPorTurno(s, "es-corrente-de-golpes") ? [{ type: "draw", amount: 1 }] : [];
}

/** Início do turno do herói (depois do bloqueio zerar): Embalo, Reserva Arcana e Primeira Luz. */
export function inicioDoTurnoDasArvores(s: CombatState): GameAction[] {
  const out: GameAction[] = [];
  // Embalo: só nos turnos ímpares.
  if (talento(s, "es-embalo") > 0) out.push({ type: "gainCombo", amount: talento(s, "es-embalo") });
  if (talento(s, "es-reserva-arcana") > 0 && (s.player.statuses["arcaneCharge"] ?? 0) >= 5) out.push({ type: "gainBlock", target: "player", amount: 3 });
  return out;
}

/** Compra a mais no início do turno: Primeira Luz (+1 no 1º turno). */
export const compraDasArvores = (s: CombatState): number => (s.turn === 1 ? talento(s, "ba-primeira-luz") : 0);

/** Fim do turno do herói: Antídoto, Guarda Fluida (com o Combo de antes de zerar) e Vigília. */
export function fimDoTurnoDasArvores(s: CombatState, comboAntes: number): GameAction[] {
  const out: GameAction[] = [];
  if (talento(s, "aq-antidoto") > 0) {
    const n = Math.min(talento(s, "aq-antidoto"), s.enemies.filter((e) => e.hp > 0 && (e.statuses["poison"] ?? 0) > 0).length);
    if (n > 0) out.push({ type: "gainBlock", target: "player", amount: n });
  }
  if (talento(s, "es-guarda-fluida") > 0 && comboAntes > 0) out.push({ type: "gainBlock", target: "player", amount: Math.min(talento(s, "es-guarda-fluida"), comboAntes) }); // até o amount
  if (talento(s, "es-vigilia") > 0 && s.stats.attacksThisTurn === 0) out.push({ type: "gainBlock", target: "player", amount: 3 });
  return out;
}

/** O bônus da Minguante vale agora? (Noite Eterna: também na Crescente) */
export const minguanteVale = (s: CombatState): boolean =>
  faseAtiva(s, MINGUANTE) || (talento(s, "ba-noite-eterna") > 0 && faseAtiva(s, CRESCENTE));

/** Bloqueio da Minguante a mais (Minguante Firme). */
export const minguanteExtra = (s: CombatState): number => 3 * talento(s, "ba-minguante-firme");

/** Dano a mais da Lua Cheia em cada golpe (Plenilúnio). */
export const cheiaExtra = (s: CombatState): number => (s.kind !== undefined && s.kind !== "normal" ? talento(s, "ba-plenilunio") : 0); // Plenilúnio: só contra elite e chefe

/** Bloqueio que passa do turno que acabou (chamado antes de a fase avançar): Guarda Eterna (3) e Véu da Noite (6 na Minguante). */
export function bloqueioGuardadoDasArvores(s: CombatState): number {
  let n = 0;
  if (talento(s, "es-guarda-eterna") > 0) n = Math.max(n, 2);
  if (talento(s, "ba-veu-da-noite") > 0 && faseAtiva(s, MINGUANTE)) n = Math.max(n, 6);
  return Math.min(n, s.player.block);
}

/**
 * Golpe de ataque de inimigo no herói, antes do bloqueio: Aparar (1º golpe do turno −2), Sombra Lunar (na Minguante, 1º golpe −3),
 * Febre (atacante com 8+ Veneno, −1) e Riposta (com 10+ de bloqueio, 2 de dano no atacante).
 */
export function golpeNoHeroi(s: CombatState, atacante: number, amount: number): { amount: number; extras: GameAction[] } {
  let dano = amount;
  const extras: GameAction[] = [];
  if (dano > 0 && talento(s, "aq-febre") > 0 && (s.enemies[atacante]?.statuses["poison"] ?? 0) >= 5) dano = Math.max(0, dano - 1); // Febre: 5+ Veneno
  if (dano > 0 && talento(s, "es-aparar") > 0 && umaVezPorTurno(s, "es-aparar")) dano = Math.max(0, dano - 1);
  if (dano > 0 && faseAtiva(s, MINGUANTE) && talento(s, "ba-sombra-lunar") > 0 && umaVezPorTurno(s, "ba-sombra-lunar")) dano = Math.max(0, dano - 3);
  if (talento(s, "es-riposta") > 0 && s.player.block >= 10 && umaVezPorTurno(s, "es-riposta")) extras.push({ type: "damage", source: "player", target: atacante, amount: 2, raw: true });
  return { amount: dano, extras };
}

/** Dano a mais do golpe do herói no alvo: Ferida Química (+1 contra inimigo com Veneno). */
export function bonusDeGolpeDasArvores(s: CombatState, alvo: EntityRef): number {
  if (alvo === "player" || talento(s, "aq-ferida-quimica") <= 0) return 0;
  return (s.enemies[alvo]?.statuses["poison"] ?? 0) > 0 ? 1 : 0;
}

/** Ao avançar a fase: Lua Nascente, Maré Cheia, Lua de Sangue, Maré Lunar Forte e Mestra Pronta. */
export function aoMudarFaseDasArvores(s: CombatState, depois: number): GameAction[] {
  const out: GameAction[] = [];
  const todos = (amount: number): GameAction[] => s.enemies.flatMap((e, i): GameAction[] => (e.hp > 0 ? [{ type: "damage", source: "player", target: i, amount, raw: true }] : []));
  const mare = s.player.statuses["lunarTide"] ?? 0;
  if (mare > 0 && talento(s, "ba-mare-lunar-forte") > 0) out.push({ type: "gainBlock", target: "player", amount: mare });
  if (depois === CRESCENTE && talento(s, "ba-lua-nascente") > 0 && umaVezPorTurno(s, "ba-lua-nascente")) out.push({ type: "gainEnergy", amount: 1 });
  if (depois === CHEIA) {
    if (talento(s, "ba-mare-cheia") > 0) out.push({ type: "gainBlock", target: "player", amount: 4 });
    if (talento(s, "ba-lua-de-sangue") > 0) out.push(...todos(3)); // Lua de Sangue: 3 a todos
    if (talento(s, "ba-mestra-pronta") > 0 && (s.player.statuses["cosmosMaster"] ?? 0) > 0) out.push(...todos(3));
  }
  return out;
}

/** Brilho Persistente: nas lutas contra elite e chefe, a 1ª vez que a fase sairia sozinha da Lua Cheia, ela fica. */
export const seguraACheia = (s: CombatState): boolean => s.fase === CHEIA && s.kind !== undefined && s.kind !== "normal" && umaVezPorCombate(s, "ba-brilho-persistente"); // só contra elite e chefe

/** Dano a mais de cada Detonação (Detonação Forte). */
export const detonacaoExtra = (s: CombatState): number => 3 * talento(s, "aq-detonacao-forte");

/** Depois de Detonar: Laboratório Seguro, Reação Controlada, Fórmula Mestra e Resíduo Instável. */
export function aoDetonarDasArvores(ctx: Ctx): GameAction[] {
  const s = ctx.state;
  const out: GameAction[] = [];
  if (umaVezPorCombate(s, "aq-laboratorio-seguro")) out.push({ type: "gainBlock", target: "player", amount: 6 });
  if (umaVezPorCombate(s, "aq-reacao-controlada")) out.push({ type: "heal", target: "player", amount: 2 });
  if (talento(s, "aq-formula-mestra") > 0) {
    if (umaVezPorTurno(s, "aq-formula-mestra")) out.push({ type: "draw", amount: 1 });
    if (!s.modsUsed.includes("tal:aq-formula-mestra:energia")) { s.modsUsed.push("tal:aq-formula-mestra:energia"); out.push({ type: "gainEnergy", amount: 1 }); }
  }
  if (s.instabilidade !== null && umaVezPorTurno(s, "aq-residuo-instavel")) {
    s.instabilidade = 1;
    ctx.events.push({ type: "instability", amount: 1, total: 1 });
  }
  return out;
}

/** Contágio Tóxico: ao morrer com Veneno, o inimigo passa metade dele (até 10) a outro inimigo vivo. */
export function aoMorrerComVeneno(ctx: Ctx, morto: number): GameAction[] {
  const s = ctx.state;
  if (talento(s, "aq-contagio-toxico") <= 0) return [];
  const metade = Math.min(10, Math.floor((s.enemies[morto]?.statuses["poison"] ?? 0) / 2));
  const outros = s.enemies.flatMap((e, i) => (i !== morto && e.hp > 0 ? [i] : []));
  if (metade <= 0 || outros.length === 0) return [];
  return [{ type: "applyStatus", target: outros[nextInt(s.rng, outros.length)]!, status: "poison", amount: metade, source: "player" }];
}

/** Fim do combate vencido: Bolsa de Ervas cura 3. */
export function fimDoCombateDasArvores(s: CombatState): GameAction[] {
  return talento(s, "aq-bolsa-de-ervas") > 0 ? [{ type: "heal", target: "player", amount: 2 * talento(s, "aq-bolsa-de-ervas") }] : [];
}
