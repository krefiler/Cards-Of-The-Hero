/**
 * Os flocos de neve do inimigo Congelado: uma órbita lenta em volta do corpo (com profundidade: os de trás passam atrás do sprite), uma
 * queda de flocos pequenos da cabeça até os pés, uma rajada ao congelar e a dispersão ao descongelar. Tudo é função do tempo (nada de
 * estado por quadro), então o resultado é o mesmo em qualquer taxa de quadros e fácil de testar. As posições são em fração do corpo.
 */

export type TipoDeFloco = "floco_1" | "floco_2" | "floco_3" | "floco_4" | "cristal";
/** Os sprites (em sprites/herois/maga/efeitos/288/particulas/), com o tamanho original em pixels. */
export const PASTA_DOS_FLOCOS = "/assets/sprites/herois/maga/efeitos/288/particulas/";
export const TAMANHO_DO_FLOCO: Record<TipoDeFloco, number> = { floco_1: 5, floco_2: 7, floco_3: 9, floco_4: 3, cristal: 3 };

export interface ConfigDoGelo {
  /** Flocos em órbita e os tipos que podem usar. */
  orbita: number;
  tipos: TipoDeFloco[];
  /** Flocos pequenos caindo ao mesmo tempo (floco_4 e cristal). */
  queda: number;
}

/**
 * Quantidade e tamanho pelo corpo: pequenos (rato, slime: até 150 px de altura) ~4 com floco_1, floco_4 e cristal; humanoides (até 250) ~6;
 * ogros, golem e chefes ~8, com floco_3.
 */
export function configDoGelo(alturaDoCorpo: number, chefe: boolean): ConfigDoGelo {
  if (chefe || alturaDoCorpo > 250) return { orbita: 8, tipos: ["floco_1", "floco_2", "floco_3", "floco_3"], queda: 5 };
  if (alturaDoCorpo > 150) return { orbita: 6, tipos: ["floco_1", "floco_2", "floco_4", "cristal"], queda: 4 };
  return { orbita: 4, tipos: ["floco_1", "floco_4", "cristal"], queda: 3 };
}

