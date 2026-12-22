/**
 * Partículas dos status elementais nos inimigos (Brasa, Choque, Gelado), no mesmo esquema dos flocos do Congelado (`gelo.ts`): tudo é função
 * do tempo e dos acúmulos, sem estado por quadro. As posições são em fração da caixa do corpo (x de -0,5 a 0,5; y de 0 = base a 1 = topo).
 */
import { quedaDeFlocos, ruido } from "./gelo";

export type SpriteDeParticula = "brasa_1" | "brasa_2" | "chama_1" | "chama_2" | "faisca" | "raio_1" | "raio_2" | "raio_3" | "estalo" | "floco_1" | "floco_2" | "floco_3" | "floco_4" | "cristal";
/** Tamanho original (px) de cada sprite (largura x altura). */
export const TAMANHO_DA_PARTICULA: Record<SpriteDeParticula, [number, number]> = {
  brasa_1: [2, 2], brasa_2: [3, 3], chama_1: [5, 7], chama_2: [7, 8], faisca: [5, 5], raio_1: [3, 7], raio_2: [5, 9], raio_3: [7, 10], estalo: [5, 5],
  floco_1: [5, 5], floco_2: [7, 7], floco_3: [9, 9], floco_4: [3, 3], cristal: [3, 3],
};

export interface ParticulaDesenhada {
  tipo: SpriteDeParticula;
  x: number; y: number;
  atras: boolean;
  alfa: number;
  /** Graus. */
  giro: number;
}

export interface AcumulosElementais { brasa: number; choque: number; gelado: number }
export type Elemento = "burn" | "shock" | "chill";
/** Uma rajada em andamento (ao tique da Brasa, ao consumir o Choque, ao reagir): de que elementos e desde quando (ms, relógio do jogo). */
export interface Rajada { elementos: Elemento[]; t0: number; /** Só os raios piscando juntos (o Choque consumido). */ piscar?: boolean }

export const RAJADA_ELEMENTAL_MS = 420;
export const PISCA_DO_CHOQUE_MS = 320;

/** Quantas partículas de Brasa: 1-3 acúmulos = poucas; 4-7 = brasas e chamas; 8+ = muitas, com chama_2. */
export function nivelDaBrasa(b: number): { n: number; cadeia: SpriteDeParticula[][] } {
  if (b >= 8) return { n: 13, cadeia: [["chama_2", "chama_1", "brasa_2", "brasa_1"], ["chama_1", "brasa_2", "brasa_1", "brasa_1"], ["brasa_2", "brasa_1", "brasa_1", "brasa_1"]] };
  if (b >= 4) return { n: 7, cadeia: [["chama_1", "brasa_2", "brasa_1", "brasa_1"], ["brasa_2", "brasa_1", "brasa_1", "brasa_1"]] };
  return { n: b > 0 ? 3 : 0, cadeia: [["brasa_2", "brasa_1", "brasa_1", "brasa_1"], ["brasa_1", "brasa_1", "brasa_1", "brasa_1"]] };
}

const SUBIDA_MIN = 40, SUBIDA_MAX = 80; // px da arte

