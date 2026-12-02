// Fluxo da run na tela: mapa → sala (luta ou fogueira) → recompensa → mapa → ... → chefe.
// Cada decisão vira uma chamada às funções puras de `run.ts`; a tela só guarda a seleção.
import {
  EngineError, availableRooms, campfireHealAmount, claimCard, claimPotion, createRun, discardPotion, enterRoom,
  finishCombat, restCampfire, skipCard, upgradeCard, upgradedId, combatOptions, currentRoom,
  type Content, type RunState,
} from "../engine";
import { Game } from "./game";
import {
  CAMP_REST, CAMP_UPGRADE, MAP_POTION, REWARD_POTION, REWARD_SKIP, gridIndexAt, inside, mapNodeAt, maxScrollRows,
  potionChipAt, rewardIndexAt,
} from "./layout";
import { cardSummary } from "./text";

export type Screen = "map" | "combat" | "reward" | "campfire" | "won";
export type Button = "skip" | "rest" | "upgrade" | "potion" | null;

export const ROOM_NAMES = { combat: "Combate", elite: "Elite", rest: "Fogueira", boss: "Chefe" } as const;

export class App {
  run: RunState;
  game!: Game;
  /** No acampamento: escolhendo a carta a melhorar. */
  upgrading = false;
  /** Primeira linha visível do baralho na fogueira. */
  scroll = 0;
  hoverCard = -1;
  hoverButton: Button = null;
  /** Poção carregada sob o mouse (para descartar), ou -1. */
  hoverPotion = -1;
  /** Sala do mapa sob o mouse. */
  hoverRoom: { floor: number; index: number } | null = null;
  /** Aviso curto vindo do motor (ex.: "Espaços de poção cheios"). */
  notice = "";

  constructor(
    readonly content: Content,
    private opts: { seed: number; character: string },
    private nextSeed: () => number = () => Date.now() >>> 0,
  ) {
    this.run = createRun(content, opts);
  }

  get screen(): Screen {
    const phase = this.run.phase;
    return phase === "dead" ? "combat" : phase;
  }

  /** Relógio de animação da tela (ms), também fora do combate. */
  time = 0;

  update(dtMs: number): void {
    this.time += dtMs;
    if (this.screen === "combat") this.game.update(dtMs);
  }

  private newRun(): void {
    this.opts = { ...this.opts, seed: this.nextSeed() };
    this.run = createRun(this.content, this.opts);
    this.upgrading = false;
    this.notice = "";
  }

  /** Depois de qualquer mudança na run: se entrou numa luta, cria o combate. */
  private afterChange(before: RunState["phase"]): void {
    if (this.run.phase === "combat" && before !== "combat") {
      this.game = new Game(this.content, combatOptions(this.content, this.run));
    }
    this.upgrading = false;
    this.scroll = 0;
    this.hoverCard = -1;
  }

  private attempt(fn: () => RunState): boolean {
    const before = this.run.phase;
    try {
      this.run = fn();
      this.notice = "";
    } catch (e) {
      if (!(e instanceof EngineError)) throw e;
      this.notice = e.message;
      return false;
    }
    if (this.run.phase !== before) this.afterChange(before);
    return true;
  }

  // ---------- Combate ----------

  /** O que o clique faz quando o combate já acabou e a animação terminou. */
  get resultHint(): string {
    if (this.game.result === "lost") return "Clique para uma nova run";
    return this.run.phase === "combat" && currentRoom(this.run)?.type === "boss"
      ? "Clique para ver a recompensa do chefe" : "Clique para ver a recompensa";
  }

  private get combatEnded(): boolean {
    return this.screen === "combat" && this.game.result !== null && !this.game.busy;
  }

  private leaveCombat(): void {
    const next = finishCombat(this.content, this.run, this.game.state);
    if (next.phase === "dead") {
      this.newRun();
      return;
    }
    const before = this.run.phase;
    this.run = next;
    this.afterChange(before);
  }

