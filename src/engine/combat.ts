import { changeCombo, chooseNextAction, drain, effectsToActions, findEnemyAction, hasKeyword, relicHooks } from "./actions";
import { cardCostFor, freePlayStatus } from "./conditions";
import { EngineError, cardPlayedHooks, cloneCtx, comFonte, enqueue, entity, type Ctx } from "./context";
import { createRng, shuffle } from "./rng";
import { enemyAscension } from "./ascension";
import { modifiedCard, takeOncePerCombat } from "./modifiers";
import { scaleDown, spawnEnemy } from "./scaling";
import { calcDamage } from "./statuses";
import { alvoDoAtaque, aliadosVivos, invocarAliados } from "./aliados";
import { cartaDoAssassino, custoDoAssassino, gastarPassoLeve, prepararSombra, talentosDaCarta } from "./assassino";
import { cartaDasArvores, comboDasArvores, custoGenerico, gastarCustoGenerico, pocaoDasArvores } from "./arvores3";
import { custoDaMaga, extrasDaMaga, gastarTalentosDaMaga } from "./maga";
import { cartaDaElfa, custoDaElfa, extrasDaElfa, gastarTalentosDaElfa } from "./elfa";
import { cartaDoGuerreiro, custoDoGuerreiro, extrasDoGuerreiro, gastarTalentosDeCusto } from "./guerreiro";
import { cartaEfetiva, custoDoNecromante, exigeSacrificio, gastarOssadaBarata, gastarPrimeiroCorte, pedeEscolhaDeAliado, vidaSuficiente } from "./necromante";
import { custoEmAlmas, idBase, talento, umaVezPorCombate } from "./talentos";
import type {
  Action, CardDef, CardInstance, CombatState, Content, EncounterKind, EntityRef, GameAction, Modifier, StepResult,
} from "./types";

export interface CombatOptions {
  seed: number;
  character: string;
  encounter: string;
  /** Substitui o baralho inicial do personagem (a run passa o baralho atual). */
  deck?: string[];
  /** Vida com que o herói entra na luta; padrão: a vida máxima. */
  hp?: number;
  maxHp?: number;
  /** Ato da luta (padrão 1): inimigos de atos anteriores ganham a escala por ato. */
  act?: number;
  /** Relíquias do herói (a run passa as que ele tem). */
  relics?: string[];
  /** Poções carregadas (a run passa as que ele tem). */
  potions?: string[];
  /** Tipo da luta (padrão: normal). */
  kind?: EncounterKind;
  /** Nível de Ascensão (padrão 0): as regras dos níveis 1 a N valem para os inimigos. */
  ascension?: number;
  /** Melhorias entre runs que valem no combate (a run passa as dela). */
  modifiers?: Modifier[];
  /** Fração da vida máxima com que o herói volta ao chegar a 0, se a segunda chance ainda não foi usada. */
  revive?: number | null;
  /** Espaços de poção (padrão: os de `content.run`). */
  potionSlots?: number;
  /** Preparo vindo de um evento da run: aliado inicial, dano no inimigo de menos vida, cartas a mais no 1º turno. */
  preparo?: { ally?: string; damageLowest?: number; draw?: number };
}

