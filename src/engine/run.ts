// A run: três atos em sequência, cada um com seu mapa, e o que persiste entre salas e atos (vida, ouro, baralho, relíquias, poções).
// Todas as regras de recompensa, fogueira e fim da run vivem aqui, como funções puras sobre JSON.
import type { CombatOptions } from "./combat";
import { ascensionMods } from "./ascension";
import { EngineError } from "./context";
import { cappedHpBonus, sumModifiers } from "./modifiers";
import { scaleDown } from "./scaling";
import { assertPhase, bossRelicPool, cardPool, clone, deriveSeed, gainRelic, pickWeighted, potionSlotsOf, relicPool } from "./runutil";
import { startEvent, startTreasure, type EventFight, type EventState, type TreasureState } from "./events";
import { generateMap, nextRooms, nodeAt, type ActMap, type MapNode, type Position, type RoomType } from "./map";
import { createRng, nextFloat, nextInt, type RngState } from "./rng";
import { healAmount } from "./actions";
import type { CombatState, Content, EncounterKind, Modifier, PoolRarity } from "./types";

export interface DeckCard {
  uid: number;
  id: string;
}

export interface RewardState {
  gold: number;
  /** Ids das cartas oferecidas. */
  cards: string[];
  resolved: boolean;
  /** Carta levada para o baralho (null se pulou ou ainda não escolheu). */
  picked: string | null;
  /** Poção que a luta soltou (null se não soltou). */
  potion: string | null;
  potionTaken: boolean;
  /** Relíquia que a luta oferece (só elites): fica na recompensa até ser pega (`claimRelic`), como a poção. */
  relic: string | null;
  /** A relíquia já foi pega. Ausente em saves antigos, em que a relíquia já entrava na run sozinha: conta como pega. */
  relicTaken?: boolean;
}

/** A relíquia da recompensa ou do baú ainda está lá para pegar? (Saves antigos, sem `relicTaken`, já a levaram.) */
export function relicPending(o: { relic: string | null; relicTaken?: boolean } | null | undefined): boolean {
  return !!o?.relic && o.relicTaken === false;
}

export interface ShopItem {
  /** Id da carta, da relíquia ou da poção. */
  id: string;
  price: number;
  sold: boolean;
}

/** Estoque da loja visitada, sorteado ao entrar. */
export interface ShopState {
  cards: ShopItem[];
  relics: ShopItem[];
  potions: ShopItem[];
  /** Remoções feitas nesta visita (a Ascensão pode limitar; ausente nos saves antigos = 0). */
  removed?: number;
}

/**
 * - `heritage`: escolher 1 entre algumas cartas no início da run (talento de Herança).
 * - `map`: escolher a próxima sala.
 * - `combat`: luta (combate, elite ou chefe) em andamento.
 * - `reward`: escolher a carta (ou pular) depois de vencer.
 * - `campfire`: descansar ou melhorar uma carta.
 * - `shop`: comprar cartas, relíquias e poções, ou remover uma carta.
 * - `event`: um evento (?) com escolhas.
 * - `treasure`: um baú para abrir.
 * - `won`: o chefe do último ato caiu.
 * - `dead`: o herói morreu.
 */
export type RunPhase = "heritage" | "map" | "combat" | "reward" | "campfire" | "shop" | "event" | "treasure" | "won" | "dead";

