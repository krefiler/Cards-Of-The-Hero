// Sensação de impacto do combate: parada breve (hit-stop), flash branco no alvo, tremor de tela e recuo.
// O peso do golpe (leve → enorme) escala tudo isso. Constantes fáceis de ajustar e funções puras (testáveis).

export type PesoDoGolpe = "leve" | "medio" | "pesado" | "enorme";
export const PESOS: readonly PesoDoGolpe[] = ["leve", "medio", "pesado", "enorme"];

export interface ParametrosDeImpacto {
  /** Parada de tudo no momento do golpe (ms). */
  hitStopMs: number;
  /** Tremor da tela inteira: amplitude (pixels internos) e duração (ms, caindo suave). */
  tremorPx: number;
  tremorMs: number;
  /** Recuo do alvo, para longe de quem bateu: distância (pixels internos). */
  recuoPx: number;
  /** Flash branco no alvo atingido (ms). */
  flashMs: number;
}

export const IMPACTO_POR_PESO: Record<PesoDoGolpe, ParametrosDeImpacto> = {
  leve: { hitStopMs: 50, tremorPx: 2, tremorMs: 120, recuoPx: 3, flashMs: 80 },
  medio: { hitStopMs: 80, tremorPx: 3, tremorMs: 160, recuoPx: 5, flashMs: 80 },
  pesado: { hitStopMs: 110, tremorPx: 5, tremorMs: 220, recuoPx: 7, flashMs: 120 },
  enorme: { hitStopMs: 140, tremorPx: 7, tremorMs: 300, recuoPx: 9, flashMs: 120 },
};

/** Flash base (golpe leve/médio) e duração do recuo. */
export const FLASH_ALVO_MS = 80;
export const RECUO_MS = 120;

/** Faixas de dano: leve < 8, médio 8–15, pesado 16–24, enorme 25+. */
export function pesoPorDano(dano: number): PesoDoGolpe {
  return dano >= 25 ? "enorme" : dano >= 16 ? "pesado" : dano >= 8 ? "medio" : "leve";
}

/**
 * O peso de um golpe: pela faixa do dano, subindo de faixa quando o dano é grande para a vida máxima do alvo
 * (≥15% → pelo menos médio, ≥30% → pesado, ≥50% → enorme). Golpe que mata é sempre enorme.
 */
export function pesoDoGolpe(dano: number, vidaMaxDoAlvo: number, mata = false): PesoDoGolpe {
  if (mata) return "enorme";
  let i = PESOS.indexOf(pesoPorDano(dano));
  if (vidaMaxDoAlvo > 0 && dano > 0) {
    const pct = dano / vidaMaxDoAlvo;
    const minimo = pct >= 0.5 ? 3 : pct >= 0.3 ? 2 : pct >= 0.15 ? 1 : 0;
    i = Math.max(i, minimo);
  }
  return PESOS[i]!;
}

/** Quanto a tela está deslocada (pixels internos, x) `tMs` depois do golpe. Com "reduzir movimento", nada. */
export function tremorDeTela(tMs: number, reduzirMovimento: boolean, peso: PesoDoGolpe = "leve"): number {
  const { tremorPx, tremorMs } = IMPACTO_POR_PESO[peso];
  if (reduzirMovimento || tMs < 0 || tMs >= tremorMs) return 0;
  const sobra = 1 - tMs / tremorMs; // a amplitude cai suave até zero
  return Math.round((Math.floor(tMs / 20) % 2 === 0 ? 1 : -1) * tremorPx * sobra);
}

/** Recuo do alvo (pixels internos, x, com sinal `direcao`: +1 para a direita) `tMs` depois do golpe: sai do máximo e volta a 0. */
export function recuoDoAlvo(tMs: number, direcao: 1 | -1, reduzirMovimento: boolean, peso: PesoDoGolpe = "leve"): number {
  if (reduzirMovimento || tMs < 0 || tMs >= RECUO_MS) return 0;
  return Math.round(direcao * IMPACTO_POR_PESO[peso].recuoPx * (1 - tMs / RECUO_MS));
}

/** O alvo está branco (flash) `tMs` depois do golpe? */
export function emFlash(tMs: number, peso: PesoDoGolpe = "leve"): boolean {
  return tMs >= 0 && tMs < IMPACTO_POR_PESO[peso].flashMs;
}