/** Brasas e chamas subindo de pontos dentro da silhueta, com balanço, diminuindo e apagando; de vez em quando uma faísca pisca. */
function brasa(b: number, semente: number, t: number, alturaPx: number, reduzido: boolean): ParticulaDesenhada[] {
  const { n: n0, cadeia } = nivelDaBrasa(b);
  const n = reduzido ? Math.ceil(n0 / 2) : n0;
  const r: ParticulaDesenhada[] = [];
  for (let i = 0; i < n; i++) {
    const dur = 1500 + ruido(semente, i * 11 + 1) * 1100;
    const ciclo = Math.floor((t + ruido(semente, i * 11 + 2) * dur) / dur);
    const p = ((t + ruido(semente, i * 11 + 2) * dur) % dur) / dur;
    // Ponto de saída aleatório (muda a cada ciclo), dentro da silhueta: mais estreito perto do topo.
    const y0 = 0.08 + ruido(semente, ciclo * 31 + i) * 0.62;
    const larg = 0.34 * (1 - 0.5 * y0);
    const x0 = (ruido(semente, ciclo * 31 + i + 977) - 0.5) * 2 * larg;
    const subida = (SUBIDA_MIN + ruido(semente, i * 11 + 3) * (SUBIDA_MAX - SUBIDA_MIN)) / alturaPx;
    const seq = cadeia[i % cadeia.length]!;
    const tipo = seq[p < 0.45 ? 0 : p < 0.7 ? 1 : p < 0.88 ? 2 : 3]!;
    r.push({ tipo, x: x0 + Math.sin(p * Math.PI * 3 + i * 1.3) * 0.035, y: y0 + p * subida, atras: false, alfa: p > 0.75 ? Math.max(0, (1 - p) / 0.25) : 1, giro: 0 });
  }
  // A faísca: pisca por ~120 ms em pontos aleatórios, de tempos em tempos.
  const nF = b >= 8 ? 2 : 1;
  for (let k = 0; k < nF && !reduzido; k++) {
    const per = 1700 + ruido(semente, 700 + k) * 1500, off = ruido(semente, 710 + k) * per;
    const c = Math.floor((t + off) / per), dentro = (t + off) % per;
    if (dentro < 130) r.push({ tipo: "faisca", x: (ruido(semente, c * 13 + k + 5) - 0.5) * 0.6, y: 0.15 + ruido(semente, c * 13 + k + 6) * 0.7, atras: false, alfa: dentro < 65 ? 1 : 0.6, giro: 0 });
  }
  return r;
}

const RAIOS: SpriteDeParticula[] = ["raio_1", "raio_2", "raio_3"];
/** Ponto na borda da silhueta (elipse da caixa), pelo ângulo. */
const naBorda = (ang: number) => ({ x: Math.cos(ang) * 0.46, y: 0.5 + Math.sin(ang) * 0.46 });

/** Raios curtos na borda, 2-3 quadros cada (≈48 ms), girados, e um estalo no centro; irregulares e mais frequentes com mais acúmulos. */
function choque(c: number, semente: number, t: number, reduzido: boolean): ParticulaDesenhada[] {
  const r: ParticulaDesenhada[] = [];
  const BALDE = 48;
  const prob = Math.min(0.32, 0.05 + 0.03 * c) * (reduzido ? 0.5 : 1);
  const k = Math.floor(t / BALDE);
  for (let j = 0; j < 3; j++) { // as últimas 3 janelas ainda cobrem o evento (2-3 quadros de vida, em janelas de 48 ms)
    const kk = k - j;
    if (ruido(semente, kk * 5 + 1) >= prob) continue;
    const vida = 1 + Math.floor(ruido(semente, kk * 5 + 2) * 2); // 1 ou 2 janelas
    if (j >= vida) continue;
    const { x, y } = naBorda(ruido(semente, kk * 5 + 3) * Math.PI * 2);
    r.push({ tipo: RAIOS[Math.floor(ruido(semente, kk * 5 + 4) * (c >= 4 ? 3 : 2) + (c >= 4 ? 0 : 0))]!, x, y, atras: false, alfa: 1, giro: ruido(semente, kk * 5 + 5) * 360 });
    if (ruido(semente, kk * 5 + 6) < 0.35) r.push({ tipo: "estalo", x: (ruido(semente, kk * 5 + 7) - 0.5) * 0.2, y: 0.5 + (ruido(semente, kk * 5 + 8) - 0.5) * 0.2, atras: false, alfa: 1, giro: 0 });
  }
  return r;
}

