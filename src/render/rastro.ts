// Projétil simples com rastro de 3–4 pixels, na cor do tipo de dano. Entra onde um ataque à distância não tem
// projétil de arte (ex.: os magos inimigos), para que todo golpe de longe se veja viajando até o alvo.
import { COR_DA_FAISCA, type TipoDeDano } from "./faiscas";

export const RASTRO_PIXELS = 4;
export const VOO_PADRAO_MS = 220;

export interface Ponto { x: number; y: number }

/** Onde o projétil está a `t` (0..1) do caminho. */
export function posicaoDoProjetil(de: Ponto, ate: Ponto, t: number): Ponto {
  const k = Math.min(1, Math.max(0, t));
  return { x: de.x + (ate.x - de.x) * k, y: de.y + (ate.y - de.y) * k };
}

/** Os pontos que o desenho usa: a cabeça (índice 0) e o rastro atrás dela, cada vez mais para trás. */
export function pontosDoRastro(de: Ponto, ate: Ponto, tMs: number, duracaoMs: number): Ponto[] {
  const t = tMs / duracaoMs;
  const passo = 0.045; // distância (fração do caminho) entre os pixels do rastro
  return Array.from({ length: RASTRO_PIXELS + 1 }, (_, i) => posicaoDoProjetil(de, ate, t - i * passo)).filter((_, i) => t - i * passo >= 0);
}

export function desenharProjetil(
  quadrado: (x: number, y: number, w: number, h: number, cor: string, alfa: number) => void,
  de: Ponto, ate: Ponto, tMs: number, duracaoMs: number, tipo: TipoDeDano,
): void {
  if (tMs < 0 || tMs >= duracaoMs) return;
  const pts = pontosDoRastro(de, ate, tMs, duracaoMs);
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i]!;
    const cabeca = i === 0;
    quadrado(Math.round(p.x), Math.round(p.y), cabeca ? 2 : 1, cabeca ? 2 : 1, cabeca ? "#ffffff" : COR_DA_FAISCA[tipo], cabeca ? 1 : 1 - i / (RASTRO_PIXELS + 1));
  }
}

/** Ataques à distância dos inimigos (por "id do inimigo:ação"): o tipo do projétil. */
export const PROJETIL_DE_ACAO: Record<string, TipoDeDano> = {
  "mago-sombrio:raio": "raio",
  "mago-sombrio:queimar": "fogo",
  "necromante:raio-sombrio": "sombra",
  "bruxa:raio": "sombra",
  "bruxa:veneno": "natureza",
  "mago-das-tempestades:relampago": "raio",
  "rei-ogro:rajada": "fisico",
};

/** O projétil de arte que falta na biblioteca do herói vira um projétil simples deste tipo. */
export const TIPO_DO_PROJETIL_DO_HEROI: Record<string, TipoDeDano> = {
  projetil_fogo: "fogo", projetil_gelo: "gelo", flecha: "fisico", flecha_carregada: "fisico", adaga_arremessada: "fisico",
  pocao_arremessada: "natureza", rajada_folhas: "natureza", toque_espectral: "sombra", projetil_estelar: "raio",
};
