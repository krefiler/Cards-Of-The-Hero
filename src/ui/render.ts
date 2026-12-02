// Desenho em canvas 480x270, sem suavização. Só lê o Game; nunca altera o estado do jogo.
import {
  STATUSES, availableRooms, campfireHealAmount, cardCostFor, currentRoom, eventOptionBlocked, removalPrice, upgradedId,
  type CardDef, type CardInstance, type MapNode, type PotionDef, type RelicDef, type RoomType,
} from "../engine";
import { ROOM_NAMES, type App } from "./app";
import type { Game } from "./game";
import {
  CARD_H, CARD_W, DISCARD_PILE, DRAW_PILE, END_TURN, ENERGY_ORB, EXHAUST_PILE, H, HERO, PLAY_ZONE, W,
  CAMP_REST, CAMP_UPGRADE, EVENT_CONTINUE, GRID, MAP_POTION, TREASURE_BUTTON, TREASURE_CHEST, eventOptionRect, REWARD_POTION, REWARD_RELIC, REWARD_SCALE, REWARD_SKIP, SHOP_LEAVE, SHOP_REMOVE,
  nodeCenter, nodeRect, potionChipRect, relicBarRect, relicCombatRect, potionSlotRect, shopCardRect, shopPotionRect, shopRelicRect,
  enemyRect, entityRect, gridRect, handRects, maxScrollRows, rewardCardRect, type Rect,
} from "./layout";
import { SpriteStore } from "./sprites";
import { POTION_KEYS } from "./game";
import { cardSummary, intentInfo, statusAbbr } from "./text";
import type { FxColor, ViewEntity } from "./view";

// Paleta de 22 cores; o contorno é um azul quase preto, não preto puro.
const C = {
  ink: "#1a1c2c", night: "#29366f", dusk: "#333c57", slate: "#566c86", mist: "#94b0c2", snow: "#f4f4f4",
  red: "#b13e53", coral: "#ef7d57", gold: "#ffcd75", lime: "#a7f070", green: "#38b764", teal: "#257179",
  blue: "#3b5dc9", sky: "#41a6f6", ice: "#73eff7", plum: "#5d275d", rose: "#ff6b81", floor: "#3a3358",
  sky1: "#1d2146", sky2: "#232a5c", sky3: "#2c3a7a",
};
const FONT = '"Courier New", Courier, monospace';
const RARITY: Record<CardDef["rarity"], string> = { basic: C.mist, common: C.snow, uncommon: C.sky, rare: C.gold };
const TYPE_COLOR: Record<CardDef["type"], string> = { attack: C.red, skill: C.blue, power: C.plum, status: C.slate, curse: C.night };
const TYPE_LABEL: Record<CardDef["type"], string> = { attack: "ATQ", skill: "HAB", power: "PDR", status: "EST", curse: "MLD" };
const ENEMY_COLORS = [C.red, C.green, C.coral, C.plum, C.teal];
const FX_COLOR: Record<FxColor, string> = {
  damage: C.rose, block: C.ice, poison: C.lime, buff: C.gold, debuff: C.coral, heal: C.lime,
};
const ROOM_COLOR: Record<RoomType, string> = {
  combat: C.red, elite: C.coral, rest: C.green, shop: C.blue, event: C.teal, treasure: C.gold, boss: C.plum,
};
const ROOM_LETTER: Record<RoomType, string> = { combat: "C", elite: "E", rest: "F", shop: "$", event: "?", treasure: "T", boss: "B" };
const RELIC_COLOR: Record<RelicDef["rarity"], string> = { starter: C.coral, common: C.mist, uncommon: C.sky, rare: C.gold };
const POTION_COLOR: Record<PotionDef["target"], string> = { self: C.teal, enemy: C.red, allEnemies: C.coral };
const INTENT_COLOR = { attack: C.rose, defend: C.ice, buff: C.gold, debuff: C.coral } as const;

interface Pt { x: number; y: number }

export class Renderer {
  private sprites = new SpriteStore();
  private cardPos = new Map<number, Pt>();
  private inPlay = new Map<number, { card: CardInstance; from: Pt; t0: number }>();
  private flying: { card: CardInstance; from: Pt; to: Pt; t0: number }[] = [];
  private floats: { x: number; y: number; text: string; color: string; t0: number }[] = [];
  private shakes = new Map<string, number>();
  private lunges = new Map<string, number>();
  private banner: { text: string; t0: number } | null = null;
  private lastSeq = 0;
  private lastTime = 0;

  private lastGame: Game | null = null;

  constructor(private ctx: CanvasRenderingContext2D, private app: App) {
    ctx.imageSmoothingEnabled = false;
  }

  private get game(): Game {
    return this.app.game;
  }

  frame(): void {
    const app = this.app;
    if (app.screen === "reward") return this.rewardScreen();
    if (app.screen === "campfire") return this.campfireScreen();
    if (app.screen === "shop") return this.shopScreen();
    if (app.screen === "event") return this.eventScreen();
    if (app.screen === "treasure") return this.treasureScreen();
    if (app.screen === "map" || app.screen === "won") return this.mapScreen();
    const g = this.game;
    if (g !== this.lastGame) { this.lastGame = g; this.reset(); this.lastTime = g.time; }
    const dt = Math.min(50, g.time - this.lastTime);
    this.lastTime = g.time;
    this.consumeFx();
    this.forgetCardsOutsideHand();
    this.background();
    this.topBar();
    this.entities();
    this.drawFloats();
    this.piles();
    this.energy();
    this.endButton();
    this.info();
    this.hand(dt);
    this.drawFlying();
    this.drawBanner();
    this.resultOverlay();
  }

  private reset(): void {
    this.lastSeq = 0;
    this.cardPos.clear();
    this.inPlay.clear();
    this.flying = [];
    this.floats = [];
    this.shakes.clear();
    this.lunges.clear();
    this.banner = null;
  }

  /** Depois de lidos os efeitos do quadro, a posição de quem saiu da mão não serve mais. */
  private forgetCardsOutsideHand(): void {
    const inHand = new Set(this.game.view.hand.map((c) => c.uid));
    for (const uid of this.cardPos.keys()) if (!inHand.has(uid)) this.cardPos.delete(uid);
  }

  // ---------- Efeitos vindos dos eventos ----------

  private key(ref: "player" | number): string {
    return ref === "player" ? "p" : `e${ref}`;
  }

