// Almas e Sacrifício (Necromante). Só o Necromante usa: nas outras classes `state.almas` não existe e nada daqui acontece.
// As Almas sobem quando um aliado morre ou é sacrificado (+1) e quando um inimigo morre (+2); cartas gastam Almas ("Almas X:")
// e sacrificam aliados em troca de efeitos. Os ganchos devolvem ações para a fila, como os dos status.
import type { Ctx } from "./context";
import { modifiedCard, takeOncePerCombat } from "./modifiers";
import { contador, idBase, somarContador, talento, temSangue, umaVezPorCombate, umaVezPorTurno } from "./talentos";
import { nextInt } from "./rng";
import type { CardDef, CombatAlly, CombatState, Content, GameAction } from "./types";
import { evalCondition } from "./conditions";
import { relicHooks } from "./actions";

/** Almas que um inimigo derrotado dá. */
export const ALMAS_POR_INIMIGO = 2;
/** Almas que um aliado morto ou sacrificado dá (sem contar a Coleta de Almas). */
export const ALMAS_POR_ALIADO = 1;
/** Campo do Necromante e o acréscimo do Senhor dos Mortos. */
export const LIMITE_DO_NECROMANTE = 5;
export const LIMITE_COM_SENHOR = 7;

export const temAlmas = (state: CombatState): boolean => state.almas !== undefined;
export const almasDe = (state: CombatState): number => state.almas ?? 0;

/** Muda as Almas em `delta` (nunca abaixo de 0) e anota o evento. Sem Almas na luta, não faz nada. */
export function mudarAlmas(ctx: Ctx, delta: number): void {
  const { state } = ctx;
  if (state.almas === undefined || delta === 0) return;
  const antes = state.almas;
  state.almas = Math.max(0, antes + delta);
  if (state.almas !== antes) ctx.events.push({ type: "souls", amount: state.almas - antes, total: state.almas });
}

/** Gasta `amount` Almas (ou todas). Sem Almas suficientes não gasta nada: a carta só faz o efeito base. */
export function gastarAlmas(ctx: Ctx, amount: number, all: boolean): void {
  const tem = almasDe(ctx.state);
  const gasto = all ? tem : tem >= amount ? amount : 0;
  if (gasto <= 0) return;
  mudarAlmas(ctx, -gasto);
  // Ceifa Eterna (talento final): a cada 4 Almas gastas, 1 de energia.
  if (talento(ctx.state, "ceifa-eterna") > 0) {
    const antes = Math.floor(contador(ctx.state, "almasGastas") / 4);
    const depois = Math.floor(somarContador(ctx.state, "almasGastas", gasto) / 4);
    if (depois > antes) {
      ctx.state.player.energy += depois - antes;
      ctx.events.push({ type: "energy", amount: depois - antes, total: ctx.state.player.energy });
    }
  }
}

/**
 * Um aliado do herói morreu (em combate ou sacrificado): +1 Alma, mais a Coleta de Almas. Sacrificar ainda dispara a Coroa
 * Ceifadora e o Primeiro Ritual. Devolve as ações desses ganchos.
 */
export function aoMorrerAliado(ctx: Ctx, sacrificado: boolean, ally?: CombatAlly): GameAction[] {
  const { state } = ctx;
  if (state.almas === undefined) return [];
  mudarAlmas(ctx, ALMAS_POR_ALIADO + (state.player.statuses["soulCollector"] ?? 0));
  if (!sacrificado) return [];
  const out: GameAction[] = [...relicHooks(ctx, "sacrifice")];
  // Talentos do Ceifador: Pacto Leve (o 1º sacrifício de cada turno dá 3 de bloqueio), Eco do Sacrifício (3 de dano a um inimigo
  // aleatório) e Sacrifício Digno (sacrificar um Cavaleiro Ossudo dá 1 de energia).
  if (umaVezPorTurno(state, "pacto-leve")) out.push({ type: "gainBlock", target: "player", amount: 3 });
  if (talento(state, "eco-do-sacrificio") > 0) {
    const vivos = state.enemies.flatMap((e, i) => (e.hp > 0 ? [i] : []));
    if (vivos.length > 0) out.push({ type: "damage", source: "player", target: vivos[nextInt(state.rng, vivos.length)]!, amount: 3, raw: true });
  }
  if (ally?.defId === "cavaleiro-ossudo" && talento(state, "sacrificio-digno") > 0) out.push({ type: "gainEnergy", amount: 1 });
  const coroa = state.player.statuses["reaperCrown"] ?? 0;
  if (coroa > 0) state.enemies.forEach((e, i) => { if (e.hp > 0) out.push({ type: "damage", source: "player", target: i, amount: 5 * coroa }); });
  const compra = takeOncePerCombat(state.modifiers, state.modsUsed, "firstSacrificeDraw");
  if (compra > 0) out.push({ type: "draw", amount: compra });
  return out;
}

