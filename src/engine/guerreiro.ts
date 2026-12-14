// Fúria e Armadura (Guerreiro). Só o Guerreiro usa: nas outras classes nenhum desses status existe e nada daqui acontece.
// - Fúria (status do herói, máximo 10, dura o combate): cada 3 de dano de ataque que o bloqueio ou a Armadura absorvem vira 1 de Fúria;
//   o resto acumula dentro do combate. "Fúria X:" gasta X para o efeito extra; "gaste toda a Fúria" usa o total.
// - Armadura (status do herói, máximo 8, não some no fim do turno): reduz em X o dano de cada golpe de ataque, ANTES do bloqueio;
//   perde 1 por turno inimigo em que o herói for atingido.
// Os ganchos devolvem ações para a fila, como os dos status.
import type { Ctx } from "./context";
import { contador, idBase, somarContador, talento, umaVezPorCombate, umaVezPorTurno } from "./talentos";
import type { CardDef, CombatState, EntityRef, GameAction } from "./types";

export const FURIA_MAXIMA = 10;
export const ARMADURA_MAXIMA = 8;
/** Dano absorvido que vira 1 de Fúria. */
export const ABSORVIDO_POR_FURIA = 3;
/** Com Rancor. */
export const ABSORVIDO_POR_FURIA_RANCOR = 2;
/** Armadura máxima com Colosso. */
export const ARMADURA_MAXIMA_COLOSSO = 10;

export const furiaDe = (s: Pick<CombatState, "player">): number => s.player.statuses["furia"] ?? 0;
export const armaduraDe = (s: Pick<CombatState, "player">): number => s.player.statuses["armadura"] ?? 0;
export const armaduraMaxima = (s: Pick<CombatState, "modifiers">): number =>
  talento(s, "colosso") > 0 ? ARMADURA_MAXIMA_COLOSSO : ARMADURA_MAXIMA + talento(s, "liga-resistente");
export const absorvidoPorFuria = (s: Pick<CombatState, "modifiers">): number => talento(s, "rancor") > 0 ? ABSORVIDO_POR_FURIA_RANCOR : ABSORVIDO_POR_FURIA;

/** Muda um contador de status do herói direto (com o evento), respeitando o máximo. Devolve quanto mudou de fato. */
function mudarStatus(ctx: Ctx, id: string, delta: number): number {
  const st = ctx.state.player.statuses;
  const antes = st[id] ?? 0;
  const max = id === "furia" ? FURIA_MAXIMA : id === "armadura" ? armaduraMaxima(ctx.state) : Infinity;
  const depois = Math.max(0, Math.min(max, antes + delta));
  if (depois === antes) return 0;
  if (depois === 0) delete st[id];
  else st[id] = depois;
  ctx.events.push({ type: "status", target: "player", status: id, amount: depois - antes, total: depois });
  return depois - antes;
}

/** Limita o ganho de Fúria e de Armadura aos máximos (usado ao aplicar o status por uma carta). */
export function limitarGanho(s: CombatState, status: string, amount: number): number {
  if (status === "furia") return Math.max(0, Math.min(amount, FURIA_MAXIMA - furiaDe(s)));
  if (status === "armadura") return Math.max(0, Math.min(amount, armaduraMaxima(s) - armaduraDe(s)));
  return amount;
}

/** Soma `absorvido` ao resto que vira Fúria; cada `absorvidoPorFuria` completo vira 1 de Fúria. */
function absorver(ctx: Ctx, absorvido: number): void {
  if (absorvido <= 0) return;
  const por = absorvidoPorFuria(ctx.state);
  const total = contador(ctx.state, "furiaResto") + absorvido;
  const pontos = Math.floor(total / por);
  somarContador(ctx.state, "furiaResto", total - pontos * por - contador(ctx.state, "furiaResto"));
  if (pontos > 0) mudarStatus(ctx, "furia", pontos);
}