  private consumeFx(): void {
    const g = this.game;
    for (const entry of g.fx) {
      if (entry.seq <= this.lastSeq) continue;
      this.lastSeq = entry.seq;
      const fx = entry.fx;
      switch (fx.type) {
        case "float": {
          const r = entityRect(fx.target);
          const n = this.floats.filter((f) => g.time - f.t0 < 300 && Math.abs(f.x - (r.x + r.w / 2)) < 4).length;
          this.floats.push({ x: r.x + r.w / 2, y: r.y - 6 - n * 9, text: fx.text, color: FX_COLOR[fx.color], t0: entry.t });
          break;
        }
        case "shake": this.shakes.set(this.key(fx.target), entry.t + 260); break;
        case "lunge": this.lunges.set(this.key(fx.enemy), entry.t); break;
        case "banner": this.banner = { text: fx.text, t0: entry.t }; break;
        case "cardPlay": {
          const from = this.cardPos.get(fx.card.uid) ?? { x: PLAY_ZONE.x, y: PLAY_ZONE.y };
          this.inPlay.set(fx.card.uid, { card: fx.card, from, t0: entry.t });
          break;
        }
        case "cardGone": {
          const played = this.inPlay.get(fx.card.uid);
          const from = played ? this.playPos(played.from, played.t0, entry.t) : this.cardPos.get(fx.card.uid) ?? { x: PLAY_ZONE.x, y: PLAY_ZONE.y };
          this.inPlay.delete(fx.card.uid);
          this.cardPos.delete(fx.card.uid);
          const pile = fx.to === "exhaust" ? EXHAUST_PILE : DISCARD_PILE;
          this.flying.push({
            card: fx.card, from,
            to: { x: pile.x + (pile.w - CARD_W) / 2, y: pile.y + (pile.h - CARD_H) / 2 },
            t0: entry.t,
          });
          break;
        }
      }
    }
  }

  private playPos(from: Pt, t0: number, now: number): Pt {
    const k = ease(Math.min(1, (now - t0) / 180));
    return { x: from.x + (PLAY_ZONE.x - from.x) * k, y: from.y + (PLAY_ZONE.y - from.y) * k };
  }

  // ---------- Cenário e interface ----------

  private background(): void {
    const { ctx } = this;
    rect(ctx, 0, 0, W, 40, C.sky1);
    rect(ctx, 0, 40, W, 40, C.sky2);
    rect(ctx, 0, 80, W, 54, C.sky3);
    rect(ctx, 0, 134, W, 64, C.floor);
    rect(ctx, 0, 134, W, 1, C.slate);
    rect(ctx, 0, 198, W, 72, C.dusk);
    rect(ctx, 0, 198, W, 1, C.ink);
  }

  private topBar(): void {
    const { ctx, game } = this;
    text(ctx, `Turno ${game.view.turn}`, 6, 3, { size: 8, color: C.gold });
    text(ctx, `Semente ${game.seed}`, W - 6, 3, { size: 7, align: "right", color: C.mist });
    text(ctx, `Ouro ${this.app.run.gold}   Baralho ${this.app.run.deck.length}`, W / 2, 3, { size: 7, align: "center", color: C.gold });
    // Relíquias (esquerda) e espaços de poção (direita)
    game.state.relics.forEach((id, i) => this.relicChip(relicCombatRect(i), this.app.content.relics[id]!, game.hoverRelic === i));
    const slots = this.app.content.run.potionSlots;
    for (let i = 0; i < slots; i++) {
      const r = potionSlotRect(i, slots);
      const id = game.view.potions[i];
      if (!id) {
        strokeRect(ctx, r.x, r.y, r.w, r.h, C.slate);
        continue;
      }
      const def = this.app.content.potions[id]!;
      const active = game.hoverPotion === i || game.selectedPotion === i;
      outlined(ctx, r.x, r.y, r.w, r.h, active ? C.gold : POTION_COLOR[def.target]);
      text(ctx, def.name.charAt(0), r.x + r.w / 2, r.y + 2, { size: 8, bold: true, align: "center", color: active ? C.ink : C.snow });
      text(ctx, POTION_KEYS[i]!.toUpperCase(), r.x + r.w / 2, r.y + r.h + 1, { size: 5, align: "center", color: C.mist });
    }
  }

  /** Ícone de relíquia: quadrado na cor da raridade com a inicial (ou o sprite, se existir). */
  private relicChip(r: Rect, def: RelicDef, hover: boolean): void {
    const { ctx } = this;
    outlined(ctx, r.x, r.y, r.w, r.h, RELIC_COLOR[def.rarity]);
    const img = this.sprites.get(def.sprite);
    if (img) ctx.drawImage(img, r.x, r.y, r.w, r.h);
    else text(ctx, def.name.charAt(0), r.x + r.w / 2, r.y + 2, { size: 7, bold: true, align: "center", color: C.ink });
    if (hover) strokeRect(ctx, r.x - 2, r.y - 2, r.w + 4, r.h + 4, C.ice);
  }

  private relicBar(): void {
    const { app } = this;
    app.run.relics.forEach((id, i) => this.relicChip(relicBarRect(i), app.content.relics[id]!, app.hoverRelic === i));
  }

  private entities(): void {
    const { ctx, game } = this;
    const { view, state, content } = game;
    const now = game.time;

    // Herói
    const hero = this.offset("p", HERO, now, false);
    this.sprite(hero, C.blue, game.heroName, game.heroSprite, false);
    this.bars(HERO, view.player, false);

    // Inimigos
    view.enemies.forEach((en, i) => {
      const r = enemyRect(i);
      const def = content.enemies[en.defId]!;
      if (en.dead) {
        ctx.globalAlpha = 0.25;
        this.sprite(r, C.slate, en.name, def.sprite, false);
        ctx.globalAlpha = 1;
        return;
      }
      const pos = this.offset(`e${i}`, r, now, true);
      const color = ENEMY_COLORS[(en.defId.length + en.defId.charCodeAt(0)) % ENEMY_COLORS.length]!;
      this.sprite(pos, color, en.name, def.sprite, game.isTargetable(i));
      this.bars(r, en, true);
      if (!en.intentHidden) this.intent(r, intentInfo(content, state, i));
    });
  }

