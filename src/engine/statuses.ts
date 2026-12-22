import type { CardDef, CardInstance, Content, CombatState, EntityRef, GameAction, Statuses } from "./types";
import { talento, umaVezPorCombate } from "./talentos";
import { brasaNaoCai, calorIntenso, congelarSeChegou, CONGELA_COMUM, CONGELA_CHEFE, RESSONANCIA_MAXIMA, RESSONANCIA_POR_REACAO } from "./maga";
import { LIMITE_DE_INSTABILIDADE, LIMITE_COM_PEDRA, DANO_DA_DETONACAO, DANO_EXTRA_DA_PEDRA } from "./alquimia";
import { MARCA_MAXIMA, MIRA_MAXIMA, DANO_POR_MIRA } from "./elfa";
import { FURIA_MAXIMA, ABSORVIDO_POR_FURIA } from "./guerreiro";
import { SOMBRA_MAXIMA, BONUS_DA_SOMBRA } from "./assassino";

export interface HookBase {
  state: CombatState;
  content: Content;
  /** Dono do status. */
  owner: EntityRef;
  stacks: number;
}

/**
 * Um status é um contador preso a uma criatura, mais ganchos. Os ganchos só
 * devolvem ações; a fila é quem as executa.
 */
export interface StatusDef {
  id: string;
  name: string;
  /** Nome e texto quando o status está num inimigo e ali funciona diferente (Veneno vira Sublimação). */
  nomeNoInimigo?: string;
  descricaoNoInimigo?: string;
  description: string;
  debuff: boolean;
  /** Cai 1 no fim do turno do dono. */
  decaysAtTurnEnd?: boolean;
  /** O bloqueio do dono não some no início do turno dele. */
  keepsBlock?: boolean;
  /** Status elemental: aplicado num alvo que já tem outro elemento, dispara uma reação (veja `onApplied`). */
  element?: boolean;
  /** Dano extra de um ataque do jogador no dono; o status some depois do primeiro (ex.: Choque). */
  damageTakenBonus?(stacks: number): number;
  /** Quanto do contador cada ataque consome ao dar o bônus acima (padrão: tudo, como o Choque). */
  damageTakenConsume?(stacks: number): number;
  /** O bônus vale só para dano de carta e é cobrado uma vez por carta e por alvo (só o primeiro golpe da carta no alvo recebe o bônus). */
  damageTakenPerCard?: boolean;
  /** Enquanto o dono tem o status, a próxima carta que jogar custa 0 (o status perde 1 ao pagá-la). */
  playsFree?: boolean;
  /** Dispara no dono quando o Combo do turno muda (`antes` e `depois`). */
  onComboChange?(h: HookBase & { antes: number; depois: number }): GameAction[];
  /** Dispara no dono quando a Fase da Lua avança (`antes` e `depois`: 0 Crescente, 1 Cheia, 2 Minguante). */
  onPhaseChange?(h: HookBase & { antes: number; depois: number }): GameAction[];
  /** Dispara no dono quando ele Detona (Instabilidade, Alquimista Errante). */
  onDetonate?(h: HookBase): GameAction[];
  /** O dono não descarta a mão no fim do turno (cartas etéreas ainda são exauridas). */
  keepsHand?: boolean;
  /** Bônus ao aplicar outro status: o dono é quem aplica (ex.: Aura Flamejante soma 1 ao Queimar aplicado). */
  appliedBonus?(h: { status: string; stacks: number }): number;
  /** Multiplicador do dano das reações que o dono causa. */
  reactionMult?(stacks: number): number;

  // Modificadores da fórmula de dano: floor((base + Σadd) × Πdealt × Πtaken)
  damageDealtAdd?(stacks: number): number;
  damageDealtMult?(stacks: number): number;
  damageTakenMult?(stacks: number): number;