/** Fúria por perder vida (Dor Fortalece, talento): 1 vez por turno. */
export function aoPerderVida(ctx: Ctx, perdido: number): void {
  if (ctx.state.furia && perdido > 0 && talento(ctx.state, "dor-fortalece") > 0 && umaVezPorTurno(ctx.state, "dor-fortalece")) mudarStatus(ctx, "furia", 1);
}

/**
 * A Armadura perde 1 por turno inimigo em que o herói for atingido (o 1º golpe do turno desgasta; os outros, não). Inabalável: só
 * desgasta a cada 2 turnos inimigos em que for atingido. Devolve se perdeu.
 */
function desgastar(ctx: Ctx): boolean {
  const s = ctx.state;
  if (armaduraDe(s) <= 0) return false;
  if (s.turnUsed.includes("armaduraDesgaste")) return false;
  s.turnUsed.push("armaduraDesgaste");
  if ((s.player.statuses["inabalavel"] ?? 0) > 0 && somarContador(s, "turnosInabalavel", 1) % 2 === 1) return false;
  return mudarStatus(ctx, "armadura", -1) !== 0;
}

/** Colosso: no início do combate, 1 de Armadura por 10% de vida máxima que falta (até 1). */
export function inicioDoCombate(s: CombatState): GameAction[] {
  if (!s.furia || talento(s, "colosso") <= 0) return [];
  const falta = Math.floor(((s.player.maxHp - s.player.hp) * 10) / s.player.maxHp);
  const armadura = Math.min(1, falta);
  return armadura > 0 ? [{ type: "applyStatus", target: "player", status: "armadura", amount: armadura, source: "player" }] : [];
}

export interface GolpeRecebido {
  /** Dano que passa a Armadura (vai para o bloqueio e a vida). */
  amount: number;
  /** Dano que a Armadura reduziu. */
  armored: number;
}

/**
 * Antes do bloqueio: um golpe de ataque de inimigo vai atingir o herói com `amount` de dano. Aplica Reflexo de Escudo, soma o dano ao
 * "último turno inimigo" (Vingança) e tira o que a Armadura reduz. A Armadura só desgasta depois, em `depoisDoGolpe`.
 */
export function aoReceberGolpe(ctx: Ctx, amount: number): GolpeRecebido {
  const s = ctx.state;
  let dano = amount;
  if (dano > 0 && umaVezPorTurno(s, "reflexo-de-escudo")) dano = Math.max(0, dano - 2); // Reflexo de Escudo: o 1º golpe de cada turno inimigo causa 2 a menos
  somarContador(s, "danoInimigo", dano);
  const armored = Math.min(armaduraDe(s), dano);
  return { amount: dano - armored, armored };
}

/**
 * Depois do golpe: o dano absorvido vira Fúria, a Armadura desgasta e os talentos reagem. `bloqueado` é o que o bloqueio absorveu,
 * `armored` o que a Armadura reduziu e `hpLost` a vida perdida. Devolve ações para a fila.
 */
export function depoisDoGolpe(ctx: Ctx, atacante: EntityRef, info: { bloqueado: number; armored: number; hpLost: number; bloqueioAntes: number; armaduraAntes: number }): GameAction[] {
  const s = ctx.state;
  const out: GameAction[] = [];
  absorver(ctx, info.bloqueado + info.armored);
  if (info.hpLost > 0) aoPerderVida(ctx, info.hpLost);
  const perdeu = info.armaduraAntes > 0 && desgastar(ctx);
  if (perdeu) {
    const pele = s.player.statuses["peleDeFerro"] ?? 0;
    if (pele > 0) out.push({ type: "gainBlock", target: "player", amount: pele + talento(s, "couraca-viva") });
    if (talento(s, "placas-soltas") > 0 && typeof atacante === "number" && s.enemies[atacante]!.hp > 0) out.push({ type: "damage", source: "player", target: atacante, amount: 1, raw: true });
  }
  // Rebites: a cada 6 golpes recebidos, 1 de Armadura.
  if (talento(s, "rebites") > 0 && somarContador(s, "golpesRebites", 1) % 6 === 0) out.push({ type: "applyStatus", target: "player", status: "armadura", amount: 1, source: "player" });
  // Espinhos de Aço (4+ de Armadura) e Guarda Alta (20+ de bloqueio): +1 Espinho, devolve 1 de dano ao atacante.
  if (typeof atacante === "number" && s.enemies[atacante]!.hp > 0) {
    const extra = (talento(s, "espinhos-de-aco") > 0 && info.armaduraAntes >= 4 ? 1 : 0) + (talento(s, "guarda-alta") > 0 && info.bloqueioAntes >= 20 ? 1 : 0);
    if (extra > 0) out.push({ type: "damage", source: "player", target: atacante, amount: extra, raw: true });
  }
  return out;
}