  private offset(key: string, r: Rect, now: number, enemy: boolean): Rect {
    let dx = 0, dy = 0;
    const shakeEnd = this.shakes.get(key);
    if (shakeEnd !== undefined && now < shakeEnd) dx += Math.round(Math.sin(now / 18) * 2);
    const lunge = this.lunges.get(key);
    if (lunge !== undefined && now - lunge < 420) {
      const t = (now - lunge) / 420;
      dx += Math.round(-Math.sin(t * Math.PI) * 14 * (enemy ? 1 : -1));
    }
    return { ...r, x: r.x + dx, y: r.y + dy };
  }

  private sprite(r: Rect, color: string, name: string, path: string | undefined, targetable: boolean): void {
    const { ctx } = this;
    rect(ctx, r.x + 1, r.y + r.h - 3, r.w - 2, 4, "rgba(26,28,44,0.5)");
    const img = this.sprites.get(path);
    if (img) {
      ctx.drawImage(img, r.x + Math.floor((r.w - img.naturalWidth) / 2), r.y + r.h - img.naturalHeight);
    } else {
      outlined(ctx, r.x, r.y, r.w, r.h - 2, color);
      centeredName(ctx, name, r.x + r.w / 2, r.y + 14, r.w - 4, C.snow);
    }
    if (targetable) {
      const pulse = Math.floor(this.game.time / 200) % 2;
      strokeRect(ctx, r.x - 2 - pulse, r.y - 2 - pulse, r.w + 4 + pulse * 2, r.h + 2 + pulse * 2, C.gold);
    }
  }

  private bars(r: Rect, e: ViewEntity, enemy: boolean): void {
    const { ctx } = this;
    const cx = r.x + r.w / 2;
    const bw = 38;
    const y = r.y + r.h + 6;
    rect(ctx, cx - bw / 2 - 1, y - 1, bw + 2, 8, e.block > 0 ? C.ice : C.ink);
    rect(ctx, cx - bw / 2, y, bw, 6, C.plum);
    rect(ctx, cx - bw / 2, y, Math.round((bw * Math.max(0, e.hp)) / e.maxHp), 6, enemy ? C.red : C.green);
    text(ctx, `${e.hp}/${e.maxHp}`, cx, y + 8, { size: 7, align: "center", color: C.snow, shadow: true });
    if (e.block > 0) {
      outlined(ctx, r.x - 6, r.y + r.h - 16, 13, 11, C.blue);
      text(ctx, `${e.block}`, r.x + 0.5, r.y + r.h - 14, { size: 7, align: "center", color: C.snow });
    }
    // Status: fichas com sigla e contador, em linhas centralizadas
    ctx.font = `7px ${FONT}`;
    const chips = Object.entries(e.statuses).map(([id, n]) => {
      const label = `${statusAbbr(id)}${n}`;
      return { id, label, w: Math.ceil(ctx.measureText(label).width) + 4 };
    });
    const rows: (typeof chips)[] = [[]];
    let used = 0;
    for (const chip of chips) {
      if (used + chip.w > 66 && rows[rows.length - 1]!.length > 0) { rows.push([]); used = 0; }
      rows[rows.length - 1]!.push(chip);
      used += chip.w + 2;
    }
    rows.forEach((row, ri) => {
      let x = Math.round(cx - (row.reduce((sum, c) => sum + c.w + 2, 0) - 2) / 2);
      for (const chip of row) {
        const cy = y + 18 + ri * 11;
        outlined(ctx, x, cy, chip.w, 9, STATUSES[chip.id]?.debuff ? C.plum : C.teal);
        text(ctx, chip.label, x + 2, cy + 1, { size: 7, color: C.snow });
        x += chip.w + 2;
      }
    });
  }

  private intent(r: Rect, info: ReturnType<typeof intentInfo>): void {
    const { ctx } = this;
    const color = INTENT_COLOR[info.kind];
    const cx = r.x + r.w / 2;
    ctx.font = `bold 7px ${FONT}`;
    const tw = Math.ceil(ctx.measureText(info.label).width);
    const total = 9 + tw;
    const x = Math.round(cx - total / 2);
    const y = r.y - 14;
    // Ícone 7x7 em pixels: espada, escudo, seta para cima, seta para baixo.
    const icon = {
      attack: ["0000011", "0000110", "0001100", "1011000", "0110000", "1111000", "1001100"],
      defend: ["1111111", "1111111", "1111111", "0111110", "0011100", "0001000", "0000000"],
      buff: ["0001000", "0011100", "0111110", "1011101", "0001000", "0001000", "0001000"],
      debuff: ["0001000", "0001000", "0001000", "1011101", "0111110", "0011100", "0001000"],
    }[info.kind];
    icon.forEach((row, ry) => [...row].forEach((c, rx) => { if (c === "1") rect(ctx, x + rx, y + ry, 1, 1, color); }));
    text(ctx, info.label, x + 9, y, { size: 7, bold: true, color, shadow: true });
  }

  private drawFloats(): void {
    const { ctx, game } = this;
    this.floats = this.floats.filter((f) => game.time - f.t0 < 900);
    for (const f of this.floats) {
      const t = (game.time - f.t0) / 900;
      ctx.globalAlpha = t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1;
      text(ctx, f.text, f.x, Math.round(f.y - t * 18), { size: 9, bold: true, align: "center", color: f.color, shadow: true });
    }
    ctx.globalAlpha = 1;
  }

  private piles(): void {
    const { game } = this;
    const v = game.view;
    this.pile(DRAW_PILE, "Compra", v.drawCount, C.blue);
    this.pile(DISCARD_PILE, "Descarte", v.discardCount, C.slate);
    this.pile(EXHAUST_PILE, "Exaur.", v.exhaustCount, C.plum);
  }

  private pile(r: Rect, label: string, count: number, color: string): void {
    const { ctx } = this;
    ctx.globalAlpha = count > 0 ? 1 : 0.45;
    outlined(ctx, r.x, r.y, r.w, r.h, color);
    text(ctx, label, r.x + r.w / 2, r.y + 4, { size: 6, align: "center", color: C.snow, maxW: r.w - 2 });
    text(ctx, `${count}`, r.x + r.w / 2, r.y + 17, { size: 11, bold: true, align: "center", color: C.snow, shadow: true });
    ctx.globalAlpha = 1;
  }

  private energy(): void {
    const { ctx, game } = this;
    const { cx, cy, r } = ENERGY_ORB;
    disc(ctx, cx, cy, r + 1, C.ink);
    disc(ctx, cx, cy, r, C.gold);
    disc(ctx, cx, cy, r - 3, C.coral);
    text(ctx, `${game.view.energy}/${game.view.maxEnergy}`, cx, cy - 4, { size: 8, bold: true, align: "center", color: C.ink });
  }

