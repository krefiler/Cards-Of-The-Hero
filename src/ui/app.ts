// Fluxo da run na tela: combate → recompensa → intervalo → próximo combate.
// Cada decisão vira uma chamada às funções puras de `run.ts`; a tela só guarda a seleção.
import {
  EngineError, claimCard, claimPotion, combatOptions, continueRun, createRun, discardPotion, finishCombat, removeCard, skipCard,
  upgradeCard, upgradedId, type Content, type RunState,
} from "../engine";
import { Game } from "./game";
import {
  INTERLUDE_POTION, REWARD_POTION, REWARD_SKIP, SVC_CONTINUE, SVC_REMOVE, SVC_UPGRADE, gridIndexAt, inside,
  maxScrollRows, potionChipAt, rewardIndexAt,
} from "./layout";
import { cardSummary } from "./text";

export type Screen = "combat" | "reward" | "interlude";
export type ServiceMode = "upgrade" | "remove" | null;
export type Button = "skip" | "upgrade" | "remove" | "continue" | "potion" | null;

export class App {
  run: RunState;
  game!: Game;
  screen: Screen = "combat";
  mode: ServiceMode = null;
  /** Primeira linha visível do baralho no intervalo. */
  scroll = 0;
  hoverCard = -1;
  hoverButton: Button = null;
  /** Poção carregada sob o mouse (para descartar), ou -1. */
  hoverPotion = -1;
  /** Aviso curto (ex.: "Essa carta não pode ser melhorada"). */
  notice = "";

  constructor(
    readonly content: Content,
    private opts: { seed: number; character: string },
    private nextSeed: () => number = () => Date.now() >>> 0,
  ) {
    this.run = createRun(content, opts);
    this.startCombat();
  }

  private startCombat(): void {
    this.screen = "combat";
    this.mode = null;
    this.game = new Game(this.content, combatOptions(this.content, this.run));
  }

  private newRun(): void {
    this.opts = { ...this.opts, seed: this.nextSeed() };
    this.run = createRun(this.content, this.opts);
    this.startCombat();
  }

  update(dtMs: number): void {
    if (this.screen === "combat") this.game.update(dtMs);
  }

  /** O que o clique faz quando o combate já acabou e a animação terminou. */
  get resultHint(): string {
    return this.game.result === "won" ? "Clique para ver a recompensa" : "Clique para uma nova run";
  }

  private get combatEnded(): boolean {
    return this.screen === "combat" && this.game.result !== null && !this.game.busy;
  }

  private leaveCombat(): void {
    const next = finishCombat(this.content, this.run, this.game.state, this.game.encounter);
    if (next.phase === "dead") {
      this.newRun();
      return;
    }
    this.run = next;
    this.screen = "reward";
    this.hoverCard = -1;
  }

  // ---------- Entrada ----------

  pointerMove(x: number, y: number): void {
    if (this.screen === "combat") {
      this.game.pointerMove(x, y);
      return;
    }
    if (this.screen === "reward") {
      this.hoverCard = rewardIndexAt(this.run.reward!.cards.length, x, y);
      this.hoverPotion = potionChipAt(this.run.potions.length, "reward", x, y);
      this.hoverButton = inside(REWARD_SKIP, x, y) ? "skip" : inside(REWARD_POTION, x, y) && this.potionOffered ? "potion" : null;
      return;
    }
    this.hoverCard = gridIndexAt(this.run.deck.length, this.scroll, x, y);
    this.hoverPotion = potionChipAt(this.run.potions.length, "interlude", x, y);
    this.hoverButton = inside(INTERLUDE_POTION, x, y) && this.potionOffered ? "potion"
      : inside(SVC_UPGRADE, x, y) ? "upgrade"
      : inside(SVC_REMOVE, x, y) ? "remove"
      : inside(SVC_CONTINUE, x, y) ? "continue" : null;
  }

  pointerDown(x: number, y: number, button = 0): void {
    if (this.combatEnded) {
      this.leaveCombat();
      return;
    }
    if (this.screen === "combat") {
      this.game.pointerDown(x, y, button);
      return;
    }
    if (button !== 0) {
      this.mode = null;
      return;
    }
    if (this.screen === "reward") {
      const i = rewardIndexAt(this.run.reward!.cards.length, x, y);
      const chip = potionChipAt(this.run.potions.length, "reward", x, y);
      if (i >= 0) this.claim(i);
      else if (inside(REWARD_SKIP, x, y)) this.skip();
      else if (inside(REWARD_POTION, x, y)) this.takePotion();
      else if (chip >= 0) this.dropPotion(chip);
      return;
    }
    const chip = potionChipAt(this.run.potions.length, "interlude", x, y);
    if (chip >= 0) this.dropPotion(chip);
    else if (inside(INTERLUDE_POTION, x, y)) this.takePotion();
    else if (inside(SVC_CONTINUE, x, y)) this.proceed();
    else if (inside(SVC_UPGRADE, x, y)) this.toggle("upgrade");
    else if (inside(SVC_REMOVE, x, y)) this.toggle("remove");
    else {
      const i = gridIndexAt(this.run.deck.length, this.scroll, x, y);
      if (i >= 0) this.applyService(i);
    }
  }

