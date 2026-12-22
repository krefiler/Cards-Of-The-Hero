/**
 * Partículas dos status elementais nos inimigos (Brasa, Choque, Gelado), no mesmo esquema dos flocos do Congelado (`gelo.ts`): tudo é função
 * do tempo e dos acúmulos, sem estado por quadro. As posições são em fração da caixa do corpo (x de -0,5 a 0,5; y de 0 = base a 1 = topo).
 */
import { quedaDeFlocos, ruido } from "./gelo";

export type SpriteDeParticula = "brasa_1" | "brasa_2" | "chama_1" | "chama_2" | "faisca" | "chama_queimando_p" | "chama_queimando_m" | "chama_queimando_g" | "fumaca_rala" | "floco_1" | "floco_2" | "floco_3" | "floco_4" | "cristal";
/** Tamanho original (px) de cada sprite (largura x altura). */
export const TAMANHO_DA_PARTICULA: Record<SpriteDeParticula, [number, number]> = {
  brasa_1: [2, 2], brasa_2: [3, 3], chama_1: [5, 7], chama_2: [7, 8], faisca: [5, 5], chama_queimando_p: [12, 16], chama_queimando_m: [16, 24], chama_queimando_g: [24, 36], fumaca_rala: [16, 16],
  floco_1: [5, 5], floco_2: [7, 7], floco_3: [9, 9], floco_4: [3, 3], cristal: [3, 3],
};

export interface ParticulaDesenhada {
  tipo: SpriteDeParticula;
  x: number; y: number;
  atras: boolean;
  alfa: number;
  /** Graus. */
  giro: number;
  /** As chamas da Brasa: o quadro da animação (sorteado por chama, avança com o tempo) e o fator de tamanho (cresce no tique de dano). Ancoradas pela base. */
  quadro?: number;
  escala?: number;
}

export interface AcumulosElementais { brasa: number; choque: number; gelado: number }
export type Elemento = "burn" | "shock" | "chill";
/** Uma rajada em andamento (ao tique da Brasa, ao consumir o Choque, ao reagir): de que elementos e desde quando (ms, relógio do jogo). */
export interface Rajada { elementos: Elemento[]; t0: number; /** O Choque consumido (só os raios, desenhados por código em `raios.ts`). */ piscar?: boolean }

export const RAJADA_ELEMENTAL_MS = 420;
/** A rajada de brasas do tique de dano da Brasa: sobem acelerando, até ~0,65 s. */
export const RAJADA_DA_BRASA_MS = 650;

/** A Brasa pelos acúmulos: 1-3 = 2 línguas de fogo, 4-7 = 4, 8+ = 6; as brasas e a fumaça rala (6+) crescem junto. */
export function nivelDaBrasa(b: number): { chamas: number; brasas: number; fumaca: boolean } {
  if (b <= 0) return { chamas: 0, brasas: 0, fumaca: false };
  return { chamas: b >= 8 ? 6 : b >= 4 ? 4 : 2, brasas: Math.min(20, 6 + 2 * b), fumaca: b >= 6 };
}

/** A chama pelo tamanho do corpo (altura em px da arte): p até 150, m até 260, g acima. */
export const chamaDoCorpo = (alturaPx: number): "chama_queimando_p" | "chama_queimando_m" | "chama_queimando_g" => (alturaPx > 260 ? "chama_queimando_g" : alturaPx > 150 ? "chama_queimando_m" : "chama_queimando_p");
export const QUADRO_DA_CHAMA_MS = 110;

/** O quanto as chamas crescem no tique de dano da Brasa: sobem em ~0,3 s (até 1,6x) e voltam ao normal em ~0,2 s. */
export function crescimentoDasChamas(rajadas: Rajada[], t: number): number {
  let f = 1;
  for (const r of rajadas) {
    if (!r.elementos.includes("burn") || r.piscar) continue;
    const d = t - r.t0;
    if (d < 0 || d >= 500) continue;
    f = Math.max(f, d < 300 ? 1 + 0.6 * (d / 300) : 1 + 0.6 * (1 - (d - 300) / 200));
  }
  return f;
}

