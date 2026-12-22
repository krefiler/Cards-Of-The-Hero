// Projétil simples com rastro de 3–4 pixels, na cor do tipo de dano. Entra onde um ataque à distância não tem
// projétil de arte (ex.: os magos inimigos), para que todo golpe de longe se veja viajando até o alvo.
import { COR_DA_FAISCA, type TipoDeDano } from "./faiscas";
import { duracaoTotal, estadoDoProjetil, pontosDoRastroFisico, type PerfilDeProjetil } from "./projeteis";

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

/** Número pseudo-aleatório estável (0..1) para as brasas e os raios, sem estado. */
const ruido = (a: number, b: number): number => { const n = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return n - Math.floor(n); };

/**
 * O projétil simples com a física do perfil: carga pequena e brilhante na origem, voo que acelera, rastro e brasas/cristais que crescem com a velocidade,
 * cabeça esticada na direção do movimento. O raio não voa: liga direto, tremulando por alguns quadros.
 */
export function desenharProjetilFisico(
  quadrado: (x: number, y: number, w: number, h: number, cor: string, alfa: number) => void,
  perfil: PerfilDeProjetil, de: Ponto, ate: Ponto, tMs: number, tipo: TipoDeDano, reduzir = false, seed = 0,
): void {
  if (tMs < 0 || tMs >= duracaoTotal(perfil, de, ate, reduzir)) return;
  const est = estadoDoProjetil(perfil, de, ate, tMs, reduzir);
  const cor = COR_DA_FAISCA[tipo];
  const caixa = (p: Ponto, lado: number, c: string, a: number) => quadrado(Math.round(p.x - lado / 2), Math.round(p.y - lado / 2), lado, lado, c, a);
  if (est.fase === "carga") {
    caixa(est.pos, 1 + Math.round(est.escala * 2), "#ffffff", 1);
    caixa(est.pos, 3 + Math.round(est.escala * 2), cor, 0.35 + 0.4 * est.u);
    return;
  }
  if (perfil.instantaneo) {
    const quadroN = Math.floor(est.u * (perfil.tremulaQuadros ?? 3));
    const n = 14, dx = ate.x - de.x, dy = ate.y - de.y, d = Math.hypot(dx, dy) || 1;
    for (let i = 0; i <= n; i++) {
      const f = i / n, jit = i === 0 || i === n ? 0 : (ruido(i + seed, quadroN) - 0.5) * 6;
      const p = { x: de.x + dx * f - (dy / d) * jit, y: de.y + dy * f + (dx / d) * jit };
      caixa(p, 2, i % 2 ? cor : "#ffffff", quadroN === 1 ? 0.6 : 1);
    }
    caixa(ate, 5, "#ffffff", 0.8);
    return;
  }
  for (const r of pontosDoRastroFisico(perfil, de, ate, tMs, reduzir).reverse()) {
    caixa(r.pos, 1 + (r.k < 0.5 ? 1 : 0), cor, 0.85 * (1 - r.k));
    // brasas (fogo) soltas atrás e cristais (gelo) que caem do rastro: só quando há velocidade
    if (perfil.brasas && ruido(r.k * 7 + seed, Math.floor(tMs / 40)) > 0.45) caixa({ x: r.pos.x + (ruido(r.k, tMs / 40) - 0.5) * 5, y: r.pos.y + (ruido(tMs / 40, r.k) - 0.5) * 5 }, 1, "#ffb347", 0.8 * (1 - r.k));
    if (perfil.cristais) caixa({ x: r.pos.x, y: r.pos.y + r.k * 6 }, 1, "#e8fbff", 0.8 * (1 - r.k));
  }
  // A cabeça: 2x2 e, quando rápida, esticada um pixel para trás na direção do movimento.
  caixa(est.pos, 2, "#ffffff", 1);
  if (est.estica > 1.15) caixa({ x: est.pos.x - Math.cos(est.angulo) * 2, y: est.pos.y - Math.sin(est.angulo) * 2 }, 1, cor, 0.9);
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
