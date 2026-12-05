// Regras de texto da tela. Puro, sem DOM: a medição de largura vem de fora (do canvas, ou de uma função falsa nos testes).
//
// A fonte é pixelada (Silkscreen), desenhada numa grade de 8 pixels. Para ela sair nítida, o tamanho tem que ser
// múltiplo de 8 pixels *internos* (16, 24, 32, 48), que são 8, 12, 16 e 24 unidades de tela (1 unidade = 2 pixels internos).
// Por isso só existem quatro tamanhos, e o menor deles (8 unidades = 16 px internos) é o mínimo legível.

export const FONT_FAMILY = '"Silkscreen", "Courier New", monospace';

/**
 * Fonte do texto das cartas (nome e descrição). Pixelify Sans: o "pixel" dela mede 1/11 do tamanho, então 11, 22, 33...
 * ficam nítidos. Para trocar a fonte das cartas ou, depois, a do resto da interface, mude só estas constantes.
 */
export const FONTE_DAS_CARTAS = '"Pixelify Sans", "Courier New", monospace';
/** Tamanho (px da carta) em que o pixel da fonte das cartas vira 1 pixel da tela. */
export const TAMANHO_BASE_DAS_CARTAS = 11;

/** Tamanhos permitidos, em unidades de tela: texto, título, destaque e título grande. */
export const SIZES = [8, 12, 16, 24] as const;
export type FontSize = (typeof SIZES)[number];

/** Menor texto permitido, em pixels internos (960x540). */
export const MIN_TEXT_PX = 16;

/** Leva qualquer tamanho pedido ao permitido mais próximo (nunca abaixo de 8). */
export function snapSize(size: number): FontSize {
  if (size < 10) return 8;
  if (size < 14) return 12;
  if (size < 20) return 16;
  return 24;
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
