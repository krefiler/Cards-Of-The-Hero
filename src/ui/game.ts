// Controlador da tela: traduz cliques em ações do motor e toca os eventos devolvidos.
// Não desenha nada e não toca no DOM, então roda (e é testado) em Node.
import {
  EngineError, STATUSES, aliadosVivos, applyAction, cardCost, cardCostFor, createCombat, exigeSacrificio, legalActions, modifiedCard, pedeEscolhaDeAliado, vidaSuficiente,
  type Action, type CardDef, type CombatEvent, type CombatOptions, type CombatState, type Content,
} from "../engine";
import {
  DISCARD_PILE, DRAW_PILE, END_TURN, ENERGY_ORB, EXHAUST_PILE, HERO, allyRect, allyPlace, alturaDoAliado, fatorDoAliado, enemyRect, enemyHit, heroiRect, enemyPlace, handIndexAt, handRects, inside, insideCircle,
  potionSlotAt, relicCombatRect, relicIndexAt, W, type Rect,
} from "./layout";
import { sonsDoEvento } from "../audio/sons";
import { caminhosDoSprite } from "../render/catalogo";
import { KEYWORD_NAMES, intentInfo, semMarcas, statusName, statusNameEm, statusDescEm, textoDaCartaComMarcas } from "./text";
import {
  anotarGolpes, applyEvent, finishBatch, initialView, snapView, type Fx, type Temporizacao, type View,
} from "./view";

export interface FxEntry { seq: number; t: number; fx: Fx }

type Pending = { kind: "event"; ev: CombatEvent } | { kind: "batchEnd" };

/** Teclas dos espaços de poção (1º, 2º, 3º). */
export const POTION_KEYS = ["z", "x", "c", "v"];

export type PileName = "draw" | "discard" | "exhaust";

/** Quanto tempo (ms) sem nenhuma carta jogável até o turno terminar sozinho (opção "Encerrar turno automaticamente"). */
export const AUTO_FIM_MS = 500;

export class Game {
  state!: CombatState;
  view!: View;
  /** Relógio da animação, em ms. */
  time = 0;
  fx: FxEntry[] = [];
  /** Carta escolhida que espera um alvo. */
  selected: number | null = null;
  /**
   * Alvo destacado no modo de mirar (teclado e mouse dividem o mesmo destaque); -1 fora do modo. É o índice do inimigo, ou, quando a carta
   * sacrifica um aliado à escolha (Necromante), o índice do aliado em `state.allies`.
   */
  mira = -1;
  /** Último inimigo mirado neste combate: é o primeiro destacado na próxima mira. */
  private ultimoAlvo = -1;
  hoverCard = -1;
  /** Toque: a carta que o dedo escolheu (ampliada); um segundo toque nela a joga. -1 se nenhuma. */
  cartaTocada = -1;
  hoverEnemy = -1;
  hoverHero = false;
  hoverEnd = false;
  /** Botão "Encerrar turno" sob o dedo/mouse apertado (a arte "pressionado"). */
  pressEnd = false;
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
  /** Encerrar o turno sozinho quando não há carta jogável (a tela liga pela opção do perfil; os robôs não usam o `Game`). */
  autoEncerrar = false;
  /** A tela diz se ainda há animação ou efeito rolando (carta voando, herói animando, efeito tocando): a contagem espera. */
  telaOcupada: (() => boolean) | null = null;
  /** Há alguma carta que o jogador possa jogar agora (energia, alvo válido, injogável; custos grátis e reduzidos já contam). */
  get temCartaJogavel(): boolean {
    return legalActions(this.content, this.state).some((a) => a.type === "playCard");
  }
  /** Tempo (ms) da contagem para encerrar o turno; 0 quando não está contando. */
  autoFimMs = 0;
  /** Progresso da contagem, de 0 a 1 (a barra do botão). */
  get autoFimProgresso(): number {
    return Math.min(1, this.autoFimMs / AUTO_FIM_MS);
  }
  get contandoAutoFim(): boolean {
    return this.autoFimMs > 0;
  }
  /** O jogador cancelou a contagem: ela só volta depois de uma ação dele (jogar carta, usar poção, encerrar...). */
  private autoFimCancelado = false;

