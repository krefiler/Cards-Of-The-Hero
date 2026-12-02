// A run: o que persiste entre lutas (vida, ouro, baralho) e as regras de recompensa,
// melhoria e remoção de cartas. Tudo é função pura sobre um objeto JSON, como o combate.
import type { CombatOptions } from "./combat";
import { EngineError } from "./context";
import { createRng, nextFloat, nextInt, type RngState } from "./rng";
import type { CombatState, Content, EncounterKind, PoolRarity } from "./types";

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
}

export type RunPhase = "combat" | "reward" | "interlude" | "dead";

export interface RunState {
  seed: number;
  /** Aleatoriedade das recompensas. O combate usa uma semente derivada, à parte. */
  rng: RngState;
  character: string;
  hp: number;
  maxHp: number;
  gold: number;
  /** Ids das poções carregadas (no máximo `run.potionSlots`). */
  potions: string[];
  deck: DeckCard[];
  nextUid: number;
  phase: RunPhase;
  /** Lutas vencidas. */
  fights: number;
  reward: RewardState | null;
  /**
   * Intervalo provisório entre lutas: uma melhoria OU uma remoção grátis.
   * Será substituído pela fogueira (melhorar) e pela loja (remover) nas etapas 5 e 6.
   */
  interludeUsed: boolean;
}

// ---------- Início e combate ----------

/** Semente de combate estável: depende só da semente da run e do número da luta. */
function deriveSeed(seed: number, n: number): number {
  const rng = createRng((seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0);
  return Math.floor(nextFloat(rng) * 4294967296) >>> 0;
}

export function createRun(content: Content, opts: { seed: number; character: string }): RunState {
  const ch = content.characters[opts.character];
  if (!ch) throw new EngineError(`Personagem desconhecido: ${opts.character}`);
  const deck = ch.starterDeck.map((id, i) => ({ uid: i + 1, id }));
  return {
    seed: opts.seed >>> 0,
    rng: createRng(deriveSeed(opts.seed, 0x5eed)),
    character: ch.id,
    hp: ch.maxHp,
    maxHp: ch.maxHp,
    gold: content.run.startingGold,
    potions: [],
    deck,
    nextUid: deck.length + 1,
    phase: "combat",
    fights: 0,
    reward: null,
    interludeUsed: false,
  };
}

/** Encontro da próxima luta, segundo a sequência provisória dos dados. */
export function nextEncounter(content: Content, run: RunState): string {
  const order = content.run.fightOrder;
  return order[run.fights % order.length]!;
}

/** Opções para `createCombat`: baralho e vida atuais da run. Não altera a run. */
export function combatOptions(content: Content, run: RunState, encounter?: string): CombatOptions {
  assertPhase(run, "combat");
  return {
    seed: deriveSeed(run.seed, run.fights),
    character: run.character,
    encounter: encounter ?? nextEncounter(content, run),
    deck: run.deck.map((c) => c.id),
    hp: run.hp,
    maxHp: run.maxHp,
  };
}

/**
 * Registra o fim de uma luta: a vida persiste; na vitória entram o ouro e as
 * cartas oferecidas; na derrota a run termina.
 */
export function finishCombat(content: Content, run: RunState, combat: CombatState, encounter: string): RunState {
  assertPhase(run, "combat");
  if (combat.phase === "player") throw new EngineError("O combate ainda não terminou");
  const r = clone(run);
  r.hp = combat.player.hp;
  if (combat.phase === "lost") {
    r.phase = "dead";
    return r;
  }
  const kind: EncounterKind = content.encounters[encounter]?.kind ?? "normal";
  const [lo, hi] = content.run.gold[kind];
  const gold = lo + nextInt(r.rng, hi - lo + 1);
  r.gold += gold;
  r.fights += 1;
  // Ordem fixa de sorteios (ouro, cartas, poção): a mesma semente dá sempre a mesma recompensa.
  const cards = rollCards(content, r, kind);
  const potion = rollPotion(content, r, kind);
  r.reward = { gold, cards, resolved: false, picked: null, potion, potionTaken: false };
  r.phase = "reward";
  return r;
}

// ---------- Recompensa de cartas ----------

/** Sorteia cartas distintas: raridade por peso, depois uma carta daquela raridade. */
function rollCards(content: Content, run: RunState, kind: EncounterKind): string[] {
  const pool = Object.values(content.cards).filter(
    (c) => c.rarity !== "basic" && !c.upgradeOf && (!c.character || c.character === run.character),
  );
  const weights = content.run.rarityWeights[kind];
  const chosen: string[] = [];
  for (let slot = 0; slot < content.run.choices; slot++) {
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

/** Leva a poção da recompensa. Vale enquanto a luta seguinte não começa (recompensa ou intervalo). */
export function claimPotion(content: Content, run: RunState): RunState {
  if (run.phase !== "reward" && run.phase !== "interlude") {
    throw new EngineError(`Ação inválida na fase "${run.phase}"`);
  }
  const reward = run.reward;
  if (!reward?.potion) throw new EngineError("Esta recompensa não tem poção");
  if (reward.potionTaken) throw new EngineError("A poção já foi pega");
  if (run.potions.length >= content.run.potionSlots) throw new EngineError("Espaços de poção cheios");
  const r = clone(run);
  r.potions.push(reward.potion);
  r.reward!.potionTaken = true;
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

function closeReward(r: RunState): RunState {
  r.reward!.resolved = true;
  r.phase = "interlude";
  r.interludeUsed = false;
  return r;
}

// ---------- Baralho: melhorar e remover ----------

/** Id da versão melhorada da carta, ou null se não tem (ou se já é melhorada). */
export function upgradedId(content: Content, id: string): string | null {
  const up = `${id}+`;
  return content.cards[id]?.upgradeOf === undefined && content.cards[up] ? up : null;
}

export function upgradeCard(content: Content, run: RunState, uid: number): RunState {
  assertInterlude(run);
  const card = run.deck.find((c) => c.uid === uid);
  if (!card) throw new EngineError(`Carta ${uid} não está no baralho`);
  const up = upgradedId(content, card.id);
  if (!up) throw new EngineError(`${content.cards[card.id]!.name} não pode ser melhorada`);
  const r = clone(run);
  r.deck.find((c) => c.uid === uid)!.id = up;
  r.interludeUsed = true;
  return r;
}

export function removeCard(run: RunState, uid: number): RunState {
  assertInterlude(run);
  if (!run.deck.some((c) => c.uid === uid)) throw new EngineError(`Carta ${uid} não está no baralho`);
  if (run.deck.length <= 1) throw new EngineError("O baralho não pode ficar vazio");
  const r = clone(run);
  r.deck = r.deck.filter((c) => c.uid !== uid);
  r.interludeUsed = true;
  return r;
}

/** Sai do intervalo e volta para o combate seguinte. */
export function continueRun(run: RunState): RunState {
  assertPhase(run, "interlude");
  const r = clone(run);
  r.phase = "combat";
  r.reward = null;
  r.interludeUsed = false;
  return r;
}

// ---------- Internos ----------

function clone(run: RunState): RunState {
  return JSON.parse(JSON.stringify(run)) as RunState;
}

function assertPhase(run: RunState, phase: RunPhase): void {
  if (run.phase !== phase) throw new EngineError(`Ação inválida na fase "${run.phase}" (esperado "${phase}")`);
}

function assertInterlude(run: RunState): void {
  assertPhase(run, "interlude");
  if (run.interludeUsed) throw new EngineError("O intervalo já foi usado");
}
