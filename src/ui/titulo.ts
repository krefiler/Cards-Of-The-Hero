// Fonte de títulos "Heroi Titulo" e o tratamento de efeito (sombra, contorno, degradê e brilho no topo dos traços).
// Só para títulos, nomes de herói e de chefe, "Vitória!"/"Derrota", números flutuantes de dano e cura e o contador de ouro.
// Texto corrido (descrições, painéis, dicas, cartas) NUNCA usa esta fonte: fica na "Heroi Texto".
//
// A fonte é desenhada numa grade de 13 pixels (maiúsculas 9, altura-x 6, 2 de acento, 2 de descendente), nítida em 26, 39, 52 e 65 px
// internos, ou seja, 13, 19,5, 26 e 32,5 unidades de tela. O resultado de cada (texto, tamanho, estilo) fica num canvas fora da tela.
import { snapPos } from "./typography";

export const FONTE_DOS_TITULOS = '"Heroi Titulo", monospace';
/** Os únicos tamanhos permitidos, em unidades de tela (26, 39, 52 e 65 px internos). */
export const TAMANHOS_TITULO = [13, 19.5, 26, 32.5] as const;
export type TamanhoTitulo = (typeof TAMANHOS_TITULO)[number];
export type EstiloTitulo = "ouro" | "vermelho" | "verde" | "branco" | "liso";

/** Degradê do topo das maiúsculas até a linha de base: 4 paradas por estilo. */
export const PALETAS: Readonly<Record<Exclude<EstiloTitulo, "liso">, readonly string[]>> = {
  ouro: ["#fff4aa", "#ffce32", "#ec940c", "#b05600"],
  vermelho: ["#ffc4b0", "#fa6048", "#ce2a28", "#821218"],
  verde: ["#e0ffb0", "#92e860", "#46ac34", "#1c6828"],
  branco: ["#ffffff", "#ece8dc", "#c8c4ba", "#96928c"],
};
const COR_LISA = "#f0e8d2";
const COR_CONTORNO = [0x3a, 0x1c, 0x0a] as const;
const COR_SOMBRA = [0x12, 0x08, 0x04] as const;

/** O tamanho permitido mais próximo (que não passe do pedido; o menor se o pedido for menor que todos). */
export function tamanhoDeTitulo(pedido: number): TamanhoTitulo {
  let melhor: TamanhoTitulo = TAMANHOS_TITULO[0];
  for (const t of TAMANHOS_TITULO) if (t <= pedido + 1e-9) melhor = t;
  return melhor;
}

/** Cache com descarte do menos recente usado (LRU). */
export class CacheLRU<V> {
  private readonly m = new Map<string, V>();
  constructor(readonly max = 200) {}
  get size(): number { return this.m.size; }
  get(k: string): V | undefined {
    const v = this.m.get(k);
    if (v !== undefined) { this.m.delete(k); this.m.set(k, v); }
    return v;
  }
  set(k: string, v: V): void {
    this.m.delete(k);
    this.m.set(k, v);
    while (this.m.size > this.max) this.m.delete(this.m.keys().next().value as string);
  }
  has(k: string): boolean { return this.m.has(k); }
}

interface Pronto { canvas: HTMLCanvasElement; ancho: number; origemX: number; baseY: number; esc: number }
export const cacheDeTitulos = new CacheLRU<Pronto>(200);

const hex = (c: string): [number, number, number] => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

/** Avanço de cada caractere em pixels de tela, arredondado ao pixel da fonte (o texto é desenhado caractere a caractere). */
function avancos(g: CanvasRenderingContext2D, texto: string, k: number): number[] {
  return [...texto].map((ch) => Math.max(k, Math.round(g.measureText(ch).width / k) * k));
}

/** Largura do título em unidades de tela, no tamanho dado (aproximada, sem canvas de efeito: serve para centralizar e para o maxW). */
export function larguraDoTitulo(ctx: CanvasRenderingContext2D, texto: string, tamanho: TamanhoTitulo): number {
  const antes = ctx.font;
  ctx.font = `700 ${tamanho}px ${FONTE_DOS_TITULOS}`;
  const k = tamanho / 13;
  const w = avancos(ctx, texto, k).reduce((a, b) => a + b, 0);
  ctx.font = antes;
  return w;
}

