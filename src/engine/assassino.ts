// Sombra, Esquiva e Sangramento (Assassino). Só o Assassino usa: nas outras classes nenhum desses status existe e nada daqui acontece.
// - Sombra (status do herói, máximo 3): um ataque jogado com Sombra a consome (1) e causa +50% de dano; "Emboscada:" só vale se consumiu.
// - Esquiva (status do herói): cada golpe de ataque recebido a consome (1) e erra por completo; cada esquiva dá 1 Sombra.
// - Sangramento (status de inimigo): cada golpe de ataque do herói faz o alvo perder vida igual ao Sangramento (ignora o bloqueio).
// Os ganchos devolvem ações para a fila, como os dos status.
import type { Ctx } from "./context";
import { talento, umaVezPorCombate, umaVezPorTurno, idBase } from "./talentos";
import type { CardDef, CombatState, EntityRef, GameAction } from "./types";

export const SOMBRA_MAXIMA = 3;
/** Bônus de dano de um ataque com Sombra, em %. */
export const BONUS_DA_SOMBRA = 50;
/** Cura máxima por turno da Sede de Sangue. */
export const SEDE_POR_TURNO = 4;

export const sombrasDe = (s: Pick<CombatState, "player">): number => s.player.statuses["umbra"] ?? 0;
export const esquivasDe = (s: Pick<CombatState, "player">): number => s.player.statuses["dodge"] ?? 0;
export const sombraMaxima = (s: Pick<CombatState, "modifiers">): number => SOMBRA_MAXIMA + talento(s, "olhos-na-escuridao");

/** A carta tem um efeito de Emboscada (condição "ambush")? */
export const temEmboscada = (def: CardDef): boolean => def.effects.some((e) => e.if?.type === "ambush");

/** Muda o contador de um status do herói direto (com o evento). */
function mudarStatus(ctx: Ctx, id: string, delta: number): void {
  const st = ctx.state.player.statuses;
  const antes = st[id] ?? 0;
  const depois = Math.max(0, antes + delta);
  if (depois === antes) return;
  if (depois === 0) delete st[id];
  else st[id] = depois;
  ctx.events.push({ type: "status", target: "player", status: id, amount: depois - antes, total: depois });
}

/**
 * Ao jogar uma carta: se é ataque e o herói tem Sombra, consome 1 (o 1º ataque do turno com Senhor da Noite não consome) e marca a
 * Emboscada. Devolve o bônus de dano em % (0 sem Sombra) e as ações extras dos talentos (Sombra Protetora, Silêncio).
 */
export function prepararSombra(ctx: Ctx, def: CardDef, alvos: EntityRef[] = []): { bonus: number; extras: GameAction[] } {
  const s = ctx.state;
  if (def.type !== "attack" || sombrasDe(s) <= 0) return { bonus: 0, extras: [] };
  const extras: GameAction[] = [];
  s.emboscada = true;
  const grátis = umaVezPorTurno(s, "senhor-da-noite");
  // Senhor da Noite: o ataque que não gasta a Sombra também aplica 1 Sangramento ao alvo.
  if (grátis) for (const t of alvos) if (t !== "player") extras.push({ type: "applyStatus", target: t, status: "bleed", amount: 1, source: "player" });
  if (!grátis) {
    mudarStatus(ctx, "umbra", -1);
    if (talento(s, "sombra-protetora") > 0) extras.push({ type: "gainBlock", target: "player", amount: 3 });
  }
  if (temEmboscada(def) && umaVezPorTurno(s, "silencio")) extras.push({ type: "draw", amount: 1 });
  return { bonus: BONUS_DA_SOMBRA + 25 * talento(s, "golpe-pelas-costas"), extras };
}

/** Talentos que mudam a carta que vai ser jogada (Tempestade Afiada: um golpe a mais). */
export function cartaDoAssassino(s: Pick<CombatState, "modifiers">, def: CardDef): CardDef {
  if (idBase(def) === "as-tempestade-de-aco" && talento(s, "tempestade-afiada") > 0) {
    return { ...def, effects: def.effects.map((e) => (e.type === "damage" ? { ...e, hits: (e.hits ?? 1) + 1 } : e)) };
  }
  return def;
}

/** Custo da carta com os talentos do Assassino (Passo Leve: o 1º Passo Sombrio de cada combate custa 0; Execução Rápida: Execução custa 1 a menos). */
export function custoDoAssassino(s: CombatState, def: CardDef, custo: number): number {
  const base = idBase(def);
  if (base === "as-passo-sombrio" && talento(s, "passo-leve") > 0 && !s.modsUsed.includes("tal:passo-leve")) return 0;
  if (base === "as-execucao" && talento(s, "execucao-rapida") > 0) return Math.max(0, custo - 1);
  return custo;
}

