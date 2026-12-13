// Salas de evento (?) e de tesouro. As escolhas, custos e efeitos dos eventos vêm de `data/events.json`;
// aqui só há as regras que os executam, como funções puras sobre o JSON da run.
import { EngineError } from "./context";
import { createRng, nextFloat, nextInt } from "./rng";
import type { RunState } from "./run";
import { assertPhase, cardPool, clone, deriveSeed, gainRelic, pickWeighted, potionSlotsOf, relicPool } from "./runutil";
import type { Content, EventEffect, EventOption, PoolRarity } from "./types";

/** Uma decisão que o jogador ainda precisa tomar no meio do evento. */
export type EventPrompt =
  | { type: "removeCard"; left: number }
  | { type: "upgradeCard" }
  | { type: "pickCard"; cards: string[] };

export interface EventState {
  id: string;
  /** Escolha feita (null enquanto o jogador não escolheu). */
  chosen: number | null;
  prompt: EventPrompt | null;
  /** Efeitos que ainda faltam depois da decisão pendente. */
  rest: EventEffect[];
  /** O que já aconteceu, em texto (para a tela). */
  log: string[];
  /** Nada mais a decidir: só falta sair da sala (ou lutar, se o evento abriu uma luta). */
  done: boolean;
}

/** Luta aberta por um evento: ouro fixo e cartas extras na recompensa. */
export interface EventFight {
  encounter: string;
  gold: number;
  extraCards: number;
}

export interface TreasureState {
  opened: boolean;
  /** O que o baú deu: ouro (0 se deu relíquia) e/ou a relíquia. */
  gold: number;
  relic: string | null;
  /** A relíquia do baú já foi pega (ela fica no baú até `claimRelic`; saves antigos, sem o campo, já a levaram). */
  relicTaken?: boolean;
}

const EVENT_SALT = 0x3e0000;

// ---------- Entrada ----------

/**
 * Escolhe o evento da sala com a semente da run: sorteia entre os do ato que ainda não saíram.
 * Só repete quando todos os do ato já saíram nesta run.
 */
export function startEvent(content: Content, r: RunState, floor: number, index: number): void {
  const act = content.acts[r.act - 1]!;
  const open = act.eventPool.filter((id) => !r.locked.includes(id));
  const rng = createRng(deriveSeed(r.seed, EVENT_SALT + r.act * 10_000 + floor * 100 + index));
  // Prenúncio: enquanto o herói que ele anuncia está bloqueado, o evento tem prioridade no ato dele (um por sala, ainda não visto nesta run).
  const prenuncios = Object.values(content.events).filter((e) => e.ato === r.act && e.heroi !== undefined);
  const prioritarios = prenuncios.filter((e) => r.locked.includes(e.heroi!) && !r.seenEvents.includes(e.id));
  let id: string;
  if (prioritarios.length > 0) id = prioritarios[nextInt(rng, prioritarios.length)]!.id;
  else {
    // Com o herói liberado, o prenúncio entra no pool normal com 1/3 do peso (peso 1 contra 3).
    const entradas = [...open, ...prenuncios.filter((e) => !r.locked.includes(e.heroi!)).map((e) => e.id)];
    let pool = entradas.filter((x) => !r.seenEvents.includes(x));
    if (pool.length === 0) {
      r.seenEvents = r.seenEvents.filter((x) => !entradas.includes(x));
      pool = entradas;
    }
    const peso = (x: string) => (content.events[x]!.heroi !== undefined ? 1 : 3);
    let roll = nextInt(rng, pool.reduce((s, x) => s + peso(x), 0));
    id = pool[pool.length - 1]!;
    for (const x of pool) { if (roll < peso(x)) { id = x; break; } roll -= peso(x); }
  }
  r.seenEvents.push(id);
  r.event = { id, chosen: null, prompt: null, rest: [], log: [], done: false };
  r.phase = "event";
}

export function startTreasure(r: RunState): void {
  r.treasure = { opened: false, gold: 0, relic: null };
  r.phase = "treasure";
}

// ---------- Escolhas ----------

/** Motivo de uma escolha não poder ser feita agora (null se pode). Só olha os custos garantidos. */
export function eventOptionBlocked(content: Content, run: RunState, option: EventOption): string | null {
  let gold = run.gold;
  for (const e of option.effects) {
    switch (e.type) {
      case "gold":
        gold += e.amount;
        if (gold < 0) return `Ouro insuficiente (precisa de ${-e.amount})`;
        break;
      case "loseHp":
        if (run.hp <= e.amount) return "Vida insuficiente";
        break;
      case "removeCard":
        if (run.deck.length <= e.count) return "Baralho pequeno demais";
        break;
      case "upgradeCard":
        if (!run.deck.some((c) => canUpgrade(content, c.id))) return "Nenhuma carta pode ser melhorada";
        break;
      case "potion":
        if (run.potions.length >= potionSlotsOf(content, run)) return "Espaços de poção cheios";
        break;
      case "relic":
        if (!relicPool(content, run).some((x) => x.rarity === e.rarity)) return "Nenhuma relíquia disponível";
        break;
      case "randomCard":
        if (!cardPool(content, run).some((c) => c.rarity === e.rarity)) return "Nenhuma carta disponível";
        break;
    }
  }
  return null;
}

