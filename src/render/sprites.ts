// Sprite animado: uma folha horizontal de quadros iguais (PNG) mais um JSON com as animações. Sem depender da tela do
// jogo: quem desenha passa o contexto, o ponto do chão e a escala. Os arquivos de imagem e do JSON nunca são alterados.
//
// O JSON usa chaves em português:
//   frame { largura, altura } · ancora { x, y } · animacoes { nome: { quadros[], fps, loop } } · efeito { arquivo, quadros[], fps, loop }
// O quadro N da folha fica em x = N × frame.largura (folha de uma linha) ou, com `colunas`, na grade: coluna N % colunas, linha ⌊N / colunas⌋
// (para folhas largas demais para a textura de alguns celulares, 16384 px). A âncora é o ponto do quadro que vai para o chão do personagem.
import { pintarFaixaNaSilhueta, type Banda } from "./reflexo";

export interface DefAnimacao {
  /** Índices (na folha) dos quadros, em ordem. */
  quadros: number[];
  fps: number;
  loop: boolean;
  /** Com `loop`: a animação toca uma vez inteira e depois repete só deste índice (dentro de `quadros`) em diante. */
  loopDesde?: number;
}

export interface DefEfeito extends DefAnimacao {
  /** Arquivo da folha do efeito, na mesma pasta do JSON. */
  arquivo: string;
}

export interface DefSprite {
  frame: { largura: number; altura: number };
  ancora: { x: number; y: number };
  /** Quadros por linha, se a folha é uma grade de várias linhas; sem isso, uma linha só. */
  colunas?: number;
  animacoes: Record<string, DefAnimacao>;
  /** (Antigo) efeito do golpe: substituído pelos efeitos de `efeitos/*.json` (ver `efeitos.ts`); o jogo não o carrega mais. */
  efeito?: DefEfeito;
  /** Efeito do escudo (desenhado sobre o próprio personagem, com os quadros na mesma disposição do personagem). */
  efeito_escudo?: DefEfeito;
}

// Os quadros-chave são posições DENTRO da animação (0 = o primeiro quadro dela), não números da folha: cada herói tem a sua
// folha e a mesma animação começa em quadros diferentes. `SpriteAnimado.quadroDe` converte para o número da folha.
/** Posição, em "atacar", do quadro em que o efeito do golpe começa a tocar. */
export const QUADRO_EFEITO = 2;
/**
 * Posição, em "atacar", do quadro em que o frasco do Alquimista sai da mão (o braço chega todo esticado e o frasco some da mão):
 * o projétil nasce nele e o dano de carta sem voo (garrafa, pó) acontece nele; o dano de quem voa espera a chegada do frasco.
 */
export const QUADRO_LANCAMENTO = 5;
/** Posição, em "atacar", do quadro da estocada: é nele que o dano do ataque acontece. */
export const QUADRO_IMPACTO = 4;
/**
 * Onde o efeito do escudo fica em relação ao herói, em pixels internos. O quadro do efeito usa a mesma âncora do
 * personagem (o escudo aparece na frente dele); ajuste aqui para mover.
 */
export const OFFSET_ESCUDO = { x: 0, y: 0 };
/**
 * Deslocamento vertical (pixels do sprite; negativo sobe) por animação. Vazio: nas folhas atuais (Arcano de 224 e Bruxa de 160)
 * os pés ficam na mesma linha em todas as animações. (A folha antiga do Arcano tinha os pés de "defesa" e "vitoria" 1 pixel
 * mais baixos e precisava de -1 nelas; se uma folha nova voltar a precisar, é aqui.)
 */
export const AJUSTE_Y_POR_ANIMACAO: Record<string, number> = {};
/** Tremor lateral do herói ao tomar dano (pixels internos). O flash branco usa `FLASH_ALVO_MS` (`impacto.ts`). */
export const TREMOR_DANO_PX = 2;

/** Animações que voltam sozinhas para "parado" quando terminam. "morrer" fica congelada no último quadro. */
const VOLTA_AO_PARADO = new Set(["atacar", "dano", "defesa", "habilidade", "rugido"]);

/** Quantos quadros já passaram em `ms` (com uma folga para a imprecisão da soma de frações de milissegundo). */
function quadrosPassados(ms: number, fps: number): number {
  return Math.floor((ms * fps) / 1000 + 1e-6);
}

// ---------- Carregamento (com cache) ----------

