// Vida baixa na tela: a aura vermelha nas bordas (pixel art com dithering) e as manchas de sangue que nascem a cada batida.
// A lógica (sorteio, lugar, vida de cada mancha, erosão pixel a pixel) é pura e testável; o desenho fica em src/ui/render.ts.
// O sorteio é só visual: recebe o seu próprio gerador (nunca o da partida).

export interface Rect { x: number; y: number; w: number; h: number }

/** A aura: gerada uma vez em 240x135 e ampliada sem suavizar. Cor #B00A18. */
export const AURA_W = 240;
export const AURA_H = 135;
export const COR_DA_AURA: readonly [number, number, number] = [0xb0, 0x0a, 0x18];

/** Ordenação 4x4 (Bayer) do dithering. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** A aura em RGBA: só nas bordas (centro limpo), 8 degraus de opacidade com dithering. */
export function gerarAura(w = AURA_W, h = AURA_H): Uint8ClampedArray {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const u = Math.abs(i - (w - 1) / 2) / (w / 2);
      const v = Math.abs(j - (h - 1) / 2) / (h / 2);
      let q = Math.max(0, (Math.pow(Math.pow(u, 3.2) + Math.pow(v, 3.2), 1 / 3.2) - 0.7) / 0.5);
      q = Math.pow(Math.min(1, q), 1.25) * 7;
      const k = Math.min(7, Math.floor(q + BAYER[(j % 4) * 4 + (i % 4)]! / 16));
      const p = (j * w + i) * 4;
      d[p] = COR_DA_AURA[0]; d[p + 1] = COR_DA_AURA[1]; d[p + 2] = COR_DA_AURA[2]; d[p + 3] = Math.round((k / 7) * 255);
    }
  }
  return d;
}

// ---------- Manchas ----------

export type TamanhoDeMancha = "p" | "m" | "g";
/** Arquivos em public/assets/hud/telas/vida_baixa/: mancha_p1..p5 (64 px), mancha_m1..m4 (128 px) e mancha_g1..g3 (256 px). */
export const PASTA_DAS_MANCHAS = "/assets/hud/telas/vida_baixa/";
export const MANCHAS: Readonly<Record<TamanhoDeMancha, { px: number; quantas: number }>> = { p: { px: 64, quantas: 5 }, m: { px: 128, quantas: 4 }, g: { px: 256, quantas: 3 } };
export interface ArquivoDeMancha { tamanho: TamanhoDeMancha; indice: number; nome: string; caminho: string; px: number }
export const ARQUIVOS_DAS_MANCHAS: readonly ArquivoDeMancha[] = (["p", "m", "g"] as const).flatMap((t) =>
  Array.from({ length: MANCHAS[t].quantas }, (_, i) => ({ tamanho: t, indice: i, nome: `mancha_${t}${i + 1}`, caminho: `${PASTA_DAS_MANCHAS}mancha_${t}${i + 1}.png`, px: MANCHAS[t].px })));

/**
 * Escala das manchas: cada pixel da arte ocupa 2x2 pixels físicos na tela de 1920x1080 (4 pixels físicos por unidade do jogo), ou seja, a
 * grande (256 px) fica com 256 pixels na tela de 960x540 (128 unidades do jogo). Igual para todas; é só mudar aqui para ajustar.
 */
export const PIXELS_FISICOS_POR_PIXEL_DA_ARTE = 2;
export const UNIDADES_POR_PIXEL = PIXELS_FISICOS_POR_PIXEL_DA_ARTE / 4;
/** Quanto a mancha espirra, fica e some; o escorrer é em pixels físicos (a 1080p). */
export const ESPIRRA_S = 0.12;
export const SOME_S = 0.9;
export const FICA_MIN_S = 0.7;
export const FICA_MAX_S = 2.6;
export const ATRASO_MAX_S = 0.12;
export const ESCORRE_UNIDADES = 2.5;
/** Quantos estágios de erosão (da borda para o meio) cada imagem tem, e a parcela mantida em cada um. */
export const CORTES_DA_EROSAO: readonly number[] = [0, 0.18, 0.32, 0.46, 0.6, 0.75, 0.88];
export const ESTAGIOS = CORTES_DA_EROSAO.length;
/** Parcelas de tamanho sorteadas: 45% pequena, 37% média, 18% grande. */
export const SORTEIO_DE_TAMANHO: readonly [number, number] = [0.45, 0.82];
/** A faixa das bordas onde as manchas podem cair (fração do caminho até o centro). */
export const FAIXA_DA_BORDA = 0.19;
/** Folga mínima (unidades) entre o corpo da mancha e qualquer coisa da interface. */
export const FOLGA = 1;
/** O corpo da mancha é um círculo de raio ~31% da largura da imagem; as gotas soltas fora dele podem passar por trás de cartas e botões. */
export const RAIO_DO_CORPO = 0.31;
/** Nasce parcialmente para fora da tela: o centro pode cair até esta fração do raio além da borda (cortada pela borda). */
export const SAIDA_DA_TELA = 0.55;
/** Cada mancha nasce longe da última do mesmo tamanho (170 unidades de 960x540 = 85 unidades do jogo). */
export const DISTANCIA_DA_ULTIMA = 85;
/** No máximo uma grande por vez. */
export const MAX_GRANDES = 1;
const ORDEM_DE_TAMANHOS: readonly TamanhoDeMancha[] = ["g", "m", "p"];