  // Ganchos
  onTurnStart?(h: HookBase): GameAction[];
  onTurnEnd?(h: HookBase): GameAction[];
  /** Dispara para todos os status em jogo quando o jogador joga uma carta. */
  onCardPlayed?(h: HookBase & { card: CardInstance; def: CardDef }): GameAction[];
  /** Dispara no dono sempre que ele perde vida (por ataque que passou do bloqueio ou perda direta). */
  onHpLost?(h: HookBase & { amount: number }): GameAction[];
  /**
   * Gancho "ao aplicar status": dispara no status que acaba de ser aplicado (contador já somado).
   * `source` é quem aplicou, se houver.
   */
  onApplied?(h: HookBase & { amount: number; source: EntityRef | undefined }): GameAction[];
  /** Dispara no dono quando uma reação que ele causou acontece. */
  onReaction?(h: HookBase & { reaction: string }): GameAction[];
  /** Dispara no dono quando ele é atingido por um ataque (mesmo se o bloqueio absorver tudo). */
  onDamageTaken?(
    h: HookBase & { source: EntityRef; amount: number; blocked: number; hpLost: number },
  ): GameAction[];
}

export const STATUSES: Record<string, StatusDef> = {};

export function registerStatus(def: StatusDef): void {
  STATUSES[def.id] = def;
}

registerStatus({
  id: "strength", name: "Força", debuff: false,
  description: "Soma dano em todos os ataques.",
  damageDealtAdd: (n) => n,
});

registerStatus({
  id: "weak", name: "Fraco", debuff: true, decaysAtTurnEnd: true,
  description: "Causa 25% menos dano com ataques.",
  damageDealtMult: () => 0.75,
});

registerStatus({
  id: "vulnerable", name: "Vulnerável", debuff: true, decaysAtTurnEnd: true,
  description: "Recebe 50% mais dano de ataques.",
  damageTakenMult: () => 1.5,
});

registerStatus({
  id: "poison", name: "Veneno", debuff: true,
  description: "Perde vida no início do próprio turno (ignora bloqueio); o contador cai 1.",
  nomeNoInimigo: "Sublimação",
  descricaoNoInimigo: "Não causa dano nem diminui. No fim do turno do inimigo, se a vida dele for menor ou igual à Sublimação, ele morre (ignora bloqueio).",
  // No herói continua Veneno (inimigos como a Aranha o aplicam). Nos inimigos é a Sublimação do Alquimista: ver onTurnEnd.
  onTurnStart: ({ owner, stacks }) => owner !== "player" ? [] : [
    { type: "loseHp", target: owner, amount: stacks },
    { type: "applyStatus", target: owner, status: "poison", amount: -1 },
  ],
  // Sublimação: não causa dano nem cai; no fim do turno do inimigo, se a vida dele for menor ou igual à Sublimação, ele sublima (morre, ignorando bloqueio).
  onTurnEnd: ({ state, owner, stacks }) => {
    if (owner === "player") return [];
    const e = state.enemies[owner];
    return e && e.hp > 0 && e.hp <= stacks ? [{ type: "loseHp", target: owner, amount: e.hp }] : [];
  },
});

registerStatus({
  id: "ritual", name: "Ritual", debuff: false,
  description: "No fim do turno, ganha Força.",
  onTurnEnd: ({ owner, stacks }) => [{ type: "applyStatus", target: owner, status: "strength", amount: stacks }],
});

registerStatus({
  id: "thorns", name: "Espinhos", debuff: false,
  description: "Quem ataca o dono recebe esse dano de volta.",
  onDamageTaken: ({ state, owner, source, stacks }) =>
    source === owner ? [] : [
      { type: "damage", source: owner, target: source, amount: stacks, raw: true },
      // Retribuição (talento do Guardião): Espinhos que ferem dão 1 de bloqueio ao herói.
      ...(owner === "player" && talento(state, "retribuicao") > 0 ? [{ type: "gainBlock" as const, target: "player" as const, amount: 1 }] : []),
    ],
});

registerStatus({
  id: "tactical", name: "Foco Tático", debuff: false,
  description: "No início do turno, compra cartas.",
  onTurnStart: ({ stacks }) => [{ type: "draw", amount: stacks }],
});

