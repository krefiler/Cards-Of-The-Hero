// Modelo de visão: o que a tela mostra *agora*. Ele é atualizado evento por evento,
// na velocidade da animação, e nunca decide nada: só espelha o que o motor já decidiu.
import { volatilAtivo } from "./lua";
import { statusNameEm } from "./text";
import { SPRITES_INIMIGOS } from "../render/catalogo";
import { tipoDaFonte } from "../render/faiscas";
import { pesoDoGolpe, type PesoDoGolpe } from "../render/impacto";
import {
  NOMES_DAS_FASES, STATUSES, keepsBlockAmong, type CardInstance, type CombatEvent, type CombatState, type Content, type EntityRef, type FonteDeDano, type Statuses, type TipoDano,
} from "../engine";

export interface ViewEntity {
  hp: number;
  maxHp: number;
  block: number;
  statuses: Statuses;
}

export interface ViewEnemy extends ViewEntity {
  uid: number;
  defId: string;
  name: string;
  dead: boolean;
  /** Escondida enquanto o inimigo age, até o motor anunciar a próxima. */
  intentHidden: boolean;
}

/** Aliado como a tela o mostra agora. */
export interface ViewAlly {
  uid: number;
  defId: string;
  name: string;
  hp: number;
  maxHp: number;
  attack: number;
  stage: number;
  taunt: boolean;
  thorns: number;
  /** Turnos que restam ao aliado temporário (Espírito do Véu); sem o campo, fica até morrer. */
  turns?: number;
  /** Não cresce (aliados do Necromante). */
  noGrowth?: boolean;
  /** O ataque ignora o bloqueio. */
  ignoresBlock?: boolean;
}

export interface View {
  turn: number;
  energy: number;
  maxEnergy: number;
  player: ViewEntity;
  enemies: ViewEnemy[];
  /** Aliados do herói em campo (vazio nas classes sem aliados). */
  allies: ViewAlly[];
  hand: CardInstance[];
  drawCount: number;
  discardCount: number;
  exhaustCount: number;
  /** Combo do turno. */
  combo: number;
  /** Fase da Lua do herói (0 Crescente, 1 Cheia, 2 Minguante); null nas classes que não usam. */
  fase: number | null;
  /** Instabilidade do herói (Alquimista Errante); null nas classes que não usam. */
  instabilidade: number | null;
  /** Almas do herói (Necromante); null nas classes que não usam. */
  almas: number | null;
  /** Inimigos que a última carta jogada atinge (para a Emboscada cair sobre eles quando ela gasta Sombra). */
  alvosDaCarta?: number[];
  /** Poderes já jogados nesta luta. */
  powerCount: number;
  /** As cartas desses Poderes, em ordem (a barra de Poderes ativos). */
  powers: CardInstance[];
  /** Cartas jogadas cuja resolução ainda não terminou. */
  limbo: CardInstance[];
  /** Poções nos espaços (a tela tira a poção no instante em que o evento chega). */
  potions: string[];
  /** Descartes que o jogo ainda espera do jogador (a carta jogada fica em `limbo` até lá). */
  pendingDiscards: number;
}

export type FxColor = "damage" | "block" | "poison" | "buff" | "debuff" | "heal";

/** Alvo de um efeito visual: o herói, um inimigo (índice) ou um aliado (uid). */
export type FxTarget = EntityRef | { ally: number };