  keyDown(key: string): void {
    if (this.combatEnded) {
      if (key === "Enter" || key === " " || key.toLowerCase() === "r") this.leaveCombat();
      return;
    }
    if (this.screen === "combat") {
      this.game.keyDown(key);
      return;
    }
    const k = key.toLowerCase();
    if (this.screen === "reward") {
      if (/^[1-9]$/.test(key) && Number(key) <= this.run.reward!.cards.length) this.claim(Number(key) - 1);
      else if (k === "s" || key === "Escape") this.skip();
      else if (k === "p") this.takePotion();
      return;
    }
    if (k === "p") this.takePotion();
    else if (k === "u") this.toggle("upgrade");
    else if (k === "r") this.toggle("remove");
    else if (key === "Escape") this.mode = null;
    else if (key === "Enter") this.proceed();
    else if (key === "ArrowDown" || key === "PageDown") this.wheel(1);
    else if (key === "ArrowUp" || key === "PageUp") this.wheel(-1);
  }

  /** Rola o baralho (em linhas) no intervalo. */
  wheel(rows: number): void {
    if (this.screen !== "interlude") return;
    this.scroll = Math.min(maxScrollRows(this.run.deck.length), Math.max(0, this.scroll + Math.sign(rows)));
  }

  // ---------- Decisões (todas passam pelo motor) ----------

  private attempt(fn: () => RunState): boolean {
    try {
      this.run = fn();
      this.notice = "";
      return true;
    } catch (e) {
      if (!(e instanceof EngineError)) throw e;
      this.notice = e.message;
      return false;
    }
  }

  private claim(index: number): void {
    if (this.attempt(() => claimCard(this.run, index))) this.enterInterlude();
  }

  private skip(): void {
    if (this.attempt(() => skipCard(this.run))) this.enterInterlude();
  }

  /** A luta soltou uma poção que ainda não foi pega. */
  get potionOffered(): boolean {
    const r = this.run.reward;
    return !!r?.potion && !r.potionTaken;
  }

  private takePotion(): void {
    if (this.potionOffered) this.attempt(() => claimPotion(this.content, this.run));
  }

  private dropPotion(index: number): void {
    this.attempt(() => discardPotion(this.run, index));
  }

  private enterInterlude(): void {
    this.screen = "interlude";
    this.mode = null;
    this.scroll = 0;
    this.hoverCard = -1;
  }

  private toggle(mode: "upgrade" | "remove"): void {
    if (this.run.interludeUsed) return;
    this.mode = this.mode === mode ? null : mode;
    this.notice = "";
  }

  private applyService(index: number): void {
    const card = this.run.deck[index];
    if (!card || !this.mode || this.run.interludeUsed) return;
    const uid = card.uid;
    const ok = this.mode === "upgrade"
      ? this.attempt(() => upgradeCard(this.content, this.run, uid))
      : this.attempt(() => removeCard(this.run, uid));
    if (ok) {
      this.mode = null;
      this.scroll = Math.min(this.scroll, maxScrollRows(this.run.deck.length));
    }
  }

  private proceed(): void {
    if (this.attempt(() => continueRun(this.run))) this.startCombat();
  }

  // ---------- Textos ----------

  infoLines(): string[] {
    if (this.screen === "combat") return this.game.infoLines();
    const { content, run } = this;
    if (this.notice) return [this.notice];
    const held = run.potions[this.hoverPotion];
    if (held) {
      const p = content.potions[held]!;
      return [`${p.name}: ${p.description ?? ""}`, "Clique para descartar"];
    }
    if (this.hoverButton === "potion" && run.reward?.potion) {
      const p = content.potions[run.reward.potion]!;
      return [`${p.name} (${run.potions.length}/${content.run.potionSlots} espaços)`, p.description ?? ""];
    }
    if (this.screen === "reward") {
      const id = run.reward!.cards[this.hoverCard];
      const def = id ? content.cards[id] : undefined;
      if (def) return [`${def.name} (custo ${def.cost})`, def.description ?? cardSummary(def).join(", ")];
      return ["Escolha 1 carta para o baralho ou pule (um baralho menor costuma ser mais forte)"];
    }
    const card = run.deck[this.hoverCard];
    const def = card ? content.cards[card.id] : undefined;
    if (def && this.mode === "upgrade") {
      const up = upgradedId(content, def.id);
      if (!up) return [`${def.name}: não pode ser melhorada`];
      const to = content.cards[up]!;
      return [`${def.name} → ${to.name}`, to.description ?? cardSummary(to).join(", ")];
    }
    if (def && this.mode === "remove") return [`Remover ${def.name} do baralho`, def.description ?? ""];
    if (def) return [`${def.name} (custo ${def.cost})`, def.description ?? cardSummary(def).join(", ")];
    if (this.run.interludeUsed) return ["Intervalo usado. Continue para o próximo combate."];
    if (this.mode === "upgrade") return ["Escolha a carta a melhorar (Esc cancela)"];
    if (this.mode === "remove") return ["Escolha a carta a remover (Esc cancela)"];
    return ["Intervalo: melhore OU remova uma carta (provisório, até a fogueira e a loja)"];
  }
}
