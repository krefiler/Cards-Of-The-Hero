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
        /** Dano direto: ignora Força/Fraco/Vulnerável e não dispara "dano recebido" (o bloqueio ainda absorve). */
        raw?: boolean;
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
    /** Cria `count` cópias da carta (ex.: Queimadura) no jogador. `drawPile` embaralha na pilha de compra. */
    | { type: "addCard"; card: string; count: number; to: "drawPile" | "discardPile" | "hand" }
    /** Cura quem age: `amount` fixo ou `percent` da vida máxima (arredondado para baixo). Nunca passa do máximo. */
    | { type: "heal"; amount?: number; percent?: number }
    /** Ouro ganho (só relíquias): vai para a run quando a luta termina. */
    | { type: "gainGold"; amount: number }
  );

export type Keyword = "exhaust" | "ethereal" | "innate" | "retain" | "unplayable";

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
  /**
   * Poder: efeito que dura a luta toda; depois de jogada a carta sai do jogo até a luta acabar.
   * Estado: carta ruim criada na luta (some no fim dela).
   */
  type: "attack" | "skill" | "power" | "status";
  rarity: "basic" | "common" | "uncommon" | "rare";
  cost: number;
  /** Custo alternativo quando a condição é verdadeira (só condições sobre o próprio herói). */
  costIf?: { if: Condition; cost: number };
  target: CardTarget;
  effects: Effect[];
  /** Efeitos (sobre o próprio herói) se a carta ainda estiver na mão ao fim do turno. */
  onTurnEndInHand?: Effect[];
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
  /** `intro` toca uma vez, no começo da luta (ou da fase), antes de `order` entrar em ciclo. */
  | { type: "cycle"; order: string[]; intro?: string[] }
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
  /** Fases: quando a vida cai abaixo de `whenHpBelow` (fração), o comportamento troca e a nova intenção é anunciada. */
  phases?: { whenHpBelow: number; behavior: EnemyBehavior }[];
  /** Foge da luta se estiver sozinho e com vida abaixo desta fração. */
  flee?: { hpBelow: number };
  sprite?: string;
}

export interface CharacterDef {
  id: string;
  name: string;
  maxHp: number;
  maxEnergy: number;
  handSize: number;
  starterDeck: string[];
  /** Relíquia com que o personagem começa a run. */
  startingRelic?: string;
  sprite?: string;
}

/** Quando a relíquia dispara: os ganchos do combate, mais `rest` (descansar na fogueira, na run). */
export type RelicHook =
  | "combatStart" | "combatEnd" | "turnStart" | "cardPlayed" | "enemyDefeated" | "shuffle" | "rest";

export interface RelicTrigger {
  on: RelicHook;
  /** Só dispara neste turno do combate (1 = o primeiro). Vale para `turnStart`. */
  turn?: number;
  /** Só dispara ao jogar uma carta deste tipo. Vale para `cardPlayed`. */
  cardType?: CardDef["type"];
  /** `combat`: no máximo uma vez por combate. */
  once?: "combat";
  /**
   * Efeitos sobre o herói (`cardPlayed`: o dano vai para o alvo da carta).
   * `rest` só aceita `heal` e `gainGold`.
   */
  effects: Effect[];
}

export type RelicRarity = "starter" | "common" | "uncommon" | "rare";

/** Relíquia: passiva, só dados. Uma relíquia nova não exige código novo. */
export interface RelicDef {
  id: string;
  name: string;
  rarity: RelicRarity;
  triggers: RelicTrigger[];
  description?: string;
  sprite?: string;
}

export interface PotionDef {
  id: string;
  name: string;
  rarity: PoolRarity;
  /** Como as cartas: quem recebe os efeitos quando a poção é usada em combate (sem custo de energia). */
  target: CardTarget;
  effects: Effect[];
  description?: string;
  sprite?: string;
}

export type EncounterKind = "normal" | "elite" | "boss";