export type Fx =
  /** `fonte`: o dano que não vem de um ataque diz de onde veio (o número ganha ícone e nome: "Queimar -2"). */
  | { type: "float"; target: FxTarget; text: string; color: FxColor; fonte?: FonteDeDano }
  /** A carta da mão treme: no fim do turno ela vai causar o efeito dela. */
  | { type: "cartaPisca"; uid: number }
  /** Faísca de impacto no alvo (reação elemental): partículas na cor do tipo. */
  | { type: "faisca"; target: FxTarget; tipo: TipoDano; reacao?: string }
  /** `propria`: perda de vida que a carta cobra (Sangue, veneno): não interrompe o gesto de habilidade do herói com a animação de dano. */
  | { type: "shake"; target: FxTarget; propria?: true; peso?: PesoDoGolpe; fonte?: FonteDeDano; dano?: number; tipo?: TipoDano }
  /** `intencao`: o tipo da ação (ataque, buff...), para escolher o gesto do sprite. */
  | { type: "lunge"; enemy: number; intencao?: "attack" | "defend" | "buff" | "debuff"; acao?: string; tipoDano?: TipoDano }
  /** O aliado `uid` avança sobre os inimigos para atacar. */
  | { type: "allyLunge"; uid: number; tipoDano?: TipoDano }
  /** O aliado morreu: some em fade no lugar `index` em que estava. */
  | { type: "allyGone"; ally: ViewAlly; index: number }
  | { type: "cardPlay"; card: CardInstance; tipoDano?: TipoDano; /** Inimigo alvo (se a carta tem um só). */ target?: number; /** O Volátil estava ativo na hora da jogada. */ volatil?: true; /** A Fúria que o herói tinha ao jogar (para o corte de Fúria). */ furia?: number; /** A Mira que o herói tinha ao jogar (o ataque a gasta: a flecha vai carregada). */ mira?: number }
  /** Um efeito visual do herói sobre os inimigos vivos (a Detonação). */
  | { type: "efeitoSobreInimigos"; nome: string; alvos: number[] }
  /** Um efeito visual do herói no lugar `index` da fila de aliados (os ossos que se erguem, a explosão do sacrifício). */
  | { type: "efeitoNoAliado"; nome: "erguer_ossos" | "explosao_ossos" | "cura"; index: number }
  /** Um efeito visual da biblioteca do herói sobre o próprio herói (a cura do Guardião). */
  | { type: "efeitoNoHeroi"; nome: string }
  /** O herói ataca `alvo` com o efeito `nome` (o dano do Contra-Ataque ao esquivar). */
  | { type: "ataqueDoHeroi"; alvo: number; nome: string }
  | { type: "death"; target: EntityRef; /** Morreu pela Sublimação: evapora (sem o "morrer"). */ sublimacao?: true }
  | { type: "victory" }
  | { type: "cardGone"; card: CardInstance; to: "discard" | "exhaust" }
  | { type: "banner"; text: string };

export interface Step {
  /** Tempo (ms) até o próximo evento. */
  delay: number;
  fx: Fx[];
}

const copy = (s: Statuses): Statuses => ({ ...s });

/**
 * Estado visual do instante anterior ao primeiro evento: mão vazia, tudo no baralho.
 * `opening` são os eventos da abertura: cartas que eles adicionam (ex.: Queimadura do Núcleo Instável)
 * ainda não existem nesse instante, e o evento `addCard` as conta quando chegar.
 */
export function initialView(state: CombatState, opening: CombatEvent[] = []): View {
  const added = opening.filter((e) => e.type === "addCard").length;
  const total =
    state.drawPile.length + state.hand.length + state.discardPile.length + state.exhaustPile.length - added;
  return {
    turn: 0,
    energy: 0,
    maxEnergy: state.player.maxEnergy,
    // Nada tira nem dá vida na abertura do combate, então a vida de agora é a de antes do primeiro evento
    // (importa porque a run entra na luta ferida).
    player: { hp: state.player.hp, maxHp: state.player.maxHp, block: 0, statuses: {} },
    enemies: state.enemies.map((e) => ({
      uid: e.uid, defId: e.defId, name: e.name,
      hp: e.maxHp, maxHp: e.maxHp, block: 0, statuses: {}, dead: false, intentHidden: false,
    })),
    allies: [],
    hand: [],
    drawCount: total,
    discardCount: 0,
    exhaustCount: 0,
    combo: 0,
    fase: state.fase === null ? null : 0,
    instabilidade: state.instabilidade === null ? null : 0,
    almas: state.almas === undefined ? null : 0,
    powerCount: 0,
    powers: [],
    limbo: [],
    potions: [...state.potions],
    pendingDiscards: 0,
  };
}

