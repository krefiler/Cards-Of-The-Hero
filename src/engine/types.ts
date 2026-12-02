// Tipos do motor de combate. Nada aqui depende de tela, DOM ou canvas.

/** Condição avaliada quando a carta é jogada. */
export type Condition =
  /** Vida do herói abaixo de 50%. */
  | { type: "hpBelowHalf" }
  /** Quem joga (`self`) ou o alvo da carta (`target`) tem o status (contador > 0). */
  | { type: "hasStatus"; who: "self" | "target"; status: string }
  /** O alvo é um inimigo que anunciou um ataque para o próximo turno. */
  | { type: "intendsAttack" };

interface Conditional {
  /** Se existir e for falsa, o efeito é ignorado. */
  if?: Condition;
}

export type Effect = Conditional &
  (
    | {
        type: "damage";
        amount: number;
        hits?: number;
        /** Soma `mult` × o bloqueio atual de quem ataca, medido na hora de causar o dano. */
        scaleBlock?: number;
        /** Dano extra quando a condição é verdadeira para o alvo. */
        bonus?: { amount: number; if: Condition };
      }
    /** `per`: o ganho é `amount` × (cartas na mão | bloqueio atual), medido na hora. */
    | { type: "block"; amount: number; per?: "hand" | "block" }
    | { type: "draw"; amount: number }
    | { type: "gainEnergy"; amount: number }
    /** Perde vida direto, ignorando o bloqueio. */
    | { type: "loseHp"; amount: number }
    /**
     * `to: "target"` (padrão) aplica no alvo da carta (ou no jogador, se o ator for um inimigo);
     * `to: "self"` aplica em quem está agindo.
     */
    | { type: "applyStatus"; status: string; amount: number; to?: "target" | "self" }
  );

export type Keyword = "exhaust" | "ethereal" | "innate" | "retain";

export type CardTarget = "enemy" | "self" | "allEnemies";

/** Campos que a versão melhorada troca. O que não aparece aqui continua igual à carta base. */
export interface CardUpgrade {
  cost?: number;
  target?: CardTarget;
  effects?: Effect[];
  keywords?: Keyword[];
  description?: string;
}

export interface CardDef {
  id: string;
  name: string;
  /** Poder: efeito que dura a luta toda; depois de jogada a carta sai do jogo até a luta acabar. */
  type: "attack" | "skill" | "power";
  rarity: "basic" | "common" | "uncommon" | "rare";
  cost: number;
  /** Custo alternativo quando a condição é verdadeira (só condições sobre o próprio herói). */
  costIf?: { if: Condition; cost: number };
  target: CardTarget;
  effects: Effect[];
  keywords?: Keyword[];
  description?: string;
  sprite?: string;
  /** Versão melhorada, que o motor registra como a carta `<id>+`. */
  upgrade?: CardUpgrade;
  /** Preenchido nas cartas `<id>+` geradas: id da carta base. */
  upgradeOf?: string;
  /** Se existir, só esse personagem encontra a carta nas recompensas. Sem ele, é incolor. */
  character?: string;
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

export interface PotionDef {
  id: string;
  name: string;
  rarity: PoolRarity;
  /** Como as cartas: quem recebe os efeitos quando a poção for usada (uso em combate: etapa 6). */
  target: CardTarget;
  effects: Effect[];
  description?: string;
  sprite?: string;
}

export type EncounterKind = "normal" | "elite" | "boss";

export interface EncounterDef {
  id: string;
  enemies: string[];
  kind?: EncounterKind;
}

export type PoolRarity = "common" | "uncommon" | "rare";

export interface RunConfig {
  startingGold: number;
  /** Quantas cartas a recompensa oferece. */
  choices: number;
  /** Faixa [mín, máx] de ouro por tipo de luta. */
  gold: Record<EncounterKind, [number, number]>;
  rarityWeights: Record<EncounterKind, Record<PoolRarity, number>>;
  /** Espaços de poção do herói. */
  potionSlots: number;
  /** Chance (0 a 1) de a luta soltar uma poção. */
  potionChance: Record<EncounterKind, number>;
  potionRarityWeights: Record<PoolRarity, number>;
  /** Sequência provisória de lutas, até existir o mapa. */
  fightOrder: string[];
}

export interface Content {
  cards: Record<string, CardDef>;
  enemies: Record<string, EnemyDef>;
  characters: Record<string, CharacterDef>;
  encounters: Record<string, EncounterDef>;
  potions: Record<string, PotionDef>;
  run: RunConfig;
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
  /** Poderes já jogados nesta luta. */
  powerPile: CardInstance[];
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
  | { type: "power"; card: CardInstance }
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
  | {
      type: "damage"; source: EntityRef; target: EntityRef; amount: number; hits?: number;
      /** Soma `scaleBlock` × o bloqueio do atacante, na hora da execução. */
      scaleBlock?: number;
      /** Dano direto (ex.: Espinhos): ignora Força/Fraco/Vulnerável e não dispara "dano recebido". */
      raw?: boolean;
    }
  | { type: "loseHp"; target: EntityRef; amount: number }
  | { type: "gainBlock"; target: EntityRef; amount: number; per?: "hand" | "block" }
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