export function createCombat(content: Content, opts: CombatOptions): StepResult {
  const character = content.characters[opts.character];
  if (!character) throw new EngineError(`Personagem desconhecido: ${opts.character}`);
  const encounter = content.encounters[opts.encounter];
  if (!encounter) throw new EngineError(`Encontro desconhecido: ${opts.encounter}`);

  const state: CombatState = {
    act: opts.act ?? 1,
    phase: "player",
    turn: 0,
    rng: createRng(opts.seed),
    nextUid: 1,
    player: {
      hp: Math.min(opts.hp ?? opts.maxHp ?? character.maxHp, opts.maxHp ?? character.maxHp),
      maxHp: opts.maxHp ?? character.maxHp, block: 0, statuses: {},
      energy: 0, maxEnergy: character.maxEnergy, handSize: character.handSize,
    },
    drawPile: [], hand: [], discardPile: [], exhaustPile: [], powerPile: [], enemies: [], allies: [],
    relics: [...(opts.relics ?? [])], relicUsed: [], potions: [...(opts.potions ?? [])], goldGained: 0, pending: null,
    kind: opts.kind ?? "normal", ascension: opts.ascension ?? 0,
    stats: { cardsThisTurn: 0, maxCardsInTurn: 0, reactions: 0, attacksThisTurn: 0, potionsUsed: 0 },
    modifiers: [...(opts.modifiers ?? [])], modsUsed: [], revive: opts.revive ?? null, reviveUsed: false,
    potionSlots: opts.potionSlots ?? content.run.potionSlots, spent: [], combo: 0, fase: character.fasesDaLua ? 0 : null, instabilidade: character.instabilidade ? 0 : null, turnUsed: [],
    ...(character.almas ? { almas: 0 } : {}),
    ...(character.furia ? { furia: true as const } : {}),
    ...(character.mira ? { mira: true as const } : {}),
    ...(character.ressonancia ? { ressonancia: true as const } : {}),
  };
  // Almas Famintas (talento): o combate começa com Almas a mais.
  if (state.almas !== undefined) state.almas += talento(state, "almas-famintas");
  for (const id of state.relics) if (!content.relics[id]) throw new EngineError(`Relíquia desconhecida: ${id}`);
  for (const id of state.potions) if (!content.potions[id]) throw new EngineError(`Poção desconhecida: ${id}`);
  const ctx: Ctx = {
    content, state, queue: [], events: [{ type: "combatStart", seed: opts.seed }],
  };

  const deck: CardInstance[] = (opts.deck ?? character.starterDeck).map((id) => {
    if (!content.cards[id]) throw new EngineError(`Carta desconhecida: ${id}`);
    return { uid: state.nextUid++, id };
  });
  // O topo da pilha é o fim do array: as cartas inatas ficam por cima.
  const shuffled = shuffle(state.rng, deck);
  state.drawPile = [
    ...shuffled.filter((c) => !hasKeyword(ctx, c, "innate")),
    ...shuffled.filter((c) => hasKeyword(ctx, c, "innate")),
  ];

  for (const enemyId of encounter.enemies) {
    state.enemies.push(spawnEnemy(content.enemies[enemyId]!, state.act, state.nextUid++, 0, enemyAscension(content, state.ascension, state.kind)));
  }
  state.enemies.forEach((_, i) => chooseNextAction(ctx, i));

  const preparo = opts.preparo;
  if (preparo?.ally) invocarAliados(ctx, preparo.ally, 1);
  if (preparo?.damageLowest) {
    const vivos = state.enemies.filter((e) => e.hp > 0);
    const alvo = vivos.reduce<typeof vivos[number] | undefined>((m, e) => (!m || e.hp < m.hp ? e : m), undefined);
    if (alvo) alvo.hp = Math.max(1, alvo.hp - preparo.damageLowest); // começa ferido, mas a luta não acaba antes de começar
  }
  const compraExtra = preparo?.draw ?? 0;
  state.player.handSize += compraExtra;
  enqueue(ctx, [{ type: "startPlayerTurn" }]);
  drain(ctx);
  state.player.handSize -= compraExtra; // só o 1º turno compra a mais
  return { state: ctx.state, events: ctx.events };
}

/** Custo em energia da carta agora, com os talentos que mexem no custo (Necromante e Assassino). */
function custoComTalentos(state: CombatState, def: CardDef, custo: number): number {
  return custoGenerico(state, def, custoDaMaga(state, def, custoDaElfa(state, def, custoDoGuerreiro(state, def, custoDoAssassino(state, def, custoDoNecromante(state, def, custo))))));
}

/** Custo em energia da carta agora (considera `costIf`). */
export function cardCost(content: Content, state: CombatState, card: CardInstance): number {
  return card.gratis ? 0 : custoComTalentos(state, content.cards[card.id]!, cardCostFor(content.cards[card.id]!, state.player));
}

