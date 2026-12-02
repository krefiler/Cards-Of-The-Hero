// Geometria da tela em pixels internos (480x270). Funções puras, sem DOM.

export const W = 480;
export const H = 270;

export interface Rect { x: number; y: number; w: number; h: number }

export const CARD_W = 48;
export const CARD_H = 68;
export const HAND_Y = 198;
export const HAND_HOVER_Y = 190;
export const HAND_CENTER_X = 220;
export const HAND_MAX_W = 360;

export const HERO: Rect = { x: 52, y: 82, w: 40, h: 48 };
export const END_TURN: Rect = { x: 404, y: 176, w: 68, h: 18 };
export const DRAW_PILE: Rect = { x: 6, y: 228, w: 28, h: 36 };
export const DISCARD_PILE: Rect = { x: 446, y: 228, w: 28, h: 36 };
export const EXHAUST_PILE: Rect = { x: 414, y: 228, w: 28, h: 36 };
export const ENERGY_ORB = { cx: 20, cy: 204, r: 13 };
/** Onde a carta jogada fica enquanto os efeitos resolvem. */
export const PLAY_ZONE: Rect = { x: 196, y: 108, w: CARD_W, h: CARD_H };

export function enemyRect(index: number): Rect {
  return { x: 176 + index * 62, y: 82, w: 40, h: 48 };
}

export function entityRect(ref: "player" | number): Rect {
  return ref === "player" ? HERO : enemyRect(ref);
}

