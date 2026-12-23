// Tipos do motor de combate. Nada aqui depende de tela, DOM ou canvas.

/** Condição avaliada quando a carta é jogada. */
export type Condition =
  /** Vida do herói abaixo de 50%. */
  | { type: "hpBelowHalf" }
  /** Quem joga (`self`) ou o alvo da carta (`target`) tem o status (contador > 0). */
  | { type: "hasStatus"; who: "self" | "target"; status: string; /** Contador mínimo (padrão 1). */ min?: number }
  /** O alvo é um inimigo que anunciou um ataque para o próximo turno. */
  | { type: "intendsAttack" }
  /** O Combo do turno, antes da carta que está sendo jogada, é `min` ou mais. */
  | { type: "combo"; min: number }
  /** A Fase da Lua do herói (Bruxa Astral) é `fase` (ou, com `not`, é outra). Sem Fases da Lua na luta, é falsa. */
  | { type: "fase"; fase: "crescente" | "cheia" | "minguante"; not?: boolean }
  /** A Instabilidade do herói (Alquimista Errante) é `min` ou mais, medida antes da carta que está sendo jogada ("Volátil:"). */
  | { type: "instability"; min: number }
  /** As Almas do herói (Necromante) são `min` ou mais, medidas antes da carta que está sendo jogada ("Almas X:"). */
  | { type: "souls"; min: number }
  /** Emboscada (Assassino): a carta em jogo consumiu Sombra ao ser jogada ("Emboscada:"). */
  | { type: "ambush" }
  /** O alvo da carta está com menos da metade da vida. */
  | { type: "targetHpBelowHalf" };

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
        /** Soma `mult` × o contador do status no alvo, medido na hora de causar o dano (ex.: Combustão). */
        scaleTargetStatus?: { status: string; mult: number };
        /** Cada golpe que acerta aplica este status ao alvo (Cadeia de Raios aplica 1 Choque por golpe). */
        aplica?: { status: string; amount: number };
        /** Cada golpe vai para um inimigo vivo sorteado (com o aleatório da luta). */
        random?: boolean;
        /** Com `random`: o golpe vai para o inimigo vivo com mais Marca (empate sorteia; sem Marca em ninguém, sorteia entre todos). */
        porMarca?: boolean;
        /** Com `others`: só os outros inimigos que têm Marca recebem o estilhaço. */
        outrosMarcados?: boolean;
        /** Dano extra quando a condição é verdadeira para o alvo. */
        bonus?: { amount: number; if: Condition };
        /** Soma `mult` × o Combo do turno (medido antes desta carta) ao dano. */
        perCombo?: number;
        /** Soma `mult` × as cartas jogadas neste turno (esta inclusive) ao dano. */
        perCardPlayed?: number;
        /** Teto de cartas contadas por `perCardPlayed` (ex.: 10: da 11ª carta em diante o dano não cresce). */
        perCardPlayedMax?: number;
        /** Soma `mult` × o contador do status de quem ataca, medido na hora de causar o dano (ex.: Carga Arcana). */
        scaleSelfStatus?: { status: string; mult: number };
        /** Além do alvo, cada outro inimigo vivo recebe esta fração (0 a 1) do dano, arredondada para baixo. */
        others?: number;
        /** Soma `mult` × a Instabilidade do herói (medida antes da carta) ao dano. */
        perInstability?: number;
        /** Se este golpe matar o alvo, cada outro inimigo vivo recebe esta quantidade de dano (Reação em Cadeia). */
        onKillOthers?: number;
        /** Soma `mult` × os aliados vivos do herói (medidos antes da carta) ao dano. */
        perAlly?: number;
        /** Soma `mult` × a soma do ataque dos aliados vivos (medida antes da carta) ao dano. */
        perAllyAttack?: number;
        /** Só ações de inimigo: o ataque acerta o herói e todos os aliados (sem Provocação). */
        area?: boolean;
        /** Soma `mult` × as Almas do herói (medidas antes da carta) ao dano. */
        perSoul?: number;
        /** Se este golpe matar o alvo, o herói ganha esta quantidade de Almas (Colher Alma). */
        onKillSouls?: number;
        /** Se este golpe matar o alvo, o herói ganha esta energia (Execução). */
        onKillEnergy?: number;
        /** Soma `mult` × o dano de ataque que o herói recebeu no último turno inimigo (Guerreiro: Vingança), medido antes da carta. */
        perUltimoDano?: number;
        /** O herói ganha bloqueio igual ao dano causado por este golpe (Guerreiro: Investida). */
        blockFromDamage?: boolean;
      }
    /** Gasta `amount` do status de quem age (ou todo ele, com `all`): "Fúria X:" e "gaste toda a Fúria" (Guerreiro). */
    | { type: "spendStatus"; status: string; amount?: number; all?: boolean }
    /** Repete `times` vezes os efeitos de dentro ("Duas vezes: cause 3 de dano e aplique 1 Sangramento"). */
    | { type: "repeat"; times: number; effects: Effect[] }
    /** Cada alvo perde agora vida igual ao próprio Sangramento (ignora o bloqueio). */
    | { type: "bleedBurst" }
    /** `per`: o ganho é `amount` × (cartas na mão | bloqueio atual), medido na hora. */
    | { type: "block"; amount: number; per?: "hand" | "block" | "retained" | "instability" | "ally" | "armor" }
    | { type: "draw"; amount: number }
    | { type: "gainEnergy"; amount: number }
    /** Perde vida direto, ignorando o bloqueio. */
    | { type: "loseHp"; amount: number }
    /**
     * `to: "target"` (padrão) aplica no alvo da carta (ou no jogador, se o ator for um inimigo);
     * `to: "self"` aplica em quem está agindo; `to: "allEnemies"` em todos os inimigos vivos, `to: "otherEnemies"` em todos
     * menos o alvo da carta e `to: "randomEnemy"` em um inimigo vivo sorteado (só cartas e poções).
     */
    | { type: "applyStatus"; status: string; amount: number; to?: "target" | "self" | "allEnemies" | "otherEnemies" | "randomEnemy" }
    /** Remove por completo os status citados de quem age (ou do alvo, com `to: "target"`). */
    | { type: "removeStatus"; statuses: string[]; to?: "target" | "self" }
    /** Soma ao alvo o contador que ele já tem do status (dobra). */
    | { type: "doubleStatus"; status: string }
    /** O jogador escolhe `count` cartas da mão para descartar (todas, se tiver menos que isso). */
    | { type: "discard"; count: number }
    /** Cria `count` cópias da carta (ex.: Queimadura) no jogador. `drawPile` embaralha na pilha de compra. */
    | { type: "addCard"; card: string; count: number; to: "drawPile" | "discardPile" | "hand"; /** A carta custa 0 até o fim do turno. */ free?: boolean }
    /** Soma `amount` à Instabilidade do herói (Alquimista Errante); ao chegar no limite, Detona. */
    | { type: "gainInstability"; amount: number }
    /** Zera a Instabilidade sem Detonar ("gaste toda a Instabilidade"). */
    | { type: "spendInstability" }
    /** "Detone agora": causa `perPoint` de dano a todos os inimigos por ponto de Instabilidade e zera (dispara "ao Detonar"). */
    | { type: "detonate"; perPoint: number }
    /** Soma `amount` às Almas do herói (Necromante). */
    | { type: "gainSouls"; amount: number }
    /** Gasta `amount` Almas (ou todas, com `all`). Costuma vir com a condição "souls" para só gastar quando há Almas suficientes. */
    | { type: "spendSouls"; amount?: number; all?: boolean }
    /**
     * Sacrifica um aliado do herói (o escolhido ao jogar a carta; sem escolha, o único em campo) ou todos, com `all`: o aliado sai do campo,
     * vira Alma e dispara "ao sacrificar". Uma carta com este efeito (sem condição) só pode ser jogada com aliado em campo.
     */
    | { type: "sacrifice"; all?: boolean }
    /** Remove `count` efeitos negativos do herói. */
    | { type: "cleanse"; count: number }
    /** Invoca `count` aliados do tipo `ally` (Sistema de Aliados). `hp` soma vida ao aliado; `ifRoom`: só se houver espaço no campo. */
    | { type: "summonAlly"; ally: string; count?: number; hp?: number; ifRoom?: boolean }
    /** Todos os aliados ganham `hp` de vida (máxima e atual) e `attack` de ataque. */
    | { type: "buffAllies"; hp: number; attack: number }
    /** Cresce um aliado (o que mais tem a crescer), ou todos com `all`. */
    | { type: "growAllies"; all?: boolean }
    /** Cura `amount` de vida de cada aliado. */
    | { type: "healAllies"; amount: number }
    /** Os aliados atacam agora (como no fim do turno). */
    | { type: "alliesAttack" }
    /** Soma `amount` ao Combo do turno (o contador que sobe 1 a cada carta jogada). */
    | { type: "gainCombo"; amount: number }
    /** Avança a Fase da Lua `times` vezes (padrão 1): Crescente → Cheia → Minguante → Crescente. */
    | { type: "advancePhase"; times?: number }
    /** Cura quem age: `amount` fixo ou `percent` da vida máxima (arredondado para baixo). Nunca passa do máximo. */
    | { type: "heal"; amount?: number; percent?: number; /** Cura `perSoul` × as Almas (medidas antes da carta). */ perSoul?: number }
    /** Ouro ganho (só relíquias): vai para a run quando a luta termina. */
    | { type: "gainGold"; amount: number }
    /** Vida máxima (e atual) a mais, na run: só no gancho `pickup` das relíquias. */
    | { type: "gainMaxHp"; amount: number }
    /**
     * Invoca `count` inimigos `enemy` (só ações de inimigo). Não passa de `max` vivos desse tipo
     * nem de `MAX_ENEMIES` inimigos na luta.
     */
    | { type: "summon"; enemy: string; count: number; max: number }
  );

