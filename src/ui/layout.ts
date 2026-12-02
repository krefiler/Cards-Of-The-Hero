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
  return { x: 176 + index * 70, y: 82, w: 40, h: 48 };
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

export const SVC_UPGRADE: Rect = { x: 60, y: 22, w: 100, h: 18 };
export const SVC_REMOVE: Rect = { x: 170, y: 22, w: 100, h: 18 };
export const SVC_CONTINUE: Rect = { x: 380, y: 22, w: 94, h: 18 };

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
export const INTERLUDE_POTION: Rect = { x: 280, y: 22, w: 94, h: 18 };

/** Poções carregadas: coluna à esquerda na recompensa e fileira sob os botões no intervalo. */
export function potionChipRect(index: number, screen: "reward" | "interlude"): Rect {
  return screen === "reward"
    ? { x: 6, y: 76 + index * 11, w: 74, h: 9 }
    : { x: 6 + index * 104, y: 41, w: 100, h: 8 };
}

export function potionChipAt(count: number, screen: "reward" | "interlude", x: number, y: number): number {
  for (let i = 0; i < count; i++) if (inside(potionChipRect(i, screen), x, y)) return i;
  return -1;
}