export const maximoAoMesmoTempo = (perigo: number): number => 3 + Math.round(6 * perigo);

/** Quantas manchas nascem numa batida: 1, e às vezes 2 ou 3 conforme o perigo (o sorteio entra como `r1` e `r2`, em [0, 1)). */
export function quantasNascem(perigo: number, r1: number, r2: number): number {
  return 1 + (r1 < 0.25 + 0.6 * perigo ? 1 : 0) + (r2 < 0.4 * perigo ? 1 : 0);
}

export function tamanhoSorteado(r: number): TamanhoDeMancha {
  return r < SORTEIO_DE_TAMANHO[0] ? "p" : r < SORTEIO_DE_TAMANHO[1] ? "m" : "g";
}

/** Gerador pseudoaleatório pequeno (mulberry32): o sorteio visual não toca o da partida. */
export function criarSorteio(semente: number): () => number {
  let s = semente | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Os níveis da erosão de uma imagem: cada pixel opaco tem um limiar; some no estágio cujo corte passa dele (as bordas primeiro). */
export function limiaresDeErosao(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number, sorteio: () => number): Float32Array {
  const n = w * h;
  const opaco = (i: number) => rgba[i * 4 + 3]! > 8;
  // Distância de cada pixel opaco até a borda da mancha (chanfro em duas passadas).
  const dist = new Float32Array(n).fill(0);
  const INF = 1e6;
  for (let i = 0; i < n; i++) dist[i] = opaco(i) ? INF : 0;
  const viz = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : dist[y * w + x]!);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (dist[i]! > 0) dist[i] = Math.min(dist[i]!, viz(x - 1, y) + 1, viz(x, y - 1) + 1, viz(x - 1, y - 1) + 1.4, viz(x + 1, y - 1) + 1.4); }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (dist[i]! > 0) dist[i] = Math.min(dist[i]!, viz(x + 1, y) + 1, viz(x, y + 1) + 1, viz(x + 1, y + 1) + 1.4, viz(x - 1, y + 1) + 1.4); }
  let max = 0;
  for (let i = 0; i < n; i++) if (dist[i]! < INF && dist[i]! > max) max = dist[i]!;
  const lim = new Float32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    if (!opaco(i)) continue;
    const interior = max > 0 ? Math.min(1, dist[i]! / (max * 0.7)) : 1;
    lim[i] = sorteio() * 0.55 + 0.45 * interior;
  }
  return lim;
}

/** O estágio `corte`: só ficam os pixels de limiar maior ou igual ao corte (corte 0 = a imagem inteira). */
export function estagioDaErosao(rgba: Uint8ClampedArray | Uint8Array, limiares: Float32Array, corte: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length);
  for (let i = 0; i < limiares.length; i++) {
    if (limiares[i]! < 0 || limiares[i]! < corte) continue;
    out[i * 4] = rgba[i * 4]!; out[i * 4 + 1] = rgba[i * 4 + 1]!; out[i * 4 + 2] = rgba[i * 4 + 2]!; out[i * 4 + 3] = rgba[i * 4 + 3]!;
  }
  return out;
}

/** Uma mancha na tela. As horas estão no relógio visual (s). */
export interface ManchaViva {
  x: number; y: number;
  /** Lado do quadrado da imagem em unidades do jogo. */
  lado: number;
  tamanho: TamanhoDeMancha; indice: number;
  espelhada: boolean;
  t0: number; fica: number;
}
export const duracaoDaMancha = (m: Pick<ManchaViva, "fica">): number => m.fica + SOME_S;

/** Em que ponto da vida a mancha está em `t`: quanto já espirrou (0 a 1), quanto já sumiu (0 a 1) e o estágio de erosão. */
export function faseDaMancha(m: Pick<ManchaViva, "t0" | "fica">, t: number): { nascida: boolean; espirra: number; some: number; estagio: number; viva: boolean } {
  const d = t - m.t0;
  if (d < 0) return { nascida: false, espirra: 0, some: 0, estagio: 0, viva: true };
  const some = Math.min(1, Math.max(0, (d - m.fica) / SOME_S));
  return { nascida: true, espirra: Math.min(1, d / ESPIRRA_S), some, estagio: Math.min(ESTAGIOS - 1, Math.floor(some * ESTAGIOS)), viva: d <= m.fica + SOME_S };
}

