// Tipos do motor de combate. Nada aqui depende de tela, DOM ou canvas.

export type Effect =
  | { type: "damage"; amount: number; hits?: number }
  | { type: "block"; amount: number }
  | { type: "draw"; amount: number }
  | { type: "gainEnergy"; amount: number };

export type CardTarget = "enemy" | "self" | "allEnemies";

export interface CardDef {
  id: string;
  name: string;
  type: "attack" | "skill";
  rarity: "basic" | "common" | "uncommon" | "rare";
  cost: number;
  target: CardTarget;
  effects: Effect[];
  description?: string;
  sprite?: string;
}

export interface EnemyActionDef {
  id: string;
  intent: "attack" | "defend";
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

export interface CombatEnemy {
  uid: number;
  defId: string;
  name: string;
  hp: number;
  maxHp: number;
  block: number;
  /** Ação anunciada para o próximo turno do inimigo. */
  nextAction: string;
  /** Ações já executadas, em ordem. */
  history: string[];
}

export interface PlayerState {
  hp: number;
  maxHp: number;
  block: number;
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
  | { type: "death"; target: EntityRef }
  | { type: "discardHand"; count: number }
  | { type: "enemyAction"; enemy: number; action: string }
  | { type: "intent"; enemy: number; action: string }
  | { type: "combatEnd"; result: "won" | "lost" };

export type Action =
  | { type: "playCard"; handIndex: number; targetIndex?: number }
  | { type: "endTurn" };

export interface StepResult {
  state: CombatState;
  events: CombatEvent[];
}