function canUpgrade(content: Content, id: string): boolean {
  return content.cards[id]?.upgradeOf === undefined && !!content.cards[`${id}+`];
}

function currentEvent(run: RunState): EventState {
  assertPhase(run, "event");
  return run.event!;
}

/** Faz a escolha `index` do evento: paga os custos, aplica os efeitos e para onde faltar uma decisão. */
export function chooseEventOption(content: Content, run: RunState, index: number): RunState {
  const ev = currentEvent(run);
  if (ev.chosen !== null) throw new EngineError("O evento já teve uma escolha");
  const option = content.events[ev.id]!.options[index];
  if (!option) throw new EngineError(`Não há escolha ${index} neste evento`);
  const blocked = eventOptionBlocked(content, run, option);
  if (blocked) throw new EngineError(blocked);
  const r = clone(run);
  r.event!.chosen = index;
  if (option.effects.length === 0) r.event!.log.push("Nada acontece.");
  advance(content, r, option.effects);
  return r;
}

/** Executa efeitos em ordem até acabar ou até um que precise do jogador. */
function advance(content: Content, r: RunState, effects: EventEffect[]): void {
  const ev = r.event!;
  const queue = effects.slice();
  while (queue.length > 0) {
    const e = queue.shift()!;
    switch (e.type) {
      case "removeCard":
        ev.prompt = { type: "removeCard", left: e.count };
        ev.rest = queue;
        return;
      case "upgradeCard":
        ev.prompt = { type: "upgradeCard" };
        ev.rest = queue;
        return;
      case "pickCard": {
        const cards = rollEventCards(content, r, e.count);
        ev.prompt = { type: "pickCard", cards };
        ev.rest = queue;
        return;
      }
      case "chance":
        queue.unshift(...(nextFloat(r.rng) < e.p ? e.then : e.else ?? []));
        break;
      case "fight":
        r.eventFight = { encounter: e.encounter, gold: e.gold, extraCards: e.extraCards };
        ev.log.push("Uma luta começa!");
        ev.prompt = null;
        ev.rest = [];
        ev.done = true;
        r.phase = "combat";
        return;
      default:
        applyInstant(content, r, e);
    }
  }
  ev.prompt = null;
  ev.rest = [];
  ev.done = true;
}

/** Efeitos que se resolvem sozinhos. */
function applyInstant(content: Content, r: RunState, e: EventEffect): void {
  const log = r.event!.log;
  const cardName = (id: string) => content.cards[id]!.name;
  switch (e.type) {
    case "gold":
      r.gold = Math.max(0, r.gold + e.amount);
      log.push(e.amount > 0 ? `Ganhou ${e.amount} de ouro.` : `Pagou ${-e.amount} de ouro.`);
      break;
    case "loseHp": {
      const lost = Math.min(e.amount, r.hp - 1); // um evento nunca mata
      r.hp -= lost;
      log.push(`Perdeu ${lost} de vida.`);
      break;
    }
    case "heal": {
      const gain = Math.min(r.maxHp - r.hp, Math.floor((r.maxHp * e.percent) / 100));
      r.hp += gain;
      log.push(gain > 0 ? `Curou ${gain} de vida.` : "A vida já estava cheia.");
      break;
    }
    case "addCard":
      r.deck.push({ uid: r.nextUid++, id: e.card });
      log.push(`Recebeu ${cardName(e.card)}.`);
      break;
    case "randomCard": {
      const pool = cardPool(content, r).filter((c) => c.rarity === e.rarity);
      if (pool.length === 0) break;
      const card = pool[nextInt(r.rng, pool.length)]!;
      r.deck.push({ uid: r.nextUid++, id: card.id });
      log.push(`Ganhou a carta ${card.name}.`);
      break;
    }
    case "relic": {
      const pool = relicPool(content, r).filter((x) => x.rarity === e.rarity);
      if (pool.length === 0) break;
      const relic = pool[nextInt(r.rng, pool.length)]!;
      gainRelic(content, r, relic.id);
      log.push(`Ganhou a relíquia ${relic.name}.`);
      break;
    }
    case "potion": {
      const pick = pickWeighted(r.rng, Object.values(content.potions), content.run.potionRarityWeights);
      if (!pick || r.potions.length >= potionSlotsOf(content, r)) break;
      r.potions.push(pick.id);
      log.push(`Ganhou a poção ${pick.name}.`);
      break;
    }
    case "maxHp":
      r.maxHp += e.amount;
      r.hp += e.amount;
      r.vidaDeEventos = (r.vidaDeEventos ?? 0) + e.amount;
      log.push(`Vida máxima +${e.amount}.`);
      break;
    case "nextCombat": {
      r.proximoCombate = { ...r.proximoCombate, ...(e.ally ? { ally: e.ally } : {}), ...(e.damageLowest ? { damageLowest: e.damageLowest } : {}), ...(e.draw ? { draw: e.draw } : {}) };
      log.push(e.ally ? "Um aliado vai lutar ao seu lado no próximo combate." : e.damageLowest ? "O inimigo mais frágil já começa ferido no próximo combate." : `Você compra ${e.draw} cartas a mais no 1º turno do próximo combate.`);
      break;
    }
    default:
      throw new EngineError(`Efeito de evento inesperado: ${e.type}`);
  }
}