export type Keyword = "exhaust" | "ethereal" | "innate" | "retain" | "unplayable" | "potion";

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
  /** Como o golpe fere (som e faísca); as cartas de dano têm sempre. */
  tipoDano?: TipoDano;
  name: string;
  /**
   * Poder: efeito que dura a luta toda; depois de jogada a carta sai do jogo até a luta acabar.
   * Estado: carta ruim criada na luta (some no fim dela).
   * Maldição: carta ruim que entra no baralho da run e só sai removendo (loja ou evento).
   */
  type: "attack" | "skill" | "power" | "status" | "curse";
  rarity: "basic" | "common" | "uncommon" | "rare";
  cost: number;
  /** Custo alternativo quando a condição é verdadeira (só condições sobre o próprio herói). */
  costIf?: { if: Condition; cost: number };
  target: CardTarget;
  effects: Effect[];
  /** Efeitos (sobre o próprio herói) se a carta ainda estiver na mão ao fim do turno. */
  onTurnEndInHand?: Effect[];
  /** Efeitos (sobre o próprio herói) quando a carta é comprada para a mão. */
  onDraw?: Effect[];
  keywords?: Keyword[];
  description?: string;
  sprite?: string;
  /** Versão melhorada, que o motor registra como a carta `<id>+`. */
  upgrade?: CardUpgrade;
  /** Preenchido nas cartas `<id>+` geradas: id da carta base. */
  upgradeOf?: string;
  /** Se existir, só esse personagem encontra a carta nas recompensas. Sem ele, é incolor. */
  character?: string;
  /** Nome do efeito visual do herói (da biblioteca de efeitos dele) que a carta dispara sobre o alvo, se não for o padrão. */
  efeito?: string;
  /** Efeito visual que cai sobre todos os inimigos vivos além do `efeito` (Era Glacial: a barreira no herói e o gelo neles). */
  efeitoAlvos?: string;
  /** Dica visual para a tela: como o herói anima esta carta (sem ela, a tela decide pelo tipo e pelos efeitos). */
  animacao?: "ataque" | "estocada" | "defesa" | "buff" | "habilidade" | "investida" | "dimensional";
}

/** O jeito de o golpe ferir (escolhe o som, a faísca e a cor): o dado `tipoDano` das cartas, das ações de inimigos e dos aliados. */
export const TIPOS_DANO = ["lamina", "contundente", "perfurante", "fogo", "gelo", "raio", "natureza", "sombra", "sangue", "alquimia", "arcano", "veneno", "mordida"] as const;
export type TipoDano = (typeof TIPOS_DANO)[number];

export interface EnemyActionDef {
  tipoDano?: TipoDano;
  id: string;
  intent: "attack" | "defend" | "buff" | "debuff";
  /** Em ações de inimigo: `damage` atinge o jogador e `block` protege o próprio inimigo. */
  effects: Effect[];
  /** Texto da intenção quando a ação não tem efeito para mostrar (ex.: "prepara um golpe"). */
  text?: string;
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
  /** Ato de origem (padrão 1). Em um ato mais adiante, o inimigo reaproveitado ganha a escala por ato. */
  act?: number;
  maxHp: number;
  actions: EnemyActionDef[];
  behavior: EnemyBehavior;
  /** Fases: quando a vida cai abaixo de `whenHpBelow` (fração), o comportamento troca e a nova intenção é anunciada. */
  phases?: { whenHpBelow: number; behavior: EnemyBehavior }[];
  /** Foge da luta se estiver sozinho e com vida abaixo desta fração. */
  flee?: { hpBelow: number };
  sprite?: string;
}