/** Tira um aliado do campo como sacrifício. Devolve as ações dos ganchos. */
function sacrificarUm(ctx: Ctx, ally: CombatAlly): GameAction[] {
  const { state } = ctx;
  state.allies = state.allies.filter((x) => x.uid !== ally.uid);
  ctx.events.push({ type: "sacrifice", uid: ally.uid });
  ctx.events.push({ type: "allyDeath", uid: ally.uid, cause: "sacrifice" });
  return aoMorrerAliado(ctx, true, ally);
}

/** Sacrifica o aliado `uid` (ou todos, com `all`). Devolve as ações dos ganchos "ao sacrificar". */
export function sacrificar(ctx: Ctx, uid: number | undefined, all: boolean): GameAction[] {
  const { state } = ctx;
  const alvos = all ? state.allies.filter((a) => a.hp > 0) : state.allies.filter((a) => a.uid === uid && a.hp > 0);
  return alvos.flatMap((a) => sacrificarUm(ctx, a));
}

/** Fim do turno do jogador: os aliados temporários perdem um turno e os que acabaram saem (sem dar Alma). */
export function passarTurnoDosTemporarios(ctx: Ctx): void {
  const { state } = ctx;
  for (const a of [...state.allies]) {
    if (a.turns === undefined) continue;
    a.turns -= 1;
    ctx.events.push({ type: "allyTurns", uid: a.uid, turns: a.turns });
    if (a.turns <= 0) {
      state.allies = state.allies.filter((x) => x.uid !== a.uid);
      ctx.events.push({ type: "allyDeath", uid: a.uid, cause: "expire" });
    }
  }
}

/** Imortalidade: ao chegar a 0 de vida (uma vez por combate), volta com 1 e sacrifica todos os aliados. Devolve se salvou o herói. */
export function imortalidade(ctx: Ctx): GameAction[] | null {
  const { state } = ctx;
  if ((state.player.statuses["immortality"] ?? 0) <= 0 || state.modsUsed.includes("immortality")) return null;
  state.modsUsed.push("immortality");
  state.player.hp = 1;
  ctx.events.push({ type: "heal", target: "player", amount: 1, hp: 1 });
  return sacrificar(ctx, undefined, true);
}

// ---------- Regras de jogada ----------

/** A carta exige sacrificar aliado (efeito `sacrifice` sem condição): sem aliado em campo, não pode ser jogada. */
export const exigeSacrificio = (def: CardDef): boolean => def.effects.some((e) => e.type === "sacrifice" && !e.if);

/** A carta pede ao jogador que escolha o aliado (sacrifica um só, e não todos). */
export const pedeEscolhaDeAliado = (def: CardDef): boolean => def.effects.some((e) => e.type === "sacrifice" && !e.all);

/** Vida que a carta cobra do herói (efeitos `loseHp` cujas condições valem agora). */
export function vidaCobradaPela(content: Content, state: CombatState, def: CardDef): number {
  let total = 0;
  for (const e of def.effects) {
    if (e.type !== "loseHp") continue;
    if (e.if && !evalCondition(content, state, e.if, "player")) continue;
    total += e.amount;
  }
  return total;
}

/**
 * A carta como o Necromante a joga agora: com os modificadores (Sangue Frio, bônus de carta) e, se o Primeiro Corte ainda não foi
 * usado, sem a vida que ela cobra. Só olha: quem joga a carta é que gasta o Primeiro Corte (`gastarPrimeiroCorte`).
 */
export function cartaEfetiva(state: CombatState, def: CardDef): CardDef {
  const d = modifiedCard(def, state.modifiers);
  if (state.almas === undefined || !temSangue(d) || talento(state, "primeiro-corte") <= 0 || state.modsUsed.includes("tal:primeiro-corte")) return d;
  return { ...d, effects: d.effects.filter((e) => e.type !== "loseHp") };
}

/** Marca o Primeiro Corte como usado se esta carta de Sangue o gastou (a vida que ela cobraria é a que sobrou de graça). */
export function gastarPrimeiroCorte(state: CombatState, def: CardDef): void {
  if (state.almas !== undefined && temSangue(modifiedCard(def, state.modifiers))) umaVezPorCombate(state, "primeiro-corte");
}

