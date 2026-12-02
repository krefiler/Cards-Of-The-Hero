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