export interface RunState {
  seed: number;
  /** Aleatoriedade das recompensas. O mapa e cada combate usam sementes derivadas, à parte. */
  rng: RngState;
  character: string;
  hp: number;
  maxHp: number;
  gold: number;
  /** Ids das poções carregadas (no máximo `content.run.potionSlots`). */
  potions: string[];
  /** Ids das relíquias, em ordem de aquisição (a inicial vem primeiro). */
  relics: string[];
  /** Cartas já removidas na loja (cada remoção deixa a próxima mais cara). */
  removals: number;
  deck: DeckCard[];
  nextUid: number;
  phase: RunPhase;
  /** Ato em que o herói está (1 a `content.acts.length`). */
  act: number;
  /** Mapa do ato atual. */
  map: ActMap;
  /** Mapas dos atos seguintes, já gerados com a semente da run. */
  nextMaps: ActMap[];
  /** Eventos que já saíram nesta run (não repetem até esgotar o conjunto do ato). */
  seenEvents: string[];
  /** Evento da sala atual (null fora de um evento). */
  event: EventState | null;
  /** Luta aberta por um evento, enquanto ela dura. */
  eventFight: EventFight | null;
  /** Baú da sala atual (null fora do tesouro). */
  treasure: TreasureState | null;
  /** Sala atual; null antes de escolher a primeira do ato. */
  position: Position | null;
  /** Salas já visitadas no ato atual, em ordem. */
  path: Position[];
  /** Combates vencidos (de qualquer tipo). */
  fights: number;
  /** Recompensa da última luta. Fica guardada até a próxima sala, para dar tempo de pegar a poção. */
  reward: RewardState | null;
  /** Loja da sala atual (null fora da loja). */
  shop: ShopState | null;
  /** Nível de Ascensão da run (0 = nenhum). */
  ascension: number;
  /** Ids (cartas, relíquias e eventos) que ainda estão bloqueados nesta run, fixados quando ela começa. */
  locked: string[];
  /** Contadores da run lidos pelos marcos de desbloqueio e pelo XP da run. */
  stats: RunStats;
  /** Preparado por um evento para o próximo combate (ausente: nada). */
  proximoCombate?: ProximoCombate;
  /** Vida máxima ganha em eventos nesta run (já somada em `maxHp`; ausente: 0). */
  vidaDeEventos?: number;
  /** Melhorias entre runs que valem nesta run (talentos e Santuário do Herói, já multiplicados pelo nível). Vazio no Modo Equilibrado. */
  modifiers: Modifier[];
  /** Modo Equilibrado: nenhuma melhoria vale e a run não rende XP (mas conta para desbloqueios). */
  balanced: boolean;
  /** A segunda chance desta run já foi usada. */
  reviveUsed: boolean;
  /** Cartas oferecidas pela Herança no início da run (null fora dessa fase). */
  heritage: string[] | null;
}

export interface RunStats {
  /** Elites derrotados. */
  elites: number;
  /** Chefes derrotados. */
  bosses: number;
  /** Poções usadas em combate nesta run (ausente em saves antigos: 0). */
  potions?: number;
}

/** O que um evento preparou para o próximo combate (consumido ao começar a luta). */
export interface ProximoCombate {
  ally?: string;
  damageLowest?: number;
  draw?: number;
}

// ---------- Início ----------

const MAP_SALT = 0x0a11;
const REWARD_SALT = 0x5eed;
/** Cada loja tem a própria semente, derivada da run e do andar: o estoque não depende do caminho até ela. */
const SHOP_SALT = 0x5b0b00;
const HERITAGE_SALT = 0x4e17a6;

export interface RunOptions {
  seed: number;
  character: string;
  /** Nível de Ascensão (padrão 0). */
  ascension?: number;
  /** Ids bloqueados (vêm do perfil). Padrão: nada bloqueado. Um personagem bloqueado não pode começar a run. */
  locked?: string[];
  /** Melhorias entre runs (vêm do perfil, já expandidas por nível). Ignoradas no Modo Equilibrado. */
  modifiers?: Modifier[];
  /** Modo Equilibrado: começa todo mundo igual, sem melhorias nem XP. */
  balanced?: boolean;
}

