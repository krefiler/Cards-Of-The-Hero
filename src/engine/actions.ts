import { evalCondition } from "./conditions";
import {
  EngineError, HAND_LIMIT, MAX_ENEMIES, appliedBonus, damageTakenHooks, reactionHooks, reactionMult, statusAppliedHooks, enqueue, entity, hpLostHooks, isAlive, keepsBlock, turnEndHooks,
  turnStartHooks, keepsHand, retainedCount, comboHooks, phaseHooks, comFonte, type Ctx,
} from "./context";
import { nextFloat, nextInt, shuffle } from "./rng";
import { enemyAscension } from "./ascension";
import { changeInstability, detonateNow, spendInstability } from "./alquimia";
import { ALMAS_POR_INIMIGO, almasDe, aoMorrerAliado, aoPerderVidaPorSangue, gastarAlmas, imortalidade, limparAtaqueTemporario, mudarAlmas, passarTurnoDosTemporarios, sacrificar, talentosDeFimDeCombate, talentosDoInicioDoTurno } from "./necromante";
import { somarContador, talento, umaVezPorCombate, umaVezPorTurno } from "./talentos";
import { aoEsquivar, aoMorrerComSangramento, esquivasDe, limparEsquivas, sangrar, sedeDeSangue, sombraMaxima } from "./assassino";
import { fimDoTurnoDaMaga, inicioDoTurnoDaMaga } from "./maga";
import {
  aoMorrerComVeneno, aoMudarFaseDasArvores, bloqueioGuardadoDasArvores, bonusDeGolpeDasArvores, cheiaExtra, compraDasArvores, fimDoCombateDasArvores,
  fimDoTurnoDasArvores, golpeNoHeroi, inicioDoTurnoDasArvores, minguanteExtra, minguanteVale, seguraACheia, statusDoInicio,
} from "./arvores3";
import { aoGastarChoque, aoMorrerComBrasa, brasaInsistente, bonusContraCongelado, bonusDeReacao, limitarRessonancia, marcarCoracaoDeFogo, ressonanciaDaReacao } from "./maga";
import { alvoComMaisMarca, aoMorrerMarcado, bonusExtraDaMarca, fimDoTurnoDaElfa, gastarMira, limitarGanhoDaElfa } from "./elfa";
import { aoGanharArmadura, inicioDoCombate, aoReceberGolpe, bloqueioGuardado, bonusDeArmadura, depoisDoGolpe, fecharTurnoInimigo, fimDoCombate, fimDoTurno, limitarGanho, ultimoDanoRecebido } from "./guerreiro";
import { alvoDoAtaque, aliadoProvocador, aliadosVivos, ataqueDosAliados, crescerTodos, crescerUm, curarAliados, fortalecerAliados, invocarAliados } from "./aliados";
import { BLOQUEIO_DA_MINGUANTE, CARTAS_DA_CRESCENTE, CHEIA, CRESCENTE, DANO_DA_CHEIA, MINGUANTE, faseAtiva, proximaFase } from "./lua";
import { relicEffects, takeFirstStatusBonus, takeOncePerCombat } from "./modifiers";
import { scaleDown, spawnEnemy } from "./scaling";
import { STATUSES, calcDamage } from "./statuses";
import type {
  CardDef, CardInstance, Effect, EnemyActionDef, EnemyBehavior, EntityRef, GameAction, Keyword, RelicHook,
} from "./types";

const MAX_STEPS = 10_000;

export function hasKeyword(ctx: Ctx, card: CardInstance, keyword: Keyword): boolean {
  return ctx.content.cards[card.id]!.keywords?.includes(keyword) ?? false;
}

/**
 * Traduz efeitos de dados em ações da fila. `actor` é quem age (o jogador ou
 * um inimigo) e `targets` são os alvos do efeito. As condições são avaliadas aqui,
 * no momento em que a carta (ou a ação do inimigo) começa a resolver.
 */
export function effectsToActions(ctx: Ctx, effects: Effect[], actor: EntityRef, targets: EntityRef[]): GameAction[] {
  const { content, state } = ctx;
  const out: GameAction[] = [];
  for (const e of effects) {
    if (e.if && !evalCondition(content, state, e.if, actor, targets[0])) continue;
    switch (e.type) {
      case "damage":
        if (e.random) {
          // Um golpe por vez, cada um para um inimigo sorteado na hora de executar.
          out.push({
            type: "damage", source: actor, target: targets[0] ?? 0, amount: scaleDown(e.amount, actor === "player" ? 1 : state.enemies[actor]!.dmgScale),
            random: true, ...(e.porMarca ? { porMarca: true } : {}), ...(e.hits && e.hits > 1 ? { hits: e.hits } : {}), ...(e.raw ? { raw: true } : {}), ...(e.aplica ? { aplica: e.aplica } : {}),
          });
          break;
        }
        for (const target of targets) {
          const bonus = e.bonus && evalCondition(content, state, e.bonus.if, actor, target) ? e.bonus.amount : 0;
          // Dano por Combo (o de antes desta carta) e por cartas jogadas no turno (esta inclusive): medidos aqui, no começo.
          const porCartas = (e.perCombo ?? 0) * state.combo + (e.perCardPlayed ?? 0) * Math.min(state.stats.cardsThisTurn, e.perCardPlayedMax ?? Infinity)
            + (e.perInstability ?? 0) * (state.instabilidade ?? 0)
            + (e.perAlly ?? 0) * aliadosVivos(state).length + (e.perAllyAttack ?? 0) * ataqueDosAliados(state)
            + (e.perSoul ?? 0) * almasDe(state) + (e.perUltimoDano ?? 0) * ultimoDanoRecebido(state);
          const scale = actor === "player" ? 1 : state.enemies[actor]!.dmgScale;
          out.push({
            type: "damage", source: actor, target, amount: scaleDown(e.amount + bonus + porCartas, scale),
            ...(e.hits && e.hits > 1 ? { hits: e.hits } : {}),
            ...(e.scaleBlock ? { scaleBlock: e.scaleBlock } : {}),
            ...(e.scaleTargetStatus ? { scaleTargetStatus: e.scaleTargetStatus } : {}),
            ...(e.scaleSelfStatus ? { scaleSelfStatus: e.scaleSelfStatus } : {}),
            ...(e.raw ? { raw: true } : {}),
            ...(e.onKillOthers ? { onKillOthers: e.onKillOthers } : {}),
            ...(e.area ? { area: true } : {}),
            ...(e.onKillSouls ? { onKillSouls: e.onKillSouls } : {}),
            ...(e.onKillEnergy ? { onKillEnergy: e.onKillEnergy } : {}),
            ...(e.blockFromDamage ? { blocoPeloDano: true } : {}),
            ...(e.aplica ? { aplica: e.aplica } : {}),
          });
          if (e.area && typeof actor === "number") {
            // Ataque "a todos": além do herói, cada aliado vivo leva o mesmo golpe (a Provocação não desvia).
            for (const ally of aliadosVivos(state)) {
              out.push({
                type: "damage", source: actor, target, amount: scaleDown(e.amount + bonus + porCartas, scale), allyUid: ally.uid,
                ...(e.hits && e.hits > 1 ? { hits: e.hits } : {}),
              });
            }
          }
          if (e.others) {
            // Estilhaços: cada outro inimigo vivo recebe uma fração do dano.
            const splash = scaleDown(Math.floor(e.amount * e.others), scale);
            state.enemies.forEach((x, i) => {
              if (i !== target && x.hp > 0 && splash > 0 && (!e.outrosMarcados || (x.statuses["mark"] ?? 0) > 0)) out.push({ type: "damage", source: actor, target: i, amount: splash });
            });
          }
        }
        break;
      case "repeat":
        for (let i = 0; i < e.times; i++) out.push(...effectsToActions(ctx, e.effects, actor, targets));
        break;
      case "bleedBurst":
        for (const target of targets) if (target !== "player") out.push({ type: "loseHp", target, amount: 0, perStatus: "bleed", sangramento: true });
        break;
      case "block":
        out.push({ type: "gainBlock", target: actor, amount: e.amount, ...(e.per ? { per: e.per } : {}) });
        break;
      case "spendStatus":
        out.push({ type: "spendStatus", target: actor, status: e.status, amount: e.amount ?? 0, all: e.all === true });
        break;
      case "loseHp":
        out.push({ type: "loseHp", target: actor, amount: e.amount, ...(actor === "player" && state.almas !== undefined ? { sangue: true as const } : {}) });
        break;
      case "draw":
        out.push({ type: "draw", amount: e.amount });
        break;
      case "gainEnergy":
        out.push({ type: "gainEnergy", amount: e.amount });
        break;
      case "applyStatus": {
        if (e.to === "randomEnemy") {
          // O sorteio sai na hora de executar, com o aleatório da luta.
          out.push({ type: "applyStatus", target: 0, status: e.status, amount: e.amount, source: actor, random: true });
          break;
        }
        const others = state.enemies.flatMap((x, i) => (x.hp > 0 && i !== targets[0] ? [i] : []));
        const to: EntityRef[] = e.to === "self" ? [actor]
          : e.to === "otherEnemies" ? others
          : e.to === "allEnemies" ? state.enemies.flatMap((x, i) => (x.hp > 0 ? [i] : []))
          : targets;
        for (const target of to) out.push({ type: "applyStatus", target, status: e.status, amount: e.amount, source: actor });
        break;
      }
      case "removeStatus":
        for (const target of e.to === "target" ? targets : [actor]) out.push({ type: "removeStatus", target, statuses: e.statuses });
        break;
      case "doubleStatus":
        for (const target of targets) out.push({ type: "applyStatus", target, status: e.status, amount: 0, double: true, source: actor });
        break;
      case "discard":
        out.push({ type: "discard", count: e.count });
        break;
      case "addCard":
        out.push({ type: "addCard", card: e.card, count: e.count, to: e.to, ...(e.free ? { free: true } : {}) });
        break;
      case "gainCombo":
        out.push({ type: "gainCombo", amount: e.amount });
        break;
      case "gainInstability":
        out.push({ type: "gainInstability", amount: e.amount });
        break;
      case "spendInstability":
        out.push({ type: "spendInstability" });
        break;
      case "detonate":
        out.push({ type: "detonate", perPoint: e.perPoint });
        break;
      case "cleanse":
        out.push({ type: "cleanse", count: e.count });
        break;
      case "advancePhase":
        for (let i = 0; i < (e.times ?? 1); i++) out.push({ type: "advancePhase" });
        break;
      case "summonAlly":
        out.push({ type: "summonAlly", ally: e.ally, count: e.count ?? 1, ...(e.hp ? { hp: e.hp } : {}), ...(e.ifRoom ? { ifRoom: true } : {}) });
        break;
      case "buffAllies":
        out.push({ type: "buffAllies", hp: e.hp, attack: e.attack });
        break;
      case "growAllies":
        out.push({ type: "growAllies", all: e.all === true });
        break;
      case "healAllies":
        out.push({ type: "healAllies", amount: e.amount });
        break;
      case "alliesAttack":
        out.push({ type: "alliesAttack" });
        break;
      case "gainSouls":
        out.push({ type: "gainSouls", amount: e.amount });
        break;
      case "spendSouls":
        out.push({ type: "spendSouls", amount: Math.max(0, (e.amount ?? 0) - (state.almasDesconto ?? 0)), all: e.all === true }); // Fome do Véu abate 1
        break;
      case "sacrifice":
        if (e.all) out.push({ type: "sacrifice", all: true });
        else out.push({ type: "sacrifice", uid: ctx.sacrificeUid ?? aliadosVivos(state)[0]?.uid });
        break;
      case "heal":
        out.push({
          type: "heal", target: actor,
          ...(e.perSoul !== undefined ? { amount: e.perSoul * almasDe(state) } : {}),
          ...(e.amount !== undefined ? { amount: e.amount } : {}),
          ...(e.percent !== undefined ? { percent: e.percent } : {}),
        });
        break;
      case "gainGold":
        out.push({ type: "gainGold", amount: e.amount });
        break;
      case "gainMaxHp":
        // Só vale na run (gancho "pickup"); no combate não faz nada.
        break;
      case "summon":
        out.push({ type: "summon", enemy: e.enemy, count: e.count, max: e.max });
        break;
    }
  }
  return out;
}

