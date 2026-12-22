/**
 * Partículas discretas em volta das salas disponíveis do mapa (sprites `orbita_1..4_ato<N>`), 3 a 5 por marco, tudo função do tempo (sem estado
 * por quadro). Ato 1: folhas numa órbita larga balançando e vagalumes em trajetos irregulares, piscando. Ato 2: pedrinhas flutuando em órbita
 * lenta (subindo e descendo 2-3 px) e a faísca azul piscando de vez em quando. Ato 3: lascas de obsidiana em órbita lenta e brasas subindo do chão.
 * Posições em unidades do mapa, relativas ao pé do marco (x: a partir do centro; y: para cima, positivo acima do chão).
 */
import { ruido } from "./gelo";

export type TipoDeOrbita = 1 | 2 | 3 | 4;
export interface OrbitaDesenhada {
  tipo: TipoDeOrbita;
  x: number;
  /** Para cima a partir do pé do marco (unidades). */
  y: number;
  /** Passa atrás do marco (mais apagada). */
  atras: boolean;
  alfa: number;
}
export interface MarcoEmUnidades { largura: number; altura: number }

/** Uma volta em 5-8 s; órbita elíptica de largura ~1,3x a do marco e altura ~0,5x, centrada na metade de baixo. */
export const VOLTA_MIN_MS = 5000, VOLTA_MAX_MS = 8000;
export const LARGURA_DA_ORBITA = 1.3, ALTURA_DA_ORBITA = 0.5;
export const FADE_DAS_ORBITAS_MS = 450;
const UNIDADES_POR_PX = 0.5; // 1 px interno = 0,5 unidade

type Papel = "orbita" | "vagalume" | "faisca" | "brasa";
/** O papel de cada sprite por ato: ato 1 (1-2 folhas, 3-4 vagalumes), ato 2 (1, 2 e 4 pedrinhas, 3 faísca azul), ato 3 (1-2 obsidiana, 3-4 brasas). */
export function papelDaOrbita(ato: number, tipo: TipoDeOrbita): Papel {
  if (ato === 2) return tipo === 3 ? "faisca" : "orbita";
  if (ato === 3) return tipo >= 3 ? "brasa" : "orbita";
  return tipo >= 3 ? "vagalume" : "orbita";
}

const suave = (v: number) => v * v * (3 - 2 * v);

export function periodoDaOrbita(semente: number, i: number): number {
  return VOLTA_MIN_MS + ruido(semente, i * 13 + 1) * (VOLTA_MAX_MS - VOLTA_MIN_MS);
}

/** Quantas partículas o marco tem: 3 a 5, sorteado por marco. */
export const quantasOrbitas = (semente: number): number => 3 + Math.floor(ruido(semente, 999) * 3);

/**
 * As partículas do marco no instante `t`, multiplicadas por `fade` (0 a 1: entram/saem aos poucos). `reduzido`: 2 partículas paradas, só piscando.
 * Um ponto da órbita fica em (cx + cos a * rx, centro - sin a * ry): a metade de baixo da elipse (sin a < 0) passa na frente, a de cima, atrás.
 */