/** Joga a carta na posição `handIndex`. Não altera o estado recebido. */
export function playCard(
  content: Content, state: CombatState, handIndex: number, targetIndex?: number, sacrificeUid?: number,
): StepResult {
  assertPlayerTurn(state);
  assertNoPending(state);
  const card = state.hand[handIndex];
  if (!card) throw new EngineError(`Não há carta na posição ${handIndex} da mão`);
  const def = content.cards[card.id]!;
  if (hasKeyword({ content, state } as Ctx, card, "unplayable")) throw new EngineError(`${def.name} é injogável`);
  const cost = card.gratis ? 0 : custoComTalentos(state, def, cardCostFor(def, state.player));
  if (cost > state.player.energy) {
    throw new EngineError(`Energia insuficiente para ${def.name} (custo ${cost}, tem ${state.player.energy})`);
  }
  if (def.target === "enemy") {
    const t = targetIndex === undefined ? undefined : state.enemies[targetIndex];
    if (!t) throw new EngineError(`${def.name} precisa de um alvo válido`);
    if (t.hp <= 0) throw new EngineError(`O alvo ${t.name} já está morto`);
  }

  // Necromante: Sangue (a vida que sobra tem de ser pelo menos 1) e Sacrifício (precisa de aliado em campo; com mais de um, o jogador escolhe).
  if (!vidaSuficiente(content, state, def)) throw new EngineError(`Vida insuficiente para ${def.name}`);
  if (exigeSacrificio(def)) {
    const vivos = aliadosVivos(state);
    if (vivos.length === 0) throw new EngineError(`${def.name} exige um aliado para sacrificar`);
    if (pedeEscolhaDeAliado(def)) {
      if (sacrificeUid === undefined && vivos.length > 1) throw new EngineError(`Escolha o aliado a sacrificar com ${def.name}`);
      if (sacrificeUid !== undefined && !vivos.some((a) => a.uid === sacrificeUid)) throw new EngineError("O aliado escolhido não está em campo");
    }
  }

  const ctx = cloneCtx(content, state);
  if (sacrificeUid !== undefined) ctx.sacrificeUid = sacrificeUid;
  const s = ctx.state;
  // Talentos do Necromante que olham a carta jogada: a carta efetiva (Sangue Frio, Primeiro Corte) e os usos de "uma vez por combate".
  const jogada = cartaDaElfa(s, cartaDoGuerreiro(s, cartaDoAssassino(s, cartaEfetiva(s, def))));
  gastarPrimeiroCorte(s, def);
  gastarPassoLeve(s, def);
  gastarTalentosDeCusto(s, def);
  gastarOssadaBarata(s, def);
  gastarTalentosDaElfa(s, def);
  gastarTalentosDaMaga(s, def);
  if (!card.gratis) gastarCustoGenerico(s, def, def.cost); // Receita Guardada: o desconto "1 vez por combate" foi usado
  // Fome do Véu: 1 vez por turno, uma carta "Almas X" custa 1 Alma a menos (só se der para pagar com o desconto).
  const custoAlmas = custoEmAlmas(def);
  if (custoAlmas !== null && talento(s, "fome-do-veu") > 0 && !s.turnUsed.includes("tal:fome-do-veu") && (s.almas ?? 0) >= custoAlmas - 1) {
    s.turnUsed.push("tal:fome-do-veu");
    s.almasDesconto = 1;
  }
  // "Sua próxima carta custa 0": o status paga esta carta e perde 1 (o evento vem depois da carta jogada).
  const gratis = freePlayStatus(s.player.statuses);
  s.hand.splice(handIndex, 1);
  s.player.energy -= cost;
  s.stats.cardsThisTurn += 1;
  if (def.type === "attack") s.stats.attacksThisTurn += 1;
  s.stats.maxCardsInTurn = Math.max(s.stats.maxCardsInTurn, s.stats.cardsThisTurn);
  ctx.events.push(
    def.target === "enemy"
      ? { type: "cardPlayed", card, targetIndex }
      : { type: "cardPlayed", card },
  );
  if (cost > 0) ctx.events.push({ type: "energy", amount: -cost, total: s.player.energy });
  if (gratis) {
    const had = s.player.statuses[gratis]!;
    if (had <= 1) delete s.player.statuses[gratis];
    else s.player.statuses[gratis] = had - 1;
    ctx.events.push({ type: "status", target: "player", status: gratis, amount: -1, total: had - 1 });
  }

  const targets: EntityRef[] =
    def.target === "enemy" ? [targetIndex!]
    : def.target === "allEnemies" ? s.enemies.flatMap((e, i) => (e.hp > 0 ? [i] : []))
    : ["player"];

  // Assassino: o ataque jogado com Sombra a consome e causa mais dano; a Emboscada vale enquanto os efeitos viram ações.
  const sombra = prepararSombra(ctx, def, targets);
  const talentosAss = talentosDaCarta(s, def, cost);
  // Os efeitos viram ações com o Combo de antes desta carta (condições "Combo N+" e "dano por Combo"); depois o Combo sobe 1.
  // Os vários golpes de uma carta contam como UMA carta jogada.
  let efeitos = comFonte(effectsToActions(ctx, jogada.effects, "player", targets), { nome: def.name, tipo: "carta", id: def.id });
  delete s.almasDesconto;
  delete s.emboscada;
  if (sombra.bonus > 0 || talentosAss.danoMais > 0) {
    efeitos = efeitos.map((a) => (a.type === "damage" && a.source === "player"
      ? { ...a, amount: a.amount + talentosAss.danoMais, ...(sombra.bonus > 0 ? { sombra: sombra.bonus } : {}) } : a));
  }
  efeitos = [...efeitos, ...sombra.extras, ...talentosAss.extras, ...extrasDoGuerreiro(s, def), ...extrasDaElfa(s, def, targets), ...extrasDaMaga(s, def, targets, cost)];
  efeitos = cartaDasArvores(s, def, jogada, cost, efeitos); // Bruxa, Alquimista e Espadachim
  // Ordem Feroz (Guardião): na Ordem da Floresta os aliados atacam com +2 de ataque.
  if (idBase(def) === "ordem-da-floresta" && talento(s, "ordem-feroz") > 0) {
    efeitos = efeitos.map((a) => (a.type === "alliesAttack" ? { ...a, bonus: talento(s, "ordem-feroz") } : a));
  }
  // Terra Viva (Guardião): a 1ª carta que aplica Enraizamento em cada combate compra 1 carta.
  if (jogada.effects.some((e) => e.type === "applyStatus" && e.status === "rooted") && umaVezPorCombate(s, "terra-viva")) {
    efeitos = [...efeitos, { type: "draw", amount: 1 }, { type: "gainBlock", target: "player", amount: 3 }];
  }
  // Limiar: abaixo da metade da vida, os ataques causam +2 de dano em cada golpe.
  if (def.type === "attack" && talento(s, "limiar") > 0 && s.player.hp * 2 < s.player.maxHp) {
    efeitos = efeitos.map((a) => (a.type === "damage" && a.source === "player" ? { ...a, amount: a.amount + 1 } : a));
  }
  // Poção (Alquimista): soma 1 de Instabilidade depois do efeito. Catalisador: a primeira do turno tem o efeito dobrado.
  const pocao = def.keywords?.includes("potion") === true && s.instabilidade !== null;
  if (pocao) {
    if ((s.player.statuses["catalyst"] ?? 0) > 0 && !s.turnUsed.includes("catalyst")) {
      s.turnUsed.push("catalyst");
      efeitos = [...efeitos, ...effectsToActions(ctx, jogada.effects, "player", targets)];
    }
    // Primeira Mistura (talento): a primeira Poção do combate aplica Veneno a mais.
    const veneno = takeOncePerCombat(s.modifiers, s.modsUsed, "firstPotionPoison");
    if (veneno > 0) {
      const alvos = def.target === "self" ? s.enemies.flatMap((e, i) => (e.hp > 0 ? [i] : [])) : targets;
      efeitos = [...efeitos, ...alvos.map((target): GameAction => ({ type: "applyStatus", target, status: "poison", amount: veneno, source: "player" }))];
    }
    efeitos = pocaoDasArvores(s, efeitos); // Mão Leve e Mestre Boticário
    efeitos = [...efeitos, { type: "gainInstability", amount: 1 }];
  }
  const bonusDoPrimeiroAtaque = def.type === "attack" ? takeOncePerCombat(s.modifiers, s.modsUsed, "firstAttackCombo") : 0;
  const ganchosDoCombo = [...changeCombo(ctx, 1 + bonusDoPrimeiroAtaque), ...comboDasArvores(s)];
  // Ganchos de "carta jogada" rodam antes dos efeitos; a carta só vai para a pilha no fim.
  // O dano da carta é marcado: só ele consome e recebe o bônus por carta (Marca).
  enqueue(ctx, [
    ...cardPlayedHooks(ctx, card),
    ...relicHooks(ctx, "cardPlayed", { targets, cardType: def.type, cardNumber: ctx.state.stats.cardsThisTurn }),
    ...ganchosDoCombo,
    ...efeitos.map((a): GameAction => (a.type === "damage" && a.card !== false ? { ...a, card: true } : a)),
    { type: "cardResolved", card },
  ]);
  drain(ctx);
  return { state: s, events: ctx.events };
}