registerStatus({
  id: "barricade", name: "Baluarte", debuff: false, keepsBlock: true,
  description: "O bloqueio não desaparece no início do turno.",
});

registerStatus({
  id: "pain", name: "Dor Fortalece", debuff: false,
  description: "Sempre que perde vida, ganha Força.",
  onHpLost: ({ owner, stacks }) => [{ type: "applyStatus", target: owner, status: "strength", amount: stacks }],
});

registerStatus({
  id: "bloodthirst", name: "Lâmina Sedenta", debuff: false,
  description: "No início do turno, ganha Força e perde vida.",
  onTurnStart: ({ owner, stacks }) => [
    { type: "applyStatus", target: owner, status: "strength", amount: stacks },
    { type: "loseHp", target: owner, amount: stacks },
  ],
});

// ---------- Elementos (Maga) ----------

/** Dono do status (jogador ou inimigo). */
function holder(h: HookBase) {
  return h.owner === "player" ? h.state.player : h.state.enemies[h.owner]!;
}

/** Aplicar um elemento a um alvo que já tem outro dispara a reação entre os dois. */
function elementReaction(h: HookBase & { amount: number; source: EntityRef | undefined }, self: string): GameAction[] {
  const statuses = holder(h).statuses;
  const other = Object.keys(statuses).find((id) => id !== self && (statuses[id] ?? 0) > 0 && STATUSES[id]?.element);
  if (!other || !Object.values(h.content.reactions).some((r) => r.elements.includes(self) && r.elements.includes(other))) return [];
  return [{ type: "reaction", target: h.owner, elements: [self, other], source: h.source ?? "player" }];
}

registerStatus({
  id: "burn", name: "Brasa", debuff: true, element: true,
  description: "No fim do turno, sofre dano igual ao contador (ignora Força e Vulnerável); o contador cai 1.",
  onTurnEnd: ({ state, owner, stacks }) => [
    { type: "damage", source: owner, target: owner, amount: stacks + (owner === "player" ? 0 : calorIntenso(state)), raw: true },
    ...(brasaNaoCai(state, owner) ? [] : [{ type: "applyStatus" as const, target: owner, status: "burn", amount: -1 }]),
  ],
  onApplied: (h) => elementReaction(h, "burn"),
});

registerStatus({
  id: "chill", name: "Gelado", debuff: true, element: true, decaysAtTurnEnd: true,
  description: `Os ataques causam essa quantidade a menos de dano; o contador cai 1 por turno. Com ${CONGELA_COMUM} ou mais (${CONGELA_CHEFE} em chefes) e sem outro elemento, o inimigo fica Congelado.`,
  damageDealtAdd: (n) => -n,
  onApplied: (h) => {
    const reacao = elementReaction(h, "chill");
    return reacao.length > 0 ? reacao : congelarSeChegou(h.state, h.owner, h.source);
  },
});

registerStatus({
  id: "frozen", name: "Congelado", debuff: true,
  description: "Perde a próxima ação (a intenção é cancelada); depois o gelo some.",
});

registerStatus({
  id: "resonance", name: "Ressonância", debuff: false,
  description: `Dura até o fim do combate. Cada reação elemental dá ${RESSONANCIA_POR_REACAO} (máximo ${RESSONANCIA_MAXIMA}). Cartas com "Ressonância X:" gastam X para o efeito extra.`,
});

registerStatus({
  id: "shock", name: "Choque", debuff: true, element: true,
  description: "O próximo dano de carta que receber causa essa quantidade a mais, e o Choque some.",
  damageTakenBonus: (n) => n,
  onApplied: (h) => elementReaction(h, "shock"),
});

registerStatus({
  id: "surge", name: "Impulso", debuff: false,
  description: "No início do próximo turno, ganha essa energia a mais (uma vez).",
  onTurnStart: ({ stacks }) => [
    { type: "gainEnergy", amount: stacks },
    { type: "applyStatus", target: "player", status: "surge", amount: -stacks },
  ],
});