/** Cura de um efeito `heal`: o valor fixo ou a porcentagem da vida máxima, arredondada para baixo. */
export function healAmount(e: { amount?: number; percent?: number }, maxHp: number): number {
  return e.amount ?? Math.floor((maxHp * (e.percent ?? 0)) / 100);
}

/**
 * Ações das relíquias que disparam neste gancho. Cada relíquia é só dados: o gatilho filtra
 * (turno, tipo de carta, uma vez por combate) e os efeitos viram ações como as de uma carta.
 * `targets` são os alvos de efeitos de dano (o alvo da carta jogada).
 */
export function relicHooks(
  ctx: Ctx, on: RelicHook,
  info: { targets?: EntityRef[]; cardType?: CardDef["type"]; targetStatuses?: Record<string, number>; cardNumber?: number } = {},
): GameAction[] {
  const out: GameAction[] = [];
  for (const id of ctx.state.relics) {
    const relic = ctx.content.relics[id];
    if (!relic) continue;
    relic.triggers.forEach((t, i) => {
      if (t.on !== on) return;
      if (t.turn !== undefined && ctx.state.turn !== t.turn) return;
      if (t.cardType !== undefined && t.cardType !== info.cardType) return;
      if (t.targetStatus !== undefined && (info.targetStatuses?.[t.targetStatus] ?? 0) <= 0) return;
      if (t.encounter !== undefined && ctx.state.kind !== t.encounter) return;
      if (t.cardNumber !== undefined && info.cardNumber !== t.cardNumber) return;
      const key = `${id}:${i}`;
      const used = ctx.state.relicUsed;
      if (t.once === "combat") {
        if (used.includes(key)) return;
        used.push(key);
      }
      if (t.limit !== undefined) {
        const keyTurn = `${key}:t${ctx.state.turn}`;
        if (t.limit.combat !== undefined && used.filter((k) => k === `${key}:c`).length >= t.limit.combat) return;
        if (t.limit.turn !== undefined && used.filter((k) => k === keyTurn).length >= t.limit.turn) return;
        used.push(`${key}:c`, keyTurn);
      }
      const actions = comFonte(capRelicGains(ctx, effectsToActions(ctx, relicEffects(id, t.effects, ctx.state.modifiers), "player", info.targets ?? ["player"])), { nome: relic.name, tipo: "relíquia", id });
      if (actions.length === 0) return;
      ctx.events.push({ type: "relic", relic: id });
      out.push(...actions);
    });
  }
  return out;
}

/**
 * Tetos do que TODAS as relíquias juntas podem dar (cartas, poções, talentos e status do herói não contam): a trava contra combos sem fim.
 * Energia: no máximo +2 por turno (duas relíquias de energia já batem no teto). Força: no máximo +3 por combate.
 */
export const RELIC_LIMITS = { energyPerTurn: 2, strengthPerCombat: 3 } as const;

/** Corta a energia e a Força das ações de uma relíquia no que ainda cabe nos tetos e anota o que foi dado. */
function capRelicGains(ctx: Ctx, actions: GameAction[]): GameAction[] {
  const used = ctx.state.relicUsed;
  const out: GameAction[] = [];
  for (const a of actions) {
    if (a.type === "gainEnergy" && a.amount > 0) {
      const tag = `#energia:t${ctx.state.turn}`;
      const amount = Math.min(a.amount, RELIC_LIMITS.energyPerTurn - used.filter((k) => k === tag).length);
      if (amount <= 0) continue;
      for (let k = 0; k < amount; k++) used.push(tag);
      out.push({ ...a, amount });
    } else if (a.type === "applyStatus" && a.target === "player" && a.status === "strength" && a.amount > 0) {
      const amount = Math.min(a.amount, RELIC_LIMITS.strengthPerCombat - used.filter((k) => k === "#forca").length);
      if (amount <= 0) continue;
      for (let k = 0; k < amount; k++) used.push("#forca");
      out.push({ ...a, amount });
    } else out.push(a);
  }
  return out;
}

/** Executa já (sem passar pela fila): para ganchos que precisam valer mesmo quando o combate acaba. */
function runNow(ctx: Ctx, actions: GameAction[]): void {
  const saved = ctx.queue;
  ctx.queue = actions.slice();
  let steps = 0;
  while (ctx.queue.length > 0) {
    if (++steps > MAX_STEPS) throw new EngineError("A fila de ações não terminou (loop entre ganchos?)");
    execute(ctx, ctx.queue.shift()!);
  }
  ctx.queue = saved;
}