/**
 * Usa a poção do espaço `slot`: sem custo de energia, uma vez só. Os efeitos passam pela mesma
 * fila das cartas. Não altera o estado recebido.
 */
export function usePotion(content: Content, state: CombatState, slot: number, targetIndex?: number): StepResult {
  assertPlayerTurn(state);
  assertNoPending(state);
  const id = state.potions[slot];
  if (!id) throw new EngineError(`Não há poção no espaço ${slot}`);
  const def = content.potions[id]!;
  if (def.target === "enemy") {
    const t = targetIndex === undefined ? undefined : state.enemies[targetIndex];
    if (!t) throw new EngineError(`${def.name} precisa de um alvo válido`);
    if (t.hp <= 0) throw new EngineError(`O alvo ${t.name} já está morto`);
  }
  const ctx = cloneCtx(content, state);
  ctx.state.potions.splice(slot, 1);
  ctx.state.stats.potionsUsed += 1;
  ctx.events.push(
    def.target === "enemy" ? { type: "potion", slot, potion: id, targetIndex } : { type: "potion", slot, potion: id },
  );
  const targets: EntityRef[] =
    def.target === "enemy" ? [targetIndex!]
    : def.target === "allEnemies" ? ctx.state.enemies.flatMap((e, i) => (e.hp > 0 ? [i] : []))
    : ["player"];
  enqueue(ctx, effectsToActions(ctx, def.effects, "player", targets));
  enqueue(ctx, relicHooks(ctx, "potionUsed"));
  drain(ctx);
  return { state: ctx.state, events: ctx.events };
}