  private endButton(): void {
    const { ctx, game } = this;
    const off = game.busy || game.result !== null;
    outlined(ctx, END_TURN.x, END_TURN.y, END_TURN.w, END_TURN.h, off ? C.slate : game.hoverEnd ? C.green : C.teal);
    text(ctx, "Encerrar turno", END_TURN.x + END_TURN.w / 2, END_TURN.y + 5, { size: 7, align: "center", color: C.snow });
  }

  private info(): void {
    this.infoAt(175, 220);
  }

  private infoAt(y: number, cx: number): void {
    const lines = this.app.infoLines();
    lines.slice(0, 2).forEach((l, i) => {
      text(this.ctx, l, cx, y + i * 9, { size: 7, align: "center", color: i === 0 ? C.gold : C.snow, shadow: true });
    });
  }

  // ---------- Cartas ----------

  private hand(dt: number): void {
    const { ctx, game } = this;
    const hand = game.view.hand;
    const rects = handRects(hand.length, game.busy ? -1 : game.hoverCard);
    const order = hand.map((_, i) => i).sort((a, b) => Number(a === game.hoverCard) - Number(b === game.hoverCard) || a - b);
    const k = Math.min(1, dt * 0.02);
    hand.forEach((card, i) => {
      const target = rects[i]!;
      const cur = this.cardPos.get(card.uid) ?? { x: DRAW_PILE.x, y: DRAW_PILE.y };
      const nx = Math.abs(target.x - cur.x) < 0.5 ? target.x : cur.x + (target.x - cur.x) * k;
      const ny = Math.abs(target.y - cur.y) < 0.5 ? target.y : cur.y + (target.y - cur.y) * k;
      this.cardPos.set(card.uid, { x: nx, y: ny });
    });
    for (const i of order) {
      const card = hand[i]!;
      const p = this.cardPos.get(card.uid)!;
      const def = game.content.cards[card.id]!;
      const cost = cardCostFor(def, game.view.player);
      const playable = !game.busy && cost <= game.view.energy && !def.keywords?.includes("unplayable");
      this.card(def, Math.round(p.x), Math.round(p.y), { dim: !playable, selected: game.selected === i, index: i, cost });
    }
    // Cartas jogadas, paradas na zona de jogo
    for (const { card, from, t0 } of this.inPlay.values()) {
      const p = this.playPos(from, t0, game.time);
      this.card(game.content.cards[card.id]!, Math.round(p.x), Math.round(p.y), { dim: false, selected: false });
    }
  }

  private drawFlying(): void {
    const { game } = this;
    this.flying = this.flying.filter((f) => game.time - f.t0 < 260);
    for (const f of this.flying) {
      const k = ease((game.time - f.t0) / 260);
      this.card(game.content.cards[f.card.id]!, Math.round(f.from.x + (f.to.x - f.from.x) * k), Math.round(f.from.y + (f.to.y - f.from.y) * k), { dim: false, selected: false });
    }
  }

  /** Desenha a carta ampliada por um fator inteiro (pixels continuam quadrados). */
  private bigCard(def: CardDef, x: number, y: number, scale: number, o: { dim: boolean; selected: boolean }): void {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    this.card(def, 0, 0, o);
    ctx.restore();
  }

  private card(def: CardDef, x: number, y: number, o: { dim: boolean; selected: boolean; index?: number; cost?: number }): void {
    const { ctx } = this;
    const border = o.selected ? C.gold : RARITY[def.rarity];
    rect(ctx, x - 1, y - 1, CARD_W + 2, CARD_H + 2, C.ink);
    rect(ctx, x, y, CARD_W, CARD_H, border);
    rect(ctx, x + 1, y + 1, CARD_W - 2, CARD_H - 2, TYPE_COLOR[def.type]);
    // Arte: usa o sprite se existir, senão um retângulo com o nome
    const art = { x: x + 4, y: y + 13, w: CARD_W - 8, h: 24 };
    rect(ctx, art.x, art.y, art.w, art.h, C.ink);
    const img = this.sprites.get(def.sprite);
    if (img) ctx.drawImage(img, art.x, art.y, art.w, art.h);
    else {
      rect(ctx, art.x + 1, art.y + 1, art.w - 2, art.h - 2, C.dusk);
      centeredName(ctx, def.name, x + CARD_W / 2, art.y + 3, art.w - 2, C.snow, art.h - 4);
    }
    // Custo
    disc(ctx, x + 8, y + 7, 6, C.ink);
    disc(ctx, x + 8, y + 7, 5, C.gold);
    text(ctx, `${o.cost ?? def.cost}`, x + 8, y + 3, { size: 8, bold: true, align: "center", color: C.ink });
    text(ctx, TYPE_LABEL[def.type], x + CARD_W - 5, y + 3, { size: 6, align: "right", color: C.snow });
    // Resumo dos efeitos
    cardSummary(def).slice(0, 3).forEach((l, i) => {
      text(ctx, l, x + CARD_W / 2, y + 40 + i * 9, { size: 7, align: "center", color: C.snow, shadow: true, maxW: CARD_W - 4 });
    });
    if (o.dim) rect(ctx, x, y, CARD_W, CARD_H, "rgba(26,28,44,0.55)");
    if (o.index !== undefined && o.index < 9) text(ctx, `${o.index + 1}`, x + 3, y + CARD_H - 9, { size: 6, color: C.mist });
  }

  // ---------- Mapa, recompensa e fogueira ----------

  private plainBackground(): void {
    const { ctx } = this;
    rect(ctx, 0, 0, W, H, C.sky1);
    rect(ctx, 0, 0, W, 16, C.ink);
    const { run, content } = this.app;
    text(ctx, `PV ${run.hp}/${run.maxHp}`, 6, 4, { size: 7, color: C.lime });
    text(ctx, `Ouro ${run.gold}   Poções ${run.potions.length}/${content.run.potionSlots}`, W / 2, 4, { size: 7, align: "center", color: C.gold });
    text(ctx, `Ato ${run.act}   Baralho ${run.deck.length}`, W - 6, 4, { size: 7, align: "right", color: C.snow });
    this.relicBar();
  }