  // ---------- Entrada ----------

  pointerMove(x: number, y: number): void {
    switch (this.screen) {
      case "combat":
        this.game.pointerMove(x, y);
        break;
      case "map":
      case "won": {
        const hit = mapNodeAt(this.run.map.floors.map((f) => f.length), x, y);
        this.hoverRoom = hit;
        this.hoverButton = inside(MAP_POTION, x, y) && this.potionOffered ? "potion" : null;
        break;
      }
      case "reward":
        this.hoverCard = rewardIndexAt(this.run.reward!.cards.length, x, y);
        this.hoverPotion = potionChipAt(this.run.potions.length, "reward", x, y);
        this.hoverButton = inside(REWARD_SKIP, x, y) ? "skip" : inside(REWARD_POTION, x, y) && this.potionOffered ? "potion" : null;
        break;
      case "campfire":
        this.hoverCard = gridIndexAt(this.run.deck.length, this.scroll, x, y);
        this.hoverPotion = potionChipAt(this.run.potions.length, "campfire", x, y);
        this.hoverButton = inside(CAMP_REST, x, y) ? "rest" : inside(CAMP_UPGRADE, x, y) ? "upgrade" : null;
        break;
    }
  }

  pointerDown(x: number, y: number, button = 0): void {
    if (this.combatEnded) {
      this.leaveCombat();
      return;
    }
    switch (this.screen) {
      case "combat":
        this.game.pointerDown(x, y, button);
        return;
      case "won":
        if (inside(MAP_POTION, x, y) && this.potionOffered) this.takePotion();
        else this.newRun();
        return;
      case "map": {
        if (inside(MAP_POTION, x, y) && this.potionOffered) {
          this.takePotion();
          return;
        }
        const hit = mapNodeAt(this.run.map.floors.map((f) => f.length), x, y);
        if (hit && button === 0) this.visit(hit.floor, hit.index);
        return;
      }
      case "reward": {
        if (button !== 0) return;
        const count = this.run.reward!.cards.length;
        const i = rewardIndexAt(count, x, y);
        const chip = potionChipAt(this.run.potions.length, "reward", x, y);
        if (i >= 0) this.attempt(() => claimCard(this.run, i));
        else if (inside(REWARD_SKIP, x, y)) this.attempt(() => skipCard(this.run));
        else if (inside(REWARD_POTION, x, y)) this.takePotion();
        else if (chip >= 0) this.dropPotion(chip);
        return;
      }
      case "campfire": {
        if (button !== 0) {
          this.upgrading = false;
          return;
        }
        const chip = potionChipAt(this.run.potions.length, "campfire", x, y);
        if (chip >= 0) this.dropPotion(chip);
        else if (inside(CAMP_REST, x, y)) this.rest();
        else if (inside(CAMP_UPGRADE, x, y)) this.upgrading = !this.upgrading;
        else {
          const i = gridIndexAt(this.run.deck.length, this.scroll, x, y);
          if (i >= 0 && this.upgrading) this.attempt(() => upgradeCard(this.content, this.run, this.run.deck[i]!.uid));
        }
        return;
      }
    }
  }

  keyDown(key: string): void {
    if (this.combatEnded) {
      if (key === "Enter" || key === " " || key.toLowerCase() === "r") this.leaveCombat();
      return;
    }
    const k = key.toLowerCase();
    switch (this.screen) {
      case "combat":
        this.game.keyDown(key);
        return;
      case "won":
        if (k === "p") this.takePotion();
        else if (key === "Enter" || key === " ") this.newRun();
        return;
      case "map": {
        if (k === "p") this.takePotion();
        else if (/^[1-9]$/.test(key)) {
          const room = availableRooms(this.run)[Number(key) - 1];
          if (room) this.visit(room.floor, room.index);
        }
        return;
      }
      case "reward":
        if (/^[1-9]$/.test(key) && Number(key) <= this.run.reward!.cards.length) this.attempt(() => claimCard(this.run, Number(key) - 1));
        else if (k === "s" || key === "Escape") this.attempt(() => skipCard(this.run));
        else if (k === "p") this.takePotion();
        return;
      case "campfire":
        if (k === "r") this.rest();
        else if (k === "u") this.upgrading = !this.upgrading;
        else if (key === "Escape") this.upgrading = false;
        else if (key === "ArrowDown" || key === "PageDown") this.wheel(1);
        else if (key === "ArrowUp" || key === "PageUp") this.wheel(-1);
        return;
    }
  }

