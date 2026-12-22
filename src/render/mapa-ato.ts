/**
 * O mapa novo de cada ato: trilhas carimbadas com pedras ao longo da curva, pegadas por cima do caminho já percorrido e props espalhados nos
 * espaços vazios. Tudo em coordenadas do MUNDO do mapa (sem a rolagem), sorteado pela semente do mapa: o mesmo mapa sai sempre igual.
 */
import { ruido } from "./gelo";

export interface Ponto { x: number; y: number }
export interface Caixa { x: number; y: number; w: number; h: number }

/** Meia largura da estrada (unidades) e o espaçamento entre carimbos (unidades; 10-14 px = 5-7 un.). */
export const MEIA_ESTRADA = 5.5;
/** Distância mínima (unidades; 20 px internos, 40 px numa tela de 1920) entre um prop e a caixa de uma sala. */
export const AFASTAMENTO_DO_PROP = 10;
export const PASSO_MIN = 5, PASSO_MAX = 6.5;

/** O ponto da curva de Bézier (tangentes horizontais) em `t`. */
export function pontoDaCurva(de: Ponto, para: Ponto, t: number): Ponto {
  const dx = (para.x - de.x) / 2;
  const c1 = { x: de.x + dx, y: de.y }, c2 = { x: para.x - dx, y: para.y };
  const u = 1 - t;
  return {
    x: u * u * u * de.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * para.x,
    y: u * u * u * de.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * para.y,
  };
}

/** Pontos da curva espaçados por comprimento de arco (`passo(i)` dá a distância até o próximo), com o ângulo da tangente. */
export function amostrarCurva(de: Ponto, para: Ponto, passo: (i: number) => number): { x: number; y: number; ang: number }[] {
  const N = 200;
  const pts = Array.from({ length: N + 1 }, (_, k) => pontoDaCurva(de, para, k / N));
  const acum = [0];
  for (let k = 1; k <= N; k++) acum.push(acum[k - 1]! + Math.hypot(pts[k]!.x - pts[k - 1]!.x, pts[k]!.y - pts[k - 1]!.y));
  const total = acum[N]!;
  const saida: { x: number; y: number; ang: number }[] = [];
  let d = passo(0) / 2, k = 1, i = 0;
  while (d < total - 1) {
    while (k < N && acum[k]! < d) k++;
    const a = pts[k - 1]!, b = pts[k]!;
    const f = (d - acum[k - 1]!) / Math.max(1e-6, acum[k]! - acum[k - 1]!);
    saida.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, ang: Math.atan2(b.y - a.y, b.x - a.x) });
    d += passo(++i);
  }
  return saida;
}

export interface Pedra { tipo: number; x: number; y: number; rot: number }
export interface Pegada { tipo: 1 | 2; x: number; y: number; rot: number }

/** Quase gaussiana em [-1, 1] (soma de três sorteios): a densidade é maior no centro da estrada. */
const centrado = (s: number, i: number) => (ruido(s, i) + ruido(s, i + 1) + ruido(s, i + 2)) / 1.5 - 1;

/** As pedras da trilha `de` -> `para`: peça sorteada (1 a 8), leve rotação e deslocamento lateral, mais densas no centro. `chave` entra na semente. */
export function pedrasDaTrilha(chave: number, semente: number, de: Ponto, para: Ponto): Pedra[] {
  const s = semente * 7919 + chave * 104729;
  const out: Pedra[] = [];
  const curva = amostrarCurva(de, para, (i) => PASSO_MIN + ruido(s, i * 3) * (PASSO_MAX - PASSO_MIN));
  curva.forEach((p, i) => {
    const n = 3 + (ruido(s, i * 3 + 1) < 0.5 ? 1 : 0); // 3-4 pedras por carimbo, em deslocamentos diferentes (mais no centro)
    for (let j = 0; j < n; j++) {
      const lado = centrado(s, 1000 + i * 17 + j * 5) * MEIA_ESTRADA;
      const nx = -Math.sin(p.ang), ny = Math.cos(p.ang);
      const along = (ruido(s, 2000 + i * 17 + j) - 0.5) * PASSO_MAX;
      out.push({
        tipo: 1 + Math.floor(ruido(s, 3000 + i * 17 + j) * 8),
        x: p.x + nx * lado + Math.cos(p.ang) * along, y: p.y + ny * lado + Math.sin(p.ang) * along,
        rot: (ruido(s, 4000 + i * 17 + j) - 0.5) * (Math.PI / 6), // ±15°
      });
    }
  });
  return out;
}

/** As pegadas do caminho percorrido: alternadas (pé esquerdo/direito), ao longo da curva, viradas para onde ela vai. */
export function pegadasDaTrilha(chave: number, semente: number, de: Ponto, para: Ponto): Pegada[] {
  const s = semente * 6151 + chave * 15731;
  return amostrarCurva(de, para, () => 7).map((p, i) => {
    const lado = i % 2 === 0 ? -1 : 1;
    return {
      tipo: (i % 2 === 0 ? 1 : 2) as 1 | 2,
      x: p.x - Math.sin(p.ang) * lado * 2 + (ruido(s, i) - 0.5), y: p.y + Math.cos(p.ang) * lado * 2 + (ruido(s, i + 500) - 0.5),
      rot: p.ang + Math.PI / 2 + (ruido(s, i + 900) - 0.5) * 0.25,
    };
  });
}

