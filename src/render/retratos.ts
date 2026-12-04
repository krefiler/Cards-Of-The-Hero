// Retratos de um personagem: o card da tela de seleção, os rostos com expressões do HUD de combate e os ícones.
// Todos são pixel art de grade: desenhados sem suavização e com escala inteira (pixels internos por pixel da imagem).
//
//   { "card_selecao": { "arquivo", "largura", "altura" },
//     "expressoes": { "arquivo", "frame": { "largura", "altura" }, "quadros": { "neutro": 0, "dano": 1, "vitoria": 2 } },
//     "icone": { "32": "arquivo.png", "48": "arquivo.png" } }
//
// As larguras e alturas do JSON são a medida pretendida; o desenho usa a medida real da imagem.
import { depsDoNavegador, type DepsDeCarregamento, type Fonte } from "./sprites";

export type Expressao = "neutro" | "dano" | "vitoria";
export type TamanhoDeIcone = "32" | "48";

export interface DefRetratos {
  card_selecao: { arquivo: string; largura: number; altura: number };
  expressoes: { arquivo: string; frame: { largura: number; altura: number }; quadros: Record<string, number> };
  icone: Record<string, string>;
}

/** Quanto tempo o rosto de "dano" fica na tela depois de o herói perder vida (ms). */
export const DURACAO_ROSTO_DANO_MS = 600;

interface Recursos {
  def: DefRetratos;
  card: Fonte;
  expressoes: Fonte;
  /** Tira de expressões de 48x48 do HUD de combate (opcional). */
  rostoCombate?: Fonte;
  icones: Record<string, Fonte>;
}

const cache = new Map<string, Promise<Recursos>>();

export function limparCacheDeRetratos(): void {
  cache.clear();
}

const pastaDe = (url: string) => url.slice(0, url.lastIndexOf("/") + 1);

function validar(def: unknown, url: string): DefRetratos {
  const fail = (msg: string): never => {
    throw new Error(`Retratos inválidos (${url}): ${msg}`);
  };
  const d = def as Partial<DefRetratos> | null;
  if (!d || typeof d !== "object") return fail("o JSON não é um objeto");
  if (!d.card_selecao || typeof d.card_selecao.arquivo !== "string") fail("falta card_selecao.arquivo");
  if (!d.expressoes || typeof d.expressoes.arquivo !== "string" || !(d.expressoes.frame?.largura > 0) || !(d.expressoes.frame?.altura > 0)) {
    fail("expressoes precisa de arquivo e frame");
  }
  for (const nome of ["neutro", "dano", "vitoria"]) {
    if (!Number.isInteger(d.expressoes!.quadros?.[nome])) fail(`falta o quadro "${nome}" nas expressões`);
  }
  if (!d.icone || Object.keys(d.icone).length === 0) fail("falta icone");
  return d as DefRetratos;
}

async function carregarRecursos(urlJson: string, deps: DepsDeCarregamento, urlRostoCombate?: string): Promise<Recursos> {
  const def = validar(await deps.json(urlJson), urlJson);
  const pasta = pastaDe(urlJson);
  const [card, expressoes] = await Promise.all([deps.imagem(pasta + def.card_selecao.arquivo), deps.imagem(pasta + def.expressoes.arquivo)]);
  const icones: Record<string, Fonte> = {};
  await Promise.all(Object.entries(def.icone).map(async ([tamanho, arquivo]) => { icones[tamanho] = await deps.imagem(pasta + arquivo); }));
  const maior = Math.max(...Object.values(def.expressoes.quadros));
  if ((maior + 1) * def.expressoes.frame.largura > expressoes.width) {
    throw new Error(`Retratos inválidos (${urlJson}): a tira de expressões tem ${Math.floor(expressoes.width / def.expressoes.frame.largura)} quadros e o JSON usa o ${maior}`);
  }
  const rostoCombate = urlRostoCombate ? await deps.imagem(urlRostoCombate) : undefined;
  if (rostoCombate && (rostoCombate.width % (maior + 1) !== 0 || rostoCombate.width / (maior + 1) !== rostoCombate.height)) {
    throw new Error(`Retratos inválidos (${urlJson}): a tira do combate tem ${rostoCombate.width}x${rostoCombate.height} e deveria ter ${maior + 1} quadros quadrados`);
  }
  return { def, card, expressoes, rostoCombate, icones };
}

/** Lê o JSON dos retratos e as imagens (com cache) e devolve os retratos prontos para desenhar. */
export async function carregarRetratos(urlJson: string, deps: DepsDeCarregamento = depsDoNavegador, urlRostoCombate?: string): Promise<Retratos> {
  const chave = `${urlJson}|${urlRostoCombate ?? ""}`;
  let recursos = cache.get(chave);
  if (!recursos) {
    recursos = carregarRecursos(urlJson, deps, urlRostoCombate);
    cache.set(chave, recursos);
    recursos.catch(() => cache.delete(chave));
  }
  return new Retratos(await recursos);
}

/** A escala é um inteiro >= 1 (cada pixel da imagem vira N pixels internos) ou 1/N com N inteiro (N pixels da imagem viram 1). */
function conferirEscala(escala: number, permitirReducao = false): void {
  const ok = escala >= 1 ? Number.isInteger(escala) : permitirReducao && escala > 0 && Number.isInteger(Math.round((1 / escala) * 1e6) / 1e6);
  if (!ok) throw new Error(`A escala dos retratos deve ser um inteiro >= 1 ou 1/N (veio ${escala})`);
}

