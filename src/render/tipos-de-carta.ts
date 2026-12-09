// Cor por tipo nas cartas montadas: o orbe do custo (troca de paleta do orbe azul da moldura), o anel de "Exaurir" e a tintura da faixa do nome.
// Tudo opera em pixels (RGBA) para ficar no estilo pixel art da moldura e poder ser testado sem canvas.
import type { CardDef } from "../engine";

export type RGB = readonly [number, number, number];
/** Cor de tipo: Ataque vermelho, Habilidade azul (a original), Poder dourado, Maldição e Estado cinza. */
export type CorDoTipo = "ataque" | "habilidade" | "poder" | "cinza";

export const corDoTipo = (tipo: CardDef["type"]): CorDoTipo =>
  tipo === "attack" ? "ataque" : tipo === "power" ? "poder" : tipo === "skill" ? "habilidade" : "cinza";

/** As cinco cores do orbe azul da moldura, da mais escura à mais clara: sombra, miolo, contorno interno, brilho e reflexo (o miolo é a cor do tipo). */
const ORBE: Record<CorDoTipo, readonly RGB[]> = {
  habilidade: [[23, 68, 144], [32, 92, 187], [39, 110, 224], [131, 203, 255], [199, 239, 255]],
  ataque: [[110, 24, 38], [168, 36, 48], [214, 58, 62], [255, 150, 130], [255, 214, 200]],
  poder: [[132, 82, 16], [188, 128, 22], [236, 176, 40], [255, 224, 110], [255, 246, 196]],
  cinza: [[56, 62, 76], [88, 96, 112], [124, 132, 148], [186, 194, 206], [228, 232, 240]],
};
/** Cor do tipo usada para tingir a faixa do nome (a do miolo do orbe). */
export const corDaFita = (cor: CorDoTipo): RGB => ORBE[cor][2]!;
/** Roxo do anel de Exaurir: o claro (dentro) e o escuro (fora). */
export const ROXO_CLARO: RGB = [186, 120, 255];
export const ROXO_ESCURO: RGB = [104, 52, 170];
/** Centro do orbe na carta montada (pixels) e o anel: de 8 a 10 pixels do centro, 2 de espessura. */
export const CENTRO_DO_ORBE = { x: 13.5, y: 13.5 };
export const ANEL_DE_EXAURIR = { de: 8, meio: 9, ate: 10 };
/** A faixa do nome da carta montada (o mesmo retângulo de `MONTADA.fita`, com a folga das pontas dobradas). */
export const FAIXA_DO_NOME = { x: 10, y: 96, w: 112, h: 16 };
/**
 * Quanto da cor do tipo entra na faixa do nome. O Ataque leva os 25% pedidos; o dourado do Poder já é o da moldura; a Habilidade azul
 * ficaria acinzentada (o azul sobre o dourado vira bege) e por isso mantém a faixa original; o cinza leva só 12% (a 25% suja o dourado).
 */
export const FORCA_DA_FAIXA: Record<CorDoTipo, number> = { ataque: 0.25, habilidade: 0, poder: 0, cinza: 0.12 };

/** Troca, no lugar, as cores do orbe azul pelas do tipo (só os pixels exatos do orbe; o resto da sobreposição não muda). */
export function trocarPaletaDoOrbe(dados: Uint8ClampedArray, cor: CorDoTipo): void {
  if (cor === "habilidade") return;
  const de = ORBE.habilidade, para = ORBE[cor];
  for (let i = 0; i < dados.length; i += 4) {
    if (dados[i + 3] === 0) continue;
    const k = de.findIndex((c) => c[0] === dados[i] && c[1] === dados[i + 1] && c[2] === dados[i + 2]);
    if (k < 0) continue;
    dados[i] = para[k]![0]; dados[i + 1] = para[k]![1]; dados[i + 2] = para[k]![2];
  }
}

/** Anel roxo de 2 pixels em volta do orbe (Exaurir): só sobre pixels que a sobreposição já pinta, para não passar da moldura. */
export function desenharAnelDeExaurir(dados: Uint8ClampedArray, largura: number): void {
  const a = ANEL_DE_EXAURIR, o = CENTRO_DO_ORBE;
  const lado = Math.ceil(a.ate) + 16;
  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      const d = Math.hypot(x + 0.5 - o.x, y + 0.5 - o.y);
      if (d < a.de || d >= a.ate) continue;
      const i = (y * largura + x) * 4;
      if (dados[i + 3] === 0) continue;
      const c = d < a.meio ? ROXO_CLARO : ROXO_ESCURO;
      dados[i] = c[0]; dados[i + 1] = c[1]; dados[i + 2] = c[2];
    }
  }
}

/** Tinge a faixa do nome com a cor do tipo (`FORCA_DA_FAIXA`), sem tocar nos contornos escuros nem nos pixels transparentes. */
export function tingirFaixaDoNome(dados: Uint8ClampedArray, largura: number, cor: CorDoTipo, forca = FORCA_DA_FAIXA[cor]): void {
  if (forca <= 0) return;
  const t = corDaFita(cor), f = FAIXA_DO_NOME;
  for (let y = f.y; y < f.y + f.h; y++) {
    for (let x = f.x; x < f.x + f.w; x++) {
      const i = (y * largura + x) * 4;
      if (dados[i + 3] === 0) continue;
      if (dados[i]! + dados[i + 1]! + dados[i + 2]! < 240) continue; // contorno e sombras escuras: ficam
      for (let c = 0; c < 3; c++) dados[i + c] = Math.round(dados[i + c]! * (1 - forca) + t[c]! * forca);
    }
  }
}