export function createRun(content: Content, opts: RunOptions): RunState {
  const ch = content.characters[opts.character];
  if (!ch) throw new EngineError(`Personagem desconhecido: ${opts.character}`);
  const locked = [...(opts.locked ?? [])];
  if (locked.includes(ch.id)) throw new EngineError(`Personagem bloqueado: ${ch.name}`);
  const ascension = opts.ascension ?? 0;
  if (!Number.isInteger(ascension) || ascension < 0 || ascension > content.ascension.length) {
    throw new EngineError(`Nível de Ascensão inválido: ${ascension}`);
  }
  const mods = ascensionMods(content, ascension);
  const balanced = opts.balanced ?? false;
  // Melhorias entre runs entram pelo mesmo ponto da Ascensão; o Modo Equilibrado simplesmente não aplica a lista.
  const modifiers: Modifier[] = balanced ? [] : (opts.modifiers ?? []).map((m) => ({ ...m }));
  const extraCards = modifiers.flatMap((m) => (m.type === "startCard" ? Array<string>(m.amount).fill(m.card) : []));
  for (const id of extraCards) if (!content.cards[id]) throw new EngineError(`Carta desconhecida: ${id}`);
  const deck = [...ch.starterDeck, ...mods.startCards, ...extraCards].map((id, i) => ({ uid: i + 1, id }));
  // Vida: a da Ascensão, mais os bônus das melhorias (a soma deles não passa de `hpBonusCap` da vida inicial).
  const maxHp = scaleDown(ch.maxHp, mods.playerMaxHp) + cappedHpBonus(modifiers, ch.maxHp, content.progression.hpBonusCap);
  const run: RunState = {
    seed: opts.seed >>> 0,
    rng: createRng(deriveSeed(opts.seed, REWARD_SALT)),
    character: ch.id,
    // A Ascensão pode fazer o herói começar ferido (fração da vida máxima, no mínimo 1).
    hp: Math.max(1, Math.floor(maxHp * mods.startHp + 1e-9)),
    maxHp,
    gold: content.run.startingGold + sumModifiers(modifiers, "gold"),
    potions: [],
    relics: ch.startingRelic ? [ch.startingRelic] : [],
    removals: 0,
    deck,
    nextUid: deck.length + 1,
    phase: "map",
    act: 1,
    // Um mapa por ato, todos da semente da run (o do ato 1 usa o rótulo de sempre).
    map: generateMap(content, 1, deriveSeed(opts.seed, MAP_SALT), mods.extraElites),
    nextMaps: content.acts.slice(1).map((_, i) => generateMap(content, i + 2, deriveSeed(opts.seed, MAP_SALT + i + 1), mods.extraElites)),
    seenEvents: [],
    event: null,
    eventFight: null,
    treasure: null,
    position: null,
    path: [],
    fights: 0,
    reward: null,
    shop: null,
    ascension,
    locked,
    stats: { elites: 0, bosses: 0 },
    modifiers,
    balanced,
    reviveUsed: false,
    heritage: null,
  };
  // Herança: escolher 1 entre algumas cartas antes de ver o mapa.
  const heritage = modifiers.find((m) => m.type === "heritage");
  if (heritage && heritage.type === "heritage") {
    const rng = createRng(deriveSeed(opts.seed, HERITAGE_SALT));
    const pool = cardPool(content, run).filter((c) => c.rarity === heritage.rarity);
    const offer: string[] = [];
    while (offer.length < heritage.choices && pool.length > 0) offer.push(pool.splice(nextInt(rng, pool.length), 1)[0]!.id);
    if (offer.length > 0) {
      run.heritage = offer;
      run.phase = "heritage";
    }
  }
  return run;
}

/** Herança: leva uma das cartas oferecidas no início da run e segue para o mapa. */
export function claimHeritage(run: RunState, index: number): RunState {
  assertPhase(run, "heritage");
  const id = run.heritage?.[index];
  if (!id) throw new EngineError(`Não há carta ${index} na Herança`);
  const r = clone(run);
  r.deck.push({ uid: r.nextUid++, id });
  r.heritage = null;
  r.phase = "map";
  return r;
}

// ---------- Mapa ----------

/** Sala onde o herói está (null antes da primeira escolha). */
export function currentRoom(run: RunState): MapNode | null {
  return run.position ? nodeAt(run.map, run.position) : null;
}

/** Salas que podem ser escolhidas agora. */
export function availableRooms(run: RunState): MapNode[] {
  return run.phase === "map" ? nextRooms(run.map, run.position) : [];
}

/**
 * Vai para a sala `index` do próximo andar. Combate/elite/chefe abrem uma luta; fogueira o descanso;
 * loja o estoque; evento e tesouro as suas telas.
 */
export function enterRoom(content: Content, run: RunState, index: number): RunState {
  assertPhase(run, "map");
  const room = nextRooms(run.map, run.position).find((n) => n.index === index);
  if (!room) throw new EngineError(`A sala ${index} não é alcançável a partir daqui`);
  const r = clone(run);
  r.position = { floor: room.floor, index: room.index };
  r.path.push(r.position);
  r.reward = null; // a poção não pega fica para trás
  r.phase = room.type === "rest" ? "campfire" : room.type === "shop" ? "shop" : "combat";
  if (room.type === "shop") r.shop = rollShop(content, r, room.floor);
  if (room.type === "event") startEvent(content, r, room.floor, room.index);
  if (room.type === "treasure") startTreasure(r);
  return r;
}

const KIND_OF_ROOM: Record<RoomType, EncounterKind> = {
  combat: "normal", elite: "elite", boss: "boss", rest: "normal", shop: "normal", event: "normal", treasure: "normal",
};