/** Largura (pixels) a partir da qual o card de seleção é desenhado pela metade: com cinco painéis, 272 pixels não cabem. */
const LARGURA_MAXIMA_DO_CARD = 200;

export class Retratos {
  constructor(private r: Recursos) {}

  get def(): DefRetratos {
    return this.r.def;
  }

  /** Medida real do card de seleção (pixels da imagem). */
  get card(): { largura: number; altura: number } {
    return { largura: this.r.card.width, altura: this.r.card.height };
  }

  /** Escala do card na tela de seleção: 1 (pixel a pixel) ou 1/2 para um card grande (272x470), que só cabe reduzido. */
  get escalaDoCard(): number {
    return this.r.card.width > LARGURA_MAXIMA_DO_CARD ? 1 / 2 : 1;
  }

  /** Medida de um rosto (um quadro da tira de expressões). */
  get rosto(): { largura: number; altura: number } {
    return this.r.def.expressoes.frame;
  }

  /** Se há tira de expressões própria para o HUD de combate (48x48). */
  get temRostoDeCombate(): boolean {
    return !!this.r.rostoCombate;
  }

  /** Medida de um rosto do combate (um quadro da tira de 48x48). */
  get rostoDeCombate(): { largura: number; altura: number } {
    const img = this.r.rostoCombate;
    if (!img) throw new Error("Não há tira de expressões para o combate");
    return { largura: img.width / (Math.max(...Object.values(this.r.def.expressoes.quadros)) + 1), altura: img.height };
  }

  get tamanhosDeIcone(): string[] {
    return Object.keys(this.r.icones);
  }

  /** Quadro (na tira) de uma expressão. */
  quadroDe(expressao: Expressao): number {
    return this.r.def.expressoes.quadros[expressao]!;
  }

  private desenhar(
    ctx: CanvasRenderingContext2D, img: Fonte, sx: number, sw: number, sh: number, x: number, y: number, escala: number, ppu: number,
    permitirReducao = false,
  ): void {
    conferirEscala(escala, permitirReducao);
    const snap = (v: number) => Math.round(v * ppu) / ppu;
    const k = escala / ppu; // uma unidade de pixel da imagem, na unidade do contexto
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, sx, 0, sw, sh, snap(x), snap(y), sw * k, sh * k);
    ctx.restore();
  }

  /** O card da tela de seleção, com o canto de cima à esquerda em (`x`, `y`). Devolve o tamanho desenhado, na unidade do contexto. */
  desenharCard(ctx: CanvasRenderingContext2D, x: number, y: number, escala = 1, pixelsPorUnidade = 1): { w: number; h: number } {
    const { largura, altura } = this.card;
    this.desenhar(ctx, this.r.card, 0, largura, altura, x, y, escala, pixelsPorUnidade, true);
    return { w: (largura * escala) / pixelsPorUnidade, h: (altura * escala) / pixelsPorUnidade };
  }

  /** O rosto da expressão, com o canto de cima à esquerda em (`x`, `y`). */
  desenharRosto(ctx: CanvasRenderingContext2D, expressao: Expressao, x: number, y: number, escala = 1, pixelsPorUnidade = 1): { w: number; h: number } {
    const { largura, altura } = this.rosto;
    this.desenhar(ctx, this.r.expressoes, this.quadroDe(expressao) * largura, largura, altura, x, y, escala, pixelsPorUnidade);
    return { w: (largura * escala) / pixelsPorUnidade, h: (altura * escala) / pixelsPorUnidade };
  }

  /** O rosto do HUD de combate (tira de 48x48), com o canto de cima à esquerda em (`x`, `y`). */
  desenharRostoDeCombate(ctx: CanvasRenderingContext2D, expressao: Expressao, x: number, y: number, escala = 1, pixelsPorUnidade = 1): { w: number; h: number } {
    const { largura, altura } = this.rostoDeCombate;
    this.desenhar(ctx, this.r.rostoCombate!, this.quadroDe(expressao) * largura, largura, altura, x, y, escala, pixelsPorUnidade);
    return { w: (largura * escala) / pixelsPorUnidade, h: (altura * escala) / pixelsPorUnidade };
  }

  /** O ícone de 32 ou 48 pixels, com o canto de cima à esquerda em (`x`, `y`). */
  desenharIcone(ctx: CanvasRenderingContext2D, tamanho: TamanhoDeIcone, x: number, y: number, escala = 1, pixelsPorUnidade = 1): { w: number; h: number } {
    const img = this.r.icones[tamanho];
    if (!img) throw new Error(`Não há ícone de ${tamanho} pixels`);
    this.desenhar(ctx, img, 0, img.width, img.height, x, y, escala, pixelsPorUnidade);
    return { w: (img.width * escala) / pixelsPorUnidade, h: (img.height * escala) / pixelsPorUnidade };
  }
}

/** Qual expressão mostrar agora: vitória (depois que o combate acaba bem), dano (logo depois de perder vida) ou neutro. */
export function expressaoAgora(o: { vitoria: boolean; morto: boolean; msDesdeODano: number }): Expressao {
  if (o.vitoria) return "vitoria";
  if (o.morto || (o.msDesdeODano >= 0 && o.msDesdeODano < DURACAO_ROSTO_DANO_MS)) return "dano";
  return "neutro";
}
