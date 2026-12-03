// Controlador da tela: traduz cliques em ações do motor e toca os eventos devolvidos.
// Não desenha nada e não toca no DOM, então roda (e é testado) em Node.
import {
  EngineError, STATUSES, applyAction, cardCost, cardCostFor, createCombat, modifiedCard,
  type Action, type CardDef, type CombatEvent, type CombatOptions, type CombatState, type Content,
} from "../engine";
import {
  DISCARD_PILE, DRAW_PILE, END_TURN, ENERGY_ORB, EXHAUST_PILE, HERO, enemyRect, handIndexAt, inside, insideCircle,
  potionSlotAt, relicCombatRect, relicIndexAt,
} from "./layout";
import { caminhosDoSprite } from "../render/catalogo";
import { KEYWORD_NAMES, cardSummary, intentInfo, statusName } from "./text";
import {
  applyEvent, finishBatch, initialView, snapView, type Fx, type Temporizacao, type View,
} from "./view";

export interface FxEntry { seq: number; t: number; fx: Fx }

type Pending = { kind: "event"; ev: CombatEvent } | { kind: "batchEnd" };

/** Teclas dos espaços de poção (1º, 2º, 3º). */
export const POTION_KEYS = ["z", "x", "c"];

export type PileName = "draw" | "discard" | "exhaust";

export class Game {
  state!: CombatState;
  view!: View;
  /** Relógio da animação, em ms. */
  time = 0;
  fx: FxEntry[] = [];
  /** Carta escolhida que espera um alvo. */
  selected: number | null = null;
  hoverCard = -1;
  hoverEnemy = -1;
  hoverHero = false;
  hoverEnd = false;
  hoverPile: PileName | null = null;
  hoverEnergy = false;
  /** Relíquia e poção sob o mouse (-1 se nenhuma). */
  hoverRelic = -1;
  /** Posição do mouse na grade de 480x270 (as dicas usam). */
  mouse = { x: -1, y: -1 };
  hoverPotion = -1;
  /** Poção escolhida que espera um alvo (poções de inimigo único com mais de um inimigo vivo). */
  selectedPotion: number | null = null;
  result: "won" | "lost" | null = null;
  /** Muda a cada combate novo; a tela usa para descartar efeitos do combate anterior. */
  epoch = 0;

  private pending: Pending[] = [];
  private wait = 0;
  private playing = false;
  private seq = 0;
  private opts!: CombatOptions;

  constructor(
    readonly content: Content,
    opts: CombatOptions,
    private nextSeed: () => number = () => Date.now() >>> 0,
  ) {
    this.start(opts);
  }

  get seed(): number {
    return this.opts.seed;
  }

  get encounter(): string {
    return this.opts.encounter;
  }

  /** Id do personagem do herói. */
  get heroId(): string {
    return this.opts.character;
  }

  get heroName(): string {
    return this.content.characters[this.opts.character]!.name;
  }

  /** JSON dos retratos do herói (se ele tem). */
  get heroRetratos(): string | undefined {
    return caminhosDoSprite(this.content.characters[this.opts.character]!.spriteAnimado)?.retratos;
  }

  /** JSON dos efeitos visuais do herói (se ele tem). */
  get heroEfeitos(): string | undefined {
    return caminhosDoSprite(this.content.characters[this.opts.character]!.spriteAnimado)?.efeitos;
  }

  /** JSON do sprite animado do herói (se ele tem um). */
  get heroAnimado(): string | undefined {
    return caminhosDoSprite(this.content.characters[this.opts.character]!.spriteAnimado)?.folha;
  }

  /** O herói joga com Combo (alguma carta do baralho ou relíquia dele o usa): a tela mostra o Combo no HUD só nesse caso. */
  usaCombo = false;

