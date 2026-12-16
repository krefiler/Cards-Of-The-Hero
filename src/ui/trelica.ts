// Treliça da árvore de talentos: a geometria (puro, sem canvas) dos sulcos, losangos e caminhos de luz de cada coluna.
// Em cada coluna há o eixo (do andar 1 ao 7) e, entre os andares 2 e 6, diagonais ligando cada nó ao eixo nos pontos de cima e de
// baixo (um X entre andares) com um losango em cada cruzamento. O tronco liga às 3 colunas por um caminho em degrau (cantos chanfrados).
import { talentsOf, treeOf, type Content, type Profile, type TalentDef } from "../engine";
import { ARV_BARRA_Y, ARV_LADO, arvCentroY, type Rect } from "./layout";
import { COR_DO_TRONCO, corDoRamo, estadoVisual } from "./arvore";

export interface Pt { x: number; y: number }
export type EstadoLigacao = "apagado" | "disponivel" | "aprendido";
export interface Peca { pts: Pt[]; estado: EstadoLigacao; cor: string }
export interface Losango { x: number; y: number; estado: EstadoLigacao; cor: string }
/** Um caminho aceso por onde correm os pulsos de luz (do tronco para cima). */
export interface Fluxo { pts: Pt[]; cor: string }
export interface Trelica {
  pecas: Peca[];
  losangos: Losango[];
  fluxos: Fluxo[];
  /** Por coluna com caminho aceso: o eixo e até onde ele está aceso (para as faíscas soltas). */
  faiscas: { x: number; yBase: number; yTopo: number; cor: string }[];
  /** Muda quando a treliça (o que está aceso) muda: serve de chave do cache das camadas estáticas. */
  assinatura: string;
}

/** Os pontos y do eixo, de baixo para cima: 0 = barra do tronco, 1 = andar 1, 2..7 = meio entre o andar i-1 e i, 8 = andar 7. */
export function pontosDoEixo(): number[] {
  const ys = [ARV_BARRA_Y, arvCentroY(1)];
  for (let f = 2; f <= 7; f++) ys.push((arvCentroY(f - 1) + arvCentroY(f)) / 2);
  ys.push(arvCentroY(7));
  return ys;
}

/** Índice (em `pontosDoEixo`) até onde o eixo vai para alcançar o nó do andar `f`. */
export const topoDoEixo = (f: number): number => (f >= 7 ? 8 : f);

/** Corta os cantos (retos) da linha quebrada em chanfros de `corte` unidades (as "curvas em degrau"). */
export function chanfrar(pts: readonly Pt[], corte: number): Pt[] {
  if (pts.length < 3) return pts.map((p) => ({ ...p }));
  const out: Pt[] = [{ ...pts[0]! }];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1]!, b = pts[i]!, c = pts[i + 1]!;
    const la = Math.hypot(b.x - a.x, b.y - a.y), lc = Math.hypot(c.x - b.x, c.y - b.y);
    const k = Math.min(corte, la / 2, lc / 2);
    out.push({ x: b.x + ((a.x - b.x) / la) * k, y: b.y + ((a.y - b.y) / la) * k });
    out.push({ x: b.x + ((c.x - b.x) / lc) * k, y: b.y + ((c.y - b.y) / lc) * k });
  }
  out.push({ ...pts[pts.length - 1]! });
  return out;
}

/** Tira os pontos repetidos em sequência (segmentos de tamanho zero). */
function dedup(pts: Pt[]): Pt[] {
  return pts.filter((p, i) => i === 0 || p.x !== pts[i - 1]!.x || p.y !== pts[i - 1]!.y);
}

export function comprimento(pts: readonly Pt[]): number {
  let n = 0;
  for (let i = 1; i < pts.length; i++) n += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
  return n;
}

/** O ponto a `d` unidades do começo da linha quebrada (limitado às pontas). */
export function pontoEm(pts: readonly Pt[], d: number): Pt {
  let resta = Math.max(0, d);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!, l = Math.hypot(b.x - a.x, b.y - a.y);
    if (resta <= l || i === pts.length - 1) { const t = l === 0 ? 0 : Math.min(1, resta / l); return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }
    resta -= l;
  }
  return { ...pts[0]! };
}