  private button(r: Rect, label: string, state: "normal" | "hover" | "off" | "active"): void {
    const fill = state === "off" ? C.slate : state === "active" ? C.gold : state === "hover" ? C.green : C.teal;
    outlined(this.ctx, r.x, r.y, r.w, r.h, fill);
    text(this.ctx, label, r.x + r.w / 2, r.y + Math.floor((r.h - 7) / 2), {
      size: 7, align: "center", color: state === "active" ? C.ink : C.snow, maxW: r.w - 4,
    });
  }

  /** Botão para pegar a poção oferecida e as poções que o herói já carrega. */
  private potionUi(screen: "reward" | "campfire" | "shop"): void {
    const { ctx, app } = this;
    const content = app.content;
    const offered = app.run.reward?.potion;
    if (screen === "reward" && offered && !app.run.reward!.potionTaken) {
      const name = content.potions[offered]!.name;
      const full = app.run.potions.length >= content.run.potionSlots;
      this.button(REWARD_POTION, `Pegar: ${name} (P)`, full ? "off" : app.hoverButton === "potion" ? "hover" : "normal");
    }
    app.run.potions.forEach((id, i) => {
      const r = potionChipRect(i, screen);
      outlined(ctx, r.x, r.y, r.w, r.h, app.hoverPotion === i ? C.coral : C.teal);
      text(ctx, content.potions[id]!.name, r.x + 2, r.y + 1, { size: 6, color: C.snow, maxW: r.w - 4 });
    });
  }

  private rewardScreen(): void {
    const { ctx, app } = this;
    const reward = app.run.reward!;
    const boss = currentRoom(app.run)?.type === "boss";
    this.plainBackground();
    text(ctx, boss ? "REI OGRO DERROTADO!" : "VITÓRIA!", W / 2, 24, { size: 16, bold: true, align: "center", color: C.gold, shadow: true });
    text(ctx, `+${reward.gold} de ouro`, W / 2, 46, { size: 8, align: "center", color: C.gold });
    text(ctx, "Escolha uma carta", W / 2, 58, { size: 8, align: "center", color: C.mist });
    reward.cards.forEach((id, i) => {
      const r = rewardCardRect(i, reward.cards.length);
      const hover = app.hoverCard === i;
      this.bigCard(app.content.cards[id]!, r.x, hover ? r.y - 4 : r.y, REWARD_SCALE, { dim: false, selected: hover });
      text(ctx, `${i + 1}`, r.x + r.w / 2, r.y + r.h + 5, { size: 7, align: "center", color: C.mist });
    });
    this.button(REWARD_SKIP, "Pular (S)", app.hoverButton === "skip" ? "hover" : "normal");
    if (reward.relic) {
      const def = app.content.relics[reward.relic]!;
      text(ctx, "RELÍQUIA!", REWARD_RELIC.x + REWARD_RELIC.w / 2, REWARD_RELIC.y, { size: 7, bold: true, align: "center", color: C.gold });
      this.relicChip({ x: REWARD_RELIC.x + REWARD_RELIC.w / 2 - 6, y: REWARD_RELIC.y + 11, w: 12, h: 12 }, def, app.hoverButton === "relic");
      text(ctx, def.name, REWARD_RELIC.x + REWARD_RELIC.w / 2, REWARD_RELIC.y + 27, { size: 6, align: "center", color: C.snow, maxW: REWARD_RELIC.w });
    }
    this.potionUi("reward");
    this.infoAt(250, W / 2);
  }

