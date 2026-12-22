// Regras de texto da tela. Puro, sem DOM: a medição de largura vem de fora (do canvas, ou de uma função falsa nos testes).
//
// A fonte é a Heroi Texto (a fonte própria do jogo, pixelada), desenhada numa grade de 11 pixels (maiúsculas 7, altura-x 5, 2 de acento, 2 de descendente). Para sair nítida, o tamanho tem que ser múltiplo
// de 11 pixels *internos* (22, 33, 44), que são 11, 16,5 e 22 unidades de tela (1 unidade = 2 pixels internos).
// Por isso só existem três tamanhos, e o menor (22 px internos) é o mínimo legível.

/**
 * Fonte de toda a interface (letras E números): a Heroi Texto, nos pesos 400 (texto corrido) e 700 (nomes, títulos, rótulos, botões,
 * contadores). O "pixel" dela mede 1/11 do tamanho, então só 11, 22, 33, 44... px ficam nítidos. Na tela (1 unidade = 2 px internos)
 * isso dá 11, 16,5 e 22 unidades de tamanho.
 */
export const FONTE_DAS_CARTAS = '"Heroi Texto", monospace';
export const FONT_FAMILY = FONTE_DAS_CARTAS;
/** Tamanho (px da carta) em que o pixel da fonte das cartas vira 1 pixel da tela. */
export const TAMANHO_BASE_DAS_CARTAS = 11;

/**
 * Tamanhos permitidos, em unidades de tela: texto (22 px internos), subtítulo (33) e título (44). Os pedidos antigos de 8
 * unidades viram texto, os de 12 a 16 viram subtítulo e os maiores viram título.
 */
export const SIZES = [11, 16.5, 22] as const;
export type FontSize = (typeof SIZES)[number];

/** Menor texto permitido, em pixels internos (960x540). */
export const MIN_TEXT_PX = 22;

/** Leva qualquer tamanho pedido (na escala antiga: 8, 12, 16, 24) ao permitido mais próximo. */
export function snapSize(size: number): FontSize {
  if (size < 10) return 11;
  if (size < 20) return 16.5;
  return 22;
}

/**
 * Distância, em pixels internos, do topo do pedido (y do texto) até a linha de base: um pixel da fonte de respiro mais a
 * altura das maiúsculas (7 pixels da fonte). A base cai sempre num pixel interno inteiro.
 */
export function baseDoTexto(tamanhoPx: number): number {
  const pixel = tamanhoPx / 11;
  return Math.round(pixel * 8);
}

/** Posição em meia unidade: o mesmo que um pixel interno inteiro. */
export function snapPos(v: number): number {
  return Math.round(v * 2) / 2;
}

export type Measure = (text: string) => number;

/** Corta o texto com "." no fim até caber em `maxW` (a fonte pixelada não tem reticências). */
export function ellipsize(measure: Measure, text: string, maxW: number): string {
  if (measure(text) <= maxW) return text;
  let cut = text.length;
  while (cut > 1 && measure(`${text.slice(0, cut).trimEnd()}.`) > maxW) cut--;
  return `${text.slice(0, cut).trimEnd()}.`;
}

/**
 * Encurta uma linha curta (ex.: "Vulnerável 2") até caber, abreviando a maior palavra com "." e preservando os
 * números ("Vulner. 2"). Se não houver palavra para abreviar, corta como `ellipsize`.
 */
export function fitLine(measure: Measure, line: string, maxW: number): string {
  if (measure(line) <= maxW) return line;
  const words = line.split(" ");
  for (;;) {
    let k = -1;
    words.forEach((w, i) => {
      const bare = w.replace(/\.$/, "");
      if (bare.length > 2 && !/\d/.test(w) && (k < 0 || bare.length > words[k]!.replace(/\.$/, "").length)) k = i;
    });
    if (k < 0) return ellipsize(measure, line, maxW);
    words[k] = `${words[k]!.replace(/\.$/, "").slice(0, -1)}.`;
    const joined = words.join(" ");
    if (measure(joined) <= maxW) return joined;
  }
}

/**
 * Quebra o texto em linhas que cabem em `maxW`, por palavras. Palavra maior que a linha é partida com hífen.
 * `maxLines` corta o excesso, marcando o corte com "." no fim da última linha.
 */
export function wrapLines(measure: Measure, text: string, maxW: number, maxLines = Infinity): string[] {
  const lines: string[] = [];
  let current = "";
  const flush = () => {
    if (current) lines.push(current);
    current = "";
  };
  for (let word of text.split(/\s+/).filter(Boolean)) {
    while (measure(word) > maxW && word.length > 2) {
      let cut = word.length - 1;
      while (cut > 1 && measure(`${word.slice(0, cut)}-`) > maxW) cut--;
      flush();
      lines.push(`${word.slice(0, cut)}-`);
      word = word.slice(cut);
    }
    if (current && measure(`${current} ${word}`) <= maxW) current = `${current} ${word}`;
    else {
      flush();
      current = word;
    }
  }
  flush();
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = ellipsize(measure, `${kept[maxLines - 1]!}...`, maxW);
    return kept;
  }
  return lines;
}

/** O menor tamanho (px da carta) em que a descrição ainda se lê. */
export const TAMANHO_MINIMO_DA_DESCRICAO = 7;

/**
 * Ajusta a descrição de uma carta à caixa dela sem cortar nem abreviar: primeiro diminui a fonte (e o espaço entre as linhas) até um mínimo
 * legível, quebrando linhas por palavras; se mesmo assim não couber, `cabe` vem falso (e as linhas saem inteiras no menor tamanho).
 * `medir(texto, px)` dá a largura do texto naquele tamanho; `altura` é a altura da caixa em pixels da carta.
 */
export function ajustarDescricao(medir: (t: string, px: number) => number, texto: string, larg: number, altura: number, base = TAMANHO_BASE_DAS_CARTAS, passoBase = 11): { px: number; passo: number; linhas: string[]; cabe: boolean } {
  let r = { px: base, passo: passoBase, linhas: [] as string[], cabe: false };
  for (let px = base; px >= TAMANHO_MINIMO_DA_DESCRICAO; px--) {
    const passo = Math.max(px - 1, Math.round(passoBase * px / base));
    const linhas = wrapLines((t) => medir(t.replace(/[\u0001\u0002]/g, ""), px), texto, larg, 99);
    const partida = linhas.join(" ").replace(/[\u0001\u0002]/g, "").replace(/\s+/g, " ").trim() !== texto.replace(/[\u0001\u0002]/g, "").replace(/\s+/g, " ").trim(); // palavra partida com hífen = não coube
    r = { px, passo, linhas, cabe: !partida && (linhas.length - 1) * passo + px <= altura };
    if (r.cabe) break;
  }
  return r;
}