/** Tipo de aliado (Sistema de Aliados): só dados. */
export interface AllyDef {
  tipoDano?: TipoDano;
  id: string;
  name: string;
  maxHp: number;
  attack: number;
  /** Os ataques inimigos de alvo único vão neste aliado antes do herói. */
  taunt?: boolean;
  /** Quem o ataca leva este dano direto de volta. */
  thorns?: number;
  /** Cor da forma simples (#rrggbb) enquanto não há arte. */
  cor?: string;
  /** Some sozinho depois de tantos turnos do jogador (sem dar Alma). */
  temporary?: number;
  /** O ataque do aliado ignora o bloqueio do alvo. */
  ignoresBlock?: boolean;
  /** Não cresce no início do turno (o crescimento é só do Guardião) nem é fortalecido com o campo cheio. */
  noGrowth?: boolean;
  description?: string;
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
  /** Vidas máximas base de versões anteriores: uma run salva antes da mudança continua válida ao carregar. */
  vidasAnteriores?: number[];
  sprite?: string;
  /** O herói joga com Fases da Lua (Bruxa Astral): a luta começa na Crescente. */
  fasesDaLua?: boolean;
  /** O herói joga com Instabilidade e Detonação (Alquimista Errante): a luta começa com 0. */
  instabilidade?: boolean;
  /** O herói joga com Almas e Sacrifício (Necromante): a luta começa com 0 Almas. */
  almas?: boolean;
  /** O herói joga com Fúria e Armadura (Guerreiro): o dano de ataque que o bloqueio e a Armadura absorvem vira Fúria. */
  furia?: boolean;
  /** O herói joga com Marca e Mira (Elfa): a tela mostra o contador de Mira. */
  mira?: boolean;
  /** O herói joga com Ressonância (Maga): cada reação elemental dá 2, e a tela mostra o contador. */
  ressonancia?: boolean;
  /** O herói joga com Sombra, Esquiva e Sangramento (Assassino): a tela mostra o contador de Sombra. */
  sombras?: boolean;
  /** Nome do sprite animado no catálogo da tela (`SPRITES`); sem ele, vale `sprite` ou o retângulo com o nome. */
  spriteAnimado?: string;
  /** Texto curto da classe, mostrado abaixo do card na tela de escolha do herói. */
  description?: string;
  /** A função em uma linha, na tela de escolha (ex.: "Controle e dano em área"). */
  funcao?: string;
  /** Dificuldade de jogar, de 1 a 3 (diamantes na tela de escolha). */
  dificuldade?: 1 | 2 | 3;
  /** Cor da classe (#rrggbb): o quadrado com a inicial de quem não tem arte. */
  cor?: string;
}

/** Quando a relíquia dispara: os ganchos do combate, mais `rest` (descansar na fogueira, na run). */
export type RelicHook =
  | "combatStart" | "combatEnd" | "turnStart" | "cardPlayed" | "enemyDefeated" | "shuffle" | "rest" | "reaction" | "attackHit" | "fullMoon"
  /** Usar uma poção no combate. */
  | "potionUsed"
  /** Sacrificar um aliado (Necromante). */
  | "sacrifice"
  /** Na run, ao pegar a relíquia (uma vez só): aceita só `gainMaxHp`. */
  | "pickup"
  /** O herói perdeu vida (golpe que passou do bloqueio ou perda direta). */
  | "hpLost";

export interface RelicTrigger {
  on: RelicHook;
  /** Só dispara neste turno do combate (1 = o primeiro). Vale para `turnStart`. */
  turn?: number;
  /** Só dispara ao jogar uma carta deste tipo. Vale para `cardPlayed`. */
  cardType?: CardDef["type"];
  /** `combat`: no máximo uma vez por combate. */
  once?: "combat";
  /**
   * Quantas vezes o gatilho pode disparar por turno e/ou por combate. Obrigatório (ou `once`/`cardNumber`) quando um gancho que
   * se repete no mesmo turno dá recurso (energia, compra, Força, Almas, Combo, aliados): é o que impede combos sem fim.
   */
  limit?: { turn?: number; combat?: number };
  /** Só dispara se o alvo atingido tinha este status (antes do golpe). Vale para `attackHit`. */
  targetStatus?: string;
  /** Só dispara em lutas deste tipo (normal, elite ou chefe). Vale para os ganchos de combate. */
  encounter?: EncounterKind;
  /** Só dispara na N-ésima carta jogada no turno (1 = a primeira). Vale para `cardPlayed`. */
  cardNumber?: number;
  /**
   * Efeitos sobre o herói (`cardPlayed`: o dano vai para o alvo da carta).
   * `rest` só aceita `heal` e `gainGold`.
   */
  effects: Effect[];
}

/** `boss`: só sai na recompensa de chefe (nunca em elite, loja, baú ou evento). */
export type RelicRarity = "starter" | "common" | "uncommon" | "rare" | "boss";