/** Tela de desenho mínima que o sprite precisa para o flash branco (um canvas de fora da tela). */
export interface CanvasLike {
  width: number;
  height: number;
  getContext(kind: "2d"): CanvasRenderingContext2D | null;
}

export type Fonte = CanvasImageSource & { width: number; height: number };

export interface DepsDeCarregamento {
  json(url: string): Promise<unknown>;
  imagem(url: string): Promise<Fonte>;
  /** Cria um canvas fora da tela (só para o flash branco; sem ele o flash é ignorado). */
  criarCanvas?(largura: number, altura: number): CanvasLike;
}

/** Carregamento do navegador: `fetch` para o JSON e `Image` para os PNG. */
export const depsDoNavegador: DepsDeCarregamento = {
  async json(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`Não foi possível carregar ${url} (${r.status})`);
    return r.json();
  },
  imagem(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Não foi possível carregar a imagem ${url}`));
      img.src = url;
    });
  },
  criarCanvas(largura, altura) {
    const c = document.createElement("canvas");
    c.width = largura;
    c.height = altura;
    return c;
  },
};

interface Recursos {
  def: DefSprite;
  folha: Fonte;
  escudo: Fonte | null;
  criarCanvas?: DepsDeCarregamento["criarCanvas"];
  /** Silhuetas já pintadas (cache por quadro e cor) para o contorno de mira. */
  silhuetas?: Map<string, CanvasLike>;
}

const cache = new Map<string, Promise<Recursos>>();

/** Esvazia o cache (para testes). */
export function limparCacheDeSprites(): void {
  cache.clear();
}

/** Onde o quadro `n` está na folha (pixels da imagem): uma linha só, ou a grade de `colunas`. */
export function posicaoDoQuadro(def: Pick<DefSprite, "frame" | "colunas">, n: number): { sx: number; sy: number } {
  const col = def.colunas && def.colunas > 0 ? def.colunas : 0;
  return col ? { sx: (n % col) * def.frame.largura, sy: Math.floor(n / col) * def.frame.altura } : { sx: n * def.frame.largura, sy: 0 };
}

function validar(def: unknown, url: string): DefSprite {
  const fail = (msg: string): never => {
    throw new Error(`Sprite inválido (${url}): ${msg}`);
  };
  const d = def as Partial<DefSprite> | null;
  if (!d || typeof d !== "object") return fail("o JSON não é um objeto");
  if (!d.frame || !(d.frame.largura > 0) || !(d.frame.altura > 0)) fail("frame.largura e frame.altura são obrigatórios");
  if (d.colunas !== undefined && !(Number.isInteger(d.colunas) && d.colunas >= 1)) fail("colunas deve ser um inteiro >= 1");
  if (!d.ancora || typeof d.ancora.x !== "number" || typeof d.ancora.y !== "number") fail("ancora.x e ancora.y são obrigatórios");
  if (!d.animacoes || Object.keys(d.animacoes).length === 0) fail("animacoes é obrigatório");
  for (const [nome, a] of Object.entries(d.animacoes!)) {
    if (!Array.isArray(a.quadros) || a.quadros.length === 0 || !(a.fps > 0) || typeof a.loop !== "boolean") fail(`animação "${nome}" incompleta`);
    if (a.loopDesde !== undefined && !(Number.isInteger(a.loopDesde) && a.loopDesde >= 0 && a.loopDesde < a.quadros.length)) fail(`animação "${nome}": loopDesde fora dos quadros`);
  }
  if (!d.animacoes!["parado"]) fail('falta a animação "parado"');
  return d as DefSprite;
}

/** Pasta de um endereço (com a barra no fim). */
function pastaDe(url: string): string {
  return url.slice(0, url.lastIndexOf("/") + 1);
}

async function carregarRecursos(urlJson: string, deps: DepsDeCarregamento): Promise<Recursos> {
  const def = validar(await deps.json(urlJson), urlJson);
  // A folha do personagem tem o mesmo nome do JSON, com .png.
  const folha = await deps.imagem(urlJson.replace(/\.json$/i, ".png"));
  const maior = Math.max(...Object.values(def.animacoes).flatMap((a) => a.quadros));
  const porLinha = Math.floor(folha.width / def.frame.largura), linhas = Math.floor(folha.height / def.frame.altura);
  const cabem = def.colunas ? (porLinha >= def.colunas ? def.colunas * linhas : 0) : porLinha;
  if (maior + 1 > cabem) {
    throw new Error(`Sprite inválido (${urlJson}): a folha tem ${cabem} quadros e o JSON usa o ${maior}`);
  }
  const escudo = def.efeito_escudo ? await deps.imagem(pastaDe(urlJson) + def.efeito_escudo.arquivo) : null;
  return { def, folha, escudo, criarCanvas: deps.criarCanvas };
}

/**
 * Carrega o PNG e o JSON do sprite (a primeira vez; depois vem do cache) e devolve um sprite novo, com o estado
 * de animação próprio. Vários personagens com o mesmo sprite dividem as imagens.
 */
export async function carregarSprite(urlJson: string, deps: DepsDeCarregamento = depsDoNavegador): Promise<SpriteAnimado> {
  let recursos = cache.get(urlJson);
  if (!recursos) {
    recursos = carregarRecursos(urlJson, deps);
    cache.set(urlJson, recursos);
    recursos.catch(() => cache.delete(urlJson)); // erro não fica guardado: dá para tentar de novo
  }
  return new SpriteAnimado(await recursos);
}

// ---------- O sprite ----------

export interface OpcoesDeDesenho {
  /** Vira o sprite para a esquerda (inimigos). O herói olha para a direita. */
  espelhar?: boolean;
  /** Desenha o quadro todo em branco (o flash de dano). */
  flash?: boolean;
  /** Pixels internos por unidade do contexto (o jogo desenha em unidades de 2 pixels). Padrão 1. */
  pixelsPorUnidade?: number;
  /** Aceita escala fracionada (os aliados, menores que o herói). Sem isto a escala tem de ser inteira. */
  escalaLivre?: boolean;
  /**
   * Pixels físicos de tela por pixel interno (a escala do canvas). Com ele, a posição do sprite cai em pixel *físico* inteiro: com a
   * escala escolhida para dar um número inteiro de pixels de tela por pixel da arte, todo pixel da arte sai do mesmo tamanho.
   */
  pixelFisico?: number;
  /**
   * Contorno na silhueta do quadro (o destaque de quem pode ser mirado): a silhueta pintada de `cor`, deslocada `px` pixels internos nas
   * 8 direções, por baixo do sprite. `soContorno` desenha só ele (o sprite vem depois, em outra chamada). Sem canvas de apoio, não faz nada.
   */
  contorno?: { cor: string; px: number; alfa?: number; soContorno?: boolean };
  /**
   * Congelado: tom azul-gelo por cima da silhueta (só onde há pixel, ~45%), borda clara de 1 px e um brilho por fora, que pulsa com `pulso`
   * (0 a 1). Sem canvas de apoio, só a borda e o brilho. O flash branco de dano tem prioridade sobre o tom.
   */
  /** Queimando (Brasa): um leve tom quente (laranja, `forca` ~0,15) na metade de baixo do sprite, só onde há pixel. Sem canvas de apoio, não faz nada. */
  quente?: number;
  gelo?: { pulso: number; /** O reflexo de luz passando pelo corpo (em coordenadas do mundo, ver `reflexo.ts`); sem ele, só o tom. */ banda?: Banda };
}

export const COR_DO_GELO = "#9fdcff";
export const COR_DO_FOGO = "#ff8a2a";
export const COR_DA_BORDA_DO_GELO = "#e6f8ff";

export class SpriteAnimado {
  private atual: string;
  private tempo = 0;
  private fim = false;
  private aoTerminar: (() => void) | undefined;
  private gatilhos: { quadro: number; fn: () => void; disparado: boolean }[] = [];
  private tinta: CanvasLike | null = null;

  constructor(private recursos: Recursos) {
    this.atual = "parado";
  }

  get def(): DefSprite {
    return this.recursos.def;
  }

  /** Nome da animação que está tocando. */
  /** Se a folha tem a animação `nome` (nem todo inimigo tem "rugido"). */
  tem(nome: string): boolean {
    return this.recursos.def.animacoes[nome] !== undefined;
  }

  get nome(): string {
    return this.atual;
  }

  /** A animação (sem loop) já chegou ao último quadro. */
  get terminou(): boolean {
    return this.fim;
  }

  /** Posição (índice) do quadro atual dentro da animação. */
  get indice(): number {
    const a = this.recursos.def.animacoes[this.atual]!;
    const n = quadrosPassados(this.tempo, a.fps);
    if (!a.loop) return Math.min(n, a.quadros.length - 1);
    const total = a.quadros.length, desde = a.loopDesde ?? 0;
    return n < total ? n : desde + ((n - total) % (total - desde)); // entra inteira e repete só de `loopDesde` em diante
  }

  /** Quadro da folha que está na tela agora. */
  get quadro(): number {
    return this.recursos.def.animacoes[this.atual]!.quadros[this.indice]!;
  }

  /** Número, na folha, do quadro `posicao` (0 = o primeiro) da animação `nome`. */
  quadroDe(nome: string, posicao: number): number {
    const a = this.recursos.def.animacoes[nome];
    if (!a) throw new Error(`Animação desconhecida: ${nome}`);
    const q = a.quadros[posicao];
    if (q === undefined) throw new Error(`A animação "${nome}" não tem a posição ${posicao}`);
    return q;
  }

  /** Quanto tempo (ms) uma animação leva, ou até um certo quadro da folha (o início dele) se `ateQuadro` for dado. */
  duracaoMs(nome: string, ateQuadro?: number): number {
    const a = this.recursos.def.animacoes[nome];
    if (!a) throw new Error(`Animação desconhecida: ${nome}`);
    const n = ateQuadro === undefined ? a.quadros.length : a.quadros.indexOf(ateQuadro);
    if (n < 0) throw new Error(`A animação "${nome}" não tem o quadro ${ateQuadro}`);
    return (n / a.fps) * 1000;
  }

  /**
   * Começa a animação `nome` do primeiro quadro. `aoTerminar` roda quando uma animação sem loop chega ao fim.
   * `gatilhos` mapeia quadros da folha para funções que rodam uma vez, quando o quadro entra na tela.
   */
  tocar(nome: string, aoTerminar?: () => void, gatilhos: Record<number, () => void> = {}): void {
    if (!this.recursos.def.animacoes[nome]) throw new Error(`Animação desconhecida: ${nome}`);
    this.atual = nome;
    this.tempo = 0;
    this.fim = false;
    this.aoTerminar = aoTerminar;
    this.gatilhos = Object.entries(gatilhos).map(([quadro, fn]) => ({ quadro: Number(quadro), fn, disparado: false }));
    this.dispararGatilhos();
  }

  /** Avança o relógio da animação em `dtMs` milissegundos. */
  atualizar(dtMs: number): void {
    if (dtMs <= 0 || this.fim) return;
    const a = this.recursos.def.animacoes[this.atual]!;
    this.tempo += dtMs;
    this.dispararGatilhos();
    if (a.loop) return;
    if (quadrosPassados(this.tempo, a.fps) < a.quadros.length) return;
    // Chegou ao fim: fica no último quadro, avisa, e (atacar/dano) volta ao "parado".
    this.fim = true;
    this.tempo = (a.quadros.length - 1) * (1000 / a.fps);
    const nome = this.atual;
    const callback = this.aoTerminar;
    this.aoTerminar = undefined;
    callback?.();
    if (this.atual === nome && VOLTA_AO_PARADO.has(nome)) this.tocar("parado");
  }

  private dispararGatilhos(): void {
    const a = this.recursos.def.animacoes[this.atual]!;
    const alcancado = Math.min(quadrosPassados(this.tempo, a.fps), a.quadros.length - 1);
    for (const g of this.gatilhos) {
      const pos = a.quadros.indexOf(g.quadro);
      if (!g.disparado && pos >= 0 && alcancado >= pos) {
        g.disparado = true;
        g.fn();
      }
    }
  }

  /**
   * Desenha o quadro atual com a âncora (x, y do JSON) no ponto (`x`, `y`) do chão: os pés ficam sempre no mesmo lugar.
   * `escala`: pixels internos por pixel do sprite, sempre inteira (1, 2, 3...), com a suavização desligada.
   */
  desenhar(ctx: CanvasRenderingContext2D, x: number, y: number, escala: number, opcoes: OpcoesDeDesenho = {}): void {
    // Cada animação pode ter um pequeno ajuste de altura (os pés de algumas ficam 1 pixel fora do lugar).
    const ajuste = ((AJUSTE_Y_POR_ANIMACAO[this.atual] ?? 0) * escala) / (opcoes.pixelsPorUnidade ?? 1);
    desenharQuadro(ctx, this.recursos, this.recursos.folha, this.quadro, x, y + ajuste, escala, opcoes, () => this.tintaBranca());
  }

  // ---------- Efeitos ----------

  /** Duração total do efeito do escudo (ms). */
  get duracaoEscudoMs(): number {
    const e = this.recursos.def.efeito_escudo;
    return e ? (e.quadros.length / e.fps) * 1000 : 0;
  }

  get temEscudo(): boolean {
    return !!this.recursos.escudo && !!this.recursos.def.efeito_escudo;
  }

  /**
   * Desenha o efeito do escudo sobre o personagem: o quadro usa a âncora do personagem, então (`x`, `y`) é o mesmo
   * ponto do chão do `desenhar` (mais `OFFSET_ESCUDO`). Devolve falso quando já acabou.
   */
  desenharEscudo(ctx: CanvasRenderingContext2D, x: number, y: number, escala: number, tempoMs: number, opcoes: OpcoesDeDesenho = {}): boolean {
    return this.desenharAnimado(ctx, this.recursos.def.efeito_escudo, this.recursos.escudo, this.recursos.def.ancora, x, y, OFFSET_ESCUDO, escala, tempoMs, opcoes);
  }

  private desenharAnimado(
    ctx: CanvasRenderingContext2D, e: DefEfeito | undefined, img: Fonte | null, ancora: { x: number; y: number },
    x: number, y: number, offset: { x: number; y: number }, escala: number, tempoMs: number, opcoes: OpcoesDeDesenho,
  ): boolean {
    if (!e || !img || tempoMs < 0) return false;
    const n = quadrosPassados(tempoMs, e.fps);
    if (n >= e.quadros.length) return false;
    const ppu = opcoes.pixelsPorUnidade ?? 1;
    const recursos: Recursos = { ...this.recursos, def: { ...this.recursos.def, ancora } };
    desenharQuadro(ctx, recursos, img, e.quadros[n]!, x + (offset.x * (opcoes.espelhar ? -1 : 1) * escala) / ppu, y + (offset.y * escala) / ppu, escala, opcoes, () => null);
    return true;
  }

  /** Canvas de apoio para o flash branco (criado na primeira vez). */
  private tintaBranca(): CanvasLike | null {
    if (this.tinta) return this.tinta;
    const f = this.recursos.def.frame;
    this.tinta = this.recursos.criarCanvas?.(f.largura, f.altura) ?? null;
    return this.tinta;
  }
}

/** Desenha o quadro `n` da folha. Compartilhado pelo personagem e pelo efeito. */
function desenharQuadro(
  ctx: CanvasRenderingContext2D, r: Recursos, imagem: Fonte, n: number, x: number, y: number, escala: number,
  opcoes: OpcoesDeDesenho, tinta: () => CanvasLike | null,
): void {
  if (opcoes.escalaLivre ? !(escala > 0) : !Number.isInteger(escala) || escala < 1) throw new Error(`A escala do sprite deve ser um inteiro >= 1 (veio ${escala})`);
  const ppu = opcoes.pixelsPorUnidade ?? 1;
  const { largura, altura } = r.def.frame;
  const px = 1 / ppu; // um pixel interno, na unidade do contexto
  const fis = opcoes.pixelFisico ?? 1;
  const snap = (v: number) => Math.round(v * ppu * fis) / (ppu * fis);
  // Tamanho de um pixel do sprite na unidade do contexto: `escala` pixels internos.
  const k = escala * px;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const xs = snap(x), ys = snap(y);
  ctx.translate(xs, ys);
  if (opcoes.espelhar) ctx.scale(-1, 1);
  const destino = { x: -r.def.ancora.x * k, y: -r.def.ancora.y * k, w: largura * k, h: altura * k };
  let origem: CanvasImageSource = imagem;
  const pos = posicaoDoQuadro(r.def, n);
  let sx = pos.sx, sy = pos.sy;
  if (opcoes.flash) {
    const t = tinta();
    const c = t?.getContext("2d");
    if (t && c) {
      // Quadro todo em branco, mantendo a silhueta (só onde há pixel).
      c.clearRect(0, 0, largura, altura);
      c.globalCompositeOperation = "source-over";
      c.drawImage(imagem, pos.sx, pos.sy, largura, altura, 0, 0, largura, altura);
      c.globalCompositeOperation = "source-in";
      c.fillStyle = "#ffffff";
      c.fillRect(0, 0, largura, altura);
      c.globalCompositeOperation = "source-over";
      origem = t as unknown as CanvasImageSource;
      sx = 0; sy = 0;
    }
  }
  if (opcoes.quente && !opcoes.flash && !opcoes.gelo) {
    const t = tinta();
    const c = t?.getContext("2d");
    if (t && c) {
      c.clearRect(0, 0, largura, altura);
      c.globalCompositeOperation = "source-over";
      c.drawImage(imagem, pos.sx, pos.sy, largura, altura, 0, 0, largura, altura);
      c.globalCompositeOperation = "source-atop";
      c.globalAlpha = opcoes.quente;
      c.fillStyle = COR_DO_FOGO;
      c.fillRect(0, altura / 2, largura, altura / 2);
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
      origem = t as unknown as CanvasImageSource;
      sx = 0; sy = 0;
    }
  }
  if (opcoes.gelo) {
    const { pulso } = opcoes.gelo;
    if (!opcoes.flash) {
      const t = tinta();
      const c = t?.getContext("2d");
      if (t && c) {
        c.clearRect(0, 0, largura, altura);
        c.globalCompositeOperation = "source-over";
        c.drawImage(imagem, pos.sx, pos.sy, largura, altura, 0, 0, largura, altura);
        c.globalCompositeOperation = "source-atop";
        c.globalAlpha = 0.45;
        c.fillStyle = COR_DO_GELO;
        c.fillRect(0, 0, largura, altura);
        c.globalAlpha = 1;
        c.globalCompositeOperation = "source-over";
        // O reflexo de luz: a faixa só dentro da silhueta, por cima do tom de gelo.
        if (opcoes.gelo.banda) pintarFaixaNaSilhueta(c as CanvasRenderingContext2D, { wx0: xs + (opcoes.espelhar ? -1 : 1) * destino.x, wy0: ys + destino.y, k, sx: opcoes.espelhar ? -1 : 1 }, opcoes.gelo.banda);
        origem = t as unknown as CanvasImageSource;
        sx = 0; sy = 0;
      }
    }
    const brilho = silhueta(r, imagem, n, largura, altura, COR_DO_GELO, pos);
    const borda = silhueta(r, imagem, n, largura, altura, COR_DA_BORDA_DO_GELO, pos);
    const antes = ctx.globalAlpha;
    if (brilho) {
      const d = 2.5 / ppu;
      ctx.globalAlpha = antes * (0.18 + 0.27 * pulso);
      for (const [ox, oy] of OITO_DIRECOES) ctx.drawImage(brilho as unknown as CanvasImageSource, 0, 0, largura, altura, destino.x + ox * d, destino.y + oy * d, destino.w, destino.h);
    }
    if (borda) {
      const d = 1 / ppu;
      ctx.globalAlpha = antes * (0.65 + 0.35 * pulso);
      for (const [ox, oy] of OITO_DIRECOES) ctx.drawImage(borda as unknown as CanvasImageSource, 0, 0, largura, altura, destino.x + ox * d, destino.y + oy * d, destino.w, destino.h);
    }
    ctx.globalAlpha = antes;
  }
  if (opcoes.contorno) {
    const { cor, px: espessura, alfa = 1 } = opcoes.contorno;
    const sil = silhueta(r, imagem, n, largura, altura, cor, pos);
    if (sil) {
      const d = espessura / ppu; // espessura pixels internos, em unidades
      const antes = ctx.globalAlpha;
      ctx.globalAlpha = antes * alfa;
      for (const [ox, oy] of OITO_DIRECOES) ctx.drawImage(sil as unknown as CanvasImageSource, 0, 0, largura, altura, destino.x + ox * d, destino.y + oy * d, destino.w, destino.h);
      ctx.globalAlpha = antes;
    }
    if (opcoes.contorno.soContorno) { ctx.restore(); return; }
  }
  ctx.drawImage(origem, sx, sy, largura, altura, destino.x, destino.y, destino.w, destino.h);
  ctx.restore();
}

const OITO_DIRECOES: readonly (readonly [number, number])[] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

/** A silhueta (canal alfa) do quadro, pintada de `cor`; fica em cache por quadro e cor (a folha é compartilhada entre os inimigos iguais). */
function silhueta(r: Recursos, imagem: Fonte, quadro: number, largura: number, altura: number, cor: string, pos: { sx: number; sy: number }): CanvasLike | null {
  if (!r.criarCanvas) return null;
  const mapa = (r.silhuetas ??= new Map());
  const chave = `${quadro}|${cor}`;
  const pronto = mapa.get(chave);
  if (pronto) return pronto;
  const c = r.criarCanvas(largura, altura);
  const g = c.getContext("2d");
  if (!g) return null;
  g.clearRect(0, 0, largura, altura);
  g.drawImage(imagem as unknown as CanvasImageSource, pos.sx, pos.sy, largura, altura, 0, 0, largura, altura);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = cor;
  g.fillRect(0, 0, largura, altura);
  g.globalCompositeOperation = "source-over";
  mapa.set(chave, c);
  return c;
}