/** Número pseudoaleatório estável em [0,1) a partir de uma semente e um índice. */
export function ruido(semente: number, i: number): number {
  let h = (semente * 374761393 + i * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Um floco a desenhar: posição relativa ao corpo (x: -1 a 1 da largura da caixa; y: 0 pés a 1 topo), camada, opacidade e giro. */
export interface FlocoDesenhado {
  /** O sprite (um `TipoDeFloco`, ou o de outra partícula de status, ver `particulas.ts`). */
  tipo: string;
  /** Em unidades da caixa do corpo: x de -0,5 a 0,5 (centro 0), y de 0 (pés/base) a 1 (topo). Pode passar disso (órbita +15%, rajada). */
  x: number; y: number;
  atras: boolean;
  alfa: number;
  /** Rotação em graus. */
  giro: number;
}

export const ORBITA_MS = 9000; // uma volta
export const QUEDA_MS = 5200;
export const RAJADA_MS = 450;
export const DISPERSAO_MS = 400;
const ALARGAR = 1.15; // a elipse é a caixa do corpo +15%

function orbita(cfg: ConfigDoGelo, semente: number, t: number, reduzido: boolean): FlocoDesenhado[] {
  const n = reduzido ? Math.min(3, cfg.orbita) : cfg.orbita;
  const r: FlocoDesenhado[] = [];
  for (let i = 0; i < n; i++) {
    const tipo = cfg.tipos[Math.floor(ruido(semente, i * 5 + 1) * cfg.tipos.length)]!;
    const fase = (i / n + ruido(semente, i * 5 + 2) * 0.15) * Math.PI * 2;
    const alt = 0.12 + 0.76 * ((i * 0.618 + ruido(semente, i * 5 + 3) * 0.2) % 1); // alturas diferentes
    const vel = 0.8 + ruido(semente, i * 5 + 4) * 0.4;
    const a = reduzido ? fase : fase + (t / ORBITA_MS) * Math.PI * 2 * vel;
    const prof = Math.sin(a); // < 0: atrás do corpo
    const pisca = reduzido ? 0.55 + 0.45 * Math.sin(t / 380 + i * 2) : 0.8 + 0.2 * Math.sin(t / 260 + i * 1.7);
    r.push({
      tipo, x: (Math.cos(a) * ALARGAR) / 2, y: alt + prof * 0.035, atras: prof < 0,
      alfa: (prof < 0 ? 0.5 : 1) * pisca, giro: reduzido ? 0 : ((t / 22 + i * 47) % 360),
    });
  }
  return r;
}

/** Flocos pequenos (floco_4 e cristal) caindo da cabeça aos pés, `n` ao mesmo tempo (o Gelado, antes de congelar, usa 2 ou 3). */
export function quedaDeFlocos(n: number, semente: number, t: number): FlocoDesenhado[] {
  const cfg = { queda: n };
  const r: FlocoDesenhado[] = [];
  for (let i = 0; i < cfg.queda; i++) {
    const tipo: TipoDeFloco = ruido(semente, i * 7 + 11) < 0.6 ? "floco_4" : "cristal";
    const dur = QUEDA_MS * (0.8 + ruido(semente, i * 7 + 12) * 0.4);
    const p = ((t + ruido(semente, i * 7 + 13) * dur) % dur) / dur; // 0 = cabeça, 1 = chão
    const x0 = (ruido(semente, i * 7 + 14) - 0.5) * 0.9;
    const balanco = Math.sin(p * Math.PI * 4 + i) * 0.06;
    r.push({ tipo, x: x0 + balanco, y: 1.02 - p * 1.02, atras: false, alfa: p > 0.9 ? (1 - p) / 0.1 : Math.min(1, p / 0.08), giro: 0 });
  }
  return r;
}

/** A rajada de quando o Congelado é aplicado: flocos saindo do centro do corpo para fora, rápido, e sumindo. */
function rajada(semente: number, tDesdeAplicar: number): FlocoDesenhado[] {
  if (tDesdeAplicar < 0 || tDesdeAplicar >= RAJADA_MS) return [];
  const p = tDesdeAplicar / RAJADA_MS, e = 1 - (1 - p) ** 3;
  const tipos: TipoDeFloco[] = ["floco_1", "floco_2", "floco_4", "cristal"];
  const r: FlocoDesenhado[] = [];
  for (let i = 0; i < 12; i++) {
    const ang = ruido(semente, i * 3 + 101) * Math.PI * 2, d = 0.35 + ruido(semente, i * 3 + 102) * 0.55;
    r.push({ tipo: tipos[i % tipos.length]!, x: Math.cos(ang) * d * e * 0.9, y: 0.5 + Math.sin(ang) * d * e * 0.6, atras: false, alfa: 1 - p, giro: p * 180 + i * 30 });
  }
  return r;
}

/**
 * Os flocos no instante `t` (ms desde que o inimigo congelou). `desdeDescongelar` (ms, ou undefined se ainda congelado): os flocos se
 * espalham para fora e somem em DISPERSAO_MS. `reduzido`: só 2 ou 3 flocos parados, piscando.
 */
export function flocosDoGelo(cfg: ConfigDoGelo, semente: number, t: number, opcoes: { reduzido?: boolean; desdeDescongelar?: number } = {}): FlocoDesenhado[] {
  const reduzido = !!opcoes.reduzido;
  const base = [...orbita(cfg, semente, t, reduzido), ...(reduzido ? [] : quedaDeFlocos(cfg.queda, semente, t)), ...(reduzido ? [] : rajada(semente, t))];
  const d = opcoes.desdeDescongelar;
  if (d === undefined) return base;
  if (d >= DISPERSAO_MS) return [];
  const p = d / DISPERSAO_MS, e = 1 - (1 - p) ** 2;
  return base.map((f) => {
    const dx = f.x === 0 ? 1 : Math.sign(f.x), dy = f.y - 0.5;
    return { ...f, x: f.x + dx * 0.55 * e, y: f.y + dy * 0.5 * e + 0.15 * e, alfa: f.alfa * (1 - p), atras: false };
  });
}