registerStatus({
  id: "flameAura", name: "Aura Flamejante", debuff: false,
  description: "Sempre que aplicar Brasa, aplica esta quantidade a mais.",
  appliedBonus: ({ status, stacks }) => (status === "burn" ? stacks : 0),
});

registerStatus({
  id: "overload", name: "Sobrecarga", debuff: false,
  description: "No início do seu turno, aplica Choque a todos os inimigos.",
  onTurnStart: ({ state, owner, stacks }) =>
    state.enemies.flatMap((e, i): GameAction[] =>
      e.hp > 0 ? [{ type: "applyStatus", target: i, status: "shock", amount: stacks + talento(state, "campo-eletrico"), source: owner }] : []),
});

registerStatus({
  id: "elementalist", name: "Mestre dos Elementos", debuff: false,
  description: "Suas reações causam 50% a mais de dano, fazem você comprar 1 carta e dão +1 de Ressonância.",
  reactionMult: (n) => 1 + 0.5 * n,
  onReaction: ({ stacks }) => [
    { type: "draw", amount: stacks },
    { type: "applyStatus", target: "player", status: "resonance", amount: stacks, source: "player" },
  ],
});

// ---------- Marca (Elfa) ----------

/** Cartas com Reter na mão (as que o fim do turno não descarta). */
function retainedInHand(h: HookBase): number {
  return h.state.hand.filter((c) => h.content.cards[c.id]?.keywords?.includes("retain")).length;
}

registerStatus({
  id: "mark", name: "Marca", debuff: true,
  description: `Dura até ser detonada. Cada carta de ataque que atinge o alvo causa 2 de dano a mais por Marca (uma vez por carta). Máximo ${MARCA_MAXIMA}.`,
  damageTakenBonus: (n) => 2 * n,
  damageTakenConsume: () => 0,
  damageTakenPerCard: true,
});

registerStatus({
  id: "mira", name: "Mira", debuff: false,
  description: `No fim do turno, cada carta com Reter na mão dá 1 de Mira. O próximo ataque gasta toda a Mira e causa ${DANO_POR_MIRA} de dano a mais por Mira. Máximo ${MIRA_MAXIMA}.`,
});

registerStatus({
  id: "olhoTreinado", name: "Olho Treinado", debuff: false,
  description: "Sempre que gastar Mira, aplica 1 Marca ao alvo a cada 2 de Mira gasta.",
});

registerStatus({
  id: "hunter", name: "Instinto Caçador", debuff: false,
  description: "No início do seu turno, aplica Marca ao inimigo com mais vida.",
  onTurnStart: ({ state, owner, stacks }) => {
    let alvo = -1;
    state.enemies.forEach((e, i) => { if (e.hp > 0 && (alvo < 0 || e.hp > state.enemies[alvo]!.hp)) alvo = i; });
    return alvo < 0 ? [] : [{ type: "applyStatus", target: alvo, status: "mark", amount: stacks, source: owner }];
  },
});

registerStatus({
  id: "calmAim", name: "Mira Calma", debuff: false,
  description: "No fim do turno, cada carta retida na mão dá 1 de bloqueio por ponto.",
  onTurnEnd: (h) => {
    const gain = retainedInHand(h) * h.stacks;
    return gain > 0 ? [{ type: "gainBlock", target: h.owner, amount: gain }] : [];
  },
});

registerStatus({
  id: "shadow", name: "Sombra da Floresta", debuff: false, keepsHand: true,
  description: "Você não descarta a mão no fim do turno.",
});

// ---------- Combo e Carga Arcana (Espadachim) ----------

// O Combo não é um status guardado no herói (é o contador `combo` do combate); este registro só dá o nome e o texto da dica.
registerStatus({
  id: "combo", name: "Combo", debuff: false,
  description: "Sobe 1 a cada carta jogada e zera no fim do turno. Cartas com Combo N+ ganham um efeito extra.",
});