  private detectarCombo(): void {
    const s = this.state;
    const cartas = [...s.drawPile, ...s.hand, ...s.discardPile, ...s.exhaustPile, ...s.powerPile].map((c) => this.content.cards[c.id]);
    const relics = s.relics.map((id) => this.content.relics[id]);
    this.usaCombo = [...cartas, ...relics].some((x) => !!x && /combo|rhythm/i.test(JSON.stringify(x)));
  }

  /** Tempos da animação do herói (a tela define quando o sprite termina de carregar). */
  tempo: Temporizacao | null = null;

  get heroSprite(): string | undefined {
    return this.content.characters[this.opts.character]!.sprite;
  }

  get busy(): boolean {
    return this.playing;
  }

  start(opts: CombatOptions): void {
    this.opts = opts;
    this.epoch++;
    const first = createCombat(this.content, opts);
    this.state = first.state;
    this.detectarCombo();
    this.view = initialView(first.state, first.events);
    this.pending = [];
    this.fx = [];
    this.selected = null;
    this.selectedPotion = null;
    this.result = null;
    this.wait = 0;
    this.enqueue(first.events);
  }

  restart(): void {
    this.start({ ...this.opts, seed: this.nextSeed() });
  }

  // ---------- Animação ----------

  /** Tempo que ainda falta de parada (hit-stop): o relógio do combate e das animações fica parado. */
  private paradoMs = 0;

  /** Pára o combate por `ms` milissegundos (a sensação de peso do golpe). Paradas seguidas não se somam além da maior. */
  congelar(ms: number): void {
    this.paradoMs = Math.max(this.paradoMs, ms);
  }

  get parado(): boolean {
    return this.paradoMs > 0;
  }

  update(dtMs: number): void {
    if (this.paradoMs > 0) {
      const usado = Math.min(dtMs, this.paradoMs);
      this.paradoMs -= usado;
      dtMs -= usado;
      if (dtMs <= 0) return;
    }
    this.time += dtMs;
    this.wait -= dtMs;
    while (this.pending.length > 0 && this.wait <= 0) {
      const item = this.pending.shift()!;
      const step = item.kind === "event"
        ? applyEvent(this.view, item.ev, this.content, this.tempo)
        : finishBatch(this.view);
      for (const fx of step.fx) this.fx.push({ seq: ++this.seq, t: this.time, fx });
      this.wait += step.delay;
    }
    if (this.playing && this.pending.length === 0 && this.wait <= 0) {
      this.playing = false;
      this.wait = 0;
      snapView(this.view, this.state); // a tela termina idêntica ao motor
      if (this.state.phase !== "player") this.result = this.state.phase;
    }
    if (this.fx.length > 200) this.fx = this.fx.slice(-100);
  }

  private enqueue(events: CombatEvent[]): void {
    for (const ev of events) this.pending.push({ kind: "event", ev });
    this.pending.push({ kind: "batchEnd" });
    this.playing = true;
  }

  // ---------- Ações para o motor ----------

  private dispatch(action: Action): void {
    if (this.busy || this.state.phase !== "player") return;
    try {
      const result = applyAction(this.content, this.state, action);
      this.state = result.state;
      this.selected = null;
      this.selectedPotion = null;
      this.wait = 0;
      this.enqueue(result.events);
    } catch (e) {
      if (!(e instanceof EngineError)) throw e;
      // Ação recusada pelo motor (energia, alvo...): a tela só ignora.
    }
  }

  endTurn(): void {
    this.dispatch({ type: "endTurn" });
  }

  /** Usa a poção do espaço `slot`: sem custo; se precisa de um alvo e há mais de um inimigo, espera a escolha. */
  usePotionSlot(slot: number): void {
    if (this.busy || this.state.phase !== "player" || this.state.pending) return;
    const id = this.state.potions[slot];
    if (!id) return;
    this.selected = null;
    if (this.content.potions[id]!.target !== "enemy") {
      this.dispatch({ type: "usePotion", slot });
      return;
    }
    const alive = this.livingEnemies();
    if (alive.length === 1) this.dispatch({ type: "usePotion", slot, targetIndex: alive[0]! });
    else this.selectedPotion = this.selectedPotion === slot ? null : slot;
  }