export type TipoDeProp = "carroca_quebrada" | "rocha_grande" | "rocha_pequena_1" | "rocha_pequena_2" | "toco_arvore" | "estatua_caida" | "coluna_quebrada" | "arbusto_flores" | "cogumelos" | "placa_caminho";
/** Tamanho (largura, altura) em pixels da arte; na tela, 1 px da arte = 1/UNIT unidade. */
export const TAMANHO_DO_PROP: Record<TipoDeProp, [number, number]> = {
  carroca_quebrada: [88, 64], rocha_grande: [80, 60], rocha_pequena_1: [36, 32], rocha_pequena_2: [36, 32], toco_arvore: [48, 48],
  estatua_caida: [96, 64], coluna_quebrada: [48, 72], arbusto_flores: [56, 40], cogumelos: [36, 32], placa_caminho: [48, 56],
};
export const TIPOS_DE_PROP = Object.keys(TAMANHO_DO_PROP) as TipoDeProp[];

export interface Prop { tipo: TipoDeProp; /** O pé (centro da base). */ x: number; y: number }
export const caixaDoProp = (p: Prop, unid: number): Caixa => {
  const [w, h] = TAMANHO_DO_PROP[p.tipo];
  return { x: p.x - w / unid / 2, y: p.y - h / unid, w: w / unid, h: h / unid };
};

const cruza = (a: Caixa, b: Caixa, m = 0) => a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;

/**
 * De 15 a 25 props sorteados pela semente nos espaços vazios: sem cruzar marcos (`proibidas`), trilhas (`trilhas`, pontos da estrada com a
 * meia largura) nem uns aos outros, dentro de `area` (que deixa de fora a faixa do título e a da legenda). Devolvidos por y (o de baixo vai na frente).
 */
export function propsDoMapa(semente: number, unid: number, area: Caixa, proibidas: Caixa[], trilhas: Ponto[]): Prop[] {
  const alvo = 15 + Math.floor(ruido(semente, 1) * 11);
  const out: Prop[] = [];
  for (let tentativa = 0; tentativa < 2500 && out.length < alvo; tentativa++) {
    const tipo = TIPOS_DE_PROP[Math.floor(ruido(semente, 10 + tentativa * 4) * TIPOS_DE_PROP.length)]!;
    const [w, h] = TAMANHO_DO_PROP[tipo];
    const cw = w / unid, ch = h / unid;
    const x = area.x + cw / 2 + ruido(semente, 11 + tentativa * 4) * (area.w - cw);
    const y = area.y + ch + ruido(semente, 12 + tentativa * 4) * (area.h - ch);
    const prop: Prop = { tipo, x, y };
    const c = caixaDoProp(prop, unid);
    if (proibidas.some((r) => cruza(c, r, 3))) continue;
    const m = MEIA_ESTRADA + 2;
    if (trilhas.some((t) => t.x > c.x - m && t.x < c.x + c.w + m && t.y > c.y - m && t.y < c.y + c.h + m)) continue;
    if (out.some((o) => cruza(c, caixaDoProp(o, unid), 2))) continue;
    out.push(prop);
  }
  return out.sort((a, b) => a.y - b.y);
}

export interface SalaDoMapa { floor: number; index: number; type: string; next: number[] }

/**
 * A variação (1, 2 ou 3) do marco de cada sala de combate, sorteada pela semente e sem repetir a de uma vizinha: outra sala do mesmo andar ou
 * uma sala ligada por caminho (para a frente ou para trás). Quando as três já estão nas vizinhas (muitas salas de combate no andar), escolhe a menos repetida.
 * A chave é `andar:índice`.
 */
export function variacoesDeCombate(salas: SalaDoMapa[][], semente: number): Map<string, 1 | 2 | 3> {
  const out = new Map<string, 1 | 2 | 3>();
  const vizinhas = new Map<string, string[]>();
  const liga = (a: string, b: string) => { vizinhas.set(a, [...(vizinhas.get(a) ?? []), b]); vizinhas.set(b, [...(vizinhas.get(b) ?? []), a]); };
  for (const fl of salas) for (const n of fl) {
    for (const o of fl) if (o.index > n.index) liga(`${n.floor}:${n.index}`, `${o.floor}:${o.index}`);
    for (const j of n.next) liga(`${n.floor}:${n.index}`, `${n.floor + 1}:${j}`);
  }
  for (const fl of salas) for (const n of fl) {
    if (n.type !== "combat") continue;
    const k = `${n.floor}:${n.index}`;
    const uso = [0, 0, 0];
    for (const v of vizinhas.get(k) ?? []) { const x = out.get(v); if (x) uso[x - 1]!++; }
    const menor = Math.min(...uso);
    const livres = [1, 2, 3].filter((v) => uso[v - 1] === menor);
    out.set(k, livres[Math.floor(ruido(semente, 7000 + n.floor * 31 + n.index) * livres.length)]! as 1 | 2 | 3);
  }
  return out;
}