/** O encontro da luta em andamento: o da sala, ou o que um evento abriu. */
function fightEncounter(run: RunState): string {
  if (run.eventFight) return run.eventFight.encounter;
  const room = currentRoom(run);
  if (!room || room.encounter === null) throw new EngineError("Não há luta nesta sala");
  return room.encounter;
}

// ---------- Combate ----------

/** Opções para `createCombat`: o encontro da sala atual, com baralho e vida da run. Não altera a run. */
export function combatOptions(content: Content, run: RunState): CombatOptions {
  assertPhase(run, "combat");
  return {
    seed: deriveSeed(run.seed, run.fights + 1),
    character: run.character,
    act: run.act,
    encounter: fightEncounter(run),
    deck: run.deck.map((c) => c.id),
    hp: run.hp,
    maxHp: run.maxHp,
    relics: run.relics,
    potions: run.potions,
    kind: run.eventFight ? "normal" : KIND_OF_ROOM[currentRoom(run)!.type],
    ascension: run.ascension,
    modifiers: run.modifiers,
    revive: run.reviveUsed ? null : sumModifiers(run.modifiers, "revive") || null,
    potionSlots: potionSlotsOf(content, run),
    ...(run.proximoCombate ? { preparo: run.proximoCombate } : {}),
  };
}

/**
 * Registra o fim de uma luta: a vida persiste; na vitória entram o ouro e as cartas
 * oferecidos (pelo tipo da sala); na derrota a run termina.
 */
export function finishCombat(content: Content, run: RunState, combat: CombatState): RunState {
  assertPhase(run, "combat");
  if (combat.phase === "player") throw new EngineError("O combate ainda não terminou");
  fightEncounter(run); // garante que há luta
  const room = currentRoom(run)!;
  const fight = run.eventFight;
  const r = clone(run);
  r.eventFight = null;
  r.hp = combat.player.hp;
  if (combat.stats.potionsUsed > 0) r.stats.potions = (r.stats.potions ?? 0) + combat.stats.potionsUsed; // contadas na hora do uso
  delete r.proximoCombate; // o preparo do evento valeu para esta luta
  r.potions = [...combat.potions]; // o que foi usado na luta saiu da bolsa
  r.gold += combat.goldGained; // ouro das relíquias (ex.: Dente de Ogro)
  r.reviveUsed = r.reviveUsed || combat.reviveUsed;
  if (combat.phase === "lost") {
    r.phase = "dead";
    return r;
  }
  const kind = fight ? "normal" : KIND_OF_ROOM[room.type];
  const act = content.acts[r.act - 1]!;
  r.event = null;
  r.fights += 1;
  if (kind === "elite") r.stats.elites += 1;
  if (kind === "boss") r.stats.bosses += 1;
  if (kind === "boss") {
    if (r.act >= content.acts.length) {
      // Chefe final: sem ouro e sem recompensa, só a vitória.
      r.phase = "won";
      r.reward = null;
      return r;
    }
    // Chefe de um ato: cura 30% da vida máxima antes da recompensa; o ato seguinte começa ao resolvê-la.
    r.hp = Math.min(r.maxHp, r.hp + Math.floor(r.maxHp * Math.max(0, content.run.actHeal + ascensionMods(content, r.ascension).actHeal)));
  }
  const [lo, hi] = act.gold[kind];
  // A Ascensão reduz o ouro depois do sorteio, então a ordem dos sorteios não muda.
  const goldMult = ascensionMods(content, r.ascension).goldMult;
  const gold = scaleDown(fight ? fight.gold : lo + nextInt(r.rng, hi - lo + 1), goldMult);
  r.gold += gold;
  // Ordem fixa de sorteios (ouro, cartas, poção): a mesma semente dá sempre a mesma recompensa.
  const cards = rollCards(content, r, kind, content.run.choices + (fight?.extraCards ?? 0));
  const potion = rollPotion(content, r, kind);
  // Elite: 1 relíquia para pegar, nas primeiras elites do ato sempre e nas seguintes com chance (`eliteRelic`). O sorteio vem por último, então não muda as outras recompensas; pegar ou não não mexe no sorteio.
  // Chefe de um ato: 1 relíquia de chefe (com custo), sorteada também por último.
  const bossPool = kind === "boss" ? bossRelicPool(content, r) : [];
  let relic = kind === "elite" ? pickWeighted(r.rng, relicPool(content, r), content.run.relicRarityWeights.elite)?.id ?? null
    : bossPool.length > 0 ? bossPool[nextInt(r.rng, bossPool.length)]!.id : null;
  if (kind === "elite" && relic && !eliteOffersRelic(content, r)) relic = null;
  r.reward = { gold, cards, resolved: false, picked: null, potion, potionTaken: false, relic, ...(relic ? { relicTaken: false } : {}) };
  r.phase = "reward";
  return r;
}

