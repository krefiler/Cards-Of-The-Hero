/**
 * Escala dos efeitos pelo corpo de quem os recebe (herói, aliado ou inimigo): os efeitos 288 foram desenhados para um corpo de 240 px de
 * altura; num corpo menor (um slime) ou maior (o Rei Ogro) eles encolhem ou crescem na mesma proporção, entre 0,5x e 1,45x.
 */

/** A altura de corpo para a qual a arte dos efeitos foi desenhada. */
export const CORPO_DE_REFERENCIA_PX = 240;
export const ESCALA_DO_CORPO_MIN = 0.5;
export const ESCALA_DO_CORPO_MAX = 1.45;

/**
 * O fator pelo corpo: altura do corpo (pixels internos na tela) ÷ escala com que a biblioteca é desenhada (pixels internos por pixel do
 * efeito) = altura em pixels da arte, ÷ 240, limitado entre 0,5 e 1,45.
 */
export function fatorDoCorpo(alturaInternaPx: number, escalaDaBiblioteca = 1): number {
  const alturaDaArte = alturaInternaPx / (escalaDaBiblioteca > 0 ? escalaDaBiblioteca : 1);
  const f = alturaDaArte / CORPO_DE_REFERENCIA_PX;
  return Math.min(ESCALA_DO_CORPO_MAX, Math.max(ESCALA_DO_CORPO_MIN, Number.isFinite(f) ? f : 1));
}

/**
 * Os efeitos que NÃO escalam com o corpo: projéteis e cortes em voo (o tamanho deles é o do golpe, não o de quem apanha) e os cristais do
 * Congelado, que já têm tamanhos próprios (p, m e g).
 */
const SEM_ESCALA_DO_CORPO: ReadonlySet<string> = new Set([
  "projetil_fogo", "projetil_gelo", "projetil_estelar", "flecha", "flecha_carregada", "pocao_arremessada", "adaga_arremessada", "rajada_folhas",
  "corte", "mil_cortes", "corte_arcano", "corte_dimensional", "corte_em_arco", "corte_furia", "estocada", "golpe_final", "combo",
  "congelado_p", "congelado_m", "congelado_g", "vitoria_almas",
]);
export const escalaComOCorpo = (nome: string): boolean => !SEM_ESCALA_DO_CORPO.has(nome);