  /** Só um clique no botão "Encerrar turno" durante a contagem a cancela (até a próxima carta jogada); poções e teclas não mexem nela. */
  cancelarAutoFim(): void {
    if (this.autoFimMs <= 0) return;
    this.autoFimMs = 0;
    this.autoFimCancelado = true;
  }

  private atualizarAutoFim(dtMs: number): void {
    const s = this.state;
    // Poções não entram na regra: só as cartas decidem. Com animação, escolha de alvo ou tela por cima, a contagem fica parada (sem zerar).
    if (!this.autoEncerrar || this.autoFimCancelado || this.result !== null || s.phase !== "player" || s.pending || this.temCartaJogavel) {
      this.autoFimMs = 0;
      return;
    }
    const parado = this.playing || this.pending.length > 0 || this.wait > 0
      || this.selected !== null || this.selectedPotion !== null || (this.telaOcupada?.() ?? false);
    if (parado) return;
    this.autoFimMs += dtMs;
    if (this.autoFimMs >= AUTO_FIM_MS) {
      this.autoFimMs = 0;
      this.endTurn();
    }
  }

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
    this.mira = -1;
    this.ultimoAlvo = -1;
    this.result = null;
    this.faseDoChefe = 0;
    this.wait = 0;
    this.autoFimMs = 0;
    this.autoFimCancelado = false;
    this.enqueue(first.events);
  }

  restart(): void {
    this.start({ ...this.opts, seed: this.nextSeed() });
  }

  // ---------- Animação ----------

  /** O chefe entrou numa fase nova (evento "phase"): a música fica mais intensa. */
  faseDoChefe = 0;
  /** Recebe os sons da interface e dos eventos do combate (o app liga isto ao motor de som). */
  onSom?: (evento: string, pan?: number) => void;
  /** A última carta jogada acerta todos os inimigos: os golpes dela soam no centro, sem posição. */
  golpeEmTodos = false;

  /** Posição estéreo (-0,5 a 0,5) de um ponto da tela: a coluna dele em relação ao meio. */
  panDoX(x: number): number { return Math.min(0.5, Math.max(-0.5, (x - W / 2) / W)); }
  /** Pan do alvo de um golpe: o centro do corpo dele; em golpe que acerta todos, nenhum (centro). */
  panDoAlvo(alvo: number | "player" | { ally: number }): number | undefined {
    if (this.golpeEmTodos || typeof alvo === "object") return undefined;
    const r = alvo === "player" ? this.areaDoHeroi() : this.areaDoInimigo(alvo);
    return this.panDoX(r.x + r.w / 2);
  }
  /** Pan de quem ataca (o herói ao jogar uma carta, o inimigo ao agir); carta que acerta todos, centro. */
  private panDoEvento(ev: CombatEvent): number | undefined {
    if (ev.type === "cardPlayed") {
      this.golpeEmTodos = this.content.cards[ev.card.id]?.target === "allEnemies";
      return this.golpeEmTodos ? undefined : this.panDoX(this.areaDoHeroi().x + this.areaDoHeroi().w / 2);
    }
    if (ev.type === "enemyAction") {
      this.golpeEmTodos = false;
      const r = this.areaDoInimigo(ev.enemy);
      return this.panDoX(r.x + r.w / 2);
    }
    // Gelo e morte num inimigo: o som sai do lado dele (em golpe que acerta todos, centro).
    if ((ev.type === "status" || ev.type === "death") && typeof ev.target === "number") return this.panDoAlvo(ev.target);
    return undefined;
  }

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
    if (!this.busy) this.pressEnd = false;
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
      if (item.kind === "event" && item.ev.type === "phase") this.faseDoChefe = Math.max(this.faseDoChefe, 2);
      if (item.kind === "event" && this.onSom) {
        const pan = this.panDoEvento(item.ev);
        for (const som of sonsDoEvento(item.ev, this.content, { view: this.view, personagem: this.opts.character })) this.onSom(som, pan);
      }
      for (const fx of step.fx) this.fx.push({ seq: ++this.seq, t: this.time, fx });
      this.wait += step.delay;
    }
    if (this.playing && this.pending.length === 0 && this.wait <= 0) {
      this.playing = false;
      this.wait = 0;
      snapView(this.view, this.state); // a tela termina idêntica ao motor
      if (this.state.phase !== "player") this.result = this.state.phase;
    }
    this.atualizarAutoFim(dtMs);
    if (this.fx.length > 200) this.fx = this.fx.slice(-100);
  }

  private enqueue(events: CombatEvent[]): void {
    anotarGolpes(events); // salvas e golpe que mata: o peso do impacto de cada acerto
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
      if ((action.type === "playCard" || action.type === "usePotion") && action.targetIndex !== undefined) this.ultimoAlvo = action.targetIndex;
      this.selected = null;
      this.selectedPotion = null;
      this.mira = -1;
      if (action.type !== "usePotion") { // usar poção não cancela nem reinicia a contagem
        this.autoFimMs = 0;
        this.autoFimCancelado = false; // uma ação do jogador: a contagem pode voltar
      }
      this.wait = 0;
      this.enqueue(result.events);
    } catch (e) {
      if (!(e instanceof EngineError)) throw e;
      // Ação recusada pelo motor (energia, alvo...): a tela só ignora (e avisa com um som se era uma carta).
      if (action.type === "playCard") this.onSom?.("ui.energia");
    }
  }

  endTurn(): void {
    if (!this.busy && this.state.phase === "player") this.onSom?.("ui.fim_turno");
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
    else if (this.selectedPotion === slot) this.cancelarMira();
    else {
      this.selectedPotion = slot;
      this.iniciarMira();
    }
  }

  /** Entra no modo de mirar: destaca o último inimigo mirado (se vivo) ou o primeiro vivo. */
  private iniciarMira(): void {
    this.onSom?.("ui.pegar"); // a carta é pega e fica esperando o alvo
    if (this.miraEmAliados) {
      this.mira = this.state.allies.length > 0 ? 0 : -1;
      return;
    }
    const alive = this.livingEnemies();
    this.mira = alive.includes(this.ultimoAlvo) ? this.ultimoAlvo : alive[0] ?? -1;
  }

  /** A carta escolhida sacrifica um aliado à escolha (Necromante): a mira é sobre os aliados, não sobre os inimigos. */
  get miraEmAliados(): boolean {
    const card = this.selected === null ? undefined : this.state.hand[this.selected];
    return card !== undefined && pedeEscolhaDeAliado(this.content.cards[card.id]!);
  }

  /** Índices dos alvos possíveis na mira de agora (aliados ou inimigos vivos). */
  private alvosDaMira(): number[] {
    return this.miraEmAliados ? this.state.allies.flatMap((a, i) => (a.hp > 0 ? [i] : [])) : this.livingEnemies();
  }

  /** Número (1..N, da esquerda para a direita) do aliado no modo de mirar de um sacrifício; 0 se não é o caso. */
  numeroDoAliado(allyIndex: number): number {
    return this.mirando && this.miraEmAliados ? this.alvosDaMira().indexOf(allyIndex) + 1 : 0;
  }

  private cancelarMira(): void {
    if (this.selected !== null || this.selectedPotion !== null) this.onSom?.("ui.cancelar");
    this.selected = null;
    this.selectedPotion = null;
    this.mira = -1;
  }

  get mirando(): boolean {
    return this.selected !== null || this.selectedPotion !== null;
  }

  /** Número (1..N, da esquerda para a direita, só vivos) mostrado sobre o inimigo no modo de mirar; 0 se não há. */
  numeroDoAlvo(enemyIndex: number): number {
    return this.mirando && !this.miraEmAliados ? this.livingEnemies().indexOf(enemyIndex) + 1 : 0;
  }

  /** Joga a carta (ou a poção) escolhida no inimigo `enemyIndex`. */
  private jogarNoAlvo(enemyIndex: number): void {
    if (this.miraEmAliados) {
      const aliado = this.state.allies[enemyIndex];
      if (this.selected !== null && aliado && aliado.hp > 0) this.dispatch({ type: "playCard", handIndex: this.selected, sacrificeUid: aliado.uid });
      return;
    }
    if (enemyIndex < 0 || (this.state.enemies[enemyIndex]?.hp ?? 0) <= 0) return;
    if (this.selected !== null) this.dispatch({ type: "playCard", handIndex: this.selected, targetIndex: enemyIndex });
    else if (this.selectedPotion !== null) this.dispatch({ type: "usePotion", slot: this.selectedPotion, targetIndex: enemyIndex });
  }

  private moverMira(passo: number): void {
    const alive = this.alvosDaMira();
    if (!alive.length) return;
    const pos = alive.indexOf(this.mira);
    this.mira = alive[(pos < 0 ? 0 : pos + passo + alive.length) % alive.length]!;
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
    if (!vidaSuficiente(this.content, this.state, def)) return; // Sangue: o herói precisa ficar com pelo menos 1 de vida
    if (exigeSacrificio(def)) {
      const vivos = aliadosVivos(this.state);
      if (vivos.length === 0) return; // sem aliado para sacrificar, a carta não pode ser jogada
      if (pedeEscolhaDeAliado(def)) {
        if (vivos.length === 1) this.dispatch({ type: "playCard", handIndex: index, sacrificeUid: vivos[0]!.uid });
        else if (this.selected === index) this.cancelarMira();
        else {
          this.selected = index;
          this.iniciarMira();
        }
        return;
      }
    }
    if (def.target !== "enemy") {
      this.dispatch({ type: "playCard", handIndex: index });
      return;
    }
    const alive = this.livingEnemies();
    if (alive.length === 1) this.dispatch({ type: "playCard", handIndex: index, targetIndex: alive[0]! });
    else if (this.selected === index) this.cancelarMira();
    else {
      this.selected = index;
      this.iniciarMira();
    }
  }

  private livingEnemies(): number[] {
    return this.state.enemies.flatMap((e, i) => (e.hp > 0 ? [i] : []));
  }

  /** Inimigos que podem ser alvo agora (para destacar na tela). */
  isTargetable(enemyIndex: number): boolean {
    return (this.selected !== null || this.selectedPotion !== null) && !this.miraEmAliados && this.state.enemies[enemyIndex]!.hp > 0;
  }

  // ---------- Entrada ----------

  /** A área do inimigo `i` na tela: o corpo visível do sprite, ou a caixa antiga se ele não tem arte. */
  /** Os `defId` dos inimigos, na ordem: o layout os usa para espaçar sprites largos. */
  idsDosInimigos(): string[] {
    return this.state.enemies.map((e) => e.defId);
  }

  /** A caixa do corpo visível do herói (hover, dica, alvo dos efeitos): medida na folha do sprite dele. */
  areaDoHeroi(): Rect {
    return heroiRect(this.content.characters[this.opts.character]?.spriteAnimado);
  }

  areaDoInimigo(i: number): Rect {
    return enemyRect(i, this.state.enemies.length, this.state.enemies[i]?.defId, this.idsDosInimigos());
  }

  /**
   * O inimigo sob o ponto: o corpo (com 8 px de folga) vale mais que a barra de vida e o selo de intenção de outro inimigo; entre dois acertos
   * do mesmo tipo, vale o da frente (de pés mais baixos; empatando, o último).
   */
  private enemyAt(x: number, y: number): number {
    const n = this.state.enemies.length, ids = this.idsDosInimigos();
    let corpo = -1, extra = -1;
    this.state.enemies.forEach((e, i) => {
      if (e.hp <= 0) return;
      const { corpo: c, extras } = enemyHit(i, n, e.defId, ids);
      const feet = enemyPlace(i, n, ids).feet;
      if (inside(c, x, y) && (corpo < 0 || feet >= enemyPlace(corpo, n, ids).feet)) corpo = i;
      if (extras.some((r) => inside(r, x, y)) && (extra < 0 || feet >= enemyPlace(extra, n, ids).feet)) extra = i;
    });
    return corpo >= 0 ? corpo : extra;
  }

  /** Borda esquerda do inimigo vivo mais à esquerda (limita o campo dos aliados). */
  esqDosInimigos(): number | undefined {
    const xs = this.state.enemies.map((e, i) => (e.hp > 0 ? this.areaDoInimigo(i).x : Infinity));
    const m = Math.min(...xs);
    return Number.isFinite(m) ? m : undefined;
  }

  private allyAt(x: number, y: number): number {
    const n = this.state.allies.length;
    let achado = -1;
    this.state.allies.forEach((a, i) => {
      if (a.hp <= 0 || !inside(allyRect(i, n, alturaDoAliado(a.defId, fatorDoAliado(a.stage, a.noGrowth)), this.esqDosInimigos()), x, y)) return;
      if (achado < 0 || allyPlace(i, n, this.esqDosInimigos()).feet >= allyPlace(achado, n, this.esqDosInimigos()).feet) achado = i;
    });
    return achado;
  }

  /** Zera tudo o que depende do ponteiro (a carta tocada continua ampliada). */
  limparHover(): void {
    this.hoverCard = this.cartaTocada;
    this.hoverEnemy = -1;
    this.hoverHero = false;
    this.hoverEnd = false;
    this.pressEnd = false;
    this.hoverEnergy = false;
    this.hoverRelic = -1;
    this.hoverPotion = -1;
    this.hoverPile = null;
  }

  /** Há algo sob o ponteiro (carta, inimigo, botão, relíquia, poção...)? */
  algoSobre(): boolean {
    return this.hoverCard >= 0 || this.hoverEnemy >= 0 || this.hoverHero || this.hoverEnd || this.hoverEnergy
      || this.hoverRelic >= 0 || this.hoverPotion >= 0 || this.hoverPile !== null;
  }

  /** A carta pede escolher um alvo (mais de um inimigo vivo, ou aliado à escolha)? Então jogá-la entra no modo de mirar. */
  private pedeMira(index: number): boolean {
    const card = this.state.hand[index];
    const def = card && this.content.cards[card.id];
    if (!def || def.keywords?.includes("unplayable")) return false;
    if (exigeSacrificio(def) && pedeEscolhaDeAliado(def)) return aliadosVivos(this.state).length > 1;
    return def.target === "enemy" && this.livingEnemies().length > 1;
  }

  /**
   * Toque numa carta da mão: o 1º toque a escolhe e amplia (se pede alvo, já entra no modo de mirar e o toque no alvo joga);
   * um 2º toque numa carta sem alvo a joga. Devolve true se o toque foi tratado aqui (senão segue o clique normal).
   */
  toque(x: number, y: number): boolean {
    if (this.busy || this.result || this.discardPending > 0) { this.cartaTocada = -1; return false; }
    const card = handIndexAt(this.view.hand.length, x, y, this.hoverCard);
    if (card < 0) { this.cartaTocada = -1; return false; }
    if (this.cartaTocada === card && !this.mirando) { this.cartaTocada = -1; return false; } // 2º toque: joga
    this.cartaTocada = card;
    this.hoverCard = card;
    if (this.pedeMira(card)) this.selectCard(card);
    else if (this.mirando) this.cancelarMira();
    return true;
  }

  pointerMove(x: number, y: number): void {
    this.mouse = { x, y };
    const antes = this.hoverCard;
    this.hoverCard = this.busy ? -1 : handIndexAt(this.view.hand.length, x, y, this.hoverCard);
    if (this.hoverCard >= 0 && this.hoverCard !== antes) this.onSom?.("ui.hover");
    this.hoverEnemy = this.enemyAt(x, y);
    if (this.mirando && !this.miraEmAliados && this.hoverEnemy >= 0) this.mira = this.hoverEnemy;
    if (this.mirando && this.miraEmAliados) {
      const k = this.allyAt(x, y);
      if (k >= 0) this.mira = k;
    }
    this.hoverHero = inside(this.areaDoHeroi(), x, y);
    this.hoverEnd = inside(END_TURN, x, y);
    this.hoverEnergy = insideCircle(ENERGY_ORB, x, y);
    this.hoverRelic = relicIndexAt(this.state.relics.length, relicCombatRect, x, y);
    this.hoverPotion = potionSlotAt(this.state.potionSlots, this.view.potions.length, x, y);
    this.hoverPile = inside(DRAW_PILE, x, y) ? "draw"
      : inside(DISCARD_PILE, x, y) ? "discard"
      : inside(EXHAUST_PILE, x, y) ? "exhaust" : null;
  }

  pointerDown(x: number, y: number, button = 0): void {
    if (this.contandoAutoFim && button === 0 && inside(END_TURN, x, y)) {
      this.cancelarAutoFim(); // o clique no botão só cancela; o próximo encerra
      return;
    }
    if (this.result && !this.busy) {
      this.restart();
      return;
    }
    if (this.busy) return;
    if (button !== 0) {
      this.cancelarMira();
      return;
    }
    if (inside(END_TURN, x, y)) {
      this.pressEnd = true;
      this.endTurn();
      return;
    }
    const potion = potionSlotAt(this.state.potionSlots, this.view.potions.length, x, y);
    if (potion >= 0) {
      this.usePotionSlot(potion);
      return;
    }
    let card = handIndexAt(this.view.hand.length, x, y, this.hoverCard);
    // Mirando: a parte erguida da carta ampliada (que sobe sobre os pés dos inimigos) não rouba o clique de quem está sob ela.
    if (card >= 0 && this.mirando && !this.miraEmAliados && !inside(handRects(this.view.hand.length)[card]!, x, y) && this.enemyAt(x, y) >= 0) card = -1;
    if (card >= 0) {
      this.selectCard(card);
      return;
    }
    const enemy = this.mirando && this.miraEmAliados ? this.allyAt(x, y) : this.enemyAt(x, y);
    if (this.mirando && enemy >= 0) {
      this.jogarNoAlvo(enemy);
      return;
    }
    this.cancelarMira();
  }

  keyDown(key: string): void {
    if (this.result && !this.busy) {
      if (key === "Enter" || key === " " || key.toLowerCase() === "r") this.restart();
      return;
    }
    if (this.busy) return;
    if (this.mirando && this.teclaDeMira(key)) return;
    if (key === "Escape") this.cancelarMira();
    else if (key === "Enter" || key.toLowerCase() === "e") this.endTurn();
    else if (POTION_KEYS.includes(key.toLowerCase())) this.usePotionSlot(POTION_KEYS.indexOf(key.toLowerCase()));
    else if (/^[0-9]$/.test(key)) this.selectCard(key === "0" ? 9 : Number(key) - 1);
  }

  /** Teclas do modo de mirar; devolve true se a tecla foi tratada (as outras seguem o fluxo normal, como as poções). */
  private teclaDeMira(key: string): boolean {
    if (key === "ArrowLeft" || key === "ArrowUp") this.moverMira(-1);
    else if (key === "ArrowRight" || key === "ArrowDown" || key === "Tab") this.moverMira(1);
    else if (key === "Enter") this.jogarNoAlvo(this.mira);
    else if (/^[0-9]$/.test(key)) {
      const n = key === "0" ? 9 : Number(key) - 1; // posição na mão, como em selectCard
      if (this.selected !== null && n === this.selected) this.jogarNoAlvo(this.mira);
      else {
        const alvo = this.alvosDaMira()[Number(key) - 1];
        if (alvo !== undefined && key !== "0") this.jogarNoAlvo(alvo);
      }
    } else return false;
    return true;
  }

  /** A carta como ela age agora, com as melhorias entre runs (dano, bloqueio e status a mais) já somadas. */
  cardDef(id: string): CardDef {
    return modifiedCard(this.content.cards[id]!, this.state.modifiers);
  }

  /** Texto da carta: a descrição escrita (com os números que um talento mudou já trocados) ou, se não der, o resumo calculado. */
  cardText(id: string): string {
    return semMarcas(this.cardTextMarcado(id));
  }

  /** O mesmo texto, com os números que subiram entre marcas (`MARCA_ABRE`/`MARCA_FECHA`) para a tela pintar de verde. */
  cardTextMarcado(id: string): string {
    return textoDaCartaComMarcas(this.content.cards[id]!, this.state.modifiers);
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
    if (this.mirando && this.miraEmAliados) return ["Escolha o aliado a sacrificar: teclas 1-" + this.alvosDaMira().length + ", setas e Enter, ou clique", "Esc ou clique direito cancela"];
    if (this.selected !== null || this.selectedPotion !== null) return ["Escolha o alvo: teclas 1-" + this.livingEnemies().length + ", setas e Enter, ou clique", "Esc ou clique direito cancela"];

    if (this.hoverPotion >= 0) {
      const p = content.potions[this.view.potions[this.hoverPotion]!];
      if (p) return [`${p.name} (${(POTION_KEYS[this.hoverPotion] ?? "").toUpperCase()}): uso único, sem custo`, p.description ?? ""];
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
      return [`${e.name} ${e.hp}/${e.maxHp} PV — ${intent.description}`, ...this.statusLines(e.statuses, true)];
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

  private statusLines(statuses: Record<string, number>, noInimigo = false): string[] {
    const parts = Object.entries(statuses).map(
      ([id, n]) => `${statusNameEm(id, noInimigo)} ${n}: ${statusDescEm(id, noInimigo)}`,
    );
    return parts.length > 0 ? [parts.join("  ")] : [];
  }
}