/**
 * A elite que acabou de ser vencida oferece relíquia? As primeiras `guaranteedPerAct` elites do ato (contadas no caminho do ato, a atual inclusa)
 * sempre; as seguintes, com chance `chance` (um sorteio a mais, depois da relíquia, para não mudar as outras recompensas).
 */
function eliteOffersRelic(content: Content, r: RunState): boolean {
  const cfg = content.run.eliteRelic;
  if (!cfg) return true;
  const elitesNoAto = r.path.filter((q) => r.map.floors[q.floor - 1]?.[q.index]?.type === "elite").length;
  if (elitesNoAto <= cfg.guaranteedPerAct) return true;
  if (cfg.chance >= 1) return true;
  return nextFloat(r.rng) < cfg.chance;
}

// ---------- Recompensa ----------

/** Pesos com a chance de carta rara aumentada em `extra` (fração): o que sobra é tirado das outras na mesma proporção. */
function withRareChance(w: Record<PoolRarity, number>, extra: number): Record<PoolRarity, number> {
  const total = w.common + w.uncommon + w.rare;
  const others = w.common + w.uncommon;
  if (extra <= 0 || total <= 0 || others <= 0) return w;
  const rare = Math.min(total, w.rare + extra * total);
  const k = (total - rare) / others;
  return { common: w.common * k, uncommon: w.uncommon * k, rare };
}

/** Sorteia cartas distintas: raridade por peso, depois uma carta daquela raridade. */
function rollCards(content: Content, run: RunState, kind: EncounterKind, count: number): string[] {
  const pool = cardPool(content, run);
  const weights = withRareChance(content.run.rarityWeights[kind], sumModifiers(run.modifiers, "rareChance"));
  const chosen: string[] = [];
  for (let slot = 0; slot < count; slot++) {
    const available = pool.filter((c) => !chosen.includes(c.id));
    if (available.length === 0) break;
    const all: PoolRarity[] = ["common", "uncommon", "rare"];
    const present = all.filter((r) => available.some((c) => c.rarity === r));
    const weighted = present.filter((r) => weights[r] > 0);
    // Se nenhuma raridade com peso tem carta sobrando, qualquer uma que sobrou vale igual.
    const candidates = weighted.length > 0 ? weighted : present;
    const weightOf = (r: PoolRarity) => (weighted.length > 0 ? weights[r] : 1);
    let roll = nextFloat(run.rng) * candidates.reduce((sum, r) => sum + weightOf(r), 0);
    let rarity = candidates[candidates.length - 1]!;
    for (const r of candidates) {
      if (roll < weightOf(r)) { rarity = r; break; }
      roll -= weightOf(r);
    }
    const ofRarity = available.filter((c) => c.rarity === rarity);
    const list = ofRarity.length > 0 ? ofRarity : available;
    chosen.push(list[nextInt(run.rng, list.length)]!.id);
  }
  return chosen;
}

/** Sorteia se a luta solta poção e qual (raridade por peso). */
function rollPotion(content: Content, run: RunState, kind: EncounterKind): string | null {
  const roll = nextFloat(run.rng);
  if (roll >= content.run.potionChance[kind]) return null;
  const pool = Object.values(content.potions);
  const weights = content.run.potionRarityWeights;
  const rarities = (["common", "uncommon", "rare"] as PoolRarity[]).filter(
    (r) => weights[r] > 0 && pool.some((p) => p.rarity === r),
  );
  if (rarities.length === 0) return null;
  let pick = nextFloat(run.rng) * rarities.reduce((sum, r) => sum + weights[r], 0);
  let rarity = rarities[rarities.length - 1]!;
  for (const r of rarities) {
    if (pick < weights[r]) { rarity = r; break; }
    pick -= weights[r];
  }
  const ofRarity = pool.filter((p) => p.rarity === rarity);
  return ofRarity[nextInt(run.rng, ofRarity.length)]!.id;
}