export function inside(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

export function insideCircle(c: { cx: number; cy: number; r: number }, x: number, y: number): boolean {
  return (x - c.cx) ** 2 + (y - c.cy) ** 2 <= c.r ** 2;
}

/** Posição das cartas da mão. Com muitas cartas elas se sobrepõem; a carta sob o mouse sobe. */
export function handRects(count: number, hover = -1): Rect[] {
  const step = count <= 1 ? 0 : Math.min(CARD_W + 4, (HAND_MAX_W - CARD_W) / (count - 1));
  const total = CARD_W + step * (count - 1);
  const x0 = Math.round(HAND_CENTER_X - total / 2);
  return Array.from({ length: count }, (_, i) => ({
    x: Math.round(x0 + step * i),
    y: i === hover ? HAND_HOVER_Y : HAND_Y,
    w: CARD_W,
    h: CARD_H,
  }));
}

/** Índice da carta sob o ponto, ou -1. A carta mais à direita fica por cima, e a elevada tem prioridade. */
export function handIndexAt(count: number, x: number, y: number, hover = -1): number {
  const rects = handRects(count, hover);
  if (hover >= 0 && hover < count && inside(rects[hover]!, x, y)) return hover;
  const base = handRects(count);
  for (let i = count - 1; i >= 0; i--) if (inside(base[i]!, x, y)) return i;
  return -1;
}

/** Maior escala inteira em que a tela interna cabe na janela (mínimo 1). */
export function integerScale(windowW: number, windowH: number): number {
  return Math.max(1, Math.floor(Math.min(windowW / W, windowH / H)));
}

/** Converte coordenadas da janela em pixels internos. */
export function toGameCoords(
  clientX: number, clientY: number, canvasLeft: number, canvasTop: number, scale: number,
): { x: number; y: number } {
  return { x: Math.floor((clientX - canvasLeft) / scale), y: Math.floor((clientY - canvasTop) / scale) };
}

// ---------- Telas fora do combate ----------

export const REWARD_SCALE = 2;
export const REWARD_CARD_W = CARD_W * REWARD_SCALE;
export const REWARD_CARD_H = CARD_H * REWARD_SCALE;
export const REWARD_SKIP: Rect = { x: 190, y: 230, w: 100, h: 18 };

/** Cartas da recompensa, lado a lado e centralizadas (em tamanho 2x). */
export function rewardCardRect(index: number, count: number): Rect {
  const gap = 14;
  const total = count * REWARD_CARD_W + (count - 1) * gap;
  return { x: Math.round((W - total) / 2) + index * (REWARD_CARD_W + gap), y: 76, w: REWARD_CARD_W, h: REWARD_CARD_H };
}

export function rewardIndexAt(count: number, x: number, y: number): number {
  for (let i = 0; i < count; i++) if (inside(rewardCardRect(i, count), x, y)) return i;
  return -1;
}

export const CAMP_REST: Rect = { x: 60, y: 22, w: 150, h: 18 };
export const CAMP_UPGRADE: Rect = { x: 220, y: 22, w: 110, h: 18 };

export const GRID = { cols: 8, rows: 3, x0: 27, y0: 50, dx: 54, dy: 72 };

/** Quadro da `slot`-ésima carta visível do baralho (0 = canto superior esquerdo). */
export function gridRect(slot: number): Rect {
  return {
    x: GRID.x0 + (slot % GRID.cols) * GRID.dx,
    y: GRID.y0 + Math.floor(slot / GRID.cols) * GRID.dy,
    w: CARD_W,
    h: CARD_H,
  };
}

/** Índice (no baralho) da carta sob o ponto, considerando a linha rolada; -1 se nenhuma. */
export function gridIndexAt(deckSize: number, scrollRows: number, x: number, y: number): number {
  for (let slot = 0; slot < GRID.cols * GRID.rows; slot++) {
    const index = scrollRows * GRID.cols + slot;
    if (index >= deckSize) break;
    if (inside(gridRect(slot), x, y)) return index;
  }
  return -1;
}

export function maxScrollRows(deckSize: number): number {
  return Math.max(0, Math.ceil(deckSize / GRID.cols) - GRID.rows);
}

// ---------- Poções ----------

export const REWARD_POTION: Rect = { x: 300, y: 230, w: 170, h: 18 };
/** Botão para pegar a poção que sobrou da recompensa, já no mapa. */
export const MAP_POTION: Rect = { x: 396, y: 244, w: 78, h: 16 };

export type PotionScreen = "reward" | "campfire" | "shop";

/** Poções carregadas: coluna à esquerda na recompensa, fileira sob os botões na fogueira e na loja. */
export function potionChipRect(index: number, screen: PotionScreen): Rect {
  if (screen === "reward") return { x: 6, y: 76 + index * 11, w: 74, h: 9 };
  if (screen === "campfire") return { x: 6 + index * 104, y: 41, w: 100, h: 8 };
  return { x: 12 + index * 104, y: 178, w: 100, h: 9 };
}

export function potionChipAt(count: number, screen: PotionScreen, x: number, y: number): number {
  for (let i = 0; i < count; i++) if (inside(potionChipRect(i, screen), x, y)) return i;
  return -1;
}

// ---------- Mapa ----------

export const NODE_SIZE = 14;

/** Centro da sala no mapa: o andar 1 fica embaixo e o chefe em cima (o espaçamento encolhe em atos com mais andares). */
export function nodeCenter(floor: number, index: number, count: number, floors = 12): { x: number; y: number } {
  const step = Math.min(20, Math.floor(224 / (floors - 1)));
  return { x: Math.round(240 + (index - (count - 1) / 2) * 70), y: 250 - (floor - 1) * step };
}

export function nodeRect(floor: number, index: number, count: number, floors = 12): Rect {
  const c = nodeCenter(floor, index, count, floors);
  return { x: c.x - NODE_SIZE / 2, y: c.y - NODE_SIZE / 2, w: NODE_SIZE, h: NODE_SIZE };
}

/** Sala sob o ponto (com uma folga de 2 px), ou null. `floorSizes[f-1]` é o número de salas do andar f. */
export function mapNodeAt(floorSizes: number[], x: number, y: number): { floor: number; index: number } | null {
  for (let f = 1; f <= floorSizes.length; f++) {
    for (let i = 0; i < floorSizes[f - 1]!; i++) {
      const r = nodeRect(f, i, floorSizes[f - 1]!, floorSizes.length);
      if (inside({ x: r.x - 2, y: r.y - 2, w: r.w + 4, h: r.h + 4 }, x, y)) return { floor: f, index: i };
    }
  }
  return null;
}

// ---------- Relíquias e poções (ícones) ----------

export const RELIC_SIZE = 11;

/** Relíquias na barra superior das telas fora do combate. */
export function relicBarRect(index: number): Rect {
  return { x: 56 + index * 13, y: 3, w: RELIC_SIZE, h: RELIC_SIZE };
}

/** Relíquias no combate: fileira sob a barra do topo, à esquerda. */
export function relicCombatRect(index: number): Rect {
  return { x: 6 + index * 13, y: 15, w: RELIC_SIZE, h: RELIC_SIZE };
}

export function relicIndexAt(count: number, rectOf: (i: number) => Rect, x: number, y: number): number {
  for (let i = 0; i < count; i++) if (inside(rectOf(i), x, y)) return i;
  return -1;
}

/** Espaços de poção no combate: canto superior direito, sob a barra do topo. */
export function potionSlotRect(index: number, slots: number): Rect {
  const w = 16, gap = 3;
  const x0 = W - 6 - (slots * w + (slots - 1) * gap);
  return { x: x0 + index * (w + gap), y: 14, w, h: 16 };
}

export function potionSlotAt(slots: number, held: number, x: number, y: number): number {
  for (let i = 0; i < held; i++) if (inside(potionSlotRect(i, slots), x, y)) return i;
  return -1;
}

/** Relíquia que a elite deu, na tela de recompensa. */
export const REWARD_RELIC: Rect = { x: 408, y: 80, w: 66, h: 40 };

// ---------- Loja ----------

export const SHOP_REMOVE: Rect = { x: 12, y: 128, w: 150, h: 18 };
export const SHOP_LEAVE: Rect = { x: 376, y: 230, w: 98, h: 18 };

export function shopCardRect(index: number): Rect {
  return { x: 12 + index * 54, y: 40, w: CARD_W, h: CARD_H };
}

export function shopRelicRect(index: number): Rect {
  return { x: 292, y: 40 + index * 28, w: 182, h: 24 };
}

export function shopPotionRect(index: number): Rect {
  return { x: 292, y: 104 + index * 28, w: 182, h: 24 };
}

export type ShopHit =
  | { kind: "card" | "relic" | "potion"; index: number }
  | { kind: "remove" | "leave" };

/** O que está sob o ponto na loja (ou null). `n` são as quantidades de cada tipo à venda. */
export function shopHitAt(n: { cards: number; relics: number; potions: number }, x: number, y: number): ShopHit | null {
  for (let i = 0; i < n.cards; i++) if (inside(shopCardRect(i), x, y)) return { kind: "card", index: i };
  for (let i = 0; i < n.relics; i++) if (inside(shopRelicRect(i), x, y)) return { kind: "relic", index: i };
  for (let i = 0; i < n.potions; i++) if (inside(shopPotionRect(i), x, y)) return { kind: "potion", index: i };
  if (inside(SHOP_REMOVE, x, y)) return { kind: "remove" };
  if (inside(SHOP_LEAVE, x, y)) return { kind: "leave" };
  return null;
}

// ---------- Evento e tesouro ----------

/** Botão da escolha `index` do evento (até 3, empilhados). */
export function eventOptionRect(index: number): Rect {
  return { x: 40, y: 132 + index * 32, w: 400, h: 28 };
}

export function eventOptionAt(count: number, x: number, y: number): number {
  for (let i = 0; i < count; i++) if (inside(eventOptionRect(i), x, y)) return i;
  return -1;
}

export const EVENT_CONTINUE: Rect = { x: 190, y: 232, w: 100, h: 18 };
export const TREASURE_CHEST: Rect = { x: 200, y: 90, w: 80, h: 56 };
export const TREASURE_BUTTON: Rect = { x: 190, y: 190, w: 100, h: 18 };