/** Força a tela a bater com o estado do motor (usado ao fim de cada animação). */
export function snapView(view: View, state: CombatState): void {
  view.turn = state.turn;
  view.energy = state.player.energy;
  view.maxEnergy = state.player.maxEnergy;
  view.player = { hp: state.player.hp, maxHp: state.player.maxHp, block: state.player.block, statuses: copy(state.player.statuses) };
  view.enemies = state.enemies.map((e) => ({
    uid: e.uid, defId: e.defId, name: e.name,
    hp: e.hp, maxHp: e.maxHp, block: e.block, statuses: copy(e.statuses),
    dead: e.hp <= 0, intentHidden: false,
  }));
  view.allies = (state.allies ?? []).map(viewAlly);
  view.hand = state.hand.map((c) => ({ ...c }));
  view.drawCount = state.drawPile.length;
  view.discardCount = state.discardPile.length;
  view.exhaustCount = state.exhaustPile.length;
  view.combo = state.combo;
  view.fase = state.fase;
  view.instabilidade = state.instabilidade;
  view.almas = state.almas ?? null;
  view.powerCount = state.powerPile.length;
  view.powers = state.powerPile.map((c) => ({ ...c }));
  view.limbo = [];
  view.potions = [...state.potions];
  view.pendingDiscards = state.pending?.count ?? 0;
}

export function viewAlly(a: { uid: number; defId: string; name: string; hp: number; maxHp: number; attack: number; stage: number; taunt: boolean; thorns: number; turns?: number; noGrowth?: boolean; ignoresBlock?: boolean }): ViewAlly {
  return {
    uid: a.uid, defId: a.defId, name: a.name, hp: a.hp, maxHp: a.maxHp, attack: a.attack, stage: a.stage, taunt: a.taunt, thorns: a.thorns,
    ...(a.turns !== undefined ? { turns: a.turns } : {}),
    ...(a.noGrowth ? { noGrowth: true } : {}),
    ...(a.ignoresBlock ? { ignoresBlock: true } : {}),
  };
}

function entity(view: View, ref: EntityRef): ViewEntity {
  return ref === "player" ? view.player : view.enemies[ref]!;
}

const none: Step = { delay: 0, fx: [] };

/** O texto do número flutuante: o dano do herói que não vem de um ataque leva o nome da origem ("Queimar -2") e o ícone dela. */
function textoDoDano(valor: string, alvo: EntityRef, fonte?: FonteDeDano): { text: string; fonte?: FonteDeDano } {
  return alvo === "player" && fonte ? { text: `${fonte.nome} ${valor}`, fonte } : { text: valor };
}

/** Aplica um evento do motor ao modelo de visão e diz que efeitos tocar e quanto esperar. */
/** Tempos que a animação do herói impõe ao combate: o ataque causa o dano na estocada, e a morte leva um tempo. */
export interface Temporizacao {
  /** Do início da animação de ataque até o quadro da estocada (ms). */
  impactoMs: number;
  /** Duração da animação de morrer (ms). */
  morteMs: number;
  /** Efeitos de carta que viajam até o alvo (o frasco): quanto o dano espera, depois do impacto acima, pela chegada deles (ms). */
  voosMs?: Record<string, number>;
  /** Projéteis com física: da carga ao contato (ms) do efeito `efeito` até os alvos (a posição deles muda o voo); manda sobre `voosMs`. */
  vooDe?: (efeito: string, alvos: number[]) => number | undefined;
}

/** O que se sabe de um golpe olhando o lote de eventos inteiro: parte de uma salva, ou o golpe que mata. */
export interface InfoDoGolpe { parcial: boolean; total: number; mata: boolean }
const golpesDoLote = new WeakMap<object, InfoDoGolpe>();

/**
 * Anota os eventos de dano do lote: acertos seguidos no mesmo alvo formam uma salva (cada acerto é leve; o último pesa o
 * total), e o dano seguido de uma morte do mesmo alvo é o golpe que mata.
 */