/** Leva uma das cartas oferecidas para o baralho. */
export function claimCard(run: RunState, index: number): RunState {
  const r = openReward(run);
  const id = r.reward!.cards[index];
  if (!id) throw new EngineError(`Não há carta ${index} na recompensa`);
  r.deck.push({ uid: r.nextUid++, id });
  r.reward!.picked = id;
  return closeReward(r);
}

/** Pular é uma escolha válida: um baralho menor costuma ser mais forte. */
export function skipCard(run: RunState): RunState {
  return closeReward(openReward(run));
}

function openReward(run: RunState): RunState {
  assertPhase(run, "reward");
  if (!run.reward || run.reward.resolved) throw new EngineError("A recompensa já foi resolvida");
  return clone(run);
}

/** Resolvida a carta: derrotar o chefe de um ato leva ao ato seguinte (o do último ato vence a run); senão, volta ao mapa. */
function closeReward(r: RunState): RunState {
  r.reward!.resolved = true;
  r.phase = "map";
  if (currentRoom(r)!.type === "boss") {
    // Baralho, relíquias, poções, ouro e vida seguem com o herói; só o mapa e a posição mudam.
    r.act += 1;
    r.map = r.nextMaps.shift()!;
    r.position = null;
    r.path = [];
  }
  return r;
}

/** Leva a poção da recompensa. Vale até entrar na próxima sala. */
export function claimPotion(content: Content, run: RunState): RunState {
  if (run.phase !== "reward" && run.phase !== "map" && run.phase !== "won") {
    throw new EngineError(`Ação inválida na fase "${run.phase}"`);
  }
  const reward = run.reward;
  if (!reward?.potion) throw new EngineError("Esta recompensa não tem poção");
  if (reward.potionTaken) throw new EngineError("A poção já foi pega");
  if (run.potions.length >= potionSlotsOf(content, run)) throw new EngineError("Espaços de poção cheios");
  const r = clone(run);
  r.potions.push(reward.potion);
  r.reward!.potionTaken = true;
  return r;
}

/**
 * Leva a relíquia que está na mesa: a da recompensa do elite (vale até entrar na próxima sala, como a poção) ou a do baú aberto
 * (vale até sair da sala do tesouro). Quem segue sem pegar a deixa para trás.
 */
export function claimRelic(run: RunState, content?: Content): RunState {
  const alvo = run.phase === "treasure" ? run.treasure : run.phase === "reward" || run.phase === "map" || run.phase === "won" ? run.reward : null;
  if (!alvo) throw new EngineError(`Ação inválida na fase "${run.phase}"`);
  if (!alvo.relic) throw new EngineError("Não há relíquia para pegar");
  if (alvo.relicTaken !== false) throw new EngineError("A relíquia já foi pega");
  const r = clone(run);
  gainRelic(content, r, alvo.relic);
  (run.phase === "treasure" ? r.treasure! : r.reward!).relicTaken = true;
  return r;
}

/** Joga fora a poção do espaço `index` (para abrir lugar). */
export function discardPotion(run: RunState, index: number): RunState {
  if (run.phase === "dead") throw new EngineError("A run terminou");
  if (!run.potions[index]) throw new EngineError(`Não há poção no espaço ${index}`);
  const r = clone(run);
  r.potions.splice(index, 1);
  return r;
}

// ---------- Fogueira ----------

/** Efeitos das relíquias que disparam ao descansar (só `heal` e `gainGold`, garantido pela validação). */
function restEffects(content: Content, run: RunState) {
  return run.relics.flatMap((id) =>
    (content.relics[id]?.triggers ?? []).filter((t) => t.on === "rest").flatMap((t) => t.effects),
  );
}

/** Fração da vida máxima que a fogueira cura: a do ato mais o ajuste da Ascensão. */
export function campfireHealRate(content: Content, run: RunState): number {
  return content.acts[run.act - 1]!.campfireHeal + ascensionMods(content, run.ascension).campfireHeal + sumModifiers(run.modifiers, "campfireHeal");
}

/** Vida que o descanso recupera: ~30% da vida máxima (arredondado para baixo) mais o que as relíquias somam. */
export function campfireHealAmount(content: Content, run: RunState): number {
  const bonus = restEffects(content, run).reduce((sum, e) => sum + (e.type === "heal" ? healAmount(e, run.maxHp) : 0), 0);
  return Math.min(run.maxHp - run.hp, Math.floor(run.maxHp * campfireHealRate(content, run) + 1e-9) + bonus);
}