export function orbitasDoMarco(ato: number, semente: number, t: number, marco: MarcoEmUnidades, fade: number, reduzido = false): OrbitaDesenhada[] {
  if (fade <= 0) return [];
  const rx = (marco.largura * LARGURA_DA_ORBITA) / 2, ry = (marco.altura * ALTURA_DA_ORBITA) / 2;
  const centroY = marco.altura * 0.25; // a metade de baixo do marco
  const n = reduzido ? 2 : quantasOrbitas(semente);
  const out: OrbitaDesenhada[] = [];
  for (let i = 0; i < n; i++) {
    const tipo = (1 + Math.floor(ruido(semente, i * 13 + 2) * 4)) as TipoDeOrbita;
    const papel = papelDaOrbita(ato, tipo);
    const fase = ruido(semente, i * 13 + 3) * Math.PI * 2;
    if (reduzido) { // paradas, só piscando
      const a = fase;
      out.push({ tipo, x: Math.cos(a) * rx, y: centroY + Math.sin(a) * ry, atras: false, alfa: fade * (0.45 + 0.55 * suave(0.5 + 0.5 * Math.sin(t / 700 + i * 2))) });
      continue;
    }
    const periodo = periodoDaOrbita(semente, i);
    const a = fase + (t / periodo) * Math.PI * 2;
    if (papel === "orbita" || papel === "faisca") {
      const altura = (ruido(semente, i * 13 + 4) - 0.5) * 0.3 * marco.altura; // alturas diferentes
      const bob = ato === 2 ? Math.sin(t / 900 + fase * 3) * 1.25 : 0; // sobe e desce 2-3 px
      const balanco = ato === 1 ? Math.sin(t / 420 + fase) * 1.5 : 0; // folhas balançando como se caíssem
      const x = Math.cos(a) * rx + (ato === 1 ? Math.sin(t / 560 + fase * 2) * 1.2 : 0);
      const y = centroY + altura - Math.sin(a) * ry + bob + balanco;
      const atras = Math.sin(a) > 0; // metade de cima da elipse: atrás do marco
      let alfa = atras ? 0.55 : 1;
      if (papel === "faisca") { // a faísca azul pisca de vez em quando
        const per = 1500 + ruido(semente, i * 13 + 5) * 1800, dentro = (t + ruido(semente, i * 13 + 6) * per) % per;
        alfa *= dentro < 360 ? Math.sin((dentro / 360) * Math.PI) : 0;
      }
      out.push({ tipo, x, y, atras, alfa: alfa * fade });
    } else if (papel === "vagalume") { // trajeto irregular por perto, piscando suave
      const f1 = 0.00031 + ruido(semente, i * 13 + 7) * 0.0003, f2 = 0.00043 + ruido(semente, i * 13 + 8) * 0.0003;
      const x = Math.sin(t * f1 + fase) * rx * 0.9 + Math.sin(t * f2 * 2.3 + fase * 2) * rx * 0.2;
      const y = centroY + Math.sin(t * f2 + fase * 1.7) * ry * 1.4 + Math.sin(t * f1 * 3.1) * 2;
      const pisca = suave(0.5 + 0.5 * Math.sin(t / (500 + ruido(semente, i * 13 + 9) * 500) + fase));
      out.push({ tipo, x, y, atras: false, alfa: fade * pisca });
    } else { // brasa do ato 3: sobe do chão em volta do marco e apaga, como calor
      const vida = 1300 + ruido(semente, i * 13 + 10) * 1100;
      const desloc = ruido(semente, i * 13 + 11) * vida;
      const ciclo = Math.floor((t + desloc) / vida), p = ((t + desloc) % vida) / vida;
      const x0 = (ruido(semente, ciclo * 17 + i) - 0.5) * 2 * rx * 0.95;
      const subida = marco.altura * (0.7 + ruido(semente, ciclo * 17 + i + 400) * 0.4);
      out.push({ tipo, x: x0 + Math.sin(p * 7 + fase) * 1.2, y: 1 + subida * (0.25 * p + 0.75 * p * p), atras: false, alfa: fade * (p > 0.55 ? (1 - p) / 0.45 : Math.min(1, p / 0.12)) });
    }
  }
  return out;
}

/** Fade (0 a 1) de uma sala: entra em `FADE_DAS_ORBITAS_MS` depois de `ini`; se `fim` já veio, sai nesse mesmo tempo. */
export function fadeDaOrbita(agora: number, ini: number, fim?: number): number {
  const entrada = Math.min(1, Math.max(0, (agora - ini) / FADE_DAS_ORBITAS_MS));
  if (fim === undefined) return entrada;
  const saida = Math.max(0, 1 - (agora - fim) / FADE_DAS_ORBITAS_MS);
  return Math.min(entrada, saida);
}
export { UNIDADES_POR_PX };
