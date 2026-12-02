// Tipos do motor de combate. Nada aqui depende de tela, DOM ou canvas.

export type Effect =
  | { type: "damage"; amount: number; hits?: number }
  | { type: "block"; amount: number }
  | { type: "draw"; amount: number }
  | { type: "gainEnergy"; amount: number }
  /**
   * `to: "target"` (padrão) aplica no alvo da carta (ou no jogador, se o ator for um inimigo);
   * `to: "self"` aplica em quem está agindo.
   */
  | { type: "applyStatus"; status: string; amount: number; to?: "target" | "self" };

export type Keyword = "exhaust" | "ethereal" | "innate" | "retain";

export type CardTarget = "enemy" | "self" | "allEnemies";

export interface CardDef {
  id: string;
  name: string;
  type: "attack" | "skill";
  rarity: "basic" | "common" | "uncommon" | "rare";
  cost: number;
  target: CardTarget;
  effects: Effect[];
  keywords?: Keyword[];
  description?: string;
  sprite?: string;
}

export interface EnemyActionDef {
  id: string;
  intent: "attack" | "defend" | "buff" | "debuff";
  /** Em ações de inimigo: `damage` atinge o jogador e `block` protege o próprio inimigo. */
  effects: Effect[];
}

export type EnemyBehavior =
  | { type: "cycle"; order: string[] }
  | {
      type: "weighted";
      options: { action: string; weight: number }[];
      /** Quantas vezes seguidas a mesma ação pode sair. */
      maxRepeat: number;
    };

export interface EnemyDef {
  id: string;
  name: string;
  maxHp: number;
  actions: EnemyActionDef[];
  behavior: EnemyBehavior;
  sprite?: string;
}

export interface CharacterDef {
  id: string;
  name: string;
  maxHp: number;
  maxEnergy: number;
  handSize: number;
  starterDeck: string[];
  sprite?: string;
}

export interface EncounterDef {
  id: string;
  enemies: string[];
}

export interface Content {
  cards: Record<string, CardDef>;
  enemies: Record<string, EnemyDef>;
  characters: Record<string, CharacterDef>;
  encounters: Record<string, EncounterDef>;
}

// ---- Estado (objeto simples, serializável em JSON) ----

export interface CardInstance {
  uid: number;
  id: string;
}

/** Nome do status → contador. Status com contador 0 são removidos. */
export type Statuses = Record<string, number>;

export interface CombatEnemy {
  uid: number;
  defId: string;
  name: string;
  hp: number;
  maxHp: number;
  block: number;
  statuses: Statuses;
  /** Ação anunciada para o próximo turno do inimigo. */
  nextAction: string;
  /** Ações já executadas, em ordem. */
  history: string[];
}

export interface PlayerState {
  hp: number;
  maxHp: number;
  block: number;
  statuses: Statuses;
  energy: number;
  maxEnergy: number;
  handSize: number;
}

export interface CombatState {
  phase: "player" | "won" | "lost";
  turn: number;
  rng: { state: number };
  nextUid: number;
  player: PlayerState;
  /** O topo da pilha de compra é o fim do array. */
  drawPile: CardInstance[];
  hand: CardInstance[];
  discardPile: CardInstance[];
  exhaustPile: CardInstance[];
  enemies: CombatEnemy[];
}

/** "player" ou o índice do inimigo em `state.enemies`. */
export type EntityRef = "player" | number;

export type CombatEvent =
  | { type: "combatStart"; seed: number }
  | { type: "turnStart"; turn: number }
  | { type: "shuffle" }
  | { type: "draw"; card: CardInstance }
  | { type: "handOverflow"; card: CardInstance }
  | { type: "cardPlayed"; card: CardInstance; targetIndex?: number }
  | { type: "energy"; amount: number; total: number }
  | { type: "block"; target: EntityRef; amount: number; total: number }
  | { type: "damage"; target: EntityRef; amount: number; blocked: number; hpLost: number; hp: number }
  | { type: "hpLoss"; target: EntityRef; amount: number; hp: number }
  | { type: "status"; target: EntityRef; status: string; amount: number; total: number }
  | { type: "exhaust"; card: CardInstance; reason: "played" | "ethereal" }
  | { type: "death"; target: EntityRef }
  | { type: "discardHand"; count: number }
  | { type: "enemyAction"; enemy: number; action: string }
  | { type: "intent"; enemy: number; action: string }
  | { type: "combatEnd"; result: "won" | "lost" };

/**
 * Unidade da fila de ações. Cartas, ataques de inimigos e ganchos de status só
 * produzem estas ações; quem as executa é `actions.ts`.
 */
export type GameAction =
  | { type: "damage"; source: EntityRef; target: EntityRef; amount: number; hits?: number }
  | { type: "loseHp"; target: EntityRef; amount: number }
  | { type: "gainBlock"; target: EntityRef; amount: number }
  | { type: "draw"; amount: number }
  | { type: "gainEnergy"; amount: number }
  | { type: "applyStatus"; target: EntityRef; status: string; amount: number }
  | { type: "cardResolved"; card: CardInstance }
  | { type: "startPlayerTurn" }
  | { type: "endPlayerTurn" }
  | { type: "startEnemyTurn"; enemy: number }
  | { type: "enemyAct"; enemy: number }
  | { type: "endEnemyTurn"; enemy: number };

export type Action =
  | { type: "playCard"; handIndex: number; targetIndex?: number }
  | { type: "endTurn" };

export interface StepResult {
  state: CombatState;
  events: CombatEvent[];
}