registerStatus({
  id: "arcaneCharge", name: "Carga Arcana", debuff: false,
  description: "Dura até o fim do combate. Cada ponto faz seus ataques causarem +1 de dano.",
  damageDealtAdd: (n) => n,
});

registerStatus({
  id: "rhythm", name: "Ritmo Perfeito", debuff: false,
  description: "No início de cada turno, comece com 2 de Combo.",
  onTurnStart: ({ stacks }) => [{ type: "gainCombo", amount: 2 * stacks }],
});

registerStatus({
  id: "comboMaster", name: "Mestre de Combos", debuff: false,
  description: "Quando o Combo chega a 5, ganhe 1 de energia (1 vez por turno).",
  onComboChange: ({ state, antes, depois, stacks }) => {
    if (antes >= 5 || depois < 5 || state.turnUsed.includes("comboMaster")) return [];
    state.turnUsed.push("comboMaster");
    return [{ type: "gainEnergy", amount: stacks }];
  },
});

registerStatus({
  id: "turquoiseAura", name: "Aura Turquesa", debuff: false,
  description: "No fim do turno, ganhe 1 de Carga Arcana.",
  onTurnEnd: ({ owner, stacks }) => [{ type: "applyStatus", target: owner, status: "arcaneCharge", amount: stacks, source: owner }],
});

registerStatus({
  id: "livingBlade", name: "Espada Viva", debuff: false,
  description: "Sempre que jogar um ataque, ganhe 1 de Carga Arcana.",
  onCardPlayed: ({ owner, def, stacks }) =>
    def.type === "attack" ? [{ type: "applyStatus", target: owner, status: "arcaneCharge", amount: stacks, source: owner }] : [],
});

registerStatus({
  id: "freeNext", name: "Próxima de Graça", debuff: false, playsFree: true,
  description: "Sua próxima carta custa 0.",
});

registerStatus({
  id: "retaliate", name: "Contra-Ataque", debuff: false,
  description: "Quem atacar você neste turno recebe esse dano de volta.",
  onDamageTaken: ({ owner, source, stacks }) =>
    source === owner ? [] : [{ type: "damage", source: owner, target: source, amount: stacks, raw: true }],
  // Vale só até o começo do seu próximo turno.
  onTurnStart: ({ owner, stacks }) => [{ type: "applyStatus", target: owner, status: "retaliate", amount: -stacks }],
});

// ---------- Fases da Lua (Bruxa Astral) ----------

// A fase não é um status (é o `fase` do combate); estes registros dão o nome e o texto das dicas e os poderes da classe.
registerStatus({
  id: "lunarTide", name: "Maré Lunar", debuff: false,
  description: "Sempre que a fase da lua avançar, ganhe 2 de bloqueio.",
  onPhaseChange: ({ owner, stacks }) => [{ type: "gainBlock", target: owner, amount: 2 * stacks }],
});

registerStatus({
  id: "swiftOrbit", name: "Órbita Veloz", debuff: false,
  description: "Sempre que a fase da lua avançar, compre 1 carta (1 vez por turno).",
  onPhaseChange: ({ state, stacks }) => {
    if (state.turnUsed.includes("swiftOrbit")) return [];
    state.turnUsed.push("swiftOrbit");
    return [{ type: "draw", amount: stacks }];
  },
});

registerStatus({
  id: "cosmosMaster", name: "Mestra do Cosmos", debuff: false,
  description: "Sempre que a fase mudar para Lua Cheia, cause 6 de dano a todos os inimigos.",
  onPhaseChange: ({ state, owner, depois, stacks }) =>
    depois !== 1 ? [] : state.enemies.flatMap((e, i) => (e.hp > 0 ? [{ type: "damage" as const, source: owner, target: i, amount: 6 * stacks }] : [])),
});

registerStatus({
  id: "eternalMoon", name: "Lua Eterna", debuff: false,
  description: "A fase da lua não avança mais sozinha no início do turno (só por cartas).",
});