  /** O jogo pediu um descarte: clicar numa carta da mão a descarta. */
  get discardPending(): number {
    return this.state.pending?.count ?? 0;
  }

  private selectCard(index: number): void {
    const card = this.state.hand[index];
    if (!card) return;
    if (this.state.pending) {
      this.dispatch({ type: "discard", handIndex: index });
      return;
    }
    this.selectedPotion = null;
    const def = this.content.cards[card.id]!;
    if (def.keywords?.includes("unplayable")) return;
    if (cardCost(this.content, this.state, card) > this.state.player.energy) return;
    if (def.target !== "enemy") {
      this.dispatch({ type: "playCard", handIndex: index });
      return;
    }
    const alive = this.livingEnemies();
    if (alive.length === 1) this.dispatch({ type: "playCard", handIndex: index, targetIndex: alive[0]! });
    else this.selected = this.selected === index ? null : index;
  }

  private livingEnemies(): number[] {
    return this.state.enemies.flatMap((e, i) => (e.hp > 0 ? [i] : []));
  }

  /** Inimigos que podem ser alvo agora (para destacar na tela). */
  isTargetable(enemyIndex: number): boolean {
    return (this.selected !== null || this.selectedPotion !== null) && this.state.enemies[enemyIndex]!.hp > 0;
  }

  // ---------- Entrada ----------

  private enemyAt(x: number, y: number): number {
    return this.state.enemies.findIndex((e, i) => e.hp > 0 && inside(enemyRect(i), x, y));
  }

  pointerMove(x: number, y: number): void {
    this.mouse = { x, y };
    this.hoverCard = this.busy ? -1 : handIndexAt(this.view.hand.length, x, y, this.hoverCard);
    this.hoverEnemy = this.enemyAt(x, y);
    this.hoverHero = inside(HERO, x, y);
    this.hoverEnd = inside(END_TURN, x, y);
    this.hoverEnergy = insideCircle(ENERGY_ORB, x, y);
    this.hoverRelic = relicIndexAt(this.state.relics.length, relicCombatRect, x, y);
    this.hoverPotion = potionSlotAt(this.state.potionSlots, this.view.potions.length, x, y);
    this.hoverPile = inside(DRAW_PILE, x, y) ? "draw"
      : inside(DISCARD_PILE, x, y) ? "discard"
      : inside(EXHAUST_PILE, x, y) ? "exhaust" : null;
  }

  pointerDown(x: number, y: number, button = 0): void {
    if (this.result && !this.busy) {
      this.restart();
      return;
    }
    if (this.busy) return;
    if (button !== 0) {
      this.selected = null;
      this.selectedPotion = null;
      return;
    }
    if (inside(END_TURN, x, y)) {
      this.endTurn();
      return;
    }
    const potion = potionSlotAt(this.state.potionSlots, this.view.potions.length, x, y);
    if (potion >= 0) {
      this.usePotionSlot(potion);
      return;
    }
    const card = handIndexAt(this.view.hand.length, x, y, this.hoverCard);
    if (card >= 0) {
      this.selectCard(card);
      return;
    }
    const enemy = this.enemyAt(x, y);
    if (this.selected !== null && enemy >= 0) {
      this.dispatch({ type: "playCard", handIndex: this.selected, targetIndex: enemy });
      return;
    }
    if (this.selectedPotion !== null && enemy >= 0) {
      this.dispatch({ type: "usePotion", slot: this.selectedPotion, targetIndex: enemy });
      return;
    }
    this.selected = null;
    this.selectedPotion = null;
  }