function construir(texto: string, tamanho: TamanhoTitulo, estilo: EstiloTitulo, esc: number): Pronto {
  const px = tamanho * esc, k = px / 13;
  const base = document.createElement("canvas").getContext("2d")!;
  base.font = `700 ${px}px ${FONTE_DOS_TITULOS}`;
  const av = avancos(base, texto, k);
  const margem = Math.ceil(k * 3) + 2;
  const largura = Math.ceil(av.reduce((a, b) => a + b, 0)) + 2 * margem;
  const baseY = margem + Math.ceil(11 * k); // 2 de acento sobre as maiúsculas (9)
  const altura = baseY + Math.ceil(2 * k) + margem + Math.ceil(k);
  const m = document.createElement("canvas");
  m.width = largura; m.height = altura;
  const g = m.getContext("2d")!;
  g.font = `700 ${px}px ${FONTE_DOS_TITULOS}`;
  g.textBaseline = "alphabetic"; g.fillStyle = "#000";
  let cx = margem;
  [...texto].forEach((ch, i) => { g.fillText(ch, cx, baseY); cx += av[i]!; });
  const alfa = g.getImageData(0, 0, largura, altura).data;
  const W = largura, H = altura;
  const mask = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) mask[i] = alfa[i * 4 + 3]! >= 128 ? 1 : 0;
  const out = g.createImageData(W, H);
  const o = out.data;
  const poe = (i: number, r: number, gg: number, b: number, a = 255): void => { o[i * 4] = r; o[i * 4 + 1] = gg; o[i * 4 + 2] = b; o[i * 4 + 3] = a; };
  if (estilo === "liso") {
    const [r, gg, b] = hex(COR_LISA);
    for (let i = 0; i < W * H; i++) if (mask[i]) poe(i, r, gg, b);
  } else {
    const r = Math.max(1, Math.round((2 * k) / 3)), d = Math.max(1, Math.round(k));
    // Contorno: a máscara dilatada (quadrado de raio r), em duas passadas (horizontal e vertical).
    const h1 = new Uint8Array(W * H), cont = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!mask[y * W + x]) continue;
      for (let dx = -r; dx <= r; dx++) { const xx = x + dx; if (xx >= 0 && xx < W) h1[y * W + xx] = 1; }
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!h1[y * W + x]) continue;
      for (let dy = -r; dy <= r; dy++) { const yy = y + dy; if (yy >= 0 && yy < H) cont[yy * W + x] = 1; }
    }
    // Faixa vertical do texto, para o degradê da sombra e do preenchimento.
    let yTopo = H, yFim = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (cont[y * W + x]) { yTopo = Math.min(yTopo, y); yFim = Math.max(yFim, y + d); }
    // a) sombra: o contorno deslocado k px para baixo, de #12080400 (transparente) a #120804 (cheio).
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (y - d >= 0 && cont[(y - d) * W + x]) { const t = Math.min(1, Math.max(0, (y - yTopo) / Math.max(1, yFim - yTopo))); poe(y * W + x, COR_SOMBRA[0], COR_SOMBRA[1], COR_SOMBRA[2], Math.round(255 * Math.min(1, 0.35 + 0.65 * t))); }
    }
    // b) contorno.
    for (let i = 0; i < W * H; i++) if (cont[i]) poe(i, COR_CONTORNO[0], COR_CONTORNO[1], COR_CONTORNO[2]);
    // c) preenchimento em degradê do topo das maiúsculas (9 pixels da fonte acima da base) até a linha de base.
    const cores = PALETAS[estilo].map(hex);
    const y0 = baseY - 9 * k, y1 = baseY;
    for (let y = 0; y < H; y++) {
      const f = Math.min(1, Math.max(0, (y - y0) / Math.max(1, y1 - y0)));
      const a = Math.min(2, Math.floor(f * 3)), t = f * 3 - a;
      const c = [0, 1, 2].map((n) => Math.round(cores[a]![n]! * (1 - t) + cores[a + 1]![n]! * t));
      for (let x = 0; x < W; x++) if (mask[y * W + x]) poe(y * W + x, c[0]!, c[1]!, c[2]!);
    }
    // d) brilho: a primeira fileira de pixels de cada traço (a borda de cima), clareada +45.
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (mask[i] && !(y - d >= 0 && mask[(y - d) * W + x])) for (let n = 0; n < 3; n++) o[i * 4 + n] = Math.min(255, o[i * 4 + n]! + 45);
    }
  }
  g.clearRect(0, 0, W, H);
  g.putImageData(out, 0, 0);
  return { canvas: m, ancho: av.reduce((a, b) => a + b, 0) / esc, origemX: margem / esc, baseY: baseY / esc, esc };
}

/**
 * Desenha um título (x e y em unidades de tela; y é o topo, como no `text` comum: a linha de base cai 10 pixels da fonte abaixo).
 * Sem canvas fora da tela (testes) cai no texto simples, na mesma fonte.
 */
export function desenharTitulo(ctx: CanvasRenderingContext2D, texto: string, x: number, y: number, tamanho: TamanhoTitulo, estilo: EstiloTitulo = "ouro", alinhamento: "left" | "center" | "right" = "left"): void {
  if (!texto) return;
  const k = tamanho / 13;
  const base = snapPos(y) + 10 * k;
  const esc = (ctx.getTransform?.()?.a ?? 2) || 2;
  if (typeof document === "undefined") {
    const w = larguraDoTitulo(ctx, texto, tamanho);
    const x0 = alinhamento === "center" ? x - w / 2 : alinhamento === "right" ? x - w : x;
    ctx.font = `700 ${tamanho}px ${FONTE_DOS_TITULOS}`;
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = estilo === "liso" ? COR_LISA : PALETAS[estilo][1]!;
    ctx.fillText(texto, snapPos(x0), base);
    return;
  }
  const chave = `${texto}|${tamanho}|${estilo}|${esc}`;
  let p = cacheDeTitulos.get(chave);
  if (!p) { p = construir(texto, tamanho, estilo, esc); cacheDeTitulos.set(chave, p); }
  const x0 = alinhamento === "center" ? x - p.ancho / 2 : alinhamento === "right" ? x - p.ancho : x;
  const antes = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(p.canvas, snapPos(x0) - p.origemX, base - p.baseY, p.canvas.width / p.esc, p.canvas.height / p.esc);
  ctx.imageSmoothingEnabled = antes;
}