/** A altura (fração do corpo) de uma brasa no instante `p` (0 a 1) da vida: sai devagar e ACELERA para cima, sempre subindo. */
export const subidaDaBrasa = (p: number, alcance: number): number => alcance * (0.1 * p + 0.9 * p * p);

/** Brasas nascendo na parte de baixo do corpo e subindo acelerando, balançando de lado, diminuindo e apagando em 0,6-1,2 s, até ~1,3x a altura. */
function brasas(n: number, semente: number, t: number): ParticulaDesenhada[] {
  const r: ParticulaDesenhada[] = [];
  for (let i = 0; i < n; i++) {
    const dur = 600 + ruido(semente, i * 11 + 1) * 600;
    const desloc = ruido(semente, i * 11 + 2) * dur;
    const ciclo = Math.floor((t + desloc) / dur);
    const p = ((t + desloc) % dur) / dur;
    const x0 = (ruido(semente, ciclo * 31 + i) - 0.5) * 0.8;
    const y0 = 0.02 + ruido(semente, ciclo * 31 + i + 500) * 0.1;
    const alcance = Math.min(1.3 - y0, 0.8 + ruido(semente, ciclo * 31 + i + 977) * 0.5);
    const fase = ruido(semente, i * 11 + 3) * Math.PI * 2;
    r.push({
      tipo: p < 0.5 ? "brasa_2" : "brasa_1", x: x0 + Math.sin(p * Math.PI * 3 + fase) * 0.04, y: y0 + subidaDaBrasa(p, alcance),
      atras: false, alfa: p > 0.6 ? Math.max(0, (1 - p) / 0.4) : 1, giro: 0,
    });
  }
  return r;
}

/** Línguas de fogo presas na BORDA do corpo, na metade de baixo (mais nos pés e pernas; com muitos acúmulos, uma ou outra no tronco), subindo. */
function chamas(n: number, semente: number, t: number, alturaPx: number, crescimento: number): ParticulaDesenhada[] {
  const tipo = chamaDoCorpo(alturaPx);
  const r: ParticulaDesenhada[] = [];
  for (let i = 0; i < n; i++) {
    const lado = i % 2 === 0 ? -1 : 1;
    const tronco = n >= 6 && i >= n - 2; // as duas últimas, no tronco, só com 8+ acúmulos
    const y = tronco ? 0.32 + ruido(semente, i * 5 + 1) * 0.16 : 0.02 + ruido(semente, i * 5 + 1) * 0.28;
    const meia = 0.36 + 0.07 * (1 - y) + (ruido(semente, i * 5 + 2) - 0.5) * 0.06; // a borda: um pouco mais larga nos pés
    const balanco = Math.sin(t / 650 + ruido(semente, i * 5 + 3) * 6.28) * 0.012;
    const inicial = Math.floor(ruido(semente, i * 5 + 4) * 64);
    r.push({ tipo, x: lado * meia + balanco, y, atras: false, alfa: 1, giro: 0, quadro: inicial + Math.floor(t / QUADRO_DA_CHAMA_MS), escala: crescimento });
  }
  return r;
}

/** Fumaça rala que sobe de vez em quando, só com 6+ acúmulos. */
function fumaca(semente: number, t: number): ParticulaDesenhada[] {
  const r: ParticulaDesenhada[] = [];
  for (let k = 0; k < 2; k++) {
    const per = 2300 + ruido(semente, 800 + k) * 1500, off = ruido(semente, 810 + k) * per;
    const c = Math.floor((t + off) / per), dentro = (t + off) % per;
    const VIDA = 1800;
    if (dentro >= VIDA) continue;
    const p = dentro / VIDA;
    r.push({ tipo: "fumaca_rala", x: (ruido(semente, c * 7 + k + 5) - 0.5) * 0.5 + Math.sin(p * 4 + k) * 0.03, y: 0.72 + p * 0.4, atras: false, alfa: 0.55 * Math.min(1, p / 0.15) * (1 - p), giro: 0, escala: 1 + 0.5 * p });
  }
  return r;
}