/** Descansar: recupera a vida (e dispara as relíquias "ao descansar") e volta ao mapa. */
export function restCampfire(content: Content, run: RunState): RunState {
  assertPhase(run, "campfire");
  const r = clone(run);
  r.hp += campfireHealAmount(content, run);
  for (const e of restEffects(content, run)) if (e.type === "gainGold") r.gold += e.amount;
  r.phase = "map";
  return r;
}

/** Id da versão melhorada da carta, ou null se não tem (ou se já é melhorada). */
export function upgradedId(content: Content, id: string): string | null {
  const up = `${id}+`;
  return content.cards[id]?.upgradeOf === undefined && content.cards[up] ? up : null;
}

/** Melhorar uma carta na fogueira (no lugar de descansar) e voltar ao mapa. */
export function upgradeCard(content: Content, run: RunState, uid: number): RunState {
  assertPhase(run, "campfire");
  const card = run.deck.find((c) => c.uid === uid);
  if (!card) throw new EngineError(`Carta ${uid} não está no baralho`);
  const up = upgradedId(content, card.id);
  if (!up) throw new EngineError(`${content.cards[card.id]!.name} não pode ser melhorada`);
  const r = clone(run);
  r.deck.find((c) => c.uid === uid)!.id = up;
  r.phase = "map";
  return r;
}

// ---------- Baralho ----------

/** Remove uma carta do baralho (sem cobrar: a loja cobra em `buyRemoval`). Não vale durante uma luta. */
export function removeCard(run: RunState, uid: number): RunState {
  if (run.phase !== "map" && run.phase !== "campfire" && run.phase !== "shop") {
    throw new EngineError(`Ação inválida na fase "${run.phase}"`);
  }
  if (!run.deck.some((c) => c.uid === uid)) throw new EngineError(`Carta ${uid} não está no baralho`);
  if (run.deck.length <= 1) throw new EngineError("O baralho não pode ficar vazio");
  const r = clone(run);
  r.deck = r.deck.filter((c) => c.uid !== uid);
  return r;
}

// ---------- Loja ----------

const RARITIES: PoolRarity[] = ["common", "uncommon", "rare"];

/** Sorteia o estoque com a semente da run e o andar da loja: 5 cartas, 2 relíquias, 2 poções, preços dentro das faixas. */
function rollShop(content: Content, run: RunState, floor: number): ShopState {
  const rng = createRng(deriveSeed(run.seed, SHOP_SALT + floor));
  const cfg = content.run.shop;
  // O desconto do Santuário do Herói entra depois do sorteio, então o estoque e a ordem dos sorteios não mudam.
  const price = ([lo, hi]: [number, number]) => discounted(content, run, lo + nextInt(rng, hi - lo + 1));
  const take = <T>(list: T[]): T => list.splice(nextInt(rng, list.length), 1)[0]!;

  const cards: ShopItem[] = [];
  const cardsLeft = cardPool(content, run);
  // As cartas da classe do herói (a quantidade do `shop.cards`) e, no fim, as neutras (`shop.neutralCards`, 2 por padrão).
  const daClasse = cardsLeft.filter((c) => !!c.character);
  const neutras = cardsLeft.filter((c) => !c.character);
  for (const rarity of RARITIES) {
    const ofRarity = daClasse.filter((c) => c.rarity === rarity);
    for (let i = 0; i < cfg.cards[rarity] && ofRarity.length > 0; i++) {
      cards.push({ id: take(ofRarity).id, price: price(cfg.cardPrice[rarity]), sold: false });
    }
  }
  for (let i = 0; i < (cfg.neutralCards ?? 2) && neutras.length > 0; i++) {
    const pick = pickWeighted(rng, neutras, content.run.relicRarityWeights.shop);
    if (!pick) break;
    neutras.splice(neutras.indexOf(pick), 1);
    cards.push({ id: pick.id, price: price(cfg.cardPrice[pick.rarity as PoolRarity]), sold: false });
  }

  const relics: ShopItem[] = [];
  const relicsLeft = relicPool(content, run);
  for (let i = 0; i < cfg.relics; i++) {
    const pick = pickWeighted(rng, relicsLeft, content.run.relicRarityWeights.shop);
    if (!pick) break;
    relicsLeft.splice(relicsLeft.indexOf(pick), 1);
    relics.push({ id: pick.id, price: price(cfg.relicPrice[pick.rarity as PoolRarity]), sold: false });
  }

  const potions: ShopItem[] = [];
  const potionsLeft = Object.values(content.potions);
  for (let i = 0; i < cfg.potions; i++) {
    const pick = pickWeighted(rng, potionsLeft, content.run.potionRarityWeights);
    if (!pick) break;
    potionsLeft.splice(potionsLeft.indexOf(pick), 1);
    potions.push({ id: pick.id, price: price(cfg.potionPrice), sold: false });
  }
  return { cards, relics, potions };
}