  /** Linha reta em pixels entre dois pontos. */
  private line(x0: number, y0: number, x1: number, y1: number, color: string): void {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let s = 0; s <= steps; s++) {
      const t = steps === 0 ? 0 : s / steps;
      rect(this.ctx, Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), 1, 1, color);
    }
  }

  private mapScreen(): void {
    const { ctx, app } = this;
    const run = app.run;
    const map = run.map;
    this.plainBackground();
    const sizes = map.floors.map((f) => f.length);
    const visited = new Set(run.path.map((p) => `${p.floor}:${p.index}`));
    const here = run.position;
    const reachable = new Set(availableRooms(run).map((n) => `${n.floor}:${n.index}`));

    // Ligações: as já percorridas em dourado, as que saem da sala atual em claro, o resto apagado.
    for (const floor of map.floors) {
      for (const node of floor) {
        const from = nodeCenter(node.floor, node.index, sizes[node.floor - 1]!, sizes.length);
        for (const j of node.next) {
          const to = nodeCenter(node.floor + 1, j, sizes[node.floor]!, sizes.length);
          const walked = visited.has(`${node.floor}:${node.index}`) && visited.has(`${node.floor + 1}:${j}`);
          const open = reachable.has(`${node.floor + 1}:${j}`) && (here ? here.floor === node.floor && here.index === node.index : false);
          this.line(from.x, from.y, to.x, to.y, walked ? C.gold : open ? C.mist : C.slate);
        }
      }
    }
    for (const floor of map.floors) {
      text(ctx, `${floor[0]!.floor}`, 14, nodeCenter(floor[0]!.floor, 0, 1, sizes.length).y - 3, { size: 6, align: "center", color: C.slate });
      for (const node of floor) this.mapNode(node, sizes[node.floor - 1]!, visited, here, reachable);
    }
    // Legenda
    (["combat", "elite", "rest", "shop", "event", "treasure", "boss"] as const).forEach((t, i) => {
      outlined(ctx, 8, 192 + i * 10, 8, 8, ROOM_COLOR[t]);
      text(ctx, ROOM_LETTER[t], 12, 192 + i * 10, { size: 6, align: "center", color: t === "treasure" ? C.ink : C.snow });
      text(ctx, ROOM_NAMES[t], 21, 192 + i * 10, { size: 6, color: C.mist });
    });
    text(ctx, `Ato ${run.act}: ${app.content.acts[run.act - 1]!.name}`, 6, 178, { size: 7, color: C.gold });
    if (app.potionOffered) this.button(MAP_POTION, "Pegar poção (P)", app.hoverButton === "potion" ? "hover" : "normal");
    const lines = app.infoLines();
    lines.slice(0, 2).forEach((l, i) => text(ctx, l, W - 6, 22 + i * 9, { size: 7, align: "right", color: i === 0 ? C.gold : C.snow, shadow: true, maxW: 190 }));
    if (run.phase === "won") this.wonOverlay();
  }

  private mapNode(
    node: MapNode, count: number, visited: Set<string>, here: { floor: number; index: number } | null, reachable: Set<string>,
  ): void {
    const { ctx, app } = this;
    const r = nodeRect(node.floor, node.index, count, app.run.map.floors.length);
    const key = `${node.floor}:${node.index}`;
    const isHere = here?.floor === node.floor && here.index === node.index;
    const done = visited.has(key) && !isHere;
    const open = reachable.has(key);
    ctx.globalAlpha = done ? 0.45 : open || isHere ? 1 : 0.7;
    outlined(ctx, r.x, r.y, r.w, r.h, ROOM_COLOR[node.type]);
    text(ctx, ROOM_LETTER[node.type], r.x + r.w / 2, r.y + 3, { size: 8, bold: true, align: "center", color: node.type === "treasure" ? C.ink : C.snow });
    ctx.globalAlpha = 1;
    if (node.type === "boss") strokeRect(ctx, r.x - 2, r.y - 2, r.w + 4, r.h + 4, C.gold);
    if (isHere) strokeRect(ctx, r.x - 2, r.y - 2, r.w + 4, r.h + 4, C.snow);
    else if (open) {
      const pulse = Math.floor(app.time / 250) % 2;
      strokeRect(ctx, r.x - 2 - pulse, r.y - 2 - pulse, r.w + 4 + pulse * 2, r.h + 4 + pulse * 2, C.gold);
    }
    const hover = app.hoverRoom;
    if (hover && hover.floor === node.floor && hover.index === node.index) strokeRect(ctx, r.x - 3, r.y - 3, r.w + 6, r.h + 6, C.ice);
  }

  private campfireScreen(): void {
    const { ctx, app } = this;
    const run = app.run;
    this.plainBackground();
    text(ctx, "FOGUEIRA", 6, 21, { size: 7, bold: true, color: C.gold });
    const heal = campfireHealAmount(app.content, run);
    this.button(CAMP_REST, `Descansar +${heal} PV (R)`, app.hoverButton === "rest" ? "hover" : "normal");
    this.button(CAMP_UPGRADE, "Melhorar (U)", app.upgrading ? "active" : app.hoverButton === "upgrade" ? "hover" : "normal");
    this.potionUi("campfire");
    // Fogueira em pixels
    rect(ctx, 440, 30, 20, 3, C.plum);
    rect(ctx, 446, 18, 8, 12, C.coral);
    rect(ctx, 448, 22, 4, 8, C.gold);

    const visible = GRID.cols * GRID.rows;
    for (let slot = 0; slot < visible; slot++) {
      const index = app.scroll * GRID.cols + slot;
      const card = run.deck[index];
      if (!card) break;
      const def = app.content.cards[card.id]!;
      const r = gridRect(slot);
      const blocked = app.upgrading && !upgradedId(app.content, def.id);
      const hover = app.hoverCard === index;
      this.card(def, r.x, r.y, { dim: blocked, selected: hover && app.upgrading && !blocked });
    }
    const max = maxScrollRows(run.deck.length);
    if (max > 0) {
      text(ctx, `linhas ${app.scroll + 1}-${app.scroll + GRID.rows} de ${Math.ceil(run.deck.length / GRID.cols)} (rolar)`, W / 2, 262, { size: 6, align: "center", color: C.mist });
    }
    this.infoAt(max > 0 ? 244 : 252, W / 2);
  }

  private shopScreen(): void {
    const { ctx, app } = this;
    const { run, content } = app;
    const shop = run.shop!;
    this.plainBackground();
    text(ctx, "LOJA", 6, 21, { size: 7, bold: true, color: C.gold });
    text(ctx, `Ouro ${run.gold}`, 60, 21, { size: 7, color: C.gold });

    const price = (r: Rect, label: string, price: number, sold: boolean, align: "left" | "right" = "left", y = r.y + r.h + 3) => {
      const poor = !sold && price > run.gold;
      text(ctx, sold ? "VENDIDO" : label, align === "left" ? r.x + r.w / 2 : r.x + r.w - 3, y, {
        size: 7, align: align === "left" ? "center" : "right", color: sold ? C.slate : poor ? C.rose : C.gold,
      });
    };

    shop.cards.forEach((item, i) => {
      const r = shopCardRect(i);
      const hover = app.hoverShop?.kind === "card" && app.hoverShop.index === i;
      const poor = item.price > run.gold;
      this.card(content.cards[item.id]!, r.x, hover && !item.sold ? r.y - 3 : r.y, { dim: item.sold || poor, selected: hover && !item.sold });
      price(r, `${item.price}`, item.price, item.sold);
      text(ctx, `${i + 1}`, r.x + 3, r.y + r.h + 12, { size: 5, color: C.mist });
    });
    text(ctx, "CARTAS", 12, 32, { size: 6, color: C.mist });

    text(ctx, "RELÍQUIAS", 292, 32, { size: 6, color: C.mist });
    shop.relics.forEach((item, i) => {
      const r = shopRelicRect(i);
      const def = content.relics[item.id]!;
      const hover = app.hoverShop?.kind === "relic" && app.hoverShop.index === i;
      this.shopRow(r, hover, item.sold);
      this.relicChip({ x: r.x + 4, y: r.y + 6, w: 12, h: 12 }, def, false);
      text(ctx, def.name, r.x + 22, r.y + 8, { size: 7, color: item.sold ? C.slate : C.snow, maxW: 100 });
      price(r, `${item.price}`, item.price, item.sold, "right", r.y + 8);
      text(ctx, `${shop.cards.length + i + 1}`, r.x + r.w - 3, r.y + 16, { size: 5, align: "right", color: C.mist });
    });
    text(ctx, "POÇÕES", 292, 96, { size: 6, color: C.mist });
    shop.potions.forEach((item, i) => {
      const r = shopPotionRect(i);
      const def = content.potions[item.id]!;
      const hover = app.hoverShop?.kind === "potion" && app.hoverShop.index === i;
      const full = run.potions.length >= content.run.potionSlots && !item.sold;
      this.shopRow(r, hover, item.sold);
      outlined(ctx, r.x + 5, r.y + 5, 10, 14, POTION_COLOR[def.target]);
      text(ctx, def.name, r.x + 22, r.y + 8, { size: 7, color: item.sold ? C.slate : full ? C.slate : C.snow, maxW: 100 });
      price(r, `${item.price}`, item.price, item.sold, "right", r.y + 8);
      text(ctx, `${shop.cards.length + shop.relics.length + i + 1}`, r.x + r.w - 3, r.y + 16, { size: 5, align: "right", color: C.mist });
    });

    const rm = removalPrice(content, run);
    this.button(SHOP_REMOVE, `Remover carta (${rm}) (R)`, app.removing ? "active" : run.gold < rm ? "off" : app.hoverShop?.kind === "remove" ? "hover" : "normal");
    this.button(SHOP_LEAVE, "Sair (Esc)", app.hoverShop?.kind === "leave" ? "hover" : "normal");

    if (run.potions.length > 0) text(ctx, "Suas poções (clique para descartar)", 12, 168, { size: 6, color: C.mist });
    run.potions.forEach((id, i) => {
      const r = potionChipRect(i, "shop");
      outlined(ctx, r.x, r.y, r.w, r.h, app.hoverPotion === i ? C.coral : C.teal);
      text(ctx, content.potions[id]!.name, r.x + 2, r.y + 1, { size: 6, color: C.snow, maxW: r.w - 4 });
    });

    if (app.removing) this.removeOverlay();
    this.infoAt(252, W / 2);
  }

  private shopRow(r: Rect, hover: boolean, sold: boolean): void {
    outlined(this.ctx, r.x, r.y, r.w, r.h, hover && !sold ? C.dusk : C.night);
    if (hover && !sold) strokeRect(this.ctx, r.x, r.y, r.w, r.h, C.gold);
  }

  /** Grade do baralho para escolher a carta a remover (loja). */
  private removeOverlay(): void {
    const { app } = this;
    this.deckPicker(`REMOVER CARTA (${removalPrice(app.content, app.run)} de ouro)`, () => true);
    text(this.ctx, `Ouro ${app.run.gold}`, W - 6, 21, { size: 7, align: "right", color: C.gold });
  }

  /** Grade do baralho para escolher uma carta; as que `pickable` recusa ficam apagadas. */
  private deckPicker(title: string, pickable: (id: string) => boolean): void {
    const { ctx, app } = this;
    rect(ctx, 0, 16, W, H - 16, C.sky1);
    text(ctx, title, 6, 21, { size: 7, bold: true, color: C.gold });
    const visible = GRID.cols * GRID.rows;
    for (let slot = 0; slot < visible; slot++) {
      const index = app.scroll * GRID.cols + slot;
      const card = app.run.deck[index];
      if (!card) break;
      const r = gridRect(slot);
      const ok = pickable(card.id);
      this.card(app.content.cards[card.id]!, r.x, r.y, { dim: !ok, selected: ok && app.hoverCard === index });
    }
    const max = maxScrollRows(app.run.deck.length);
    if (max > 0) {
      text(ctx, `linhas ${app.scroll + 1}-${app.scroll + GRID.rows} de ${Math.ceil(app.run.deck.length / GRID.cols)} (rolar)`, W / 2, 262, { size: 6, align: "center", color: C.mist });
    }
  }

  /** Quebra o texto em linhas que cabem em `maxW` e desenha; devolve quantas linhas saíram. */
  private paragraph(s: string, cx: number, y: number, maxW: number, o: { size: number; color: string }): number {
    const { ctx } = this;
    ctx.font = `${o.size}px ${FONT}`;
    const lines: string[] = [];
    for (const word of s.split(" ")) {
      const last = lines[lines.length - 1];
      if (last !== undefined && ctx.measureText(`${last} ${word}`).width <= maxW) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    lines.forEach((l, i) => text(ctx, l, cx, y + i * (o.size + 3), { size: o.size, align: "center", color: o.color }));
    return lines.length;
  }

  private eventScreen(): void {
    const { ctx, app } = this;
    const { run, content } = app;
    const ev = run.event!;
    const def = content.events[ev.id]!;
    this.plainBackground();
    text(ctx, def.name.toUpperCase(), W / 2, 26, { size: 14, bold: true, align: "center", color: C.gold, shadow: true });
    const lines = this.paragraph(def.text, W / 2, 52, 380, { size: 8, color: C.mist });
    const prompt = ev.prompt;

    if (ev.chosen === null) {
      def.options.forEach((o, i) => {
        const r = eventOptionRect(i);
        const blocked = eventOptionBlocked(content, run, o);
        const hover = app.hoverOption === i && !blocked;
        outlined(ctx, r.x, r.y, r.w, r.h, blocked ? C.slate : hover ? C.green : C.teal);
        text(ctx, `${i + 1}. ${o.text}`, r.x + 6, r.y + 4, { size: 8, bold: true, color: blocked ? C.mist : C.snow });
        text(ctx, blocked ?? o.description, r.x + 6, r.y + 16, { size: 6, color: blocked ? C.coral : C.ice, maxW: r.w - 12 });
      });
    } else if (prompt?.type === "pickCard") {
      text(ctx, "Escolha 1 carta", W / 2, 52 + lines * 11 + 4, { size: 8, align: "center", color: C.gold });
      prompt.cards.forEach((id, i) => {
        const r = rewardCardRect(i, prompt.cards.length);
        const hover = app.hoverCard === i;
        this.bigCard(content.cards[id]!, r.x, hover ? r.y - 4 : r.y, REWARD_SCALE, { dim: false, selected: hover });
        text(ctx, `${i + 1}`, r.x + r.w / 2, r.y + r.h + 5, { size: 7, align: "center", color: C.mist });
      });
    } else if (prompt) {
      const left = prompt.type === "removeCard" && prompt.left > 1 ? ` (${prompt.left} cartas)` : "";
      const upgradable = prompt.type === "upgradeCard";
      this.deckPicker(upgradable ? "ESCOLHA A CARTA A MELHORAR" : `ESCOLHA A CARTA A REMOVER${left}`, (id) => !upgradable || !!upgradedId(content, id));
    } else {
      ev.log.forEach((l, i) => text(ctx, l, W / 2, 110 + i * 12, { size: 8, align: "center", color: C.snow, shadow: true }));
      this.button(EVENT_CONTINUE, "Continuar (Enter)", app.hoverButton === "skip" ? "hover" : "normal");
    }
    this.infoAt(252, W / 2);
  }

  private treasureScreen(): void {
    const { ctx, app } = this;
    const { run, content } = app;
    const t = run.treasure!;
    this.plainBackground();
    text(ctx, "TESOURO", W / 2, 26, { size: 14, bold: true, align: "center", color: C.gold, shadow: true });
    const c = TREASURE_CHEST;
    // Baú em pixels: corpo, tampa (levantada se aberto), faixa e fecho
    rect(ctx, c.x, c.y + 20, c.w, c.h - 20, C.ink);
    rect(ctx, c.x + 2, c.y + 22, c.w - 4, c.h - 24, C.plum);
    rect(ctx, c.x + 2, c.y + 34, c.w - 4, 4, C.gold);
    const lift = t.opened ? 7 : 0;
    rect(ctx, c.x - 2, c.y + 2 - lift, c.w + 4, 20, C.ink);
    rect(ctx, c.x, c.y + 4 - lift, c.w, 16, C.red);
    rect(ctx, c.x, c.y + 10 - lift, c.w, 3, C.gold);
    if (t.opened) rect(ctx, c.x + 8, c.y + 12, c.w - 16, 8, C.gold);
    else rect(ctx, c.x + c.w / 2 - 4, c.y + 18, 8, 10, C.gold);
    if (!t.opened) {
      this.button(TREASURE_BUTTON, "Abrir (Enter)", app.hoverButton === "skip" ? "hover" : "normal");
    } else {
      const msg = t.relic ? `Relíquia: ${content.relics[t.relic]!.name}!` : `+${t.gold} de ouro!`;
      text(ctx, msg, W / 2, 158, { size: 10, bold: true, align: "center", color: C.gold, shadow: true });
      if (t.relic) text(ctx, content.relics[t.relic]!.description ?? "", W / 2, 174, { size: 7, align: "center", color: C.snow, maxW: 420 });
      this.button(TREASURE_BUTTON, "Continuar (Enter)", app.hoverButton === "skip" ? "hover" : "normal");
    }
    this.infoAt(252, W / 2);
  }

  private wonOverlay(): void {
    const { ctx, app } = this;
    const run = app.run;
    rect(ctx, 0, 0, W, H, "rgba(26,28,44,0.78)");
    text(ctx, "VITÓRIA!", W / 2, 90, { size: 24, bold: true, align: "center", color: C.gold, shadow: true });
    text(ctx, "O Dragão do Cume caiu e a run terminou.", W / 2, 124, { size: 8, align: "center", color: C.snow });
    text(ctx, `${run.fights} combates, ${run.gold} de ouro, baralho de ${run.deck.length} cartas, ${run.hp}/${run.maxHp} PV`, W / 2, 138, { size: 7, align: "center", color: C.mist });
    text(ctx, "Clique ou aperte Enter para uma nova run", W / 2, 158, { size: 8, align: "center", color: C.mist });
  }

  // ---------- Sobreposições ----------

  private drawBanner(): void {
    const { ctx, game } = this;
    if (!this.banner) return;
    const t = (game.time - this.banner.t0) / 900;
    if (t >= 1) { this.banner = null; return; }
    ctx.globalAlpha = t < 0.15 ? t / 0.15 : t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1;
    text(ctx, this.banner.text, W / 2, 30, { size: 16, bold: true, align: "center", color: C.gold, shadow: true });
    ctx.globalAlpha = 1;
  }

  private resultOverlay(): void {
    const { ctx, game } = this;
    if (!game.result || game.busy) return;
    rect(ctx, 0, 0, W, H, "rgba(26,28,44,0.7)");
    const won = game.result === "won";
    text(ctx, won ? "VITÓRIA!" : "DERROTA", W / 2, 100, { size: 24, bold: true, align: "center", color: won ? C.gold : C.rose, shadow: true });
    text(ctx, `${game.state.player.hp}/${game.state.player.maxHp} PV, ${game.state.turn} turnos`, W / 2, 132, { size: 8, align: "center", color: C.snow });
    text(ctx, `${this.app.resultHint} (ou Enter)`, W / 2, 150, { size: 8, align: "center", color: C.mist });
  }
}