export function anotarGolpes(events: readonly CombatEvent[]): void {
  for (let i = 0; i < events.length; i++) {
    const ev = events[i]!;
    if (ev.type !== "damage") continue;
    let fim = i;
    let total = ev.hpLost;
    while (events[fim + 1]?.type === "damage" && (events[fim + 1] as { target: unknown }).target === ev.target && !ev.fonte) {
      fim++;
      total += (events[fim] as { hpLost: number }).hpLost;
    }
    const depois = events.slice(fim + 1, fim + 4).some((e) => e.type === "death" && e.target === ev.target);
    for (let j = i; j <= fim; j++) {
      const ultimo = j === fim;
      golpesDoLote.set(events[j]!, { parcial: !ultimo, total: ultimo ? total : (events[j] as { hpLost: number }).hpLost, mata: ultimo && depois });
    }
    i = fim;
  }
}

/** O tipoDano do ataque do aliado `uid`. */
export function tipoDoAliado(view: View, content: Content, uid: number): TipoDano | undefined {
  const a = view.allies.find((x) => x.uid === uid);
  return a ? content.allies[a.defId]?.tipoDano : undefined;
}

function pesoDoEvento(view: View, ev: CombatEvent, alvo: FxTarget, dano: number): PesoDoGolpe {
  const info = golpesDoLote.get(ev);
  const vida = typeof alvo === "object" ? (view.allies.find((a) => a.uid === alvo.ally)?.maxHp ?? 0) : entity(view, alvo).maxHp;
  if (!info) return pesoDoGolpe(dano, vida, false);
  if (info.parcial) return "leve";
  return pesoDoGolpe(info.total, vida, info.mata);
}