/** Remoções que ainda cabem nesta visita à loja (Infinity quando a Ascensão não limita). */
export function shopRemovalsLeft(content: Content, run: RunState): number {
  const max = ascensionMods(content, run.ascension).removalsPerShop;
  return Math.max(0, max - (run.shop?.removed ?? 0));
}

/** Dá para remover uma carta agora: ainda cabe remoção nesta loja e o ouro paga. */
export function canBuyRemoval(content: Content, run: RunState): boolean {
  return shopRemovalsLeft(content, run) > 0 && run.gold >= removalPrice(content, run);
}

/** Preço de remover uma carta agora: sobe a cada remoção feita na run. */
export function removalPrice(content: Content, run: RunState): number {
  return discounted(content, run, content.run.shop.removeBase + content.run.shop.removeStep * run.removals);
}

/** Preço com o desconto do Santuário do Herói (arredondado, no mínimo 1). */
function discounted(_content: Content, run: RunState, price: number): number {
  const d = sumModifiers(run.modifiers, "shopDiscount");
  return d > 0 ? Math.max(1, Math.round(price * (1 - d))) : price;
}

/** Cobra o item da loja e o marca como vendido. Recusa item vendido ou ouro insuficiente. */
function buy(run: RunState, kind: "cards" | "relics" | "potions", index: number): { r: RunState; item: ShopItem } {
  assertPhase(run, "shop");
  const stock = run.shop![kind][index];
  if (!stock) throw new EngineError(`Não há item ${index} na loja`);
  if (stock.sold) throw new EngineError("Este item já foi vendido");
  const r = clone(run);
  const item = r.shop![kind][index]!;
  return { r, item };
}

function pay(r: RunState, price: number): void {
  if (r.gold < price) throw new EngineError(`Ouro insuficiente (custa ${price}, você tem ${r.gold})`);
  r.gold -= price;
}

export function buyCard(run: RunState, index: number): RunState {
  const { r, item } = buy(run, "cards", index);
  pay(r, item.price);
  item.sold = true;
  r.deck.push({ uid: r.nextUid++, id: item.id });
  return r;
}

export function buyRelic(run: RunState, index: number, content?: Content): RunState {
  const { r, item } = buy(run, "relics", index);
  pay(r, item.price);
  item.sold = true;
  gainRelic(content, r, item.id);
  return r;
}

/** Poção só cabe se houver espaço livre (a checagem vem antes de cobrar). */
export function buyPotion(content: Content, run: RunState, index: number): RunState {
  const { r, item } = buy(run, "potions", index);
  if (r.potions.length >= potionSlotsOf(content, r)) throw new EngineError("Espaços de poção cheios");
  pay(r, item.price);
  item.sold = true;
  r.potions.push(item.id);
  return r;
}

/** A loja oferece remover uma carta (a Ascensão pode limitar por visita); cada remoção na run encarece a seguinte. */
export function buyRemoval(content: Content, run: RunState, uid: number): RunState {
  assertPhase(run, "shop");
  if (shopRemovalsLeft(content, run) <= 0) throw new EngineError("Limite de remoções desta loja atingido");
  const price = removalPrice(content, run);
  if (run.gold < price) throw new EngineError(`Ouro insuficiente (custa ${price}, você tem ${run.gold})`);
  const r = removeCard(run, uid);
  r.gold -= price;
  r.removals += 1;
  if (r.shop) r.shop.removed = (r.shop.removed ?? 0) + 1;
  return r;
}

/** Sai da loja e volta ao mapa. */
export function leaveShop(run: RunState): RunState {
  assertPhase(run, "shop");
  const r = clone(run);
  r.shop = null;
  r.phase = "map";
  return r;
}

// ---------- Internos ----------