export function construirTrelica(content: Content, profile: Profile, character: string, nodes: readonly Rect[], colunas: readonly number[]): Trelica {
  const tree = treeOf(content, character);
  const talentos = talentsOf(content, character);
  const pecas: Peca[] = [], losangos: Losango[] = [], fluxos: Fluxo[] = [], faiscas: Trelica["faiscas"] = [];
  const ys = pontosDoEixo();
  const base = ys[0]!;
  const centro = (i: number): Pt => ({ x: nodes[i]!.x + nodes[i]!.w / 2, y: nodes[i]!.y + nodes[i]!.h / 2 });
  const estados = talentos.map((t) => estadoVisual(content, profile, character, t));
  const troncos = talentos.map((t, i) => ({ t, i })).filter(({ t }) => t.branch === "tronco");
  const assinatura: string[] = [];
  const meio = colunas.length > 0 ? (colunas[0]! + colunas[colunas.length - 1]!) / 2 : 0;
  tree?.branches.forEach((b, c) => {
    const x = colunas[c]!;
    const cor = corDoRamo(content, character, b.id);
    const doRamo = talentos.map((t, i) => ({ t, i })).filter(({ t }) => t.branch === b.id);
    const aprendidos = doRamo.filter(({ i }) => estados[i] === "aprendido");
    const disponiveis = doRamo.filter(({ i }) => estados[i] === "disponivel");
    const h = Math.max(0, ...aprendidos.map(({ t }) => t.floor ?? 0));
    const topoAceso = h > 0 ? topoDoEixo(h) : 0;
    const topoDisp = Math.max(topoAceso, ...disponiveis.map(({ t }) => topoDoEixo(t.floor ?? 1)));
    assinatura.push(`${b.id}:${h}:${topoDisp}:${doRamo.map(({ i }) => estados[i]![0]).join("")}`);
    // O eixo, em pedaços (cada pedaço entre dois pontos do eixo).
    for (let k = 1; k < ys.length - 1; k++) {
      const estado: EstadoLigacao = k < topoAceso ? "aprendido" : k < topoDisp ? "disponivel" : "apagado";
      pecas.push({ pts: [{ x, y: ys[k]! }, { x, y: ys[k + 1]! }], estado, cor });
    }
    // Os losangos dos cruzamentos (entre os andares).
    for (let k = 2; k <= 7; k++) losangos.push({ x, y: ys[k]!, estado: k <= topoAceso ? "aprendido" : k <= topoDisp ? "disponivel" : "apagado", cor });
    // As diagonais de cada nó dos andares 2 a 6 ao eixo, abaixo e acima (o X entre andares).
    for (const { t, i } of doRamo) {
      const f = t.floor ?? 0;
      if (f < 2 || f > 6) continue;
      const n = centro(i);
      const estadoBaixo: EstadoLigacao = estados[i] === "aprendido" ? "aprendido" : estados[i] === "disponivel" ? "disponivel" : "apagado";
      pecas.push({ pts: [n, { x, y: ys[f]! }], estado: estadoBaixo, cor });
      pecas.push({ pts: [n, { x, y: ys[f + 1]! }], estado: "apagado", cor });
      if (estados[i] === "aprendido") fluxos.push({ pts: [{ x, y: ys[f]! }, n], cor });
    }
    // Da junção do tronco (o centro da barra) até o andar 1 do ramo, em degrau: acende com o ramo, mesmo sem ponto no tronco.
    const junta = { x: meio, y: base };
    const sobe = dedup([junta, { x, y: base }, { x, y: ys[1]! }]);
    const caminho = chanfrar(sobe, 5);
    const estadoSobe: EstadoLigacao = topoAceso >= 1 ? "aprendido" : topoDisp >= 1 ? "disponivel" : "apagado";
    pecas.push({ pts: caminho, estado: estadoSobe, cor });
    if (topoAceso >= 1) {
      fluxos.push({ pts: [...caminho, ...(topoAceso > 1 ? [{ x, y: ys[topoAceso]! }] : [])], cor });
      faiscas.push({ x, yBase: base, yTopo: ys[topoAceso]!, cor });
    }
  });
  // O tronco: do centro de cada nó até a junção; aceso quando o nó do tronco foi aprendido (na cor do tronco).
  for (const { i } of troncos) {
    const t0 = centro(i);
    const caminho = chanfrar(dedup([t0, { x: t0.x, y: base }, { x: meio, y: base }]), 5);
    const dono = estados[i] === "aprendido";
    pecas.push({ pts: caminho, estado: dono ? "aprendido" : "apagado", cor: COR_DO_TRONCO });
    if (dono) fluxos.push({ pts: caminho, cor: COR_DO_TRONCO });
  }
  return { pecas, losangos, fluxos, faiscas, assinatura: assinatura.join("|") + "#" + troncos.map(({ i }) => estados[i]![0]).join("") };
}

export type { TalentDef };
