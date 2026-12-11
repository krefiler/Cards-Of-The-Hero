// Arte da interface (HUD): molduras em 9 fatias e peças soltas, lidas de public/assets/hud/hud.json. Todas as peças são
// opcionais: sem o arquivo (ou sem o manifesto), quem desenha usa o que o código desenha hoje. Textos e números ficam por
// cima da arte, sempre desenhados pelo código.

/** Espessura de cada lado do 9-slice, em pixels da IMAGEM. */
export interface Borda { t: number; r: number; b: number; l: number }

/** Uma peça do manifesto. `ativa: false` (ou sem arquivo) = ainda não existe arte: o jogo nem tenta carregar. */
export interface PecaDoManifesto {
  arquivo: string;
  /** Presente = a peça é esticada em 9 fatias; um número vale para os quatro lados. */
  borda?: number | Borda;
  ativa?: boolean;
}

export interface ManifestoDaHud {
  versao?: number;
  /** Pixels da imagem por unidade do jogo (a tela de 960x540 px tem 480x270 unidades: 2). */
  pixelsPorUnidade?: number;
  pecas?: Record<string, PecaDoManifesto>;
}

/** Os nomes de todas as peças previstas (o manifesto pode ter só algumas). */
export const PECAS_PREVISTAS = [
  "barra_moldura", "barra_brilho", "retrato_moldura", "painel",
  "botao_grande_normal", "botao_grande_hover", "botao_grande_pressionado", "botao_grande_desligado",
  "botao_quadrado_normal", "botao_quadrado_hover", "botao_quadrado_pressionado",
  "orbe_energia_cheio", "orbe_energia_vazio",
  "icone_ouro", "icone_compra", "icone_descarte", "icone_exaustao",
  "intencao_ataque", "intencao_ataque_multiplo", "intencao_defesa", "intencao_buff", "intencao_debuff", "intencao_invocar", "intencao_desconhecido", "intencao_atordoado",
  "slot_pocao_vazio",
] as const;
export type NomeDePeca = (typeof PECAS_PREVISTAS)[number];

/** Peças em 9 fatias (a borda é obrigatória no manifesto para elas). */
export const PECAS_EM_NOVE_FATIAS: readonly string[] = ["barra_moldura", "painel", "botao_grande_normal", "botao_grande_hover", "botao_grande_pressionado", "botao_grande_desligado"];

export const bordaDe = (b: number | Borda): Borda => (typeof b === "number" ? { t: b, r: b, b, l: b } : b);

/** Uma imagem de canvas (HTMLImageElement, canvas...) com as medidas que o código lê. */
export interface Imagem { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number }

const larguraDe = (i: Imagem): number => (i.naturalWidth ?? i.width ?? 0) as number;
const alturaDe = (i: Imagem): number => (i.naturalHeight ?? i.height ?? 0) as number;

/**
 * Desenha `img` esticada em (x, y, w, h) mantendo os cantos e as bordas: os cantos têm o tamanho da arte (a borda em pixels da
 * imagem dividida por `pxPorUnidade`), as bordas esticam num sentido só e o miolo estica nos dois. Sempre sem suavização (pixel
 * nítido). Se o destino for menor que os dois cantos somados, os cantos encolhem na mesma proporção.
 */