export function applyEvent(view: View, ev: CombatEvent, content: Content, tempo: Temporizacao | null = null): Step {
  switch (ev.type) {
    case "combatStart":
    case "intent":
      if (ev.type === "intent") view.enemies[ev.enemy]!.intentHidden = false;
      return none;

    case "turnStart":
      view.turn = ev.turn;
      view.energy = view.maxEnergy;
      if (!keepsBlockAmong(view.player.statuses)) view.player.block = 0;
      return { delay: 350, fx: [{ type: "banner", text: `Turno ${ev.turn}` }] };

    case "shuffle":
      view.drawCount += view.discardCount;
      view.discardCount = 0;
      return { delay: 250, fx: [] };

    case "draw":
      view.drawCount -= 1;
      view.hand.push(ev.card);
      return { delay: 70, fx: [] };

    case "turnLimit":
      return { delay: 900, fx: [{ type: "banner", text: `Limite de ${ev.limit} cartas: fim do turno` }] };

    case "handOverflow":
      view.drawCount -= 1;
      view.discardCount += 1;
      return { delay: 60, fx: [] };

    case "cardPlayed":
      view.alvosDaCarta = ev.targetIndex !== undefined ? [ev.targetIndex]
        : content.cards[ev.card.id]?.target === "allEnemies" ? view.enemies.flatMap((e, i) => (e.dead ? [] : [i])) : [];
      view.hand = view.hand.filter((c) => c.uid !== ev.card.uid);
      view.limbo.push(ev.card);
      // Com o herói animado, o ataque espera a estocada: o dano (e os números) só aparecem nesse quadro.
      return {
        delay: tempo && content.cards[ev.card.id]?.type === "attack"
          ? Math.max(220, tempo.impactoMs + (tempo.vooDe?.(content.cards[ev.card.id]!.efeito ?? "", view.alvosDaCarta) ?? tempo.voosMs?.[content.cards[ev.card.id]!.efeito ?? ""] ?? 0))
          : 220,
        fx: [{
          type: "cardPlay", card: ev.card, ...(content.cards[ev.card.id]?.tipoDano ? { tipoDano: content.cards[ev.card.id]!.tipoDano! } : {}), ...(ev.targetIndex !== undefined ? { target: ev.targetIndex } : {}),
          // Pó de Faísca e afins: o "Volátil:" já vale quando a carta é jogada? (a Instabilidade desta carta ainda não entrou)
          ...(volatilAtivo(view.instabilidade) ? { volatil: true } : {}),
          ...((view.player.statuses["furia"] ?? 0) > 0 ? { furia: view.player.statuses["furia"]! } : {}),
          ...((view.player.statuses["mira"] ?? 0) > 0 ? { mira: view.player.statuses["mira"]! } : {}),
        }],
      };

    case "energy":
      view.energy = ev.total;
      return none;

    case "block": {
      entity(view, ev.target).block = ev.total;
      return { delay: 170, fx: [{ type: "float", target: ev.target, text: `+${ev.amount}`, color: "block" }] };
    }

    case "damage": {
      const e = entity(view, ev.target);
      e.hp = ev.hp;
      e.block = Math.max(0, e.block - ev.blocked);
      const fx: Fx[] = [
        { type: "float", target: ev.target, ...textoDoDano(ev.hpLost > 0 ? `-${ev.hpLost}` : "0", ev.target, ev.fonte), color: "damage" },
      ];
      if (ev.armored) fx.push({ type: "float", target: ev.target, text: `ARMADURA -${ev.armored}`, color: "block" });
      if (ev.hpLost > 0) fx.push({ type: "shake", target: ev.target, peso: pesoDoEvento(view, ev, ev.target, ev.hpLost), dano: ev.hpLost, ...(ev.fonte ? { fonte: ev.fonte, tipo: tipoDaFonte(ev.fonte.id) } : {}) });
      return { delay: 260, fx };
    }

    case "hpLoss": {
      entity(view, ev.target).hp = ev.hp;
      return {
        delay: 230,
        fx: [
          ...(ev.sangramento && ev.target !== "player" ? [{ type: "efeitoSobreInimigos" as const, nome: "sangue", alvos: [ev.target] }] : []),
          { type: "float", target: ev.target, ...textoDoDano(`-${ev.amount}`, ev.target, ev.fonte), color: "poison" },
          { type: "shake", target: ev.target, propria: true, peso: pesoDoEvento(view, ev, ev.target, ev.amount), dano: ev.amount, tipo: tipoDaFonte(ev.fonte?.id, ev.sangramento), ...(ev.fonte ? { fonte: ev.fonte } : {}) },
        ],
      };
    }

    case "status": {
      const statuses = entity(view, ev.target).statuses;
      if (ev.total === 0) delete statuses[ev.status];
      else statuses[ev.status] = ev.total;
      // Inimigo atordoado ou congelado: o turno dele passa sem "enemyAction", mas o bloqueio dele some do mesmo jeito.
      if ((ev.status === "stunned" || ev.status === "frozen") && ev.total === 0 && ev.target !== "player" && !keepsBlockAmong(statuses)) entity(view, ev.target).block = 0;
      const name = statusNameEm(ev.status, ev.target !== "player");
      const debuff = STATUSES[ev.status]?.debuff ?? false;
      const positive = ev.amount > 0;
      return {
        delay: positive ? 170 : 60,
        fx: positive
          ? [
            // Todo Sangramento aplicado a um inimigo faz o sangue jorrar (o efeito só existe na biblioteca do Assassino).
            ...(ev.status === "bleed" && ev.target !== "player" ? [{ type: "efeitoSobreInimigos" as const, nome: "sangue", alvos: [ev.target] }] : []),
            // Todo Enraizamento aplicado a um inimigo faz as raízes brotarem sob ele (o efeito só existe na biblioteca do Guardião).
            // Ganhar Ressonância faz o brilho subir em volta da Maga.
            ...(ev.status === "resonance" && ev.target === "player" ? [{ type: "efeitoNoHeroi" as const, nome: "ressonancia" }] : []),
            ...(ev.status === "rooted" && ev.target !== "player" ? [{ type: "efeitoSobreInimigos" as const, nome: "lancas_raiz", alvos: [ev.target] }] : []),
            { type: "float", target: ev.target, text: `${name} ${ev.amount > 0 ? "+" : ""}${ev.amount}`, color: debuff ? "debuff" : "buff" },
          ]
          // Um ataque que gasta Sombra faz a Emboscada cair sobre o alvo.
          : ev.status === "umbra" && ev.target === "player" && ev.amount < 0 && (view.alvosDaCarta?.length ?? 0) > 0
            ? [{ type: "efeitoSobreInimigos" as const, nome: "emboscada", alvos: view.alvosDaCarta! }]
            : [],
      };
    }

    case "exhaust": {
      view.exhaustCount += 1;
      if (ev.reason === "played") view.limbo = view.limbo.filter((c) => c.uid !== ev.card.uid);
      else view.hand = view.hand.filter((c) => c.uid !== ev.card.uid);
      return { delay: 120, fx: [{ type: "cardGone", card: ev.card, to: "exhaust" }] };
    }

    case "power":
      view.powerCount += 1;
      view.powers.push(ev.card);
      view.limbo = view.limbo.filter((c) => c.uid !== ev.card.uid);
      return { delay: 200, fx: [{ type: "banner", text: "Poder ativo" }] };

    case "addCard": {
      if (ev.pile === "drawPile") view.drawCount += 1;
      else if (ev.pile === "discardPile") view.discardCount += 1;
      else view.hand.push(ev.card);
      const name = content.cards[ev.card.id]?.name ?? ev.card.id;
      return { delay: 120, fx: [{ type: "float", target: "player", text: `+${name}`, color: "debuff" }] };
    }

    case "dodge":
      return {
        delay: 260,
        fx: [
          { type: "efeitoNoHeroi", nome: "esquiva" },
          { type: "float", target: "player", text: "ESQUIVOU!", color: "buff" },
          // Contra-Ataque: o herói revida o atacante.
          ...((view.player.statuses["counter"] ?? 0) > 0 && typeof ev.enemy === "number" ? [{ type: "ataqueDoHeroi" as const, alvo: ev.enemy, nome: "corte" }] : []),
        ],
      };

    case "reaction":
      return {
        delay: 520,
        fx: [
          { type: "banner", text: `${ev.name}!` },
          { type: "faisca", target: ev.target, tipo: ev.id === "estilhaco" ? "gelo" : ev.id === "explosao" ? "raio" : "fogo", reacao: ev.id },
          // A reação cai sobre o alvo (a que acerta todos, em cada inimigo vivo); só existe na biblioteca da Maga.
          { type: "efeitoSobreInimigos", nome: `reacao_${ev.id}`, alvos: content.reactions[ev.id]?.target === "allEnemies" ? view.enemies.flatMap((e, i) => (e.dead ? [] : [i])) : typeof ev.target === "number" ? [ev.target] : [] },
        ],
      };

    case "discard":
      view.hand = view.hand.filter((c) => c.uid !== ev.card.uid);
      view.discardCount += 1;
      view.pendingDiscards = Math.max(0, view.pendingDiscards - 1);
      return { delay: 200, fx: [{ type: "cardGone", card: ev.card, to: "discard" }] };

    case "choice":
      view.pendingDiscards = ev.count;
      return none;

    case "heal":
      entity(view, ev.target).hp = ev.hp;
      return {
        delay: 200,
        fx: [
          ...(ev.target === "player" ? [{ type: "efeitoNoHeroi" as const, nome: "cura" }] : []),
          { type: "float", target: ev.target, text: `+${ev.amount}`, color: "heal" },
        ],
      };

    case "combo":
      view.combo = ev.total;
      return none;

    case "moon":
      view.fase = ev.phase;
      return { delay: 700, fx: [{ type: "banner", text: `Lua ${NOMES_DAS_FASES[ev.phase]}!` }, { type: "efeitoNoHeroi", nome: "troca_fase" }] };

    case "instability":
      view.instabilidade = ev.total;
      return { delay: ev.amount > 0 ? 150 : 0, fx: [] };

    case "souls":
      view.almas = ev.total;
      return ev.amount > 0
        ? { delay: 150, fx: [{ type: "float", target: "player", text: `+${ev.amount} Alma${ev.amount > 1 ? "s" : ""}`, color: "buff" }] }
        : { delay: 0, fx: [] };

    case "sacrifice": {
      // O aliado ainda está na fila (o allyDeath que o tira vem depois): a explosão cai no lugar dele.
      const index = view.allies.findIndex((a) => a.uid === ev.uid);
      return {
        delay: 120,
        fx: [
          ...(index >= 0 ? [{ type: "efeitoNoAliado" as const, nome: "explosao_ossos" as const, index }] : []),
          { type: "float", target: { ally: ev.uid }, text: "sacrificado", color: "debuff" },
        ],
      };
    }

    case "allyTurns": {
      const a = view.allies.find((x) => x.uid === ev.uid);
      if (a) a.turns = ev.turns;
      return none;
    }

    case "detonation":
      return {
        delay: 700,
        fx: [
          { type: "efeitoSobreInimigos", nome: "detonacao", alvos: view.enemies.flatMap((e, i) => (e.dead ? [] : [i])) },
          { type: "banner", text: "Detonação!" },
        ],
      };

    case "gold":
      return { delay: 120, fx: [{ type: "float", target: "player", text: `+${ev.amount} ouro`, color: "buff" }] };

    case "relic":
      return { delay: 100, fx: [{ type: "float", target: "player", text: content.relics[ev.relic]?.name ?? ev.relic, color: "buff" }] };

    case "potion":
      view.potions.splice(ev.slot, 1);
      return { delay: 200, fx: [{ type: "banner", text: content.potions[ev.potion]?.name ?? ev.potion }] };

    case "summon": {
      // O espaço é novo ou o de um invocado morto: a tela o substitui.
      view.enemies[ev.index] = { ...ev.enemy, block: 0, statuses: {}, dead: false, intentHidden: false };
      return { delay: 380, fx: [{ type: "float", target: ev.index, text: `+${ev.enemy.name}`, color: "debuff" }] };
    }

    case "allySummon":
      view.allies.push(viewAlly(ev.ally));
      return {
        delay: 380,
        fx: [
          { type: "efeitoNoAliado", nome: "erguer_ossos", index: view.allies.length - 1 },
          { type: "float", target: { ally: ev.ally.uid }, text: `+${ev.ally.name}`, color: "buff" },
        ],
      };

    case "allyChange": {
      const i = view.allies.findIndex((a) => a.uid === ev.ally.uid);
      if (i >= 0) view.allies[i] = viewAlly(ev.ally);
      const texto = ev.cause === "heal" ? "cura" : ev.cause === "grow" ? "cresce" : "+vida/ataque";
      return {
        delay: ev.cause === "grow" ? 130 : 200,
        fx: [
          ...(ev.cause === "heal" && i >= 0 ? [{ type: "efeitoNoAliado" as const, nome: "cura" as const, index: i }] : []),
          { type: "float", target: { ally: ev.ally.uid }, text: texto, color: ev.cause === "heal" ? "heal" : "buff" },
        ],
      };
    }

    case "allyAttack":
      return { delay: 320, fx: [{ type: "allyLunge", uid: ev.uid, ...(tipoDoAliado(view, content, ev.uid) ? { tipoDano: tipoDoAliado(view, content, ev.uid)! } : {}) }] };

    case "allyDamage": {
      const a = view.allies.find((x) => x.uid === ev.uid);
      if (a) a.hp = ev.hp;
      return {
        delay: 260,
        fx: [
          { type: "float", target: { ally: ev.uid }, text: ev.hpLost > 0 ? `-${ev.hpLost}` : "0", color: "damage" },
          ...(ev.hpLost > 0 ? [{ type: "shake" as const, target: { ally: ev.uid }, peso: pesoDoEvento(view, ev, { ally: ev.uid }, ev.hpLost), dano: ev.hpLost }] : []),
        ],
      };
    }

    case "allyDeath": {
      const index = view.allies.findIndex((a) => a.uid === ev.uid);
      if (index < 0) return none;
      const [ally] = view.allies.splice(index, 1);
      return { delay: 320, fx: [{ type: "allyGone", ally: { ...ally!, hp: 0 }, index }] };
    }

    case "flee": {
      const e = view.enemies[ev.enemy]!;
      e.hp = 0;
      e.dead = true;
      return { delay: 400, fx: [{ type: "banner", text: `${e.name} fugiu!` }] };
    }

    case "phase":
      return { delay: 600, fx: [{ type: "banner", text: `${view.enemies[ev.enemy]!.name}: fase ${ev.phase + 1}` }] };

    case "death":
      if (ev.target !== "player") view.enemies[ev.target]!.dead = true;
      if (ev.sublimacao && ev.target !== "player") {
        // Sublimação: o vapor do Alquimista sobe sobre o inimigo, que evapora no lugar (sem a animação de morte).
        return { delay: 700, fx: [{ type: "efeitoSobreInimigos", nome: "sublimar", alvos: [ev.target] }, { type: "death", target: ev.target, sublimacao: true }] };
      }
      // Inimigo com arte: o "morrer" toca inteiro antes de o combate seguir.
      const morteDoInimigo = ev.target !== "player" ? SPRITES_INIMIGOS[view.enemies[ev.target]!.defId]?.morteMs : undefined;
      return { delay: ev.target === "player" && tempo ? Math.max(320, tempo.morteMs) : Math.max(320, morteDoInimigo ?? 0), fx: [{ type: "death", target: ev.target }] };

    case "cartaDeFimDeTurno":
      return { delay: 520, fx: [{ type: "cartaPisca", uid: ev.card.uid }] };

    case "discardHand": {
      // Cartas com Reter ficam; com um status que guarda a mão (Sombra da Floresta), todas ficam.
      const holdsHand = Object.keys(view.player.statuses).some((id) => STATUSES[id]?.keepsHand);
      const keeps = (c: CardInstance) => holdsHand || (content.cards[c.id]?.keywords?.includes("retain") ?? false);
      const gone = view.hand.filter((c) => !keeps(c));
      view.hand = view.hand.filter(keeps);
      view.discardCount += ev.count;
      return { delay: gone.length > 0 ? 220 : 0, fx: gone.map((card) => ({ type: "cardGone" as const, card, to: "discard" as const })) };
    }

    case "enemyAction": {
      const e = view.enemies[ev.enemy]!;
      if (!keepsBlockAmong(e.statuses)) e.block = 0; // o bloqueio some no começo do turno do inimigo
      e.intentHidden = true;
      const acao = content.enemies[e.defId]?.actions.find((a) => a.id === ev.action);
      const intencao = acao?.intent;
      return { delay: SPRITES_INIMIGOS[e.defId]?.esperaMs?.[ev.action] ?? 480, fx: [{ type: "lunge", enemy: ev.enemy, intencao, acao: ev.action, ...(acao?.tipoDano ? { tipoDano: acao.tipoDano } : {}) }] };
    }

    case "combatEnd":
      return { delay: 300, fx: ev.result === "won" ? [{ type: "victory" }] : [] };
  }
}

/** Fecha o lote de eventos de uma ação: as cartas jogadas que sobraram vão ao descarte. */
export function finishBatch(view: View): Step {
  // Com um descarte pendente a carta jogada ainda não terminou de resolver: continua parada na zona de jogo.
  if (view.pendingDiscards > 0) return none;
  const fx: Fx[] = view.limbo.map((card) => ({ type: "cardGone" as const, card, to: "discard" as const }));
  view.discardCount += view.limbo.length;
  view.limbo = [];
  return { delay: fx.length > 0 ? 160 : 0, fx };
}