/** Executa a fila até esvaziar ou até o combate terminar. */
export function drain(ctx: Ctx): void {
  let steps = 0;
  while (ctx.queue.length > 0) {
    if (ctx.state.phase !== "player") break;
    if (++steps > MAX_STEPS) throw new EngineError("A fila de ações não terminou (loop entre ganchos?)");
    execute(ctx, ctx.queue.shift()!);
    checkEnd(ctx);
  }
  ctx.queue.length = 0;
  flushSpent(ctx);
}

/**
 * Tira dos alvos só a quantidade de status que o golpe gastou (Choque) e que nenhuma reação consumiu antes: o fim da ação a leva. O que foi
 * aplicado depois do golpe, na mesma carta (Faísca, Trovão, Tempestade Viva...), fica: restante = total atual - gasto; se sobrar 0, o status sai.
 */
function flushSpent(ctx: Ctx): void {
  const { state } = ctx;
  for (const { target, status, amount } of state.spent.splice(0)) {
    const statuses = entity(state, target).statuses;
    const had = statuses[status];
    if (!had) continue; // uma reação já consumiu
    const tirar = amount === undefined ? had : Math.min(had, amount); // combate salvo sem `amount`: sai tudo, como antes
    if (tirar <= 0) continue;
    const resta = had - tirar;
    if (resta <= 0) delete statuses[status]; else statuses[status] = resta;
    ctx.events.push({ type: "status", target, status, amount: -tirar, total: Math.max(0, resta) });
  }
}

/** Muda o Combo em `amount` (nunca abaixo de 0): anota o evento e devolve os ganchos "ao mudar o Combo" dos status do herói. */
export function changeCombo(ctx: Ctx, amount: number): GameAction[] {
  const { state } = ctx;
  const antes = state.combo;
  state.combo = Math.max(0, antes + amount);
  if (state.combo === antes) return [];
  ctx.events.push({ type: "combo", amount: state.combo - antes, total: state.combo });
  return state.combo > antes ? comboHooks(ctx, antes, state.combo) : [];
}

function resetCombo(ctx: Ctx): void {
  if (ctx.state.combo > 0) changeCombo(ctx, -ctx.state.combo);
}

/**
 * Avança a Fase da Lua uma posição (Crescente → Cheia → Minguante → Crescente): anota o evento e devolve os ganchos
 * "ao avançar a fase" (status do herói) e "ao mudar para Lua Cheia" (relíquias). Sem Fases da Lua na luta, não faz nada.
 */
export function changePhase(ctx: Ctx): GameAction[] {
  const { state } = ctx;
  if (state.fase === null) return [];
  const antes = state.fase;
  const depois = proximaFase(antes);
  state.fase = depois;
  ctx.events.push({ type: "moon", from: antes, phase: depois });
  return [...phaseHooks(ctx, antes, depois), ...aoMudarFaseDasArvores(state, depois), ...(depois === CHEIA ? relicHooks(ctx, "fullMoon") : [])];
}

/** Bloqueio com que o combate começa (melhorias entre runs). */
function startBlock(ctx: Ctx): GameAction[] {
  const amount = ctx.state.modifiers.reduce((sum, m) => (m.type === "combatBlock" ? sum + m.amount : sum), 0);
  return amount > 0 ? [{ type: "gainBlock", target: "player", amount }] : [];
}

export function checkEnd(ctx: Ctx): void {
  const { state } = ctx;
  if (state.phase !== "player") return;
  if (state.player.hp <= 0) {
    // Imortalidade (Necromante): uma vez por combate volta com 1 de vida e sacrifica todos os aliados.
    const salvo = imortalidade(ctx);
    if (salvo) {
      runNow(ctx, salvo);
      return;
    }
  }
  if (state.player.hp <= 0 && state.revive !== null) {
    // Segunda chance: uma vez por run, volta com uma fração da vida máxima.
    const hp = Math.max(1, Math.floor(state.player.maxHp * state.revive + 1e-9));
    state.player.hp = hp;
    state.revive = null;
    state.reviveUsed = true;
    ctx.events.push({ type: "heal", target: "player", amount: hp, hp });
    return;
  }
  if (state.player.hp <= 0) {
    state.phase = "lost";
    ctx.events.push({ type: "death", target: "player" });
    ctx.events.push({ type: "combatEnd", result: "lost" });
  } else if (state.enemies.every((e) => e.hp <= 0)) {
    // Relíquias de "fim do combate" valem antes de fechar o combate (ex.: curar).
    runNow(ctx, [...relicHooks(ctx, "combatEnd"), ...talentosDeFimDeCombate(state), ...fimDoCombate(state), ...fimDoCombateDasArvores(state)]);
    state.phase = "won";
    ctx.events.push({ type: "combatEnd", result: "won" });
  }
}

/** Devolve uma ação à frente da fila (executa já em seguida). */
function enqueueFront(ctx: Ctx, a: GameAction): void {
  enqueue(ctx, [a]);
}