/** Marca o Passo Leve como usado se esta carta o gastou. */
export function gastarPassoLeve(s: CombatState, def: CardDef): void {
  if (idBase(def) === "as-passo-sombrio") umaVezPorCombate(s, "passo-leve");
}

/**
 * Ações extras de uma carta de ataque ou de Esquiva por causa dos talentos (Ritmo, Mil Lâminas, Esquiva Dupla) e o ajuste de dano
 * (Lâmina Leve). `custoPago` é o custo em energia que a carta cobrou.
 */
export function talentosDaCarta(s: CombatState, def: CardDef, custoPago: number): { extras: GameAction[]; danoMais: number } {
  const extras: GameAction[] = [];
  let danoMais = 0;
  if (def.type === "attack") {
    if (custoPago === 0 && umaVezPorTurno(s, "lamina-leve")) danoMais += 3; // Lâmina Leve: o 1º ataque de custo 0 do turno
    if (s.stats.attacksThisTurn === 3 && talento(s, "ritmo") > 0) extras.push({ type: "draw", amount: 1 });
    if (s.stats.attacksThisTurn === 4 && umaVezPorTurno(s, "mil-laminas")) extras.push({ type: "gainEnergy", amount: 1 });
  }
  if (def.effects.some((e) => e.type === "applyStatus" && e.status === "dodge" && e.to === "self") && s.turn === 1 && umaVezPorTurno(s, "esquiva-dupla")) {
    extras.push({ type: "applyStatus", target: "player", status: "dodge", amount: 1, source: "player" });
  }
  return { extras, danoMais };
}

/** Ao atingir um inimigo com um golpe de ataque: ele perde vida igual ao Sangramento (se ainda vive). */
export function sangrar(s: CombatState, target: EntityRef): GameAction[] {
  if (target === "player") return [];
  const e = s.enemies[target]!;
  const n = e.statuses["bleed"] ?? 0;
  return e.hp > 0 && n > 0 ? [{ type: "loseHp", target, amount: n, sangramento: true }] : [];
}

/** O herói esquivou de um golpe: +1 Sombra (2 na 1ª esquiva do combate com Reflexo) e o Contra-Ataque. */
export function aoEsquivar(ctx: Ctx, atacante: EntityRef): GameAction[] {
  const s = ctx.state;
  const out: GameAction[] = [];
  const reflexo = umaVezPorTurno(s, "reflexo") ? 1 : 0; // Reflexo: a 1ª esquiva de cada turno dá 2 Sombra
  out.push({ type: "applyStatus", target: "player", status: "umbra", amount: 1 + reflexo, source: "player" });
  const dano = s.player.statuses["counter"] ?? 0;
  if (dano > 0 && typeof atacante === "number" && s.enemies[atacante]!.hp > 0) {
    out.push({ type: "damage", source: "player", target: atacante, amount: dano });
    const sangue = s.player.statuses["counterBleed"] ?? 0;
    if (sangue > 0) out.push({ type: "applyStatus", target: atacante, status: "bleed", amount: sangue, source: "player" });
  }
  return out;
}

/** Cura da Sede de Sangue quando um inimigo perde vida por Sangramento (até o limite do turno). */
export function sedeDeSangue(ctx: Ctx): GameAction[] {
  const s = ctx.state;
  if ((s.player.statuses["sedeDeSangue"] ?? 0) <= 0) return [];
  const teto = SEDE_POR_TURNO + talento(s, "sanguessuga");
  const usadas = s.turnUsed.filter((x) => x === "sede").length;
  if (usadas >= teto) return [];
  s.turnUsed.push("sede");
  return [{ type: "heal", target: "player", amount: 1 }];
}

/** Sangue no Chão: quando um inimigo com Sangramento morre, metade do Sangramento passa para outro inimigo vivo. */
export function aoMorrerComSangramento(ctx: Ctx, morto: number): GameAction[] {
  const s = ctx.state;
  if (talento(s, "sangue-no-chao") <= 0) return [];
  const metade = Math.floor((s.enemies[morto]!.statuses["bleed"] ?? 0) / 2);
  const outro = s.enemies.findIndex((e, i) => i !== morto && e.hp > 0);
  return metade > 0 && outro >= 0 ? [{ type: "applyStatus", target: outro, status: "bleed", amount: metade, source: "player" }] : [];
}

/** Início do turno do jogador: a Esquiva e o Contra-Ataque que sobraram somem (como o bloqueio). */
export function limparEsquivas(ctx: Ctx): void {
  for (const id of ["dodge", "counter", "counterBleed"]) {
    const had = ctx.state.player.statuses[id] ?? 0;
    if (had > 0) mudarStatus(ctx, id, -had);
  }
}