/** Sorteia `count` cartas distintas (raridade pelos pesos de combate normal) para o jogador escolher uma. */
function rollEventCards(content: Content, r: RunState, count: number): string[] {
  const pool = cardPool(content, r);
  const out: string[] = [];
  for (let i = 0; i < count && pool.length > 0; i++) {
    const pick = pickWeighted(r.rng, pool, content.run.rarityWeights.normal)!;
    pool.splice(pool.indexOf(pick), 1);
    out.push(pick.id);
  }
  return out;
}

// ---------- Decisões no meio do evento ----------

function pendingPrompt<T extends EventPrompt["type"]>(run: RunState, type: T): Extract<EventPrompt, { type: T }> {
  const prompt = currentEvent(run).prompt;
  if (!prompt || prompt.type !== type) throw new EngineError("O evento não está pedindo isso agora");
  return prompt as Extract<EventPrompt, { type: T }>;
}

/** Remove a carta `uid` do baralho (decisão de um efeito `removeCard`). */
export function eventRemoveCard(content: Content, run: RunState, uid: number): RunState {
  const prompt = pendingPrompt(run, "removeCard");
  const card = run.deck.find((c) => c.uid === uid);
  if (!card) throw new EngineError(`Carta ${uid} não está no baralho`);
  if (run.deck.length <= 1) throw new EngineError("O baralho não pode ficar vazio");
  const r = clone(run);
  r.deck = r.deck.filter((c) => c.uid !== uid);
  r.event!.log.push(`Removeu ${content.cards[card.id]!.name}.`);
  if (prompt.left > 1) (r.event!.prompt as { left: number }).left = prompt.left - 1;
  else resume(content, r);
  return r;
}

/** Melhora a carta `uid` (decisão de um efeito `upgradeCard`). */
export function eventUpgradeCard(content: Content, run: RunState, uid: number): RunState {
  pendingPrompt(run, "upgradeCard");
  const card = run.deck.find((c) => c.uid === uid);
  if (!card) throw new EngineError(`Carta ${uid} não está no baralho`);
  if (!canUpgrade(content, card.id)) throw new EngineError(`${content.cards[card.id]!.name} não pode ser melhorada`);
  const r = clone(run);
  const target = r.deck.find((c) => c.uid === uid)!;
  r.event!.log.push(`Melhorou ${content.cards[card.id]!.name}.`);
  target.id = `${card.id}+`;
  resume(content, r);
  return r;
}

/** Leva a carta `index` das oferecidas (decisão de um efeito `pickCard`). */
export function eventPickCard(content: Content, run: RunState, index: number): RunState {
  const prompt = pendingPrompt(run, "pickCard");
  const id = prompt.cards[index];
  if (!id) throw new EngineError(`Não há carta ${index} na oferta`);
  const r = clone(run);
  r.deck.push({ uid: r.nextUid++, id });
  r.event!.log.push(`Escolheu ${content.cards[id]!.name}.`);
  resume(content, r);
  return r;
}

function resume(content: Content, r: RunState): void {
  const rest = r.event!.rest;
  r.event!.prompt = null;
  r.event!.rest = [];
  advance(content, r, rest);
}

/** Sai do evento (depois de resolvido) e volta ao mapa. */
export function leaveEvent(run: RunState): RunState {
  const ev = currentEvent(run);
  if (!ev.done) throw new EngineError("O evento ainda não terminou");
  if (run.eventFight) throw new EngineError("Há uma luta pela frente");
  const r = clone(run);
  r.event = null;
  r.phase = "map";
  return r;
}

// ---------- Tesouro ----------

/** Abre o baú: 60% ouro (40 a 60), 40% uma relíquia comum para pegar (ouro, se não sobrou nenhuma). */
export function openChest(content: Content, run: RunState): RunState {
  assertPhase(run, "treasure");
  if (run.treasure!.opened) throw new EngineError("O baú já foi aberto");
  const r = clone(run);
  const cfg = content.run.treasure;
  const relics = relicPool(content, r).filter((x) => x.rarity === (cfg.relicRarity as PoolRarity));
  const giveGold = nextFloat(r.rng) < cfg.goldChance || relics.length === 0;
  if (giveGold) {
    const gold = cfg.gold[0] + nextInt(r.rng, cfg.gold[1] - cfg.gold[0] + 1);
    r.gold += gold;
    r.treasure = { opened: true, gold, relic: null };
  } else {
    const relic = relics[nextInt(r.rng, relics.length)]!;
    r.treasure = { opened: true, gold: 0, relic: relic.id, relicTaken: false };
  }
  return r;
}

export function leaveTreasure(run: RunState): RunState {
  assertPhase(run, "treasure");
  if (!run.treasure!.opened) throw new EngineError("Abra o baú antes de sair");
  const r = clone(run);
  r.treasure = null;
  r.phase = "map";
  return r;
}