/** Ossada Barata: o primeiro Erguer Esqueleto de cada combate custa 0 (só olha; `gastarOssadaBarata` marca o uso). */
export function custoDoNecromante(state: CombatState, def: CardDef, custo: number): number {
  const t = DESCONTO_UNICO[idBase(def)];
  if (!t || talento(state, t.talento) <= 0 || state.modsUsed.includes(`tal:${t.talento}`)) return custo;
  return Math.max(0, custo - t.menos);
}
export function gastarOssadaBarata(state: CombatState, def: CardDef): void {
  const t = DESCONTO_UNICO[idBase(def)];
  if (t) umaVezPorCombate(state, t.talento);
}
/** Talentos "a 1ª vez de cada combate custa menos": Ossada Barata (custa 0), Esporos Rápidos e Barreira Firme (1 a menos). */
const DESCONTO_UNICO: Record<string, { talento: string; menos: number }> = {
  "erguer-esqueleto": { talento: "ossada-barata", menos: 99 },
  "esporos-aliados": { talento: "esporos-rapidos", menos: 1 },
  "barreira-viva": { talento: "barreira-firme", menos: 1 },
};

/** O índice do inimigo vivo com mais vida (o primeiro, em empate), ou -1. */
export function inimigoComMaisVida(state: CombatState): number {
  let melhor = -1;
  state.enemies.forEach((e, i) => { if (e.hp > 0 && (melhor < 0 || e.hp > state.enemies[melhor]!.hp)) melhor = i; });
  return melhor;
}

/** Sangue: o Necromante só joga a carta se sobrar pelo menos 1 de vida. */
export const vidaSuficiente = (content: Content, state: CombatState, def: CardDef): boolean =>
  state.almas === undefined || vidaCobradaPela(content, state, cartaEfetiva(state, def)) < state.player.hp;

/** Fim do combate vencido: Vigor Profano cura 5 de vida e a Reserva de Almas cura 1 por Alma que sobrou (até 5). */
export function talentosDeFimDeCombate(state: CombatState): GameAction[] {
  const out: GameAction[] = [];
  if (talento(state, "vigor-profano") > 0) out.push({ type: "heal", target: "player", amount: 5 });
  if (talento(state, "reserva-de-almas") > 0 && almasDe(state) > 0) out.push({ type: "heal", target: "player", amount: Math.min(5, almasDe(state)) });
  return out;
}

/** Início de cada turno do jogador: Pele de Cera (4 de bloqueio se a vida está abaixo da metade) e Vanguarda (no 1º turno os aliados atacam). */
export function talentosDoInicioDoTurno(state: CombatState): GameAction[] {
  const out: GameAction[] = [];
  // Vanguarda: só nas lutas contra elite e chefe.
  if (state.turn === 1 && state.kind !== "normal" && state.kind !== undefined && talento(state, "vanguarda") > 0) out.push({ type: "alliesAttack" });
  if (talento(state, "pele-de-cera") > 0 && state.player.hp * 2 < state.player.maxHp) out.push({ type: "gainBlock", target: "player", amount: 4 });
  // Guardião: Renovo (o aliado caído volta como Cogumelo Aliado) (a Raiz do Mundo está em `applyStatus`, em actions.ts).
  if (contador(state, "renovo") > 0) {
    somarContador(state, "renovo", -1);
    out.push({ type: "summonAlly", ally: "cogumelo-aliado", count: 1, ifRoom: true });
  }
  return out;
}

/** O ataque extra de Transfusão vale só neste turno: sai no início do seguinte. */
export function limparAtaqueTemporario(ctx: Ctx): void {
  for (const a of ctx.state.allies) {
    if (!a.tempAttack) continue;
    a.attack -= a.tempAttack;
    delete a.tempAttack;
    ctx.events.push({ type: "allyChange", ally: JSON.parse(JSON.stringify(a)) as CombatAlly, cause: "buff" });
  }
}

/** Vida perdida por Sangue: Transfusão (+2 de ataque a um aliado aleatório neste turno) e Coração Negro (vira bloqueio, até 10 por turno). */
export function aoPerderVidaPorSangue(ctx: Ctx, perdido: number): void {
  const { state } = ctx;
  if (perdido <= 0) return;
  if (talento(state, "transfusao") > 0) {
    const vivos = state.allies.filter((a) => a.hp > 0);
    if (vivos.length > 0) {
      const a = vivos[nextInt(state.rng, vivos.length)]!;
      a.attack += 2;
      a.tempAttack = (a.tempAttack ?? 0) + 2;
      ctx.events.push({ type: "allyChange", ally: JSON.parse(JSON.stringify(a)) as CombatAlly, cause: "buff" });
    }
  }
  if (talento(state, "coracao-negro") > 0) {
    const ja = contador(state, "sangueEmBloqueio");
    const ganho = Math.min(perdido, Math.max(0, 10 - ja));
    if (ganho > 0) {
      somarContador(state, "sangueEmBloqueio", ganho);
      state.player.block += ganho;
      ctx.events.push({ type: "block", target: "player", amount: ganho, total: state.player.block });
    }
  }
}