function execute(ctx: Ctx, a: GameAction): void {
  const { state } = ctx;
  switch (a.type) {
    case "damage": {
      if ((a.hits ?? 1) > 1) {
        // Cada golpe é uma ação própria, para os ganchos poderem reagir entre eles.
        const { hits: _h, ...single } = a;
        enqueue(ctx, Array.from({ length: a.hits! }, () => ({ ...single })));
        return;
      }
      if (a.allyUid !== undefined && a.escolhido && !state.allies.some((x) => x.uid === a.allyUid && x.hp > 0)) {
        // O aliado sorteado morreu antes deste golpe: ele cai no herói (ou no aliado com Provocação, logo abaixo).
        const { allyUid: _morto, escolhido: _e, ...resto } = a;
        enqueueFront(ctx, resto);
        return;
      }
      if (a.allyUid !== undefined) {
        hitAlly(ctx, a);
        return;
      }
      if (typeof a.source === "number" && a.target === "player" && !a.raw && !a.area) {
        // Ataque inimigo de alvo único: o primeiro aliado com Provocação o recebe no lugar do herói.
        const provocador = aliadoProvocador(state);
        if (provocador) {
          hitAlly(ctx, { ...a, allyUid: provocador.uid });
          return;
        }
      }
      let targetRef = a.target;
      if (a.random) {
        const living = state.enemies.flatMap((e, i) => (e.hp > 0 ? [i] : []));
        if (living.length === 0) return;
        targetRef = a.porMarca ? alvoComMaisMarca(ctx)! : living[nextInt(state.rng, living.length)]!;
      }
      if (!isAlive(state, targetRef) || !isAlive(state, a.source)) return;
      // Esquiva (Assassino): um golpe de ataque de inimigo no herói consome 1 Esquiva e erra por completo, antes do bloqueio.
      if (targetRef === "player" && typeof a.source === "number" && !a.raw && a.amount > 0 && esquivasDe(state) > 0) {
        const resta = state.player.statuses["dodge"]! - 1;
        if (resta <= 0) delete state.player.statuses["dodge"];
        else state.player.statuses["dodge"] = resta;
        ctx.events.push({ type: "status", target: "player", status: "dodge", amount: -1, total: Math.max(0, resta) });
        const evitado = calcDamage(a.amount, entity(state, a.source).statuses, state.player.statuses);
        ctx.events.push({ type: "dodge", enemy: a.source, left: Math.max(0, resta), avoided: a.half ? Math.floor(evitado / 2) : evitado });
        enqueue(ctx, aoEsquivar(ctx, a.source));
        return;
      }
      const target = entity(state, targetRef);
      const source = entity(state, a.source);
      // Lua Cheia: cada golpe do herói soma o bônus da fase, como a Força (antes dos multiplicadores).
      const faseBonus = a.source === "player" && !a.raw && faseAtiva(state, CHEIA) ? DANO_DA_CHEIA + cheiaExtra(state) : 0; // Plenilúnio: +1
      let base = a.amount + faseBonus
        + (a.scaleBlock ? Math.floor(source.block * a.scaleBlock) : 0)
        + (a.scaleTargetStatus ? Math.floor((target.statuses[a.scaleTargetStatus.status] ?? 0) * a.scaleTargetStatus.mult) : 0)
        + (a.scaleSelfStatus ? Math.floor((source.statuses[a.scaleSelfStatus.status] ?? 0) * a.scaleSelfStatus.mult) : 0);
      // Sombra: o dano base do golpe sobe a porcentagem (arredondado para cima), antes de Força, Fraco e Vulnerável.
      if (a.sombra) base = Math.ceil((base * (100 + a.sombra)) / 100 - 1e-9);
      let amount = a.raw ? base : calcDamage(base, source.statuses, target.statuses);
      if (a.half) amount = Math.floor(amount / 2); // Enraizamento: o ataque causa metade do dano
      const hitStatuses = { ...target.statuses }; // como o alvo estava antes do golpe (para "ao atingir")
      const playerAttack = !a.raw && a.source === "player";
      if (playerAttack) amount += consumeDamageBonus(ctx, targetRef, a.card === true);
      // Mira (Elfa): o primeiro golpe de uma carta de ataque gasta toda a Mira e causa mais dano.
      if (playerAttack && a.card === true && state.mira) {
        const mira = gastarMira(ctx, targetRef, a);
        amount += mira.bonus;
        if (mira.extras.length > 0) enqueue(ctx, mira.extras);
      }
      // Quebra-Gelo (Maga): os golpes do herói causam +4 contra um inimigo Congelado.
      if (playerAttack && amount > 0) amount += bonusContraCongelado(state, targetRef);
      if (playerAttack && amount > 0) amount += bonusDeGolpeDasArvores(state, targetRef); // Ferida Química (Alquimista)
      // Veia Exposta: inimigos com Sangramento recebem +1 de dano de cada golpe de ataque.
      if (playerAttack && (target.statuses["bleed"] ?? 0) >= 5 && amount > 0) amount += talento(state, "veia-exposta"); // Veia Exposta: só com 5+ Sangramento
      // Martelo e Bigorna (Guerreiro): os ataques causam mais dano com Armadura.
      if (playerAttack && amount > 0) amount += bonusDeArmadura(state);
      // Guerreiro: um golpe de ataque de inimigo no herói passa antes pela Armadura (e pelo Reflexo de Escudo); o dano absorvido vira Fúria.
      const golpeNoGuerreiro = state.furia === true && targetRef === "player" && typeof a.source === "number" && !a.raw && a.amount > 0;
      const antes = { bloqueio: target.block, armadura: state.player.statuses["armadura"] ?? 0 };
      let armored = 0;
      if (golpeNoGuerreiro) {
        const g = aoReceberGolpe(ctx, amount);
        amount = g.amount;
        armored = g.armored;
      }
      // Aparar, Riposta (Espadachim), Sombra Lunar (Bruxa) e Febre (Alquimista): golpe de ataque de inimigo no herói.
      if (targetRef === "player" && typeof a.source === "number" && !a.raw && a.amount > 0) {
        const g3 = golpeNoHeroi(state, a.source, amount);
        amount = g3.amount;
        if (g3.extras.length > 0) enqueue(ctx, g3.extras);
      }
      const blocked = Math.min(target.block, amount);
      const hpLost = amount - blocked;
      target.block -= blocked;
      target.hp = Math.max(0, target.hp - hpLost);
      ctx.events.push({ type: "damage", target: targetRef, amount, blocked, hpLost, hp: target.hp, ...(armored > 0 ? { armored } : {}), ...(a.fonte ? { fonte: a.fonte } : {}) });
      // Investida: o bloqueio é igual ao dano causado pelo golpe.
      if (a.blocoPeloDano && a.source === "player" && amount > 0) {
        state.player.block += amount;
        ctx.events.push({ type: "block", target: "player", amount, total: state.player.block });
      }
      if (target.hp === 0) onDeath(ctx, targetRef);
      if (target.hp === 0 && a.onKillSouls && a.source === "player") mudarAlmas(ctx, a.onKillSouls);
      if (target.hp === 0 && a.onKillEnergy && a.source === "player") {
        state.player.energy += a.onKillEnergy;
        ctx.events.push({ type: "energy", amount: a.onKillEnergy, total: state.player.energy });
      }
      checkPhase(ctx, targetRef);
      // Reação em Cadeia: se o golpe matou o alvo, os outros inimigos vivos recebem o dano extra.
      const cadeia: GameAction[] = target.hp === 0 && a.onKillOthers && a.source === "player" && typeof targetRef === "number"
        ? state.enemies.flatMap((e, i): GameAction[] => (i !== targetRef && e.hp > 0 ? [{ type: "damage", source: a.source, target: i, amount: a.onKillOthers! }] : []))
        : [];
      enqueue(ctx, [
        ...cadeia,
        ...(a.raw ? [] : damageTakenHooks(ctx, targetRef, { source: a.source, amount, blocked, hpLost })),
        ...hpLostHooks(ctx, targetRef, hpLost),
        ...(targetRef === "player" && hpLost > 0 ? relicHooks(ctx, "hpLost") : []),
        ...(golpeNoGuerreiro ? depoisDoGolpe(ctx, a.source, { bloqueado: blocked, armored, hpLost, bloqueioAntes: antes.bloqueio, armaduraAntes: antes.armadura }) : []),
        ...(playerAttack ? relicHooks(ctx, "attackHit", { targetStatuses: hitStatuses }) : []),
        ...(playerAttack && primeiroGolpeNoAlvo(ctx, a.card === true, targetRef) ? sangrar(state, targetRef) : []), // Sangramento: o 1º golpe de cada carta custa vida ao alvo
        ...(a.aplica && targetRef !== "player" && target.hp > 0 ? [{ type: "applyStatus" as const, target: targetRef, status: a.aplica.status, amount: a.aplica.amount, source: a.source }] : []),
      ]);
      return;
    }
    case "loseHp": {
      if (!isAlive(state, a.target)) return;
      const target = entity(state, a.target);
      const perda = a.perStatus ? target.statuses[a.perStatus] ?? 0 : a.amount;
      if (perda <= 0) return;
      target.hp = Math.max(0, target.hp - perda);
      ctx.events.push({ type: "hpLoss", target: a.target, amount: perda, hp: target.hp, ...(a.sangramento ? { sangramento: true as const } : {}), ...(a.fonte ? { fonte: a.fonte } : {}) });
      if (a.sangue) aoPerderVidaPorSangue(ctx, perda);
      if (target.hp === 0) onDeath(ctx, a.target, a.target !== "player" && a.fonte?.tipo === "status" && a.fonte.id === "poison");
      checkPhase(ctx, a.target);
      enqueue(ctx, [...hpLostHooks(ctx, a.target, perda), ...(a.target === "player" && perda > 0 ? relicHooks(ctx, "hpLost") : []), ...(a.sangramento ? sedeDeSangue(ctx) : [])]);
      return;
    }
    case "heal": {
      if (!isAlive(state, a.target)) return;
      const target = entity(state, a.target);
      const maxHp = a.target === "player" ? state.player.maxHp : state.enemies[a.target]!.maxHp;
      const gain = Math.min(maxHp - target.hp, healAmount(a, maxHp));
      if (gain <= 0) return;
      target.hp += gain;
      ctx.events.push({ type: "heal", target: a.target, amount: gain, hp: target.hp });
      return;
    }
    case "gainGold":
      state.goldGained += a.amount;
      ctx.events.push({ type: "gold", amount: a.amount, total: state.goldGained });
      return;
    case "summon": {
      const def = ctx.content.enemies[a.enemy]!;
      for (let i = 0; i < a.count; i++) {
        if (state.enemies.filter((e) => e.hp > 0 && e.defId === a.enemy).length >= a.max) break;
        // Um espaço de invocado morto é reaproveitado; senão entra um novo, até o limite de espaços.
        const slot = state.enemies.findIndex((e) => e.hp <= 0 && e.summoned);
        if (slot < 0 && state.enemies.length >= MAX_ENEMIES) break;
        const enemy = spawnEnemy(def, state.act, state.nextUid++, state.turn, enemyAscension(ctx.content, state.ascension, state.kind));
        enemy.summoned = true;
        const index = slot >= 0 ? slot : state.enemies.length;
        state.enemies[index] = enemy;
        ctx.events.push({
          type: "summon", index,
          enemy: { uid: enemy.uid, defId: enemy.defId, name: enemy.name, hp: enemy.hp, maxHp: enemy.maxHp },
        });
        chooseNextAction(ctx, index);
        sortearAlvo(ctx, index);
      }
      return;
    }
    case "gainBlock": {
      if (!isAlive(state, a.target)) return;
      const target = entity(state, a.target);
      let gain = a.per === "hand" ? a.amount * state.hand.length : a.per === "block" ? a.amount * target.block
        : a.per === "instability" ? a.amount * (state.instabilidade ?? 0)
        : a.per === "armor" ? a.amount * (state.player.statuses["armadura"] ?? 0)
        : a.per === "ally" ? a.amount * Math.max(1, aliadosVivos(state).length)
        : a.per === "retained" ? a.amount * retainedCount(ctx) : a.amount;
      // Raízes Seguras (Guardião): Raízes Profundas (bloqueio por aliado) dá no mínimo 9.
      if (a.per === "ally" && a.target === "player") gain = Math.max(gain, talento(state, "raizes-seguras"));
      if (gain <= 0) return;
      target.block += gain;
      ctx.events.push({ type: "block", target: a.target, amount: gain, total: target.block });
      return;
    }
    case "spendStatus": {
      if (!isAlive(state, a.target)) return;
      const statuses = entity(state, a.target).statuses;
      const had = statuses[a.status] ?? 0;
      const gasta = a.all ? had : Math.min(had, a.amount);
      if (gasta <= 0) return;
      if (had - gasta <= 0) delete statuses[a.status];
      else statuses[a.status] = had - gasta;
      ctx.events.push({ type: "status", target: a.target, status: a.status, amount: -gasta, total: Math.max(0, had - gasta) });
      return;
    }
    case "draw":
      drawCards(ctx, a.amount);
      return;
    case "gainCombo":
      enqueue(ctx, changeCombo(ctx, a.amount));
      return;
    case "gainInstability":
      enqueue(ctx, changeInstability(ctx, a.amount));
      return;
    case "spendInstability":
      spendInstability(ctx);
      return;
    case "detonate":
      enqueue(ctx, detonateNow(ctx, a.perPoint));
      return;
    case "cleanse": {
      for (let n = 0; n < a.count; n++) {
        const id = Object.keys(state.player.statuses).find((s) => STATUSES[s]?.debuff);
        if (!id) break;
        const had = state.player.statuses[id]!;
        delete state.player.statuses[id];
        ctx.events.push({ type: "status", target: "player", status: id, amount: -had, total: 0 });
      }
      return;
    }
    case "advancePhase": {
      const compra = state.fase !== null ? takeOncePerCombat(state.modifiers, state.modsUsed, "firstPhaseDraw") : 0;
      enqueue(ctx, [...changePhase(ctx), ...(compra > 0 ? [{ type: "draw", amount: compra } as const] : [])]);
      return;
    }
    case "summonAlly":
      invocarAliados(ctx, a.ally, a.count, a.hp ?? 0, a.ifRoom === true);
      return;
    case "buffAllies":
      fortalecerAliados(ctx, a.hp, a.attack);
      return;
    case "growAllies":
      if (a.all) crescerTodos(ctx);
      else crescerUm(ctx);
      return;
    case "healAllies":
      curarAliados(ctx, a.amount);
      return;
    case "alliesAttack":
      alliesAttack(ctx, a.bonus ?? 0);
      return;
    case "gainSouls":
      mudarAlmas(ctx, a.amount);
      return;
    case "spendSouls":
      gastarAlmas(ctx, a.amount, a.all);
      return;
    case "sacrifice":
      enqueue(ctx, sacrificar(ctx, a.uid, a.all === true));
      return;
    case "allyTurnEnd":
      passarTurnoDosTemporarios(ctx);
      return;
    case "gainEnergy":
      state.player.energy += a.amount;
      ctx.events.push({ type: "energy", amount: a.amount, total: state.player.energy });
      return;
    case "applyStatus": {
      let targetRef = a.target;
      if (a.random) {
        const living = state.enemies.flatMap((e, i) => (e.hp > 0 ? [i] : []));
        if (living.length === 0) return;
        targetRef = living[nextInt(state.rng, living.length)]!;
      }
      if (!isAlive(state, targetRef)) return;
      // Chefes são imunes ao atordoamento (os outros status continuam valendo neles).
      if (a.status === "stunned" && targetRef !== "player" && state.kind === "boss") return;
      const statuses = entity(state, targetRef).statuses;
      let amount = a.double ? statuses[a.status] ?? 0 : a.amount;
      if (amount === 0) return;
      // Sombra: não passa do máximo (3, ou 4 com Olhos na Escuridão).
      if (a.status === "umbra" && amount > 0) {
        amount = Math.min(amount, sombraMaxima(state) - (statuses["umbra"] ?? 0));
        if (amount <= 0) return;
      }
      // Fúria e Armadura (Guerreiro): não passam do máximo.
      if (targetRef === "player" && amount > 0 && (a.status === "furia" || a.status === "armadura")) {
        amount = limitarGanho(state, a.status, amount);
        if (amount <= 0) return;
      }
      // Marca (máximo 10) e Mira (10, ou 15 com Mira Máxima): não passam do máximo.
      if (amount > 0 && (a.status === "mark" || a.status === "mira")) {
        amount = limitarGanhoDaElfa(state, targetRef, a.status, amount);
        if (amount <= 0) return;
      }
      // Ressonância (Maga): não passa de 10.
      if (targetRef === "player" && amount > 0 && a.status === "resonance") {
        amount = limitarRessonancia(state, amount);
        if (amount <= 0) return;
      }
      // Quem aplica pode somar a mais (ex.: Aura Flamejante).
      if (a.source !== undefined && amount > 0) amount += appliedBonus(ctx, a.source, a.status);
      // Piromante: Brasa Insistente (a 1ª Brasa de cada turno soma +1) e Coração de Fogo (a Brasa aplicada não cai neste turno inimigo).
      if (a.status === "burn" && a.source === "player" && amount > 0 && targetRef !== "player") {
        amount += brasaInsistente(state);
        marcarCoracaoDeFogo(state, targetRef);
      }
      // Melhorias entre runs: a primeira aplicação do combate soma a mais (só quando é o jogador que aplica).
      if (a.source === "player" && amount > 0) amount += takeFirstStatusBonus(state.modifiers, state.modsUsed, a.status);
      const total = (statuses[a.status] ?? 0) + amount;
      if (total === 0) delete statuses[a.status];
      else statuses[a.status] = total;
      ctx.events.push({ type: "status", target: targetRef, status: a.status, amount, total });
      if (amount > 0) enqueue(ctx, statusAppliedHooks(ctx, targetRef, a.status, amount, a.source));
      if (a.status === "armadura" && amount > 0 && targetRef === "player") enqueue(ctx, aoGanharArmadura(ctx));
      // Fúria Sangrenta: aplicar 3 ou mais Sangramento de uma vez dá 2 de bloqueio.
      if (a.status === "bleed" && amount >= 3 && a.source === "player" && umaVezPorTurno(state, "furia-sangrenta")) enqueue(ctx, [{ type: "gainBlock", target: "player", amount: talento(state, "furia-sangrenta") }]);
      // Raiz do Mundo (Guardião): sempre que o jogador aplica Enraizamento a um inimigo, causa dano a ele (o valor do talento).
      if (a.status === "rooted" && amount > 0 && targetRef !== "player" && a.source === "player") {
        const dano = talento(state, "raiz-do-mundo");
        if (dano > 0) enqueue(ctx, [{ type: "damage", source: "player", target: targetRef, amount: dano, raw: true }]);
      }
      return;
    }
    case "removeStatus": {
      if (!isAlive(state, a.target)) return;
      const statuses = entity(state, a.target).statuses;
      for (const id of a.statuses) {
        const had = statuses[id] ?? 0;
        if (had === 0) continue;
        delete statuses[id];
        ctx.events.push({ type: "status", target: a.target, status: id, amount: -had, total: 0 });
      }
      return;
    }
    case "reaction":
      runReaction(ctx, a.target, a.elements, a.source);
      return;
    case "discard": {
      const n = Math.min(a.count, state.hand.length);
      if (n === 0) return;
      if (n >= state.hand.length) {
        // Não há o que escolher: descarta a mão toda.
        for (const card of state.hand.splice(0)) {
          state.discardPile.push(card);
          ctx.events.push({ type: "discard", card });
        }
        return;
      }
      // Pausa: o que faltava resolver fica guardado no estado até o jogador escolher.
      state.pending = { type: "discard", count: n, then: ctx.queue.splice(0) };
      ctx.events.push({ type: "choice", kind: "discard", count: n });
      return;
    }
    case "addCard": {
      for (let i = 0; i < a.count; i++) {
        const card: CardInstance = { uid: state.nextUid++, id: a.card, ...(a.free ? { gratis: true } : {}) };
        let pile = a.to;
        if (pile === "hand" && state.hand.length >= HAND_LIMIT) pile = "discardPile";
        if (pile === "drawPile") state.drawPile.splice(nextInt(state.rng, state.drawPile.length + 1), 0, card);
        else if (pile === "hand") state.hand.push(card);
        else state.discardPile.push(card);
        ctx.events.push({ type: "addCard", card, pile });
      }
      return;
    }
    case "cardResolved": {
      a.card = { ...a.card }; // cópia: o estado de entrada não pode ser alterado
      delete a.card.gratis; // a Poção criada por Transmutar só custa 0 enquanto está na mão
      if (ctx.content.cards[a.card.id]!.type === "power") {
        state.powerPile.push(a.card);
        ctx.events.push({ type: "power", card: a.card });
      } else if (hasKeyword(ctx, a.card, "exhaust")) {
        state.exhaustPile.push(a.card);
        ctx.events.push({ type: "exhaust", card: a.card, reason: "played" });
      } else {
        state.discardPile.push(a.card);
      }
      return;
    }
    case "startPlayerTurn": {
      state.turn += 1;
      state.stats.cardsThisTurn = 0;
      state.stats.attacksThisTurn = 0;
      resetCombo(ctx);
      state.turnUsed = [];
      if (state.contadores) state.contadores = { ...state.contadores, sangueEmBloqueio: 0, polinizacao: 0 };
      if (!keepsBlock(state, "player")) {
        // Tronco Firme: o bloqueio dos 2 primeiros turnos passa para o turno seguinte. Coração de Carvalho: até 5 de bloqueio passa de um turno para o outro.
        const guarda = state.turn <= 3 && talento(state, "tronco-firme") > 0 ? state.player.block : Math.min(state.player.block, talento(state, "coracao-de-carvalho"));
        state.player.block = Math.max(guarda, bloqueioGuardado(state), bloqueioGuardadoDasArvores(state)); // Fortaleza Viva (Guerreiro), Guarda Eterna e Véu da Noite
      }
      fecharTurnoInimigo(ctx); // Guerreiro: o dano recebido no turno inimigo vira o "último turno" da Vingança
      limparEsquivas(ctx); // a Esquiva (e o Contra-Ataque) que sobrou some, como o bloqueio
      limparAtaqueTemporario(ctx); // Transfusão: o ataque extra dos aliados valia só no turno anterior
      state.player.energy = state.player.maxEnergy;
      ctx.events.push({ type: "turnStart", turn: state.turn });
      crescerTodos(ctx); // Sistema de Aliados: todo aliado cresce no início do turno
      // A fase da lua avança sozinha a partir do 2º turno (menos com a Lua Eterna), antes da compra.
      // Brilho Persistente: a 1ª vez em cada combate que sairia sozinha da Lua Cheia, a fase fica.
      const porSi = state.turn >= 2 && state.fase !== null && (state.player.statuses["eternalMoon"] ?? 0) === 0 && !seguraACheia(state) ? changePhase(ctx) : [];
      let count = state.player.handSize + (faseAtiva(state, CRESCENTE) ? CARTAS_DA_CRESCENTE : 0) + compraDasArvores(state); // Primeira Luz
      if (state.turn === 1) {
        // Cartas inatas sempre entram na mão inicial, mesmo passando do tamanho dela.
        count = Math.max(count, state.drawPile.filter((c) => hasKeyword(ctx, c, "innate")).length);
      }
      enqueue(ctx, [
        // Relíquias de início de combate entram depois de o bloqueio zerar e antes da compra.
        ...(state.turn === 1 ? relicHooks(ctx, "combatStart") : []),
        ...(state.turn === 1 ? startBlock(ctx) : []),
        ...(state.turn === 1 ? statusDoInicio(state) : []), // Faísca Inicial (combatStatus)
        ...(state.turn === 1 ? inicioDoCombate(state) : []), // Colosso (Guerreiro)
        ...inicioDoTurnoDaMaga(state), // Pele Glacial
        ...talentosDoInicioDoTurno(state), // Vanguarda (aliados atacam no 1º turno) e Pele de Cera
        ...inicioDoTurnoDasArvores(state), // Embalo e Reserva Arcana (Espadachim)
        ...porSi,
        { type: "draw", amount: count },
        ...turnStartHooks(ctx, "player"),
        ...relicHooks(ctx, "turnStart"),
        { type: "escolherAlvos" }, // por último: os aliados que entraram agora (relíquia, ganchos) já contam
      ]);
      return;
    }
    case "endPlayerTurn": {
      const kept: CardInstance[] = [];
      let discarded = 0;
      const handEnd: GameAction[] = [];
      const holdsHand = keepsHand(state);
      for (const card of state.hand) delete card.gratis; // "custa 0 neste turno" acaba com o turno
      for (const card of state.hand) {
        const inHand = ctx.content.cards[card.id]!.onTurnEndInHand;
        if (inHand) {
          const def = ctx.content.cards[card.id]!;
          ctx.events.push({ type: "cartaDeFimDeTurno", card });
          handEnd.push(...comFonte(effectsToActions(ctx, inHand, "player", ["player"]), { nome: def.name, tipo: "carta", id: def.id }));
        }
        if (hasKeyword(ctx, card, "ethereal")) {
          state.exhaustPile.push(card);
          ctx.events.push({ type: "exhaust", card, reason: "ethereal" });
        } else if (holdsHand || hasKeyword(ctx, card, "retain")) {
          kept.push(card);
        } else {
          state.discardPile.push(card);
          discarded++;
        }
      }
      state.hand = kept;
      ctx.events.push({ type: "discardHand", count: discarded });
      const comboAntes = state.combo; // Guarda Fluida usa o Combo do turno que acaba
      resetCombo(ctx); // o Combo não passa de um turno para o outro
      // Lua Minguante: ganha bloqueio ao encerrar o turno, antes de os inimigos agirem (Minguante Firme: +3; Noite Eterna: também na Crescente).
      const minguante: GameAction[] = minguanteVale(state) ? [{ type: "gainBlock", target: "player", amount: BLOQUEIO_DA_MINGUANTE + minguanteExtra(state) }] : [];
      enqueue(ctx, [...handEnd, ...minguante, ...fimDoTurnoDasArvores(state, comboAntes), ...fimDoTurno(ctx), ...fimDoTurnoDaElfa(ctx), ...fimDoTurnoDaMaga(ctx), ...turnEndHooks(ctx, "player")]);
      return;
    }
    case "startEnemyTurn": {
      const enemy = state.enemies[a.enemy]!;
      if (enemy.hp <= 0) return;
      if (enemy.spawnTurn === state.turn) return; // invocado neste turno: só age a partir do próximo
      const flee = ctx.content.enemies[enemy.defId]!.flee;
      const alone = state.enemies.every((e, i) => i === a.enemy || e.hp <= 0);
      if (flee && alone && enemy.hp < flee.hpBelow * enemy.maxHp) {
        enemy.hp = 0; // some da luta sem morrer: não é uma morte, e não dá "death"
        ctx.events.push({ type: "flee", enemy: a.enemy });
        return;
      }
      if (!keepsBlock(state, a.enemy)) enemy.block = 0; // o bloqueio some no começo do turno do dono
      const perdeOTurno = (enemy.statuses["stunned"] ?? 0) > 0 ? "stunned" : (enemy.statuses["frozen"] ?? 0) > 0 ? "frozen" : null;
      if (perdeOTurno) {
        // Atordoado ou Congelado: perde o turno (o veneno ainda faz efeito) e a intenção anunciada continua a mesma.
        delete enemy.statuses[perdeOTurno];
        ctx.events.push({ type: "status", target: a.enemy, status: perdeOTurno, amount: -1, total: 0 });
        enqueue(ctx, [...turnStartHooks(ctx, a.enemy), { type: "endEnemyTurn", enemy: a.enemy, semEscolher: true }]);
        return;
      }
      enqueue(ctx, [
        ...turnStartHooks(ctx, a.enemy),
        { type: "enemyAct", enemy: a.enemy },
        { type: "endEnemyTurn", enemy: a.enemy },
      ]);
      return;
    }
    case "enemyAct": {
      const enemy = state.enemies[a.enemy]!;
      if (enemy.hp <= 0) return; // morreu pelo veneno antes de agir
      const action = findEnemyAction(ctx, a.enemy);
      ctx.events.push({ type: "enemyAction", enemy: a.enemy, action: action.id });
      enemy.history.push(action.id);
      let acoes = effectsToActions(ctx, action.effects, a.enemy, ["player"]);
      if ((enemy.statuses["rooted"] ?? 0) > 0 && acoes.some((x) => x.type === "damage")) {
        // Enraizamento: este ataque causa metade do dano e gasta 1 ponto.
        acoes = acoes.map((x): GameAction => (x.type === "damage" ? { ...x, half: true } : x));
        const resta = enemy.statuses["rooted"]! - 1;
        if (resta <= 0) delete enemy.statuses["rooted"];
        else enemy.statuses["rooted"] = resta;
        ctx.events.push({ type: "status", target: a.enemy, status: "rooted", amount: -1, total: Math.max(0, resta) });
      }
      // Ataque de alvo único: vai no aliado com Provocação, senão no aliado sorteado no anúncio (se vive), senão no herói.
      const alvoAliado = alvoDoAtaque(state, a.enemy);
      if (alvoAliado) {
        acoes = acoes.map((x): GameAction => (
          x.type === "damage" && x.target === "player" && !x.raw && !x.area && x.allyUid === undefined
            ? { ...x, allyUid: alvoAliado.uid, escolhido: true }
            : x));
      }
      enqueue(ctx, acoes);
      return;
    }
    case "escolherAlvos": {
      state.enemies.forEach((e, i) => { if (e.hp > 0) sortearAlvo(ctx, i); });
      return;
    }
    case "endEnemyTurn": {
      if (state.enemies[a.enemy]!.hp <= 0) return;
      enqueue(ctx, turnEndHooks(ctx, a.enemy));
      if (!a.semEscolher) chooseNextAction(ctx, a.enemy);
      return;
    }
  }
}