/** Todos os raios aparecem juntos e piscam (o Choque que acabou de ser consumido pelo golpe extra). */
function piscaDoChoque(semente: number, desde: number): ParticulaDesenhada[] {
  if (desde < 0 || desde >= PISCA_DO_CHOQUE_MS || Math.floor(desde / 55) % 2 === 1) return [];
  const r: ParticulaDesenhada[] = [];
  for (let i = 0; i < 7; i++) {
    const { x, y } = naBorda((i / 7) * Math.PI * 2 + ruido(semente, 900 + i) * 0.5);
    r.push({ tipo: RAIOS[i % 3]!, x, y, atras: false, alfa: 1, giro: ruido(semente, 920 + i) * 360 });
  }
  r.push({ tipo: "estalo", x: 0, y: 0.5, atras: false, alfa: 1, giro: 0 });
  return r;
}

const POR_ELEMENTO: Record<Elemento, SpriteDeParticula[]> = {
  burn: ["brasa_2", "brasa_1", "chama_1", "brasa_2"],
  shock: ["raio_1", "raio_2", "raio_3", "estalo"],
  chill: ["floco_1", "floco_4", "cristal", "floco_2"],
};

/** Rajada rápida de partículas da cor do elemento (ou dos elementos), saindo do corpo e sumindo. A Brasa sobe; as outras saem em todas as direções. */
function rajada(r: Rajada, semente: number, agora: number): ParticulaDesenhada[] {
  const d = agora - r.t0;
  if (r.piscar) return piscaDoChoque(semente, d);
  if (d < 0 || d >= RAJADA_ELEMENTAL_MS) return [];
  const p = d / RAJADA_ELEMENTAL_MS, e = 1 - (1 - p) ** 3;
  const out: ParticulaDesenhada[] = [];
  const N = 12 + 2 * (r.elementos.length - 1);
  for (let i = 0; i < N; i++) {
    const el = r.elementos[i % r.elementos.length]!;
    const sprites = POR_ELEMENTO[el];
    const ang = el === "burn" ? -Math.PI / 2 + (ruido(semente, i * 3 + 301) - 0.5) * 2.2 : ruido(semente, i * 3 + 301) * Math.PI * 2;
    const dist = 0.25 + ruido(semente, i * 3 + 302) * 0.5;
    out.push({
      tipo: sprites[i % sprites.length]!, x: Math.cos(ang) * dist * e * 0.9, y: 0.5 - Math.sin(ang) * dist * e * 0.6,
      atras: false, alfa: 1 - p, giro: el === "shock" ? ruido(semente, i * 3 + 303) * 360 : 0,
    });
  }
  return out;
}

/**
 * Todas as partículas de status de um inimigo no instante `t`: Brasa, Choque e Gelado (antes de congelar; com Congelado vale o efeito
 * completo de `gelo.ts`) juntos, mais as rajadas em andamento. `alturaPx`: a altura do corpo em pixels da arte (a subida da Brasa é em px).
 * `reduzido`: metade das partículas e sem rajadas.
 */
export function particulasDeStatus(a: AcumulosElementais, semente: number, t: number, alturaPx: number, opcoes: { reduzido?: boolean; rajadas?: Rajada[] } = {}): ParticulaDesenhada[] {
  const reduzido = !!opcoes.reduzido;
  const r: ParticulaDesenhada[] = [];
  if (a.brasa > 0) r.push(...brasa(a.brasa, semente, t, Math.max(40, alturaPx), reduzido));
  if (a.choque > 0) r.push(...choque(a.choque, semente + 17, t, reduzido));
  if (a.gelado > 0) {
    const n = Math.min(3, 1 + a.gelado);
    for (const f of quedaDeFlocos(reduzido ? 1 : n, semente + 29, t)) r.push({ tipo: f.tipo as SpriteDeParticula, x: f.x, y: f.y, atras: false, alfa: f.alfa, giro: 0 });
  }
  if (!reduzido) for (const j of opcoes.rajadas ?? []) r.push(...rajada(j, semente + 41, t));
  return r;
}