export function desenharNoveFatias(
  ctx: CanvasRenderingContext2D, img: Imagem, borda: number | Borda, x: number, y: number, w: number, h: number, pxPorUnidade = 2,
): void {
  const b = bordaDe(borda);
  const iw = larguraDe(img), ih = alturaDe(img);
  if (iw <= 0 || ih <= 0 || w <= 0 || h <= 0) return;
  const l = Math.min(b.l, iw), r = Math.min(b.r, iw - l), t = Math.min(b.t, ih), bo = Math.min(b.b, ih - t);
  // Tamanhos de destino dos cantos (em unidades), reduzidos se o destino não comportar os dois lados.
  let dl = l / pxPorUnidade, dr = r / pxPorUnidade, dt = t / pxPorUnidade, db = bo / pxPorUnidade;
  if (dl + dr > w) { const k = w / (dl + dr); dl *= k; dr *= k; }
  if (dt + db > h) { const k = h / (dt + db); dt *= k; db *= k; }
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  const mw = iw - l - r, mh = ih - t - bo; // miolo na imagem
  const fatia = (sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number) => {
    if (sw > 0 && sh > 0 && dw > 0 && dh > 0) ctx.drawImage(img as CanvasImageSource, sx, sy, sw, sh, dx, dy, dw, dh);
  };
  const xs = [x, x + dl, x + w - dr], ws = [dl, w - dl - dr, dr];
  const ys = [y, y + dt, y + h - db], hs = [dt, h - dt - db, db];
  const sxs = [0, l, iw - r], sws = [l, mw, r];
  const sys = [0, t, ih - bo], shs = [t, mh, bo];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) fatia(sxs[i]!, sys[j]!, sws[i]!, shs[j]!, xs[i]!, ys[j]!, ws[i]!, hs[j]!);
  ctx.imageSmoothingEnabled = smooth;
}

/** Quem entrega a imagem de um caminho (null enquanto carrega ou se não existe): o `SpriteStore` do jogo. */
export interface FonteDeImagens { get(caminho: string | undefined): Imagem | null }

/** A arte da HUD: o manifesto e as imagens das peças. Sem manifesto, nada é desenhado (tudo cai no desenho do código). */
export class ArteDaHud {
  private manifesto: ManifestoDaHud = {};

  constructor(private readonly imagens: FonteDeImagens, private readonly base = "/assets/hud/") {}

  /** Lê o manifesto (um erro, ou a falta dele, deixa tudo como está). */
  async carregar(buscar: (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>): Promise<void> {
    try {
      const r = await buscar(`${this.base}hud.json`);
      if (!r.ok) return;
      const m = (await r.json()) as ManifestoDaHud;
      if (m && typeof m === "object") this.manifesto = m;
    } catch {
      /* sem manifesto: o jogo desenha como antes */
    }
  }

  /** Para os testes e para quem já tem o manifesto na mão. */
  definir(m: ManifestoDaHud): void { this.manifesto = m; }

  get pixelsPorUnidade(): number { return this.manifesto.pixelsPorUnidade ?? 2; }

  /** A peça e a imagem dela, se existe (manifesto ativo e imagem já carregada). */
  peca(nome: string): { img: Imagem; borda: Borda | null } | null {
    const p = this.manifesto.pecas?.[nome];
    if (!p || p.ativa === false || !p.arquivo) return null;
    const img = this.imagens.get(this.base + p.arquivo);
    if (!img) return null;
    return { img, borda: p.borda === undefined ? null : bordaDe(p.borda) };
  }

  tem(nome: string): boolean { return this.peca(nome) !== null; }

  /**
   * Desenha a peça esticada em (x, y, w, h): em 9 fatias se o manifesto der a borda, senão inteira, esticada (sem suavização).
   * Devolve false (e não desenha nada) se a peça não existe: o chamador usa o desenho de sempre.
   */
  desenhar(ctx: CanvasRenderingContext2D, nome: string, x: number, y: number, w: number, h: number): boolean {
    const p = this.peca(nome);
    if (!p) return false;
    if (p.borda) desenharNoveFatias(ctx, p.img, p.borda, x, y, w, h, this.pixelsPorUnidade);
    else {
      const smooth = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(p.img as CanvasImageSource, x, y, w, h);
      ctx.imageSmoothingEnabled = smooth;
    }
    return true;
  }

  /** Desenha a peça no tamanho dela (pixels da imagem ÷ pixels por unidade), com o canto de cima à esquerda em (x, y). */
  desenharNoTamanho(ctx: CanvasRenderingContext2D, nome: string, x: number, y: number): boolean {
    const p = this.peca(nome);
    if (!p) return false;
    return this.desenhar(ctx, nome, x, y, larguraDe(p.img) / this.pixelsPorUnidade, alturaDe(p.img) / this.pixelsPorUnidade);
  }
}