registerStatus({
  id: "eclipseTotal", name: "Eclipse Total", debuff: false,
  description: "Os bônus das três fases da lua ficam ativos ao mesmo tempo.",
});

// ---------- Instabilidade e Veneno (Alquimista Errante) ----------

// A Instabilidade não é um status (é o `instabilidade` do combate); este registro só dá o nome e o texto da dica.
registerStatus({
  id: "instability", name: "Instabilidade", debuff: false,
  description: `Cartas com Poção somam 1. Ao chegar a ${LIMITE_DE_INSTABILIDADE}, você Detona: ${DANO_DA_DETONACAO} de dano a todos os inimigos, e volta a 0.`,
});

registerStatus({
  id: "walkingLab", name: "Laboratório Ambulante", debuff: false,
  description: "Sempre que você Detonar, ganhe 8 de bloqueio.",
  onDetonate: ({ owner, stacks }) => [{ type: "gainBlock", target: owner, amount: 8 * stacks }],
});

registerStatus({
  id: "slowToxin", name: "Toxina Lenta", debuff: false,
  description: "No fim do seu turno, aplica Sublimação igual ao contador a todos os inimigos.",
  onTurnEnd: ({ state, owner, stacks }) =>
    state.enemies.flatMap((e, i): GameAction[] =>
      e.hp > 0 ? [{ type: "applyStatus", target: i, status: "poison", amount: stacks, source: owner }] : []),
});

registerStatus({
  id: "catalyst", name: "Catalisador", debuff: false,
  description: "A primeira Poção de cada turno tem o efeito dobrado.",
});

registerStatus({
  id: "philosopherStone", name: "Pedra Filosofal", debuff: false,
  description: `Você Detona com ${LIMITE_COM_PEDRA} de Instabilidade, e a Detonação causa ${DANO_EXTRA_DA_PEDRA} de dano a mais.`,
});

registerStatus({
  id: "forbiddenAlchemy", name: "Alquimia Proibida", debuff: false,
  description: "Sempre que aplicar Sublimação, aplica 1 a mais.",
  appliedBonus: ({ status, stacks }) => (status === "poison" ? stacks : 0),
});

// ---------- Aliados (Guardião Silvestre) ----------

registerStatus({
  id: "rooted", name: "Enraizamento", debuff: true,
  description: "O próximo ataque do inimigo causa metade do dano. Cada ponto vale para um ataque.",
});

registerStatus({
  id: "symbiosis", name: "Simbiose", debuff: false,
  description: "Sempre que um aliado levar dano, ganhe 2 de bloqueio.",
});

registerStatus({
  id: "forestRage", name: "Floresta Raivosa", debuff: false,
  description: "Seus aliados ganham +1 de ataque (os novos já surgem assim).",
  onApplied: ({ amount }) => [{ type: "buffAllies", hp: 0, attack: amount }],
});

registerStatus({
  id: "eternalSeeding", name: "Semeadura Eterna", debuff: false,
  description: "No início do turno, se houver espaço, invoque um Cogumelo Aliado.",
  onTurnStart: ({ stacks }) => [{ type: "summonAlly", ally: "cogumelo-aliado", count: stacks, ifRoom: true }],
});

registerStatus({
  id: "motherTree", name: "Árvore-Mãe", debuff: false,
  description: "Seus aliados já surgem Adultos.",
});

registerStatus({
  id: "ancientForest", name: "Floresta Antiga", debuff: false,
  description: "Você pode ter até 4 aliados em campo.",
});

registerStatus({
  id: "eternalRoots", name: "Raízes Eternas", debuff: false, keepsBlock: true,
  description: "Seu bloqueio não some no início do próximo turno.",
  // Vale uma vez só: some ao começar o turno (depois de o bloqueio ter sido mantido).
  onTurnStart: ({ owner, stacks }) => [{ type: "applyStatus", target: owner, status: "eternalRoots", amount: -stacks }],
});