// ---------- Telas fora do combate (métodos injetados abaixo) ----------

// ---------- Primitivas ----------

const ease = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function outlined(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string): void {
  rect(ctx, x - 1, y - 1, w + 2, h + 2, C.ink);
  rect(ctx, x, y, w, h, fill);
}

function strokeRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  rect(ctx, x, y, w, 1, color);
  rect(ctx, x, y + h - 1, w, 1, color);
  rect(ctx, x, y, 1, h, color);
  rect(ctx, x + w - 1, y, 1, h, color);
}

function disc(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string): void {
  ctx.fillStyle = color;
  for (let dy = -r; dy <= r; dy++) {
    const half = Math.floor(Math.sqrt(r * r - dy * dy) + 0.5);
    ctx.fillRect(Math.round(cx) - half, Math.round(cy) + dy, half * 2, 1);
  }
}

function text(
  ctx: CanvasRenderingContext2D, s: string, x: number, y: number,
  o: { size?: number; color?: string; align?: CanvasTextAlign; bold?: boolean; shadow?: boolean; maxW?: number },
): void {
  if (!s) return;
  let size = o.size ?? 8;
  const face = (n: number) => `${o.bold ? "bold " : ""}${n}px ${FONT}`;
  ctx.font = face(size);
  // Reduz a fonte (até 5px) quando o texto não cabe na largura pedida.
  while (o.maxW !== undefined && size > 5 && ctx.measureText(s).width > o.maxW) ctx.font = face(--size);
  ctx.textAlign = o.align ?? "left";
  ctx.textBaseline = "top";
  const px = Math.round(x), py = Math.round(y);
  if (o.shadow) {
    ctx.fillStyle = C.ink;
    ctx.fillText(s, px + 1, py + 1);
  }
  ctx.fillStyle = o.color ?? C.snow;
  ctx.fillText(s, px, py);
}

/** Quebra o nome em linhas (guloso, por largura) e reduz a fonte até caber em `maxW` x `maxH`. */
function centeredName(
  ctx: CanvasRenderingContext2D, name: string, cx: number, y: number, maxW: number, color: string, maxH = 40,
): void {
  for (let size = 8; size >= 5; size--) {
    ctx.font = `${size}px ${FONT}`;
    const lines: string[] = [];
    let ok = true;
    for (const word of name.split(" ")) {
      if (ctx.measureText(word).width > maxW) { ok = false; break; }
      const last = lines[lines.length - 1];
      if (last !== undefined && ctx.measureText(`${last} ${word}`).width <= maxW) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    if (ok && lines.length * (size + 1) <= maxH) {
      lines.forEach((l, i) => text(ctx, l, cx, y + i * (size + 1), { size, align: "center", color }));
      return;
    }
  }
  text(ctx, name, cx, y, { size: 5, align: "center", color, maxW });
}