/** Um inimigo fere um aliado: sem bloqueio (o do herói não o protege), com Espinhos do aliado e a Simbiose do herói. */
function hitAlly(ctx: Ctx, a: Extract<GameAction, { type: "damage" }>): void {
  const { state } = ctx;
  const ally = state.allies.find((x) => x.uid === a.allyUid && x.hp > 0);
  if (!ally || !isAlive(state, a.source)) return;
  const source = entity(state, a.source);
  let amount = a.raw ? a.amount : calcDamage(a.amount, source.statuses, ally.statuses);
  if (a.half) amount = Math.floor(amount / 2);
  if (ally.taunt && amount > 0 && talento(state, "seiva-protetora") > 0) amount -= 1; // Seiva Protetora: aliado com Provocação leva 1 a menos por golpe
  const antes = ally.hp;
  ally.hp = Math.max(0, ally.hp - amount);
  // Medula Firme: o primeiro aliado que morreria em cada combate fica com 1 de vida.
  if (ally.hp === 0 && umaVezPorCombate(state, "medula-firme")) ally.hp = 1;
  ctx.events.push({ type: "allyDamage", uid: ally.uid, source: a.source, amount, hpLost: antes - ally.hp, hp: ally.hp });
  const extra: GameAction[] = [];
  if (ally.thorns > 0 && typeof a.source === "number") {
    extra.push({ type: "damage", source: "player", target: a.source, amount: ally.thorns, raw: true });
    if (talento(state, "retribuicao") > 0) extra.push({ type: "gainBlock", target: "player", amount: 1 }); // Retribuição: Espinhos que ferem dão 1 de bloqueio
  }
  const simbiose = state.player.statuses["symbiosis"] ?? 0;
  if (simbiose > 0 && amount > 0) extra.push({ type: "gainBlock", target: "player", amount: 2 * simbiose + talento(state, "simbiose-forte") });
  if (ally.hp === 0) {
    state.allies = state.allies.filter((x) => x.uid !== ally.uid);
    ctx.events.push({ type: "allyDeath", uid: ally.uid });
    if (umaVezPorCombate(state, "renovo")) somarContador(state, "renovo", 1); // Renovo: volta como Cogumelo Aliado no início do turno
    extra.push(...aoMorrerAliado(ctx, false, ally)); // Necromante: o aliado morto vira Alma
    // Ossos Protetores: um Esqueleto que morre dá 2 de bloqueio ao herói.
    if (ally.defId === "esqueleto" && talento(state, "ossos-protetores") > 0) extra.push({ type: "gainBlock", target: "player", amount: 2 });
  }
  enqueue(ctx, extra);
}

