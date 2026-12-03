// Sensação de impacto do combate: parada breve (hit-stop), flash branco no alvo, tremor de tela e recuo.
// Constantes fáceis de ajustar e funções puras (testáveis) que dizem, para cada instante, o quanto mover.

/** Parada de tudo no momento do golpe (ms). */
export const HIT_STOP_MS = 60;
/** Flash branco no alvo atingido (ms). */
export const FLASH_ALVO_MS = 80;
/** Tremor da tela inteira: amplitude (pixels internos) e duração (ms). */
export const TREMOR_TELA_PX = 3;
export const TREMOR_TELA_MS = 120;
/** Recuo do alvo, para longe de quem bateu: distância (pixels internos) e duração (ms). */
export const RECUO_PX = 4;
export const RECUO_MS = 120;

/** Quanto a tela está deslocada (pixels internos, x) `tMs` depois do golpe. Com "reduzir movimento", nada. */
export function tremorDeTela(tMs: number, reduzirMovimento: boolean): number {
  if (reduzirMovimento || tMs < 0 || tMs >= TREMOR_TELA_MS) return 0;
  const sobra = 1 - tMs / TREMOR_TELA_MS; // a amplitude cai até zero
  return Math.round((Math.floor(tMs / 20) % 2 === 0 ? 1 : -1) * TREMOR_TELA_PX * sobra);
}

/** Recuo do alvo (pixels internos, x, com sinal `direcao`: +1 para a direita) `tMs` depois do golpe: sai de 4 px e volta a 0. */
export function recuoDoAlvo(tMs: number, direcao: 1 | -1, reduzirMovimento: boolean): number {
  if (reduzirMovimento || tMs < 0 || tMs >= RECUO_MS) return 0;
  return Math.round(direcao * RECUO_PX * (1 - tMs / RECUO_MS));
}

/** O alvo está branco (flash) `tMs` depois do golpe? */
export function emFlash(tMs: number): boolean {
  return tMs >= 0 && tMs < FLASH_ALVO_MS;
}