  keyDown(key: string): void {
    if (this.result && !this.busy) {
      if (key === "Enter" || key === " " || key.toLowerCase() === "r") this.restart();
      return;
    }
    if (this.busy) return;
    if (key === "Escape") {
      this.selected = null;
      this.selectedPotion = null;
    } else if (key === "Enter" || key.toLowerCase() === "e") this.endTurn();
    else if (POTION_KEYS.includes(key.toLowerCase())) this.usePotionSlot(POTION_KEYS.indexOf(key.toLowerCase()));
    else if (/^[0-9]$/.test(key)) this.selectCard(key === "0" ? 9 : Number(key) - 1);
  }

  /** A carta como ela age agora, com as melhorias entre runs (dano, bloqueio e status a mais) já somadas. */
  cardDef(id: string): CardDef {
    return modifiedCard(this.content.cards[id]!, this.state.modifiers);
  }

  /** Texto da carta: o da descrição, ou o resumo calculado quando uma melhoria mudou os números. */
  cardText(id: string): string {
    const base = this.content.cards[id]!;
    const def = this.cardDef(id);
    return def === base ? base.description ?? cardSummary(base).join(", ") : cardSummary(def).join(", ");
  }

  // ---------- Texto da linha de informação ----------

  infoLines(): string[] {
    const { state, content } = this;
    if (this.result) return [];
    if (this.state.pending) {
      const n = this.state.pending.count;
      const hovered = this.view.hand[this.hoverCard];
      const def = hovered && content.cards[hovered.id];
      return [`Descarte ${n} carta${n > 1 ? "s" : ""}: clique na que sai da mão`, def ? `${def.name}: ${this.cardText(def.id)}` : ""];
    }
    if (this.selected !== null || this.selectedPotion !== null) return ["Escolha um alvo (clique direito ou Esc cancela)"];

    if (this.hoverPotion >= 0) {
      const p = content.potions[this.view.potions[this.hoverPotion]!];
      if (p) return [`${p.name} (${POTION_KEYS[this.hoverPotion]!.toUpperCase()}): uso único, sem custo`, p.description ?? ""];
    }
    if (this.hoverRelic >= 0) {
      const r = content.relics[state.relics[this.hoverRelic]!];
      if (r) return [r.name, r.description ?? ""];
    }

    if (this.hoverCard >= 0) {
      const card = this.view.hand[this.hoverCard];
      const def = card && content.cards[card.id];
      if (def) {
        const text = this.cardText(def.id);
        const kws = (def.keywords ?? []).map((k) => KEYWORD_NAMES[k]).join(", ");
        return [`${def.name} (custo ${cardCostFor(def, this.view.player)})`, kws && !text.includes(kws) ? `${text}  [${kws}]` : text];
      }
    }
    if (this.hoverEnemy >= 0) {
      const e = state.enemies[this.hoverEnemy]!;
      const intent = intentInfo(content, state, this.hoverEnemy);
      return [`${e.name} ${e.hp}/${e.maxHp} PV — ${intent.description}`, ...this.statusLines(e.statuses)];
    }
    if (this.hoverHero) {
      return [`${this.heroName} ${state.player.hp}/${state.player.maxHp} PV`,
        ...this.statusLines(state.player.statuses)];
    }
    if (this.hoverEnd) return ["Encerrar o turno (E ou Enter)"];
    if (this.hoverEnergy) return [`Energia: ${this.view.energy}/${this.view.maxEnergy}`];
    if (this.hoverPile === "draw") return [`Pilha de compra: ${this.view.drawCount} cartas`];
    if (this.hoverPile === "discard") return [`Descarte: ${this.view.discardCount} cartas`];
    if (this.hoverPile === "exhaust") return [`Exaustão: ${this.view.exhaustCount} cartas (voltam na próxima luta)`];
    return [];
  }

  private statusLines(statuses: Record<string, number>): string[] {
    const parts = Object.entries(statuses).map(
      ([id, n]) => `${statusName(id)} ${n}: ${STATUSES[id]?.description ?? ""}`,
    );
    return parts.length > 0 ? [parts.join("  ")] : [];
  }
}