/** Cada aliado vivo ataca o primeiro inimigo vivo (na ordem do campo) com o seu ataque. */
function alliesAttack(ctx: Ctx, bonus = 0): void {
  const { state } = ctx;
  for (const ally of [...state.allies]) {
    if (ally.hp <= 0) continue;
    const index = state.enemies.findIndex((e) => e.hp > 0);
    if (index < 0) return;
    const target = state.enemies[index]!;
    ctx.events.push({ type: "allyAttack", uid: ally.uid, target: index });
    // Raízes Famintas: inimigos enraizados recebem mais dano dos aliados. Ordem Feroz: `bonus` de ataque só neste ataque.
    const famintas = (target.statuses["rooted"] ?? 0) > 0 ? talento(state, "raizes-famintas") : 0;
    const baseAtk = ally.attack + (state.player.statuses["sharpenedBones"] ?? 0) + bonus + famintas;
    let amount = calcDamage(baseAtk, ally.statuses, target.statuses);
    if ((target.statuses["vulnerable"] ?? 0) > 0) { // Vulnerável vale menos nos ataques dos aliados
      const { vulnerable: _v, ...semVuln } = target.statuses;
      amount = Math.floor(calcDamage(baseAtk, ally.statuses, semVuln) * 1.25);
    }
    const blocked = ally.ignoresBlock ? 0 : Math.min(target.block, amount); // o Espírito do Véu ignora o bloqueio
    const hpLost = amount - blocked;
    target.block -= blocked;
    target.hp = Math.max(0, target.hp - hpLost);
    ctx.events.push({ type: "damage", target: index, amount, blocked, hpLost, hp: target.hp });
    if (target.hp === 0) onDeath(ctx, index);
    checkPhase(ctx, index);
  }
}