export const raioDoCorpo = (lado: number): number => lado * RAIO_DO_CORPO;

/** O círculo do corpo toca o retângulo (com a folga)? */
export function corpoToca(x: number, y: number, raio: number, r: Rect): boolean {
  const cx = Math.max(r.x - FOLGA, Math.min(x, r.x + r.w + FOLGA));
  const cy = Math.max(r.y - FOLGA, Math.min(y, r.y + r.h + FOLGA));
  return Math.hypot(x - cx, y - cy) < raio;
}

/** Está na faixa das bordas? (o centro da mancha) */
export function naFaixaDaBorda(x: number, y: number, W: number, H: number): boolean {
  return Math.min(x / W, 1 - x / W, (y / H) * 1.1, (1 - y / H) * 1.1) <= FAIXA_DA_BORDA;
}

/**
 * Sorteia um lugar livre: na faixa das bordas (podendo sair parcialmente da tela), longe da última do mesmo tamanho e das outras manchas, e com o
 * CORPO fora das áreas proibidas. Sem lugar, devolve null.
 */
export function sortearLugar(
  sorteio: () => number, lado: number, W: number, H: number, proibidas: readonly Rect[], vivas: readonly Pick<ManchaViva, "x" | "y" | "lado">[],
  ultima?: { x: number; y: number }, tentativas = 200,
): { x: number; y: number } | null {
  const raio = raioDoCorpo(lado);
  const fora = raio * SAIDA_DA_TELA;
  for (let c = 0; c < tentativas; c++) {
    const x = -fora + sorteio() * (W + 2 * fora), y = -fora + sorteio() * (H + 2 * fora);
    if (!naFaixaDaBorda(x, y, W, H)) continue;
    if (ultima && Math.hypot(x - ultima.x, y - ultima.y) < DISTANCIA_DA_ULTIMA) continue;
    if (proibidas.some((r) => corpoToca(x, y, raio, r))) continue;
    if (vivas.some((k) => Math.hypot(k.x - x, k.y - y) < raio + raioDoCorpo(k.lado))) continue;
    return { x, y };
  }
  return null;
}

/**
 * O que fazer numa batida: devolve as manchas novas. `disponiveis` são as imagens que existem (as que faltam não entram: sem elas, nada é
 * desenhado e nada falha). Nunca repete a mesma imagem ao mesmo tempo, só uma grande por vez, respeita o máximo pelo perigo e pula o que não tem
 * lugar; se a grande (ou a média) não cabe, sorteia uma menor no lugar. `ultimas` guarda onde nasceu a última de cada tamanho (é atualizado).
 */
export function manchasDaBatida(o: {
  t: number; perigo: number; sorteio: () => number; W: number; H: number;
  vivas: readonly ManchaViva[]; proibidas: readonly Rect[]; disponiveis: readonly ArquivoDeMancha[];
  ultimas?: Partial<Record<TamanhoDeMancha, { x: number; y: number }>>;
}): ManchaViva[] {
  const { sorteio } = o;
  const ultimas = o.ultimas ?? {};
  const ativas = o.vivas.filter((m) => o.t < m.t0 + duracaoDaMancha(m));
  const novas: ManchaViva[] = [];
  if (o.disponiveis.length === 0) return novas;
  let quantas = quantasNascem(o.perigo, sorteio(), sorteio());
  while (quantas-- > 0 && ativas.length + novas.length < maximoAoMesmoTempo(o.perigo)) {
    const todas = [...ativas, ...novas];
    const sorteado = tamanhoSorteado(sorteio());
    const grandes = todas.filter((m) => m.tamanho === "g").length;
    // Do tamanho sorteado para os menores: o primeiro que tem imagem livre e lugar.
    for (const tam of ORDEM_DE_TAMANHOS.slice(ORDEM_DE_TAMANHOS.indexOf(sorteado))) {
      if (tam === "g" && grandes >= MAX_GRANDES) continue;
      const opcoes = o.disponiveis.filter((a) => a.tamanho === tam && !todas.some((m) => m.tamanho === a.tamanho && m.indice === a.indice));
      if (opcoes.length === 0) continue;
      const arq = opcoes[Math.floor(sorteio() * opcoes.length)]!;
      const lado = arq.px * UNIDADES_POR_PIXEL;
      const lugar = sortearLugar(sorteio, lado, o.W, o.H, o.proibidas, todas, ultimas[tam]);
      if (!lugar) continue;
      ultimas[tam] = lugar;
      novas.push({
        x: lugar.x, y: lugar.y, lado, tamanho: arq.tamanho, indice: arq.indice, espelhada: sorteio() < 0.5,
        t0: o.t + sorteio() * ATRASO_MAX_S, fica: FICA_MIN_S + sorteio() * (FICA_MAX_S - FICA_MIN_S),
      });
      break;
    }
  }
  return novas;
}