/** Encerra o turno do jogador, executa os inimigos e abre o turno seguinte. */
export function endTurn(content: Content, state: CombatState): StepResult {
  assertPlayerTurn(state);
  assertNoPending(state);
  const ctx = cloneCtx(content, state);
  enqueue(ctx, [
    { type: "endPlayerTurn" },
    { type: "alliesAttack" }, // os aliados atacam no fim do turno do jogador, antes dos inimigos
    { type: "allyTurnEnd" }, // os aliados temporários (Espírito do Véu) perdem um turno
    ...ctx.state.enemies.map((_, enemy) => ({ type: "startEnemyTurn" as const, enemy })),
    { type: "startPlayerTurn" },
  ]);
  drain(ctx);
  return { state: ctx.state, events: ctx.events };
}

/**
 * Escolhe a carta `handIndex` da mão para descartar, quando o jogo pediu um descarte. Quando as escolhas
 * acabam, volta a resolver o que estava parado.
 */
export function chooseDiscard(content: Content, state: CombatState, handIndex: number): StepResult {
  assertPlayerTurn(state);
  const pending = state.pending;
  if (!pending) throw new EngineError("Não há descarte para escolher agora");
  const card = state.hand[handIndex];
  if (!card) throw new EngineError(`Não há carta na posição ${handIndex} da mão`);
  const ctx = cloneCtx(content, state);
  const s = ctx.state;
  s.hand.splice(handIndex, 1);
  s.discardPile.push(card);
  ctx.events.push({ type: "discard", card });
  const left = pending.count - 1;
  if (left > 0 && s.hand.length > 0) {
    s.pending = { ...pending, count: Math.min(left, s.hand.length), then: pending.then };
    return { state: s, events: ctx.events };
  }
  s.pending = null;
  enqueue(ctx, pending.then);
  drain(ctx);
  return { state: s, events: ctx.events };
}

/** Trava de segurança: no máximo esta quantidade de cartas jogadas por turno (evita loops infinitos de compra). */
export const MAX_CARDS_PER_TURN = 100;

/** Ao bater o limite de cartas do turno (sem descarte pendente), avisa e encerra o turno do jogador. */
function applyCardLimit(content: Content, step: StepResult): StepResult {
  const s = step.state;
  if (s.phase !== "player" || s.pending || s.stats.cardsThisTurn < MAX_CARDS_PER_TURN) return step;
  const fim = endTurn(content, s);
  return { state: fim.state, events: [...step.events, { type: "turnLimit", limit: MAX_CARDS_PER_TURN }, ...fim.events] };
}

export function applyAction(content: Content, state: CombatState, action: Action): StepResult {
  if (action.type === "discard") return applyCardLimit(content, chooseDiscard(content, state, action.handIndex));
  if (action.type === "endTurn") return endTurn(content, state);
  if (action.type === "usePotion") return usePotion(content, state, action.slot, action.targetIndex);
  return applyCardLimit(content, playCard(content, state, action.handIndex, action.targetIndex, action.sacrificeUid));
}