/** O herói ganhou Armadura: Rebites Firmes dá bloqueio na 1ª vez de cada turno. */
export function aoGanharArmadura(ctx: Ctx): GameAction[] {
  return umaVezPorTurno(ctx.state, "rebites-firmes") ? [{ type: "gainBlock", target: "player", amount: 1 }] : [];
}

/** Bônus de dano dos ataques do herói por Armadura (Martelo e Bigorna): +1 a cada 3 de Armadura, até +1. */
export function bonusDeArmadura(s: CombatState): number {
  return talento(s, "martelo-e-bigorna") > 0 ? Math.min(1, Math.floor(armaduraDe(s) / 3)) : 0;
}

/** O dano de ataque que o herói recebeu no último turno inimigo (Vingança). */
export const ultimoDanoRecebido = (s: Pick<CombatState, "contadores">): number => s.contadores?.["ultimoDano"] ?? 0;

/** Início do turno do jogador: o que veio do turno inimigo vira "último turno inimigo", e o contador do turno novo zera. */
export function fecharTurnoInimigo(ctx: Ctx): void {
  const s = ctx.state;
  s.contadores = { ...s.contadores, ultimoDano: contador(s, "danoInimigo"), danoInimigo: 0 };
}

/** Fim do turno do herói: Muralha Viva (Fúria por muito bloqueio) e Fortaleza Viva (guarda até 3 de bloqueio para o turno seguinte). */
export function fimDoTurno(ctx: Ctx): GameAction[] {
  const s = ctx.state;
  if (!s.furia) return [];
  const out: GameAction[] = [];
  if (talento(s, "muralha-viva") > 0 && s.player.block >= 15) out.push({ type: "applyStatus", target: "player", status: "furia", amount: 1, source: "player" });
  s.contadores = { ...s.contadores, bloqueioGuardado: talento(s, "fortaleza-viva") > 0 ? Math.min(3, s.player.block) : 0 };
  return out;
}

/** Bloqueio que passa do turno que acabou para este (Fortaleza Viva). */
export const bloqueioGuardado = (s: CombatState): number => contador(s, "bloqueioGuardado");

/** Fim do combate vencido: Fúria Duradoura cura 1 por Fúria não gasta (até 2). */
export function fimDoCombate(s: CombatState): GameAction[] {
  if (!s.furia || talento(s, "furia-duradoura") <= 0) return [];
  const cura = Math.min(talento(s, "furia-duradoura"), furiaDe(s));
  return cura > 0 ? [{ type: "heal", target: "player", amount: cura }] : [];
}

// ---------- Cartas ----------

/** A carta gasta Fúria (e quanto)? "Fúria X:" usa o X da condição; "gaste toda a Fúria" pede pelo menos 1. */
export function custoEmFuria(def: CardDef): number | null {
  const e = def.effects.find((x) => x.type === "spendStatus" && x.status === "furia");
  if (!e || e.type !== "spendStatus") return null;
  if (e.all) return 1;
  return e.if?.type === "hasStatus" ? (e.if.min ?? 1) : e.amount ?? 1;
}