registerStatus({
  id: "heartForest", name: "Coração da Floresta", debuff: false,
  description: "No fim do turno, cure 2 de vida de cada aliado e ganhe 1 de bloqueio por aliado.",
  onTurnEnd: ({ state, owner, stacks }) => {
    const vivos = state.allies.filter((a) => a.hp > 0).length;
    return vivos === 0 ? [] : [{ type: "healAllies", amount: 2 * stacks }, { type: "gainBlock", target: owner, amount: vivos * stacks }];
  },
});

// ---------- Almas e Sacrifício (Necromante) ----------

// As Almas não são um status (são o `almas` do combate); este registro só dá o nome e o texto da dica.
registerStatus({
  id: "souls", name: "Almas", debuff: false,
  description: "Sobem 1 quando um aliado seu morre ou é sacrificado e 2 quando um inimigo morre. Cartas com Almas X: gastam X para um efeito extra.",
});

registerStatus({
  id: "soulCollector", name: "Coleta de Almas", debuff: false,
  description: "Sempre que um aliado morrer, ganhe 1 Alma extra.",
});

registerStatus({
  id: "hardenedBones", name: "Ossos Endurecidos", debuff: false,
  description: "Seus aliados surgem com +3 de vida.",
});

registerStatus({
  id: "lordOfDead", name: "Senhor dos Mortos", debuff: false,
  description: "Você pode ter até 7 aliados em campo. Eles ganham +1 de ataque.",
  onApplied: ({ amount }) => [{ type: "buffAllies", hp: 0, attack: amount }],
});

registerStatus({
  id: "reaperCrown", name: "Coroa Ceifadora", debuff: false,
  description: "Sempre que sacrificar um aliado, cause 5 de dano a todos os inimigos.",
});

registerStatus({
  id: "immortality", name: "Imortalidade", debuff: false,
  description: "Uma vez por combate, ao chegar a 0 de vida, volte com 1 e sacrifique todos os aliados.",
});

registerStatus({
  id: "eternalArmy", name: "Exército Eterno", debuff: false,
  description: "No fim do turno, se houver espaço, invoque um Esqueleto.",
  onTurnEnd: ({ stacks }) => [{ type: "summonAlly", ally: "esqueleto", count: stacks, ifRoom: true }],
});

registerStatus({
  id: "sharpenedBones", name: "Ossos Afiados", debuff: false,
  description: "Seus aliados ganham ataque neste turno (some no início do próximo).",
  onTurnStart: ({ owner, stacks }) => [{ type: "applyStatus", target: owner, status: "sharpenedBones", amount: -stacks }],
});

registerStatus({
  id: "stunned", name: "Atordoado", debuff: true,
  description: "Não age no próximo turno. Chefes são imunes.",
});

/** Algum dos status mantém o bloqueio do dono no início do turno dele? */
export function keepsBlockAmong(statuses: Statuses): boolean {
  return Object.keys(statuses).some((id) => STATUSES[id]?.keepsBlock);
}

/** Fórmula de dano de um ataque, arredondando para baixo. Nunca negativo. */
export function calcDamage(base: number, attacker: Statuses, target: Statuses): number {
  let add = 0;
  let mult = 1;
  for (const [id, n] of Object.entries(attacker)) {
    const def = STATUSES[id];
    add += def?.damageDealtAdd?.(n) ?? 0;
    mult *= def?.damageDealtMult?.(n) ?? 1;
  }
  for (const [id, n] of Object.entries(target)) {
    mult *= STATUSES[id]?.damageTakenMult?.(n) ?? 1;
  }
  return Math.max(0, Math.floor((base + add) * mult));
}

// ---------- Assassino: Sangramento, Sombra, Esquiva e os poderes ----------