  /** Rola o baralho (em linhas) na fogueira. */
  wheel(rows: number): void {
    if (this.screen !== "campfire") return;
    this.scroll = Math.min(maxScrollRows(this.run.deck.length), Math.max(0, this.scroll + Math.sign(rows)));
  }

  // ---------- Decisões (todas passam pelo motor) ----------

  private visit(floor: number, index: number): void {
    const room = availableRooms(this.run).find((n) => n.floor === floor && n.index === index);
    if (room) this.attempt(() => enterRoom(this.run, index));
  }

  private rest(): void {
    this.attempt(() => restCampfire(this.content, this.run));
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

  // ---------- Textos ----------

  infoLines(): string[] {
    if (this.screen === "combat") return this.game.infoLines();
    const { content, run } = this;
    if (this.notice) return [this.notice];
    const held = run.potions[this.hoverPotion];
    if (held && (this.screen === "reward" || this.screen === "campfire")) {
      const p = content.potions[held]!;
      return [`${p.name}: ${p.description ?? ""}`, "Clique para descartar"];
    }
    if (this.hoverButton === "potion" && run.reward?.potion) {
      const p = content.potions[run.reward.potion]!;
      return [`${p.name} (${run.potions.length}/${content.run.potionSlots} espaços)`, p.description ?? ""];
    }
    if (this.screen === "map" || this.screen === "won") return this.mapInfo();
    if (this.screen === "reward") {
      const id = run.reward!.cards[this.hoverCard];
      const def = id ? content.cards[id] : undefined;
      if (def) return [`${def.name} (custo ${def.cost})`, def.description ?? cardSummary(def).join(", ")];
      return ["Escolha 1 carta para o baralho ou pule (um baralho menor costuma ser mais forte)"];
    }
    // fogueira
    const card = run.deck[this.hoverCard];
    const def = card ? content.cards[card.id] : undefined;
    if (def && this.upgrading) {
      const up = upgradedId(content, def.id);
      if (!up) return [`${def.name}: não pode ser melhorada`];
      const to = content.cards[up]!;
      return [`${def.name} → ${to.name}`, to.description ?? cardSummary(to).join(", ")];
    }
    if (def) return [`${def.name} (custo ${def.cost})`, def.description ?? cardSummary(def).join(", ")];
    if (this.hoverButton === "rest") {
      return [`Descansar: recupera ${campfireHealAmount(content, run)} de vida (${Math.round(content.act.campfireHeal * 100)}% do máximo)`];
    }
    if (this.upgrading) return ["Escolha a carta a melhorar (Esc cancela)"];
    return ["Fogueira: descanse OU melhore uma carta"];
  }

  private mapInfo(): string[] {
    const { run } = this;
    if (run.phase === "won") return ["Rei Ogro derrotado! Clique para uma nova run"];
    if (this.hoverRoom) {
      const node = run.map.floors[this.hoverRoom.floor - 1]![this.hoverRoom.index]!;
      const reachable = availableRooms(run).some((n) => n.floor === node.floor && n.index === node.index);
      return [`Andar ${node.floor}: ${ROOM_NAMES[node.type]}`, reachable ? "Clique para entrar" : "Fora de alcance"];
    }
    return [run.position ? "Escolha a próxima sala (clique ou tecla 1-4)" : "Escolha a sala do andar 1 (clique ou tecla 1-4)"];
  }
}