/** Talentos que mudam a carta que vai ser jogada (Golpe Furioso, Contragolpe Duro, Explosão Cruel). */
export function cartaDoGuerreiro(s: Pick<CombatState, "modifiers">, def: CardDef): CardDef {
  const base = idBase(def);
  if (base === "golpe-pesado" && talento(s, "golpe-furioso") > 0) {
    // Golpe Furioso: o dano dobra com 1 de Fúria a menos.
    const menos = (c: NonNullable<CardDef["effects"][number]["if"]>) => (c.type === "hasStatus" ? { ...c, min: Math.max(1, (c.min ?? 1) - 1) } : c);
    return { ...def, effects: def.effects.map((e) => ({ ...e, ...(e.if ? { if: menos(e.if) } : {}), ...(e.type === "damage" && e.bonus ? { bonus: { ...e.bonus, if: menos(e.bonus.if) } } : {}), ...(e.type === "spendStatus" && e.amount ? { amount: Math.max(1, e.amount - 1) } : {}) } as typeof e)) };
  }
  if (base === "contragolpe" && talento(s, "contragolpe-duro") > 0) {
    return { ...def, effects: def.effects.map((e) => (e.type === "damage" && e.scaleSelfStatus ? { ...e, scaleSelfStatus: { ...e.scaleSelfStatus, mult: e.scaleSelfStatus.mult + 1 } } : e)) };
  }
  if (base === "explosao-de-furia" && talento(s, "explosao-cruel") > 0) {
    return { ...def, effects: def.effects.map((e) => (e.type === "damage" && e.scaleSelfStatus ? { ...e, scaleSelfStatus: { ...e.scaleSelfStatus, mult: e.scaleSelfStatus.mult + 1 } } : e)) };
  }
  return def;
}

/**
 * Custo da carta com os talentos do Guerreiro: Forja Rápida (a 1ª Fortaleza de cada combate custa 1 a menos), Bastião Leve (Último Bastião
 * custa 1 a menos) e Berserker (o 1º ataque do turno que gasta Fúria custa 1 a menos, se der para pagar a Fúria).
 */
export function custoDoGuerreiro(s: CombatState, def: CardDef, custo: number): number {
  if (!s.furia) return custo;
  const base = idBase(def);
  if (base === "fortaleza" && talento(s, "forja-rapida") > 0 && !s.modsUsed.includes("tal:forja-rapida")) return Math.max(0, custo - 1);
  if (base === "ultimo-bastiao" && talento(s, "bastiao-leve") > 0) return Math.max(0, custo - 1);
  if (berserkerVale(s, def)) return Math.max(0, custo - 1);
  return custo;
}

function berserkerVale(s: CombatState, def: CardDef): boolean {
  if (def.type !== "attack" || talento(s, "berserker") <= 0 || s.turnUsed.includes("tal:berserker")) return false;
  const preciso = custoEmFuria(def);
  return preciso !== null && furiaDe(s) >= preciso;
}

/** Marca os usos de "uma vez" (Forja Rápida, Berserker) da carta que acaba de ser jogada. Chamar antes de o custo mudar. */
export function gastarTalentosDeCusto(s: CombatState, def: CardDef): void {
  if (!s.furia) return;
  if (idBase(def) === "fortaleza") umaVezPorCombate(s, "forja-rapida");
  if (berserkerVale(s, def)) umaVezPorTurno(s, "berserker");
}

/** Bloqueio Firme: a 1ª carta de bloqueio de cada turno dá +2 de bloqueio. */
export function extrasDoGuerreiro(s: CombatState, def: CardDef): GameAction[] {
  if (!s.furia) return [];
  if (def.effects.some((e) => e.type === "block") && umaVezPorTurno(s, "bloqueio-firme")) return [{ type: "gainBlock", target: "player", amount: 2 }];
  return [];
}