registerStatus({
  id: "bleed", name: "Sangramento", debuff: true,
  description: "O primeiro golpe de cada carta que recebe faz perder vida igual ao Sangramento (ignora o bloqueio). Cai 1 no fim do turno do dono.",
  // Rio de Sangue: com 9 ou mais Sangramento o inimigo também fica Fraco no turno dele.
  onTurnStart: ({ state, owner, stacks }) =>
    stacks >= 9 && talento(state, "rio-de-sangue") > 0 ? [{ type: "applyStatus", target: owner, status: "weak", amount: 1 }] : [],
  // Veias Abertas: o Sangramento não diminui. Coágulo Lento: com 10 ou mais, também não.
  onTurnEnd: ({ state, owner, stacks }) =>
    (state.player.statuses["openVeins"] ?? 0) > 0 || (stacks >= 10 && talento(state, "coagulo-lento") > 0)
      ? [] : [{ type: "applyStatus", target: owner, status: "bleed", amount: -1 }],
});

registerStatus({
  id: "umbra", name: "Sombra", debuff: false,
  description: `Máximo ${SOMBRA_MAXIMA}. O próximo ataque consome 1 Sombra e causa +${BONUS_DA_SOMBRA}% de dano; efeitos de Emboscada valem. Não some no fim do turno.`,
});

registerStatus({
  id: "dodge", name: "Esquiva", debuff: false,
  description: "Cada golpe de ataque recebido consome 1 Esquiva e erra por completo. Cada esquiva dá 1 Sombra. Some no início do seu próximo turno.",
});

registerStatus({
  id: "counter", name: "Contra-Ataque", debuff: false,
  description: "Ao esquivar neste turno, causa esse dano ao atacante.",
});

registerStatus({
  id: "counterBleed", name: "Contra-Sangria", debuff: false,
  description: "Ao esquivar neste turno, aplica esse Sangramento ao atacante.",
});

registerStatus({
  id: "sedeDeSangue", name: "Sede de Sangue", debuff: false,
  description: "Sempre que um inimigo perde vida por Sangramento, cure 1 (até 4 por turno).",
});

registerStatus({
  id: "openVeins", name: "Veias Abertas", debuff: false,
  description: "O Sangramento dos inimigos não diminui.",
});

registerStatus({
  id: "livingShadow", name: "Sombra Viva", debuff: false,
  description: "No início do turno, ganha Sombra.",
  onTurnStart: ({ stacks }) => [{ type: "applyStatus", target: "player", status: "umbra", amount: stacks, source: "player" }],
});

registerStatus({
  id: "bladeDance", name: "Dança das Lâminas", debuff: false,
  description: "No início do turno, recebe uma Adaga na mão (custo 0).",
  onTurnStart: ({ state, stacks }) => [
    { type: "addCard", card: "as-adaga", count: stacks + (umaVezPorCombate(state, "arsenal") ? 1 : 0), to: "hand" }, // Arsenal: 1 Adaga extra na 1ª vez
  ],
});

// ---------- Fúria e Armadura (Guerreiro) ----------

registerStatus({
  id: "furia", name: "Fúria", debuff: false,
  description: `Sobe quando o bloqueio e a Armadura absorvem dano de ataque (1 a cada ${ABSORVIDO_POR_FURIA}). Máximo ${FURIA_MAXIMA}; dura o combate. Cartas com Fúria X: gastam X para um efeito extra.`,
});

registerStatus({
  id: "armadura", name: "Armadura", debuff: false,
  description: "Reduz o dano de cada golpe de ataque recebido, antes do bloqueio. Perde 1 por turno inimigo em que você for atingido. Não some no fim do turno.",
});

registerStatus({
  id: "peleDeFerro", name: "Pele de Ferro", debuff: false,
  description: "Sempre que perder Armadura, ganha bloqueio.",
});

registerStatus({
  id: "sangueFervendo", name: "Sangue Fervendo", debuff: false,
  description: "No início do turno, com 5 ou mais de Fúria, ganha 1 de energia.",
  onTurnStart: ({ state }) => ((state.player.statuses["furia"] ?? 0) >= 5 - talento(state, "fervor") ? [{ type: "gainEnergy", amount: 1 }] : []),
});

registerStatus({
  id: "inabalavel", name: "Inabalável", debuff: false,
  description: "A Armadura só cai a cada 2 turnos inimigos em que você for atingido.",
});