/** A Brasa inteira: línguas de fogo na borda, brasas subindo e (6+) a fumaça rala. "Reduzir movimento": 2 chamas e poucas brasas. */
function brasa(b: number, semente: number, t: number, alturaPx: number, reduzido: boolean, crescimento: number): ParticulaDesenhada[] {
  const nivel = nivelDaBrasa(b);
  if (reduzido) return [...chamas(2, semente, 0, alturaPx, 1), ...brasas(3, semente, t)];
  return [...chamas(nivel.chamas, semente, t, alturaPx, crescimento), ...brasas(nivel.brasas, semente + 5, t), ...(nivel.fumaca ? fumaca(semente + 9, t) : [])];
}

const POR_ELEMENTO: Record<Exclude<Elemento, "shock">, SpriteDeParticula[]> = {
  burn: ["brasa_2", "brasa_1", "chama_1", "brasa_2"],
  chill: ["floco_1", "floco_4", "cristal", "floco_2"],
};

/** Rajada rápida de partículas da cor do elemento (ou dos elementos), saindo do corpo e sumindo. A Brasa sobe; as outras saem em todas as direções. */
function rajada(r: Rajada, semente: number, agora: number): ParticulaDesenhada[] {
  const d = agora - r.t0;
  const elementos = r.elementos.filter((e): e is Exclude<Elemento, "shock"> => e !== "shock"); // o Choque vira raios desenhados por código (`raios.ts`)
  if (r.piscar || elementos.length === 0 || d < 0 || d >= (elementos.includes("burn") ? RAJADA_DA_BRASA_MS : RAJADA_ELEMENTAL_MS)) return [];
  const out: ParticulaDesenhada[] = [];
  const N = 12 + 2 * (r.elementos.length - 1);
  for (let i = 0; i < N; i++) {
    const el = elementos[i % elementos.length]!;
    if (el === "burn") { // a rajada da Brasa: brasas dos pés para cima, acelerando (como as do dia a dia, em maior número)
      const p = d / RAJADA_DA_BRASA_MS;
      if (p >= 1) continue;
      const x0 = (ruido(semente, i * 3 + 301) - 0.5) * 0.9, alcance = 0.7 + ruido(semente, i * 3 + 302) * 0.6;
      out.push({ tipo: p < 0.5 ? "brasa_2" : "brasa_1", x: x0 + Math.sin(p * 9 + i) * 0.04, y: 0.04 + subidaDaBrasa(p, alcance), atras: false, alfa: p > 0.6 ? (1 - p) / 0.4 : 1, giro: 0 });
      continue;
    }
    if (d >= RAJADA_ELEMENTAL_MS) continue;
    const p = d / RAJADA_ELEMENTAL_MS, e = 1 - (1 - p) ** 3;
    const sprites = POR_ELEMENTO[el];
    const ang = ruido(semente, i * 3 + 301) * Math.PI * 2;
    const dist = 0.25 + ruido(semente, i * 3 + 302) * 0.5;
    out.push({ tipo: sprites[i % sprites.length]!, x: Math.cos(ang) * dist * e * 0.9, y: 0.5 - Math.sin(ang) * dist * e * 0.6, atras: false, alfa: 1 - p, giro: 0 });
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
  if (a.brasa > 0) r.push(...brasa(a.brasa, semente, t, Math.max(40, alturaPx), reduzido, crescimentoDasChamas(opcoes.rajadas ?? [], t)));
  if (a.gelado > 0) {
    const n = Math.min(3, 1 + a.gelado);
    for (const f of quedaDeFlocos(reduzido ? 1 : n, semente + 29, t)) r.push({ tipo: f.tipo as SpriteDeParticula, x: f.x, y: f.y, atras: false, alfa: f.alfa, giro: 0 });
  }
  if (!reduzido) for (const j of opcoes.rajadas ?? []) r.push(...rajada(j, semente + 41, t));
  return r;
}