/** Relíquia: passiva, só dados. Uma relíquia nova não exige código novo. */
export interface RelicDef {
  id: string;
  name: string;
  rarity: RelicRarity;
  /** Relíquia de classe: só aparece nas runs deste personagem. */
  character?: string;
  triggers: RelicTrigger[];
  /** Modificadores de run que valem enquanto a relíquia estiver na run (ex.: desconto na loja, reviver). */
  modifiers?: Modifier[];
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

/** Faixa de salas de um tipo por mapa, a partir de um andar. */
export interface RoomRule {
  fromFloor: number;
  min: number;
  max: number;
}

/** Regras e conteúdo de um ato: mapa, inimigos, elites, chefe, eventos e recompensas. */
export interface ActConfig {
  name: string;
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
  shops: RoomRule;
  /** Salas de evento (?). */
  eventRooms: RoomRule;
  /** Eventos que este ato sorteia. */
  eventPool: string[];
  /** Salas de tesouro. */
  treasure: RoomRule;
  /** Faixa [mín, máx] de ouro por tipo de luta neste ato. */
  gold: Record<EncounterKind, [number, number]>;
}

// ---- Eventos ----

/** Efeito de uma escolha de evento. Alguns pedem uma decisão do jogador (remover, melhorar, escolher carta). */
export type EventEffect =
  /** Ganha ouro (positivo) ou paga (negativo). */
  | { type: "gold"; amount: number }
  /** Perde vida, sem matar: o evento deixa pelo menos 1. */
  | { type: "loseHp"; amount: number }
  | { type: "heal"; percent: number }
  /** Recebe a carta (ex.: uma maldição). */
  | { type: "addCard"; card: string }
  /** O jogador escolhe `count` cartas do baralho para remover. */
  | { type: "removeCard"; count: number }
  /** O jogador escolhe 1 carta do baralho para melhorar. */
  | { type: "upgradeCard" }
  /** Recebe 1 carta aleatória da raridade. */
  | { type: "randomCard"; rarity: PoolRarity }
  /** O jogador escolhe 1 entre `count` cartas sorteadas. */
  | { type: "pickCard"; count: number }
  /** Recebe 1 relíquia aleatória da raridade (que ainda não tem). */
  | { type: "relic"; rarity: PoolRarity }
  /** Recebe 1 poção aleatória. */
  | { type: "potion" }
  /** Vida máxima: +`amount` (e a vida atual sobe junto). */
  | { type: "maxHp"; amount: number }
  /** Prepara o próximo combate: um aliado inicial, dano no inimigo de menos vida e/ou cartas a mais no 1º turno. */
  | { type: "nextCombat"; ally?: string; damageLowest?: number; draw?: number }
  /** Sorteio: com chance `p` aplica `then`, senão `else`. */
  | { type: "chance"; p: number; then: EventEffect[]; else?: EventEffect[] }
  /** Luta: o combate `encounter`, com `gold` de ouro fixo e `extraCards` cartas a mais na recompensa. */
  | { type: "fight"; encounter: string; gold: number; extraCards: number };

export interface EventOption {
  /** Nome da escolha (o que aparece no botão). */
  text: string;
  /** Custo e benefício, por extenso. */
  description: string;
  effects: EventEffect[];
}

export interface EventDef {
  id: string;
  name: string;
  /** Uma linha sobre o que o evento oferece (dica na tela de Feitos do Herói). */
  resumo?: string;
  text: string;
  options: EventOption[];
  /** Evento de prenúncio: o ato em que aparece e o herói que ele anuncia (enquanto o herói está bloqueado, tem prioridade). */
  ato?: number;
  heroi?: string;
}

/**
 * Reação elemental: quando um status de elemento é aplicado a um alvo que já tem outro, os dois somem e os
 * `effects` acontecem (sobre o alvo, ou sobre todos os inimigos). O dano das reações costuma ser direto (`raw`).
 */
export interface ReactionDef {
  id: string;
  name: string;
  /** Os dois elementos que reagem (em qualquer ordem). */
  elements: [string, string];
  target: "target" | "allEnemies";
  effects: Effect[];
  /** O dano soma os contadores dos dois elementos consumidos (reação proporcional da Maga). */
  somaContadores?: boolean;
}

export type PoolRarity = "common" | "uncommon" | "rare";

export interface RunConfig {
  startingGold: number;
  /** Quantas cartas a recompensa oferece. */
  choices: number;
  rarityWeights: Record<EncounterKind, Record<PoolRarity, number>>;
  /** Espaços de poção do herói. */
  potionSlots: number;
  /** Chance (0 a 1) de a luta soltar uma poção. */
  potionChance: Record<EncounterKind, number>;
  potionRarityWeights: Record<PoolRarity, number>;
  /** Pesos de raridade das relíquias sorteadas (elite e loja). */
  relicRarityWeights: { elite: Record<PoolRarity, number>; shop: Record<PoolRarity, number> };
  /**
   * Relíquia de elite: as primeiras `guaranteedPerAct` elites vencidas em cada ato sempre oferecem uma; as seguintes, com chance `chance` (0 a 1).
   * Sem o campo, toda elite oferece.
   */
  eliteRelic?: { guaranteedPerAct: number; chance: number };
  /**
   * Dificuldade base (vale desde a Ascensão 0): multiplicadores de vida e de dano dos inimigos por tipo de luta. Acumulam com a escala por ato
   * e com a Ascensão. Sem o campo, 1.
   */
  enemyScale?: { hp: Record<EncounterKind, number>; damage: Record<EncounterKind, number> };
  shop: ShopConfig;
  /** Fração da vida máxima curada ao vencer o chefe de um ato (a passagem para o próximo). */
  actHeal: number;
  /** O baú: `goldChance` de dar ouro (faixa `gold`), senão uma relíquia da raridade `relicRarity`. */
  treasure: { goldChance: number; gold: [number, number]; relicRarity: PoolRarity };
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
  events: Record<string, EventDef>;
  reactions: Record<string, ReactionDef>;
  /** Tipos de aliado (vazio nos conteúdos sem aliados). */
  allies: Record<string, AllyDef>;
  /** Atos em ordem: `acts[0]` é o ato 1. */
  acts: ActConfig[];
  run: RunConfig;
  /** Níveis de Ascensão em ordem: `ascension[0]` é o nível 1. Cada nível só lista a regra nova; os anteriores valem junto. */
  ascension: AscensionLevel[];
  /** Marcos de desbloqueio (condição + recompensa). */
  unlocks: UnlockDef[];
  /** XP, nível, talentos e Santuário do Herói (melhorias entre runs). */
  progression: ProgressionConfig;
}

// ---- Melhorias entre runs (dados) ----

/**
 * Um bônus aplicado quando a run começa (ou a cada combate). Os de talentos e do Santuário do Herói ganham o `amount` multiplicado
 * pelo nível comprado. A run guarda a lista já expandida em `RunState.modifiers`.
 */
export type Modifier =
  /** Vida máxima extra (a soma de todos limitada por `ProgressionConfig.hpBonusCap`). */
  | { type: "maxHp"; amount: number }
  /** Ouro inicial. */
  | { type: "gold"; amount: number }
  /** Espaços de poção. */
  | { type: "potionSlots"; amount: number }
  /** Soma à fração de vida que a fogueira cura. */
  | { type: "campfireHeal"; amount: number }
  /** Desconto (fração) nos preços da loja. */
  | { type: "shopDiscount"; amount: number }
  /** Soma à chance (fração) de carta rara nas recompensas. */
  | { type: "rareChance"; amount: number }
  /** Uma vez por run, ao chegar a 0 de vida, volta com esta fração da vida máxima. */
  | { type: "revive"; amount: number }
  /** A carta (e a melhorada) causa `amount` de dano a mais em cada golpe. */
  | { type: "cardDamage"; card: string; amount: number }
  | { type: "cardBlock"; card: string; amount: number }
  /** A carta aplica `amount` a mais dos status que aplica (só `status`, se dado). */
  | { type: "cardStatus"; card: string; amount: number; status?: string }
  /** Soma `amount` ao valor dos efeitos da relíquia (cura, compra de cartas, bloqueio...); com `effect`, só aos desse tipo (ex.: gainCombo). */
  | { type: "relicAmount"; relic: string; amount: number; effect?: Effect["type"] }
  /** Quando a relíquia dispara, o herói também compra `amount` carta(s). */
  | { type: "relicDraw"; relic: string; amount: number }
  /** O primeiro ataque de cada combate dá `amount` de Combo a mais. */
  | { type: "firstAttackCombo"; amount: number }
  /** A primeira vez em cada combate que uma carta avança a fase da lua, compra `amount` carta(s). */
  | { type: "firstPhaseDraw"; amount: number }
  /** A primeira Poção (carta com a palavra Poção) de cada combate aplica `amount` de Veneno a mais. */
  | { type: "firstPotionPoison"; amount: number }
  /** O primeiro aliado invocado em cada combate cresce `amount` vez(es) na hora. */
  | { type: "firstAllyGrowth"; amount: number }
  /** O primeiro sacrifício de cada combate também compra `amount` carta(s) (Primeiro Ritual). */
  | { type: "firstSacrificeDraw"; amount: number }
  /** Começa cada combate com este bloqueio. */
  | { type: "combatBlock"; amount: number }
  /** A primeira aplicação do status (ou de qualquer status elemental) em cada combate soma `amount`. */
  | { type: "firstStatusBonus"; amount: number; status?: string; element?: boolean }
  /** Começa a run com `amount` cópias da carta no baralho. */
  | { type: "startCard"; card: string; amount: number }
  /** No início da run, o jogador escolhe 1 entre `choices` cartas da raridade (do pool do personagem). */
  | { type: "heritage"; rarity: PoolRarity; choices: number }
  /** Talento da árvore nova que o motor lê pelo `id` (ex.: "medula-densa"); o `amount` vale por nível comprado. */
  | { type: "talent"; id: string; amount: number }
  /** A carta (e a melhorada) ganha este efeito a mais no fim dos efeitos dela. */
  | { type: "cardAppend"; card: string; effect: Effect }
  /** Quando a relíquia dispara, invoca `amount` aliado(s) a mais com os `summonAlly` dela. */
  | { type: "relicSummon"; relic: string; amount: number }
  /** Cartas de Sangue (efeito `loseHp`) cobram `amount` de vida a menos. */
  | { type: "bloodDiscount"; amount: number }
  /** A carta (por id base, ou toda carta com a palavra-chave) custa `amount` a menos (nunca abaixo de 0); com `fase`, só nessa fase da lua; com `once: "combat"`, só a 1ª vez em cada combate. */
  | { type: "cardCost"; card?: string; keyword?: string; amount: number; fase?: "crescente" | "cheia" | "minguante"; once?: "combat" }
  /** Baixa em `amount` o mínimo das condições `condition` (Combo N+, Instabilidade N+, ou status N+ com `status`) da carta (ou de todas, sem `card`). */
  | { type: "conditionShift"; condition: "combo" | "instability" | "hasStatus"; card?: string; status?: string; amount: number }
  /** Soma `amount` ao valor "por ponto" da carta (dano por Combo, por carta jogada, por ponto de Instabilidade da Detonação, bloqueio por Instabilidade). */
  | { type: "cardPerPoint"; card: string; amount: number }
  /** Começa cada combate com `amount` do status no herói. */
  | { type: "combatStatus"; status: string; amount: number };

export interface TalentDef {
  id: string;
  character: string;
  name: string;
  description: string;
  /** Pontos de Talento por nível (o tamanho da lista é o nível máximo). */
  costs: number[];
  effects: Modifier[];
  /** Árvore nova: o ramo (`"tronco"` ou o id de um ramo de `ProgressionConfig.trees`), o andar (1 a 7; 0 no tronco) e a posição (0 ou 1) entre as 2 opções. */
  branch?: string;
  floor?: number;
  slot?: number;
  /** Símbolo do nó na árvore: `simb_*` (andares 0 a 6) ou `final_<ramo>` (andar 7). A arte vem de `public/assets/hud/arvore/`. */
  icon?: string;
}

/** Uma árvore de talentos nova (tronco + ramos de 7 andares) de um personagem; os talentos dela estão em `ProgressionConfig.talents` com `branch`. */
export interface TalentTreeDef {
  character: string;
  /** Custo de cada andar de um ramo (o 7º é o talento final: só 1 entre os ramos). */
  floorCosts: number[];
  branches: { id: string; name: string; description: string; /** Cor do ramo na tela (hex). */ color?: string }[];
}

export interface WorkshopDef {
  id: string;
  name: string;
  description: string;
  effects: Modifier[];
  /** Marco que libera cada nível (na ordem; o nível vale quantos marcos do item já foram cumpridos). Um marco por nível: o tamanho da lista é o nível máximo. */
  unlocks: WorkshopUnlock[];
}

/** Marco do Santuário: a condição (as mesmas dos desbloqueios) e, se houver, o herói que precisa cumpri-la. */
export interface WorkshopUnlock {
  condition: UnlockCondition;
  character?: string;
  description: string;
}

export interface ProgressionConfig {
  /** XP de uma run: pontos por andar vencido, elite, chefe e pela vitória; `perAscension` é o acréscimo por nível de Ascensão (1 + perAscension × Ascensão); o total desce até um múltiplo de `round`. */
  runXp: { perFloor: number; perElite: number; perBoss: number; victory: number; perAscension: number; round: number };
  /** Teto de Pontos de Talento das árvores (25: os pontos podem ir para 1, 2 ou 3 ramos), alcançado no nível máximo. */
  talentPointCap?: number;
  /** XP para ir do nível `n` ao `n+1` (índice 0 = do nível 1 ao 2). O nível máximo é o tamanho da lista + 1. */
  levelXp: number[];
  /**
   * Nível máximo que o XP leva o herói, por Ascensão da run jogada (índice = Ascensão; a última entrada vale para as seguintes).
   * Sem a lista, não há teto. Um teto igual ao nível máximo não limita nada.
   */
  ascensionLevelCap?: number[];
  /** Os bônus de vida máxima somados não passam desta fração da vida inicial. */
  hpBonusCap: number;
  talents: TalentDef[];
  workshop: WorkshopDef[];
  /** Árvores novas por personagem; quem não tem mantém os talentos soltos de `talents`. */
  trees?: TalentTreeDef[];
}

// ---- Ascensão e desbloqueios (dados) ----

/** Uma regra de Ascensão. As regras de vários níveis se combinam em `AscensionMods` (ver `ascension.ts`). */
export type AscensionModifier =
  | { type: "extraElites"; amount: number }
  | { type: "enemyHp"; kind: EncounterKind; mult: number }
  | { type: "enemyDamage"; mult: number; kind?: EncounterKind }
  /** Fração da vida máxima com que a run começa (o herói começa ferido). */
  | { type: "startHp"; mult: number }
  /** Espaços de poção a mais (negativo = a menos). */
  | { type: "potionSlots"; delta: number }
  /** Máximo de remoções de carta por visita à loja. */
  | { type: "removalsPerShop"; max: number }
  /** Soma à fração de vida curada depois do chefe de um ato (negativo = cura menos). */
  | { type: "actHeal"; delta: number }
  | { type: "startCard"; card: string }
  | { type: "goldMult"; mult: number }
  | { type: "campfireHeal"; delta: number }
  | { type: "playerMaxHp"; mult: number };

export interface AscensionLevel {
  level: number;
  name: string;
  description: string;
  modifiers: AscensionModifier[];
}

/** Gancho em que o marco é avaliado: fim de cada combate ou fim da run. */
export type UnlockHook = "combatEnd" | "runEnd";

export type UnlockCondition =
  /** (combatEnd) Derrotar o chefe do ato `act`. */
  | { type: "bossDefeated"; act: number }
  /** (combatEnd) Ter derrotado `min` elites nesta run. */
  | { type: "elitesDefeated"; min: number }
  /** (combatEnd) Ter jogado `min` cartas em um único turno neste combate. */
  | { type: "cardsInTurn"; min: number }
  /** (combatEnd) Ter provocado `min` reações neste combate. */
  | { type: "reactionsInCombat"; min: number }
  /**
   * (runEnd) Vencer a run; com `maxHpFraction`, terminando com menos que essa fração da vida; com `minGold`, com esse ouro ou mais;
   * com `minAscension`, numa Ascensão desse nível ou acima.
   */
  | { type: "runWon"; maxHpFraction?: number; minGold?: number; minAscension?: number }
  /** (runEnd) Ter vencido runs com `min` heróis diferentes, cada um numa Ascensão `minAscension` ou acima (somando as runs). */
  | { type: "runWonByHeroes"; min: number; minAscension: number }
  /** (runEnd) Ter terminado `min` runs (vitória, derrota ou abandono). */
  | { type: "runsCompleted"; min: number }
  /** (combatEnd) Derrotar um elite no ato `act`. */
  | { type: "eliteDefeated"; act: number }
  /** (combatEnd) Ter usado `min` poções nesta run. */
  | { type: "potionsInRun"; min: number }
  /** (combatEnd) Ter derrotado o chefe do ato `act` com `min` heróis diferentes (somando as runs). */
  | { type: "bossDefeatedByHeroes"; act: number; min: number }
  /** (runEnd) Ter chegado ao nível `min` com o herói `hero` (sem `hero`: com qualquer herói). O nível sai do XP. */
  | { type: "heroLevel"; min: number; hero?: string };

export type UnlockReward =
  | { type: "character" | "card" | "relic" | "event"; ids: string[] }
  /** Libera o nível de Ascensão (para o personagem da run que cumpriu o marco). */
  | { type: "ascension"; level: number };

export interface UnlockDef {
  id: string;
  name: string;
  /** O que o jogador precisa fazer (mostrado na tela de desbloqueios). */
  description: string;
  hook: UnlockHook;
  /** Versão curta da condição, para o quadradinho do herói bloqueado na grade de seleção. */
  curta?: string;
  /** Só vale para runs deste personagem. */
  character?: string;
  condition: UnlockCondition;
  reward: UnlockReward;
}

// ---- Estado (objeto simples, serializável em JSON) ----

export interface CardInstance {
  uid: number;
  id: string;
  /** Custa 0 até o fim do turno (ex.: a Poção Ácida criada por Transmutar). */
  gratis?: boolean;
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
  /** Invocado durante a luta (pode ser substituído no mesmo espaço depois de morrer). */
  summoned: boolean;
  /** Turno da luta em que entrou (invocados só agem a partir do turno seguinte). */
  spawnTurn: number;
  /** Multiplicador do dano dos ataques, da escala por ato (1 = sem escala). */
  dmgScale: number;
  /** Ação anunciada para o próximo turno do inimigo. */
  nextAction: string;
  /** Ataque de alvo único anunciado: uid do aliado sorteado como alvo (sem o campo, o alvo é o herói). Vale a Provocação por cima. */
  alvoAliado?: number;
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

/** Aliado em campo (Sistema de Aliados). A vida máxima e o ataque já incluem o crescimento. */
export interface CombatAlly {
  uid: number;
  defId: string;
  name: string;
  hp: number;
  maxHp: number;
  attack: number;
  /** Quantas vezes já cresceu (0 a 3; 3 é Adulto). */
  stage: number;
  taunt: boolean;
  thorns: number;
  statuses: Statuses;
  /** Turnos do jogador que ainda restam (aliado temporário, como o Espírito do Véu); sem o campo, fica até morrer. */
  turns?: number;
  /** O ataque ignora o bloqueio do alvo. */
  ignoresBlock?: boolean;
  /** Não cresce (aliados do Necromante). */
  noGrowth?: boolean;
  /** Ataque extra que vale só neste turno (Transfusão): sai no início do próximo. */
  tempAttack?: number;
}

export interface CombatState {
  /** Ato em que a luta acontece (escala dos inimigos reaproveitados). */
  act: number;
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
  /** Aliados do herói em campo, na ordem em que entraram (vazio nas classes que não os usam). */
  allies: CombatAlly[];
  /** Relíquias do herói, em ordem de aquisição. */
  relics: string[];
  /**
   * Gatilhos de relíquia já disparados neste combate (`once` e `limit`), como `<relíquia>:<índice do gatilho>` (mais `:t<turno>` no limite
   * por turno), e o que as relíquias já deram de energia (`#energia:t<turno>`, uma entrada por ponto) e de Força (`#forca`).
   */
  relicUsed: string[];
  /** Poções carregadas (uso único); o que sobra volta para a run. */
  potions: string[];
  /** Ouro ganho por relíquias nesta luta; a run soma ao terminar. */
  goldGained: number;
  /** Decisão do jogador que interrompeu a resolução (null quando nada espera). */
  pending: PendingChoice | null;
  /** Tipo da luta (normal, elite ou chefe): decide quais regras de Ascensão valem para os inimigos. */
  kind: EncounterKind;
  /** Nível de Ascensão da run (0 = nenhum). */
  ascension: number;
  /** Contadores da luta, lidos pelos marcos de desbloqueio. */
  stats: CombatStats;
  /** Melhorias entre runs que valem no combate (a run passa as dela; o Modo Equilibrado passa nenhuma). */
  modifiers: Modifier[];
  /** Bônus de "primeira vez no combate" já usados, como `fsb:<índice>`. */
  modsUsed: string[];
  /** Fração da vida máxima com que o herói volta se chegar a 0 (null: sem segunda chance). */
  revive: number | null;
  /** A segunda chance foi usada neste combate. */
  reviveUsed: boolean;
  /** Espaços de poção. */
  potionSlots: number;
  /** Combo do turno: sobe 1 a cada carta jogada (e com efeitos), zera no fim do turno. */
  combo: number;
  /** Fase da Lua do herói (0 Crescente, 1 Cheia, 2 Minguante); null nas classes que não usam Fases da Lua. */
  fase: number | null;
  /** Instabilidade do herói (Alquimista Errante): de 0 até o limite; null nas classes que não a usam. */
  instabilidade: number | null;
  /** Almas do herói (Necromante); sem o campo nas outras classes. */
  almas?: number;
  /** O herói é o Guerreiro: o dano de ataque absorvido pelo bloqueio e pela Armadura vira Fúria. */
  furia?: true;
  /** O herói é a Elfa: a Mira cresce com as cartas retidas no fim do turno e vira dano no próximo ataque. */
  mira?: true;
  /** Combate de quem joga com Ressonância (Maga). */
  ressonancia?: true;
  /** Gatilhos "uma vez por turno" já usados neste turno (zeram no início do turno). */
  turnUsed: string[];
  /** Contadores por combate dos talentos do Necromante (aliados invocados, Almas gastas, vida perdida por Sangue no turno...). */
  contadores?: Record<string, number>;
  /** Só durante a conversão dos efeitos de uma carta: Almas que a Fome do Véu abate do custo "Almas X". */
  almasDesconto?: number;
  /** Só durante a conversão dos efeitos de uma carta: a carta consumiu Sombra (vale a condição "ambush"). */
  emboscada?: boolean;
  /** Status gastos por um golpe (Choque) que saem do alvo quando a ação termina, se nenhuma reação os consumiu antes. */
  /** Status "gastos" por um golpe (Choque) que saem no fim da ação: `amount` é a quantidade que o golpe gastou (0 se uma reação a consumiu antes). Sem `amount` (combates salvos antes), sai tudo. */
  spent: { target: EntityRef; status: string; amount?: number }[];
}

export interface CombatStats {
  /** Cartas jogadas no turno atual e o maior valor já visto em um turno. */
  cardsThisTurn: number;
  maxCardsInTurn: number;
  /** Reações provocadas na luta. */
  reactions: number;
  /** Ataques (cartas do tipo ataque) jogados no turno atual. */
  attacksThisTurn: number;
  /** Poções usadas na luta (conta na hora em que a poção é usada). */
  potionsUsed: number;
}

/**
 * Descarte à escolha do jogador: enquanto existir, só se aceita a escolha de cartas da mão.
 * `then` guarda o que ainda faltava resolver; volta à fila quando a escolha termina.
 */
export interface PendingChoice {
  type: "discard";
  count: number;
  then: GameAction[];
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
  | { type: "damage"; target: EntityRef; amount: number; blocked: number; hpLost: number; hp: number; /** Dano que a Armadura do herói reduziu antes do bloqueio (Guerreiro). */ armored?: number; /** De onde veio, quando não é um ataque (status, carta na mão, relíquia). */ fonte?: FonteDeDano }
  | { type: "hpLoss"; target: EntityRef; amount: number; hp: number; /** Perdida por Sangramento. */ sangramento?: true; /** De onde veio (status, carta, relíquia). */ fonte?: FonteDeDano }
  /** No fim do turno, esta carta da mão vai causar o efeito dela (a tela a faz tremer antes de o dano entrar). */
  | { type: "cartaDeFimDeTurno"; card: CardInstance }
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
  /** Uma reação elemental disparou em `target`. */
  | { type: "reaction"; id: string; name: string; target: EntityRef }
  /** O jogador descartou esta carta da mão (por escolha). */
  | { type: "discard"; card: CardInstance }
  /** A resolução parou à espera de uma escolha do jogador. */
  | { type: "choice"; kind: "discard"; count: number }
  /** O Combo mudou (`amount` pode ser negativo no fim do turno) e agora vale `total`. */
  | { type: "combo"; amount: number; total: number }
  /** A Fase da Lua mudou de `from` para `phase` (0 Crescente, 1 Cheia, 2 Minguante). */
  | { type: "moon"; from: number; phase: number }
  /** A Instabilidade mudou em `amount` e agora vale `total`. */
  | { type: "instability"; amount: number; total: number }
  /** O herói Detonou: `damage` de dano a cada inimigo vivo (a Instabilidade já voltou a 0). */
  | { type: "detonation"; damage: number }
  | { type: "flee"; enemy: number }
  /** O herói esquivou de um golpe de `enemy` (restam `left` Esquivas). */
  | { type: "dodge"; enemy: EntityRef; left: number; /** Dano que o golpe causaria (com Força, Fraco e Vulnerável). */ avoided: number }
  /** Um aliado entrou em campo. */
  | { type: "allySummon"; ally: CombatAlly }
  /** O aliado mudou (cresceu, foi fortalecido ou curado): `ally` é o novo estado. */
  | { type: "allyChange"; ally: CombatAlly; cause: "grow" | "buff" | "heal" }
  /** O aliado atacou o inimigo `target` (o evento `damage` do inimigo vem logo depois). */
  | { type: "allyAttack"; uid: number; target: number }
  /** Um inimigo (`source`) feriu o aliado (`hpLost` de vida perdida). */
  | { type: "allyDamage"; uid: number; source: EntityRef; amount: number; hpLost: number; hp: number }
  | { type: "allyDeath"; uid: number; /** Como saiu do campo (sem o campo: morreu em combate). */ cause?: "sacrifice" | "expire" }
  /** As Almas do herói mudaram em `amount` e agora valem `total`. */
  | { type: "souls"; amount: number; total: number }
  /** O herói sacrificou o aliado `uid` (o evento `allyDeath` vem junto). */
  | { type: "sacrifice"; uid: number }
  /** O aliado temporário `uid` perdeu um turno (restam `turns`). */
  | { type: "allyTurns"; uid: number; turns: number }
  /** O jogador bateu o limite de cartas por turno (trava contra loops): o turno dele é encerrado em seguida. */
  | { type: "turnLimit"; limit: number }
  /** Um inimigo entrou na luta, no espaço `index` (novo ou no lugar de um invocado morto). */
  | { type: "summon"; index: number; enemy: { uid: number; defId: string; name: string; hp: number; maxHp: number } }
  | { type: "phase"; enemy: number; phase: number }
  /** `sublimacao`: o inimigo morreu pela Sublimação (Veneno no fim do turno dele): a tela o evapora em vez de tocar o "morrer". */
  | { type: "death"; target: EntityRef; sublimacao?: true }
  | { type: "discardHand"; count: number }
  | { type: "enemyAction"; enemy: number; action: string }
  | { type: "intent"; enemy: number; action: string }
  | { type: "combatEnd"; result: "won" | "lost" };

/**
 * Unidade da fila de ações. Cartas, ataques de inimigos e ganchos de status só
 * produzem estas ações; quem as executa é `actions.ts`.
 */
/** A origem de um dano ou perda de vida que não vem de um ataque: um status ("Queimar"), uma carta na mão ("Queimadura") ou uma relíquia. */
export interface FonteDeDano { nome: string; tipo: "status" | "carta" | "relíquia"; id: string }

export type GameAction =
  | {
      type: "damage"; source: EntityRef; target: EntityRef; amount: number; hits?: number; card?: boolean; fonte?: FonteDeDano;
      /** Soma `scaleBlock` × o bloqueio do atacante, na hora da execução. */
      scaleBlock?: number;
      /** Dano direto (ex.: Espinhos): ignora Força/Fraco/Vulnerável e não dispara "dano recebido". */
      raw?: boolean;
      /** Soma `mult` × o contador do status no alvo, na hora da execução. */
      scaleTargetStatus?: { status: string; mult: number };
      /** Cada golpe que acerta aplica este status ao alvo. */
      aplica?: { status: string; amount: number };
      /** O alvo é sorteado entre os inimigos vivos na hora da execução (`target` é ignorado). */
      random?: boolean;
      /** Com `random`: escolhe o inimigo vivo com mais Marca (Elfa). */
      porMarca?: boolean;
      /** Soma `mult` × o contador do status de quem ataca, na hora da execução. */
      scaleSelfStatus?: { status: string; mult: number };
      /** Se o golpe matar o alvo, cada outro inimigo vivo recebe este dano (Reação em Cadeia). */
      onKillOthers?: number;
      /** O alvo é o aliado com este uid (`target` é ignorado). */
      allyUid?: number;
      /** Ataque "a todos" de inimigo: acerta o herói sem passar pela Provocação (os aliados vêm em ações à parte). */
      area?: boolean;
      /** Enraizamento: o golpe causa metade do dano. */
      half?: boolean;
      onKillSouls?: number;
      /** Se o golpe matar o alvo, o herói ganha esta energia. */
      onKillEnergy?: number;
      /** Sombra (Assassino): o dano base do golpe sobe esta porcentagem (arredondado para cima). */
      sombra?: number;
      /** O herói ganha bloqueio igual ao dano causado por este golpe (Investida). */
      blocoPeloDano?: boolean;
      /** Golpe de alvo único sorteado no anúncio: se o aliado alvo (`allyUid`) já morreu, o golpe cai no herói (ou no aliado com Provocação). */
      escolhido?: boolean;
    }
  | {
      type: "loseHp"; target: EntityRef; amount: number; fonte?: FonteDeDano; /** Vida cobrada por uma carta de Sangue (os talentos do Necromante reagem a ela). */ sangue?: true;
      /** Vida perdida por Sangramento (Sede de Sangue cura com ela). */ sangramento?: true;
      /** A vida perdida é o contador deste status no alvo, medido na hora (`amount` é ignorado). */ perStatus?: string;
    }
  | { type: "gainBlock"; target: EntityRef; amount: number; per?: "hand" | "block" | "retained" | "instability" | "ally" | "armor" }
  | { type: "spendStatus"; target: EntityRef; status: string; amount: number; all: boolean }
  | { type: "draw"; amount: number }
  | { type: "gainEnergy"; amount: number }
  | { type: "gainCombo"; amount: number }
  | { type: "advancePhase" }
  | { type: "gainInstability"; amount: number }
  | { type: "spendInstability" }
  | { type: "detonate"; perPoint: number }
  | { type: "cleanse"; count: number }
  | { type: "summonAlly"; ally: string; count: number; hp?: number; ifRoom?: boolean }
  | { type: "buffAllies"; hp: number; attack: number }
  | { type: "growAllies"; all: boolean }
  | { type: "healAllies"; amount: number }
  | { type: "alliesAttack"; bonus?: number }
  | { type: "gainSouls"; amount: number }
  | { type: "spendSouls"; amount: number; all: boolean }
  /** `uid`: o aliado sacrificado; sem ele, todos (`all`). */
  | { type: "sacrifice"; uid?: number; all?: boolean }
  /** Fim do turno do jogador, depois do ataque dos aliados: os temporários perdem um turno e os que acabaram saem. */
  | { type: "allyTurnEnd" }
  | {
      type: "applyStatus"; target: EntityRef; status: string; amount: number;
      /** Quem aplicou (para bônus do aplicador e para a reação). */
      source?: EntityRef;
      /** Aplica o contador que o alvo já tem (dobra). */
      double?: boolean;
      /** O alvo é sorteado entre os inimigos vivos na hora da execução (`target` é ignorado). */
      random?: boolean;
    }
  | { type: "removeStatus"; target: EntityRef; statuses: string[] }
  | { type: "discard"; count: number }
  | { type: "reaction"; target: EntityRef; elements: [string, string]; source: EntityRef }
  | { type: "addCard"; card: string; count: number; to: "drawPile" | "discardPile" | "hand"; free?: boolean }
  | { type: "heal"; target: EntityRef; amount?: number; percent?: number }
  | { type: "gainGold"; amount: number }
  | { type: "summon"; enemy: string; count: number; max: number }
  | { type: "cardResolved"; card: CardInstance }
  | { type: "startPlayerTurn" }
  /** Sorteia o alvo (herói ou aliado) do ataque de alvo único anunciado por cada inimigo. */
  | { type: "escolherAlvos" }
  | { type: "endPlayerTurn" }
  | { type: "startEnemyTurn"; enemy: number }
  | { type: "enemyAct"; enemy: number }
  /** `semEscolher`: o inimigo estava atordoado e não agiu, então a intenção anunciada continua a mesma. */
  | { type: "endEnemyTurn"; enemy: number; semEscolher?: boolean };

export type Action =
  | { type: "playCard"; handIndex: number; targetIndex?: number; /** Aliado a sacrificar (cartas de Sacrifício; sem ele vale o único em campo). */ sacrificeUid?: number }
  | { type: "usePotion"; slot: number; targetIndex?: number }
  /** Escolhe a carta da mão (`handIndex`) a descartar, quando o jogo pede um descarte. */
  | { type: "discard"; handIndex: number }
  | { type: "endTurn" };

export interface StepResult {
  state: CombatState;
  events: CombatEvent[];
}
