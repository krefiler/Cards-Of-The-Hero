/**
 * O reflexo de luz no inimigo Congelado: uma faixa diagonal (~45°) de luz branca que atravessa o corpo de cima-esquerda para baixo-direita,
 * como reflexo em cristal. A faixa vive em coordenadas do MUNDO (unidades do contexto), então o corpo e os cristais da base a mostram no
 * mesmo lugar, sincronizados. Tudo é função do tempo.
 */
import { ruido } from "./gelo";

/** Uma faixa de luz: `a` = posição do centro no eixo diagonal, (X+Y)/√2; `hw` = metade da espessura; `forca` de 0 a 1. */
export interface Banda { a: number; hw: number; forca: number }

export const PASSADA_MS = 500;
const PRIMEIRA_REGULAR_MS = 2000;
const CICLO_MS = 2750; // a passada se repete a cada ~2,75 s, com variação de até 0,5 s por ciclo (e 0,8 s no começo)
const VARIACAO_MS = 500;
/** A faixa mede 24% da largura do corpo (entre 18% e 30%). */
export const LARGURA_DA_FAIXA = 0.24;

/**
 * A passada no instante `t` (ms desde que o Congelado foi aplicado): a primeira é imediata e mais forte; depois, uma a cada ~2-3 s, com
 * variação aleatória por inimigo para dois congelados juntos não brilharem em sincronia. null = sem passada agora. `p` vai de 0 a 1.
 */
export function passadaDoReflexo(t: number, semente: number): { p: number; forca: number } | null {
  if (t < 0) return null;
  if (t < PASSADA_MS) return { p: t / PASSADA_MS, forca: 1 };
  const desde = t - PRIMEIRA_REGULAR_MS - ruido(semente, 7) * 800;
  if (desde < 0) return null;
  const k = Math.floor(desde / CICLO_MS);
  const local = desde - k * CICLO_MS - ruido(semente, 100 + k) * VARIACAO_MS;
  return local >= 0 && local < PASSADA_MS ? { p: local / PASSADA_MS, forca: 0.75 } : null;
}

/** A faixa varrendo a caixa do corpo (unidades do mundo) na passada `p`: do canto superior esquerdo ao inferior direito. */
export function bandaNoCorpo(p: number, forca: number, caixa: { x0: number; y0: number; x1: number; y1: number }): Banda {
  const hw = (LARGURA_DA_FAIXA * (caixa.x1 - caixa.x0)) / 2;
  const r2 = Math.SQRT1_2;
  const a0 = (caixa.x0 + caixa.y0) * r2 - hw, a1 = (caixa.x1 + caixa.y1) * r2 + hw;
  return { a: a0 + (a1 - a0) * p, hw, forca };
}

/** Como o quadro do canvas de apoio (em pixels) se encaixa no mundo: o pixel (fx, fy) cai em X = wx0 + sx*k*fx, Y = wy0 + k*fy. */
export interface QuadroNoMundo { wx0: number; wy0: number; k: number; sx: 1 | -1 }

/** Preenche o gradiente da faixa (em coordenadas do mundo) no canvas de apoio, que tem o quadro `quadro`. Núcleo branco quase opaco, bordas azul-gelo que somem. */
function preencherFaixa(g: CanvasRenderingContext2D, q: QuadroNoMundo, b: Banda): void {
  const r2 = Math.SQRT1_2;
  const grad = g.createLinearGradient((b.a - b.hw) * r2, (b.a - b.hw) * r2, (b.a + b.hw) * r2, (b.a + b.hw) * r2);
  const f = b.forca;
  grad.addColorStop(0, "rgba(150,215,255,0)");
  grad.addColorStop(0.28, `rgba(160,220,255,${0.5 * f})`);
  grad.addColorStop(0.42, `rgba(255,255,255,${0.95 * f})`);
  grad.addColorStop(0.58, `rgba(255,255,255,${0.95 * f})`);
  grad.addColorStop(0.72, `rgba(160,220,255,${0.5 * f})`);
  grad.addColorStop(1, "rgba(150,215,255,0)");
  g.save();
  g.setTransform(q.sx / q.k, 0, 0, 1 / q.k, (-q.sx * q.wx0) / q.k, -q.wy0 / q.k);
  g.fillStyle = grad;
  g.fillRect(-1e5, -1e5, 2e5, 2e5);
  g.restore();
}

/** Pinta a faixa por cima do que já está no canvas, só onde há pixel (source-atop): o reflexo dentro da silhueta. */
export function pintarFaixaNaSilhueta(g: CanvasRenderingContext2D, q: QuadroNoMundo, b: Banda): void {
  g.globalCompositeOperation = "source-atop";
  preencherFaixa(g, q, b);
  g.globalCompositeOperation = "source-over";
}

/** Deixa no canvas só a faixa, recortada pelo alfa de `quadro` (para somar por cima de um efeito: os cristais da base). */
export function faixaRecortadaPor(g: CanvasRenderingContext2D, larg: number, alt: number, q: QuadroNoMundo, b: Banda, desenharQuadro: (g: CanvasRenderingContext2D) => void): void {
  g.clearRect(0, 0, larg, alt);
  g.globalCompositeOperation = "source-over";
  preencherFaixa(g, q, b);
  g.globalCompositeOperation = "destination-in";
  desenharQuadro(g);
  g.globalCompositeOperation = "source-over";
}