/** Todas as ações válidas agora (cada carta e cada poção × cada alvo possível, mais encerrar o turno). */
export function legalActions(content: Content, state: CombatState): Action[] {
  if (state.phase !== "player") return [];
  // Com um descarte pendente, a única jogada é escolher a carta.
  if (state.pending) return state.hand.map((_, handIndex) => ({ type: "discard" as const, handIndex }));
  const actions: Action[] = [];
  state.hand.forEach((card, handIndex) => {
    const def = content.cards[card.id]!;
    if (def.keywords?.includes("unplayable")) return;
    if ((card.gratis ? 0 : custoComTalentos(state, def, cardCostFor(def, state.player))) > state.player.energy) return;
    if (!vidaSuficiente(content, state, def)) return;
    // Cartas de Sacrifício: sem aliado em campo não são jogáveis; com escolha, uma jogada para cada aliado que pode ser sacrificado.
    const vivos = aliadosVivos(state);
    if (exigeSacrificio(def) && vivos.length === 0) return;
    const escolhas: (number | undefined)[] = pedeEscolhaDeAliado(def) ? vivos.map((x) => x.uid) : [undefined];
    for (const sacrificeUid of escolhas) {
      const extra = sacrificeUid === undefined ? {} : { sacrificeUid };
      if (def.target === "enemy") {
        state.enemies.forEach((e, targetIndex) => {
          if (e.hp > 0) actions.push({ type: "playCard", handIndex, targetIndex, ...extra });
        });
      } else {
        actions.push({ type: "playCard", handIndex, ...extra });
      }
    }
  });
  state.potions.forEach((id, slot) => {
    if (content.potions[id]!.target === "enemy") {
      state.enemies.forEach((e, targetIndex) => {
        if (e.hp > 0) actions.push({ type: "usePotion", slot, targetIndex });
      });
    } else {
      actions.push({ type: "usePotion", slot });
    }
  });
  actions.push({ type: "endTurn" });
  return actions;
}

/** Dano final de um ataque de `base`, já com Força, Fraco e Vulnerável. */
export function previewDamage(state: CombatState, source: EntityRef, target: EntityRef, base: number): number {
  return calcDamage(base, entity(state, source).statuses, entity(state, target).statuses);
}

export interface Intent {
  action: string;
  kind: "attack" | "defend" | "buff" | "debuff";
  /** Dano final por golpe contra o jogador (com os status atuais) e número de golpes. */
  damage: number;
  hits: number;
  block: number;
  /** Quem leva o ataque: o herói, um aliado (`allyUid`: o da Provocação ou o sorteado no anúncio) ou todos (`area`: herói e aliados). */
  alvo: "heroi" | "aliado" | "todos";
  allyUid: number | null;
}

/** O que o inimigo anunciou para o próximo turno dele. */
export function getIntent(content: Content, state: CombatState, enemyIndex: number): Intent {
  const action = findEnemyAction({ content, state, events: [], queue: [] }, enemyIndex);
  let damage = 0, hits = 0, block = 0, area = false;
  for (const e of action.effects) {
    if (e.type === "damage") {
      damage = previewDamage(state, enemyIndex, "player", scaleDown(e.amount, state.enemies[enemyIndex]!.dmgScale));
      hits = e.hits ?? 1;
      area = e.area === true;
    }
    if (e.type === "block") block += e.amount;
  }
  // Enraizamento: o próximo ataque causa metade do dano.
  if (hits > 0 && (state.enemies[enemyIndex]!.statuses["rooted"] ?? 0) > 0) damage = Math.floor(damage / 2);
  const provocador = hits > 0 && !area ? alvoDoAtaque(state, enemyIndex) : null;
  return {
    action: action.id, kind: action.intent, damage, hits, block,
    alvo: hits === 0 ? "heroi" : area ? "todos" : provocador ? "aliado" : "heroi", allyUid: provocador?.uid ?? null,
  };
}

function assertNoPending(state: CombatState): void {
  if (state.pending) throw new EngineError("Escolha primeiro as cartas a descartar");
}

function assertPlayerTurn(state: CombatState): void {
  if (state.phase !== "player") throw new EngineError(`O combate já terminou (${state.phase})`);
}