/**
 * Sangramento (Assassino): ativa só no PRIMEIRO golpe de cada carta em cada alvo (os golpes seguintes da mesma carta não cobram).
 * Golpes que não são de carta (o Contra-Ataque) sempre cobram.
 */
function primeiroGolpeNoAlvo(ctx: Ctx, deCarta: boolean, alvo: EntityRef): boolean {
  if (!deCarta) return true;
  ctx.cardHits ??= [];
  const chave = `sg:${alvo}`;
  if (ctx.cardHits.includes(chave)) return false;
  ctx.cardHits.push(chave);
  return true;
}

/** Choque, Marca e afins: soma o dano extra de ataques do jogador no alvo e consome (parte d)o status. */
function consumeDamageBonus(ctx: Ctx, target: EntityRef, fromCard: boolean): number {
  const { state } = ctx;
  const statuses = entity(ctx.state, target).statuses;
  let extra = 0;
  for (const id of Object.keys(statuses)) {
    const def = STATUSES[id];
    const bonus = def?.damageTakenBonus?.(statuses[id]!);
    if (bonus === undefined) continue;
    if (def!.damageTakenPerCard) {
      // Marca: só carta conta, e a carta paga 1 Marca por alvo; os demais golpes dela no alvo só recebem o bônus.
      if (!fromCard) continue;
      const key = `${target}:${id}`;
      ctx.cardHits ??= [];
      if (ctx.cardHits.includes(key)) continue; // a Marca vale uma vez por carta, no primeiro golpe
      ctx.cardHits.push(key);
      if (id === "mark") extra += bonusExtraDaMarca(state, target, statuses[id]!);
    }
    const had = statuses[id]!;
    const used = Math.min(had, def!.damageTakenConsume?.(had) ?? had); // o Choque some todo; a Marca não se gasta
    if (used === 0) { extra += bonus; continue; }
    if (used >= had) {
      // Gasto total (Choque): o bônus vale uma vez, mas o status só sai no fim da ação. Assim a carta que bate e depois
      // aplica um elemento (Chama, Brisa Gélida...) ainda encontra o Choque no alvo e provoca a reação.
      if (state.spent.some((s) => s.target === target && s.status === id)) continue;
      state.spent.push({ target, status: id, amount: had });
      extra += bonus;
      if (id === "shock") extra += aoGastarChoque(ctx, target, had); // Sobretensão, Correntes e Tempestade Viva (Maga)
      continue;
    }
    extra += bonus;
    statuses[id] = had - used;
    ctx.events.push({ type: "status", target, status: id, amount: -used, total: had - used });
  }
  return extra;
}