export interface EncounterDef {
  id: string;
  enemies: string[];
}

/** Regras e conteúdo do mapa de um ato. */
export interface ActConfig {
  floors: number;
  minRooms: number;
  maxRooms: number;
  /** Andar que é sempre fogueira (o anterior ao chefe). */
  restFloor: number;
  eliteFromFloor: number;
  maxElites: number;
  /** Fogueiras mínimas, além da anterior ao chefe, sorteadas entre os andares [de, até]. */
  minRests: number;
  restFloors: [number, number];
  easyFloors: [number, number];
  hardFloors: [number, number];
  easy: string[];
  hard: string[];
  elites: string[];
  boss: string;
  /** Fração da vida máxima recuperada ao descansar. */
  campfireHeal: number;
  /** Lojas do mapa: a partir de `fromFloor`, entre `min` e `max` por mapa. */
  shops: { fromFloor: number; min: number; max: number };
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
  /** Pesos de raridade das relíquias sorteadas (elite e loja). */
  relicRarityWeights: { elite: Record<PoolRarity, number>; shop: Record<PoolRarity, number> };
  shop: ShopConfig;
}

/** Estoque e preços da loja. Os preços são sorteados dentro das faixas [mín, máx]. */
export interface ShopConfig {
  cards: Record<PoolRarity, number>;
  cardPrice: Record<PoolRarity, [number, number]>;
  relics: number;
  relicPrice: Record<PoolRarity, [number, number]>;
  potions: number;
  potionPrice: [number, number];
  /** Preço de remover uma carta e quanto ele sobe a cada remoção na run. */
  removeBase: number;
  removeStep: number;
}

export interface Content {
  cards: Record<string, CardDef>;
  enemies: Record<string, EnemyDef>;
  characters: Record<string, CharacterDef>;
  encounters: Record<string, EncounterDef>;
  potions: Record<string, PotionDef>;
  relics: Record<string, RelicDef>;
  act: ActConfig;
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
  /** Fase atual (0 = a primeira) e quantas ações já tinham sido executadas quando ela começou. */
  phase: number;
  phaseStart: number;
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
  /** Relíquias do herói, em ordem de aquisição. */
  relics: string[];
  /** Gatilhos `once: "combat"` já disparados, como `<relíquia>:<índice do gatilho>`. */
  relicUsed: string[];
  /** Poções carregadas (uso único); o que sobra volta para a run. */
  potions: string[];
  /** Ouro ganho por relíquias nesta luta; a run soma ao terminar. */
  goldGained: number;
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
  | { type: "addCard"; card: CardInstance; pile: "drawPile" | "discardPile" | "hand" }
  | { type: "heal"; target: EntityRef; amount: number; hp: number }
  | { type: "gold"; amount: number; total: number }
  /** Uma relíquia disparou. */
  | { type: "relic"; relic: string }
  /** Uma poção foi usada; `slot` é o espaço de onde saiu. */
  | { type: "potion"; slot: number; potion: string; targetIndex?: number }
  | { type: "flee"; enemy: number }
  | { type: "phase"; enemy: number; phase: number }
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
  | { type: "addCard"; card: string; count: number; to: "drawPile" | "discardPile" | "hand" }
  | { type: "heal"; target: EntityRef; amount?: number; percent?: number }
  | { type: "gainGold"; amount: number }
  | { type: "cardResolved"; card: CardInstance }
  | { type: "startPlayerTurn" }
  | { type: "endPlayerTurn" }
  | { type: "startEnemyTurn"; enemy: number }
  | { type: "enemyAct"; enemy: number }
  | { type: "endEnemyTurn"; enemy: number };

export type Action =
  | { type: "playCard"; handIndex: number; targetIndex?: number }
  | { type: "usePotion"; slot: number; targetIndex?: number }
  | { type: "endTurn" };

export interface StepResult {
  state: CombatState;
  events: CombatEvent[];
}
