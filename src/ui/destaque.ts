/**
 * Contorno de destaque pela silhueta, para qualquer imagem (baú, medalhão, espaço de poção, pedestal, botão...): o canal alfa da própria
 * arte, dilatado, em dourado claro, com um brilho suave por fora. Desenhado atrás da peça. Fica em cache por imagem e raio.
 */

export interface ContornoDaImagem {
  /** Borda fina (rente à arte), o contorno de destaque e o brilho por fora; todas com `margem` pixels da imagem de folga. */
  fino: HTMLCanvasElement;
  nucleo: HTMLCanvasElement;
  brilho: HTMLCanvasElement;
  /** Folga em volta da arte, em pixels da imagem (não da tela). */
  margem: number;
}

/** Raios, em pixels de TELA interna (1 unidade = UNIT pixels), do contorno fino, do destaque e do brilho. */
export const RAIOS_DO_DESTAQUE = { fino: 1.5, nucleo: 2.5, brilho: 5.5 } as const;

/** Dilata `raio` pixels uma máscara de `w` x `h`, alternando vizinhança de 4 e de 8 (fica redondo). */
export function dilatar(m: Uint8Array, w: number, h: number, raio: number): Uint8Array {
  let atual = m;
  for (let k = 0; k < raio; k++) {
    const novo = atual.slice();
    const diag = k % 2 === 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (atual[i]) continue;
      if ((x > 0 && atual[i - 1]) || (x < w - 1 && atual[i + 1]) || (y > 0 && atual[i - w]) || (y < h - 1 && atual[i + w])
        || (diag && ((x > 0 && y > 0 && atual[i - w - 1]) || (x < w - 1 && y > 0 && atual[i - w + 1]) || (x > 0 && y < h - 1 && atual[i + w - 1]) || (x < w - 1 && y < h - 1 && atual[i + w + 1])))) novo[i] = 1;
    }
    atual = novo;
  }
  return atual;
}

/** A máscara (1 = opaco) do alfa de `dados` (RGBA), com o limiar de 128. */
export function mascaraDoAlfa(dados: Uint8ClampedArray, n: number): Uint8Array {
  const m = new Uint8Array(n);
  for (let i = 0; i < n; i++) m[i] = dados[i * 4 + 3]! >= 128 ? 1 : 0;
  return m;
}

const cache = new WeakMap<object, Map<string, ContornoDaImagem | null>>();

/**
 * O contorno da imagem. `pxPorPixelInterno` = pixels da imagem por pixel interno do jogo no destino (imagem de 100 px desenhada em 50 px
 * internos = 2): os raios ficam sempre em pixels de tela, qualquer que seja o tamanho da arte. null se não há canvas (testes) ou a imagem está vazia.
 */
export function contornoDaImagem(img: HTMLImageElement | HTMLCanvasElement, pxPorPixelInterno: number): ContornoDaImagem | null {
  if (typeof document === "undefined") return null;
  const w0 = (img as HTMLImageElement).naturalWidth || img.width, h0 = (img as HTMLImageElement).naturalHeight || img.height;
  if (!w0 || !h0) return null;
  const f = Math.max(0.5, Math.round(pxPorPixelInterno * 2) / 2);
  const chave = String(f);
  let porRaio = cache.get(img);
  if (!porRaio) { porRaio = new Map(); cache.set(img, porRaio); }
  if (porRaio.has(chave)) return porRaio.get(chave)!;
  const margem = Math.ceil(RAIOS_DO_DESTAQUE.brilho * f) + 1;
  const W2 = w0 + 2 * margem, H2 = h0 + 2 * margem;
  const nova = () => { const c = document.createElement("canvas"); c.width = W2; c.height = H2; return c; };
  const tmp = nova();
  const t = tmp.getContext("2d", { willReadFrequently: true });
  if (!t) { porRaio.set(chave, null); return null; }
  t.drawImage(img, margem, margem);
  const solido = mascaraDoAlfa(t.getImageData(0, 0, W2, H2).data, W2 * H2);
  const pintar = (raio: number, cor: string): HTMLCanvasElement => {
    const m = dilatar(solido, W2, H2, Math.max(1, Math.round(raio * f)));
    const c = nova();
    const cx = c.getContext("2d")!;
    const im = cx.createImageData(W2, H2);
    for (let i = 0; i < m.length; i++) if (m[i]) im.data[i * 4 + 3] = 255;
    cx.putImageData(im, 0, 0);
    cx.globalCompositeOperation = "source-in";
    cx.fillStyle = cor;
    cx.fillRect(0, 0, W2, H2);
    return c;
  };
  const r: ContornoDaImagem = {
    fino: pintar(RAIOS_DO_DESTAQUE.fino, "#ffe9a0"),
    nucleo: pintar(RAIOS_DO_DESTAQUE.nucleo, "#ffd966"),
    brilho: pintar(RAIOS_DO_DESTAQUE.brilho, "#ffd24a"),
    margem,
  };
  porRaio.set(chave, r);
  return r;
}

/** hover: dourado com brilho; selecionado: mais forte e pulsando (também o alvo sob a mira); alvo: só o contorno fino, pulsando devagar (alvo válido). */
export type EstadoDoDestaque = "hover" | "selecionado" | "alvo";