/** Reação elemental: consome os dois status e aplica os efeitos do dado (com o bônus de quem a causou). */
function runReaction(ctx: Ctx, target: EntityRef, elements: [string, string], source: EntityRef): void {
  const { state, content } = ctx;
  if (!isAlive(state, target)) return;
  const statuses = entity(state, target).statuses;
  const [x, y] = elements;
  if ((statuses[x] ?? 0) <= 0 || (statuses[y] ?? 0) <= 0) return;
  const reaction = Object.values(content.reactions).find((r) => r.elements.includes(x) && r.elements.includes(y));
  if (!reaction) return;
  let consumidos = 0;
  for (const id of [x, y]) {
    const had = statuses[id]!;
    consumidos += had;
    delete statuses[id];
    for (const g of state.spent) if (g.target === target && g.status === id) g.amount = 0; // o gasto já foi cobrado pela reação: não descontar de um status aplicado depois
    ctx.events.push({ type: "status", target, status: id, amount: -had, total: 0 });
  }
  state.stats.reactions += 1;
  ctx.events.push({ type: "reaction", id: reaction.id, name: reaction.name, target });
  const mult = reactionMult(ctx, source);
  // Reação proporcional: o dano é a base mais os contadores que ela consumiu (e os talentos da reação), tudo vezes o multiplicador.
  const soma = reaction.somaContadores ? consumidos : 0;
  const effects = reaction.effects.map((e) => (e.type === "damage" ? { ...e, amount: scaleDown(e.amount + soma + bonusDeReacao(state, reaction.id), mult) } : e));
  const targets: EntityRef[] = reaction.target === "allEnemies" ? state.enemies.flatMap((e, i) => (e.hp > 0 ? [i] : [])) : [target];
  enqueue(ctx, [
    ...effectsToActions(ctx, effects, source, targets),
    ...ressonanciaDaReacao(state),
    ...relicHooks(ctx, "reaction"),
    ...reactionHooks(ctx, source, reaction.id),
  ]);
}

/** Morte: o evento, e para inimigos o gancho "ao derrotar um inimigo" (vale mesmo se for o último). */
function onDeath(ctx: Ctx, ref: EntityRef, sublimacao = false): void {
  // A morte do herói só é anunciada quando a derrota é definitiva (em `checkEnd`): com Segunda Chance, Imortalidade ou uma cura
  // no mesmo instante o sprite não chega a cair.
  if (ref !== "player") ctx.events.push({ type: "death", target: ref, ...(sublimacao ? { sublimacao: true as const } : {}) });
  if (ref !== "player") {
    mudarAlmas(ctx, ALMAS_POR_INIMIGO + talento(ctx.state, "colheita")); // Necromante: o inimigo derrotado vira 2 Almas (3 com a Colheita)
    runNow(ctx, relicHooks(ctx, "enemyDefeated"));
    if (typeof ref === "number") enqueue(ctx, aoMorrerComBrasa(ctx, ref)); // Contágio (Maga)
    if (typeof ref === "number") enqueue(ctx, aoMorrerComVeneno(ctx, ref)); // Contágio Tóxico (Alquimista)
    if (typeof ref === "number") enqueue(ctx, aoMorrerComSangramento(ctx, ref)); // Sangue no Chão
    if (typeof ref === "number") enqueue(ctx, aoMorrerMarcado(ctx, ref)); // Rastreadora (Elfa)
    // Grito da Mata (Guardião): quando um inimigo morre, os aliados ganham +1 de ataque até o fim do combate.
    if (talento(ctx.state, "grito-da-mata") > 0) fortalecerAliados(ctx, 0, 1);
  }
}

export function findEnemyAction(ctx: Ctx, index: number): EnemyActionDef {
  const enemy = ctx.state.enemies[index]!;
  const action = ctx.content.enemies[enemy.defId]!.actions.find((x) => x.id === enemy.nextAction);
  if (!action) throw new EngineError(`Ação ${enemy.nextAction} não existe em ${enemy.defId}`);
  return action;
}

export function drawCards(ctx: Ctx, count: number): void {
  const { state } = ctx;
  for (let i = 0; i < count; i++) {
    if (state.drawPile.length === 0) {
      if (state.discardPile.length === 0) return;
      state.drawPile = shuffle(state.rng, state.discardPile);
      state.discardPile = [];
      ctx.events.push({ type: "shuffle" });
      enqueue(ctx, relicHooks(ctx, "shuffle"));
    }
    const card = state.drawPile.pop()!;
    if (state.hand.length >= HAND_LIMIT) {
      state.discardPile.push(card);
      ctx.events.push({ type: "handOverflow", card });
    } else {
      state.hand.push(card);
      ctx.events.push({ type: "draw", card });
      const onDraw = ctx.content.cards[card.id]!.onDraw;
      if (onDraw) enqueue(ctx, effectsToActions(ctx, onDraw, "player", ["player"]));
    }
  }
}

/** Comportamento ativo do inimigo: o base ou o da fase em que está. */
function activeBehavior(ctx: Ctx, enemy: { defId: string; phase: number }): EnemyBehavior {
  const def = ctx.content.enemies[enemy.defId]!;
  return enemy.phase === 0 ? def.behavior : def.phases![enemy.phase - 1]!.behavior;
}

/** Troca de fase quando a vida de um inimigo vivo cai abaixo do limite da próxima fase. */
function checkPhase(ctx: Ctx, ref: EntityRef): void {
  if (ref === "player") return;
  const enemy = ctx.state.enemies[ref]!;
  if (enemy.hp <= 0) return;
  const next = ctx.content.enemies[enemy.defId]!.phases?.[enemy.phase];
  if (!next || enemy.hp >= next.whenHpBelow * enemy.maxHp) return;
  enemy.phase += 1;
  enemy.phaseStart = enemy.history.length;
  ctx.events.push({ type: "phase", enemy: ref, phase: enemy.phase });
  chooseNextAction(ctx, ref); // anuncia já a nova intenção
  sortearAlvo(ctx, ref);
}

/**
 * Sistema de Aliados: no anúncio da intenção, o ataque de alvo único sorteia o alvo (50% o herói; os outros 50% divididos
 * entre os aliados vivos). Sem aliados não sorteia nada (o gerador não é gasto) e o alvo é o herói. Ataques a todos
 * (`area`), de defesa ou de buff não têm alvo sorteado.
 */
export function sortearAlvo(ctx: Ctx, index: number): void {
  const { state } = ctx;
  const enemy = state.enemies[index]!;
  delete enemy.alvoAliado;
  const vivos = aliadosVivos(state);
  if (vivos.length === 0) return;
  const ataque = findEnemyAction(ctx, index).effects.some((e) => e.type === "damage" && !e.area && (e.hits ?? 1) > 0);
  if (!ataque) return;
  const r = nextFloat(state.rng);
  if (r < 0.5) return; // o herói
  enemy.alvoAliado = vivos[Math.min(vivos.length - 1, Math.floor((r - 0.5) * 2 * vivos.length))]!.uid;
}

export function chooseNextAction(ctx: Ctx, index: number): void {
  const { state } = ctx;
  const enemy = state.enemies[index]!;
  delete enemy.alvoAliado; // a intenção nova ainda não sorteou o alvo (o início do turno do jogador sorteia)
  const b = activeBehavior(ctx, enemy);
  const done = enemy.history.length - enemy.phaseStart;

  if (b.type === "cycle") {
    const intro = b.intro ?? [];
    enemy.nextAction = done < intro.length ? intro[done]! : b.order[(done - intro.length) % b.order.length]!;
  } else {
    const recent = enemy.history.slice(Math.max(enemy.phaseStart, enemy.history.length - b.maxRepeat));
    const repeated = (a: string) => recent.length === b.maxRepeat && recent.every((r) => r === a);
    const allowed = b.options.filter((o) => !repeated(o.action));
    const pool = allowed.length > 0 ? allowed : b.options;
    const total = pool.reduce((sum, o) => sum + o.weight, 0);
    let roll = nextFloat(state.rng) * total;
    let pick = pool[pool.length - 1]!;
    for (const o of pool) {
      if (roll < o.weight) { pick = o; break; }
      roll -= o.weight;
    }
    enemy.nextAction = pick.action;
  }
  ctx.events.push({ type: "intent", enemy: index, action: enemy.nextAction });
}
