// A run de um ato: mapa, posição, e o que persiste entre salas (vida, ouro, baralho, poções).
// Todas as regras de recompensa, fogueira e fim da run vivem aqui, como funções puras sobre JSON.
import type { CombatOptions } from "./combat";
import { EngineError } from "./context";
import { generateMap, nextRooms, nodeAt, type ActMap, type MapNode, type Position, type RoomType } from "./map";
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

/**
 * - `map`: escolher a próxima sala.
 * - `combat`: luta (combate, elite ou chefe) em andamento.
 * - `reward`: escolher a carta (ou pular) depois de vencer.
 * - `campfire`: descansar ou melhorar uma carta.
 * - `won`: o chefe caiu e o ato terminou.
 * - `dead`: o herói morreu.
 */
export type RunPhase = "map" | "combat" | "reward" | "campfire" | "won" | "dead";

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
  deck: DeckCard[];
  nextUid: number;
  phase: RunPhase;
  map: ActMap;
  /** Sala atual; null antes de escolher a primeira. */
  position: Position | null;
  /** Salas já visitadas, em ordem. */
  path: Position[];
  /** Combates vencidos (de qualquer tipo). */
  fights: number;
  /** Recompensa da última luta. Fica guardada até a próxima sala, para dar tempo de pegar a poção. */
  reward: RewardState | null;
}

// ---------- Início ----------

/** Semente derivada estável: depende só da semente da run e de um rótulo numérico. */
function deriveSeed(seed: number, n: number): number {
  const rng = createRng((seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0);
  return Math.floor(nextFloat(rng) * 4294967296) >>> 0;
}

const MAP_SALT = 0x0a11;
const REWARD_SALT = 0x5eed;

export function createRun(content: Content, opts: { seed: number; character: string }): RunState {
  const ch = content.characters[opts.character];
  if (!ch) throw new EngineError(`Personagem desconhecido: ${opts.character}`);
  const deck = ch.starterDeck.map((id, i) => ({ uid: i + 1, id }));
  return {
    seed: opts.seed >>> 0,
    rng: createRng(deriveSeed(opts.seed, REWARD_SALT)),
    character: ch.id,
    hp: ch.maxHp,
    maxHp: ch.maxHp,
    gold: content.run.startingGold,
    potions: [],
    deck,
    nextUid: deck.length + 1,
    phase: "map",
    map: generateMap(content, deriveSeed(opts.seed, MAP_SALT)),
    position: null,
    path: [],
    fights: 0,
    reward: null,
  };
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

/** Vai para a sala `index` do próximo andar. Combate/elite/chefe abrem uma luta; fogueira abre o descanso. */
export function enterRoom(run: RunState, index: number): RunState {
  assertPhase(run, "map");
  const room = nextRooms(run.map, run.position).find((n) => n.index === index);
  if (!room) throw new EngineError(`A sala ${index} não é alcançável a partir daqui`);
  const r = clone(run);
  r.position = { floor: room.floor, index: room.index };
  r.path.push(r.position);
  r.reward = null; // a poção não pega fica para trás
  r.phase = room.type === "rest" ? "campfire" : "combat";
  return r;
}

const KIND_OF_ROOM: Record<RoomType, EncounterKind> = { combat: "normal", elite: "elite", boss: "boss", rest: "normal" };

function fightRoom(run: RunState): MapNode {
  const room = currentRoom(run);
  if (!room || room.encounter === null) throw new EngineError("Não há luta nesta sala");
  return room;
}

// ---------- Combate ----------

/** Opções para `createCombat`: o encontro da sala atual, com baralho e vida da run. Não altera a run. */
export function combatOptions(content: Content, run: RunState): CombatOptions {
  assertPhase(run, "combat");
  return {
    seed: deriveSeed(run.seed, run.fights + 1),
    character: run.character,
    encounter: fightRoom(run).encounter!,
    deck: run.deck.map((c) => c.id),
    hp: run.hp,
    maxHp: run.maxHp,
  };
}

/**
 * Registra o fim de uma luta: a vida persiste; na vitória entram o ouro e as cartas
 * oferecidos (pelo tipo da sala); na derrota a run termina.
 */
export function finishCombat(content: Content, run: RunState, combat: CombatState): RunState {
  assertPhase(run, "combat");
  if (combat.phase === "player") throw new EngineError("O combate ainda não terminou");
  const room = fightRoom(run);
  const r = clone(run);
  r.hp = combat.player.hp;
  if (combat.phase === "lost") {
    r.phase = "dead";
    return r;
  }
  const kind = KIND_OF_ROOM[room.type];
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

// ---------- Recompensa ----------

/** Sorteia cartas distintas: raridade por peso, depois uma carta daquela raridade. */
function rollCards(content: Content, run: RunState, kind: EncounterKind): string[] {
  const pool = Object.values(content.cards).filter(
    (c) => c.rarity !== "basic" && c.type !== "status" && !c.upgradeOf && (!c.character || c.character === run.character),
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

/** Resolvida a carta: derrotar o chefe termina o ato; senão, volta ao mapa. */
function closeReward(r: RunState): RunState {
  r.reward!.resolved = true;
  r.phase = currentRoom(r)!.type === "boss" ? "won" : "map";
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

// ---------- Fogueira ----------

/** Vida que o descanso recupera: a fração dos dados sobre a vida máxima, arredondada para baixo. */
export function campfireHealAmount(content: Content, run: RunState): number {
  return Math.min(run.maxHp - run.hp, Math.floor(run.maxHp * content.act.campfireHeal));
}

/** Descansar: recupera ~30% da vida máxima e volta ao mapa. */
export function restCampfire(content: Content, run: RunState): RunState {
  assertPhase(run, "campfire");
  const r = clone(run);
  r.hp += campfireHealAmount(content, run);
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

/**
 * Remove uma carta do baralho. Nenhuma sala oferece isso ainda: a loja (etapa 6) vai chamar
 * esta função e cobrar o ouro. Não vale durante uma luta.
 */
export function removeCard(run: RunState, uid: number): RunState {
  if (run.phase !== "map" && run.phase !== "campfire") throw new EngineError(`Ação inválida na fase "${run.phase}"`);
  if (!run.deck.some((c) => c.uid === uid)) throw new EngineError(`Carta ${uid} não está no baralho`);
  if (run.deck.length <= 1) throw new EngineError("O baralho não pode ficar vazio");
  const r = clone(run);
  r.deck = r.deck.filter((c) => c.uid !== uid);
  return r;
}

// ---------- Internos ----------

function clone(run: RunState): RunState {
  return JSON.parse(JSON.stringify(run)) as RunState;
}

function assertPhase(run: RunState, phase: RunPhase): void {
  if (run.phase !== phase) throw new EngineError(`Ação inválida na fase "${run.phase}" (esperado "${phase}")`);
}
