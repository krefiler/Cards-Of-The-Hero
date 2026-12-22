/**
 * Os raios do status Choque, desenhados por código (sem sprites): linhas quebradas que nascem dentro do corpo do inimigo e saem para fora,
 * piscam 2-3 vezes em ~120-180 ms e somem. Tudo é função do tempo e dos acúmulos (sem estado por quadro). As coordenadas são em pixels da arte
 * do inimigo: x a partir do centro do corpo, y para cima a partir da base. Quem desenha põe cada ponto na grade de pixels da arte (linha pixelada).
 */
import { ruido } from "./gelo";
import type { Rajada } from "./particulas";

export interface PontoPx { x: number; y: number }
export interface RaioDesenhado {
  /** O zigue-zague principal (4 a 7 segmentos). */
  tronco: PontoPx[];
  /** O galho curto (2 a 3 segmentos) que sai do meio, em 30% dos raios. */
  ramo: PontoPx[] | null;
  origem: PontoPx;
  /** Clarão pequeno na origem, no primeiro quadro (1 = cheio, 0 = sem). */
  clarao: number;
}
export interface CorpoEmPx { largura: number; altura: number }

export const INTERVALO_MIN_MS = 350; // no máximo 1 raio a cada ~0,35 s, mesmo com muitos acúmulos
export const VIDA_MIN_MS = 120, VIDA_MAX_MS = 180;
export const CLARAO_MS = 45;
export const INTERVALO_REDUZIDO_MS = 2000;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const inteiro = (p: PontoPx): PontoPx => ({ x: Math.round(p.x), y: Math.round(p.y) });

/** A cada quantos ms (em média) nasce um raio: 1 s com 1 acúmulo, caindo até 0,6 s; os intervalos reais vão de 0,6x a 1,4x disso (0,6-1,4 s com 1 acúmulo). */
export const passoDoChoque = (acumulos: number): number => Math.max(600, 1000 - 50 * (Math.max(1, acumulos) - 1));

/** Um zigue-zague de `n` segmentos de `p0` na direção `ang`, com `comprimento` px e desvio lateral aleatório em cada vértice (e `tremor` px a mais por piscada). */
function zigueZague(sem: number, base: number, p0: PontoPx, ang: number, comprimento: number, n: number, tremor: number, blink: number): PontoPx[] {
  const dx = Math.cos(ang), dy = Math.sin(ang), px = -dy, py = dx;
  const out: PontoPx[] = [inteiro(p0)];
  for (let j = 1; j <= n; j++) {
    const ao = (comprimento * j) / n;
    let lat = (ruido(sem, base + j) - 0.5) * 2 * (comprimento / n) * 0.95;
    lat += (ruido(sem + 211 * (blink + 1), base + 50 + j) - 0.5) * 2 * tremor; // os vértices se mexem 1-2 px a cada piscada
    out.push(inteiro({ x: p0.x + dx * ao + px * lat, y: p0.y + dy * ao + py * lat }));
  }
  return out;
}

/** Um raio: nasce em `origem` (ou num ponto aleatório dentro do corpo) e sai para fora, na direção `ang` (ou a que se afasta do centro, com desvio). */
export function gerarRaio(sem: number, corpo: CorpoEmPx, blink: number, fixo?: { origem?: PontoPx; ang?: number }): RaioDesenhado {
  const r = (i: number) => ruido(sem, i);
  const origem = fixo?.origem ?? { x: (r(1) - 0.5) * 0.6 * corpo.largura, y: corpo.altura * (0.2 + 0.6 * r(2)) };
  const dFora = Math.atan2(origem.y - corpo.altura / 2, origem.x);
  const ang = fixo?.ang ?? dFora + (r(3) - 0.5) * 1.6;
  const f = clamp(corpo.altura / 300, 0, 1);
  const comprimento = 25 + 35 * (0.5 * f + 0.5 * r(4)); // 25-60 px, proporcional à altura do corpo
  const n = 4 + Math.floor(r(5) * 4); // 4 a 7 segmentos
  const tremor = blink > 0 ? 1.5 : 0;
  const tronco = zigueZague(sem, 100, origem, ang, comprimento, n, tremor, blink);
  let ramo: PontoPx[] | null = null;
  if (r(6) < 0.3) {
    const m = Math.floor(n / 2), saida = tronco[m]!;
    const lado = r(7) < 0.5 ? -1 : 1;
    ramo = zigueZague(sem, 300, saida, ang + lado * (0.5 + 0.5 * r(8)), comprimento * (0.3 + 0.15 * r(9)), 2 + Math.floor(r(10) * 2), tremor, blink);
  }
  return { tronco, ramo, origem: inteiro(origem), clarao: 0 };
}

/** O quadro do piscar: qual piscada (0,1,2) é a do instante `idade` e se está acesa; `null` se já acabou. Padrão: aceso, apagado, aceso (, apagado, aceso). */
function fasePiscada(idade: number, vida: number, piscadas: number): { blink: number } | null {
  if (idade < 0 || idade >= vida) return null;
  const fatias = 2 * piscadas - 1;
  const i = Math.floor((idade / vida) * fatias);
  return i % 2 === 0 ? { blink: i / 2 } : null;
}

/** Os raios do Choque (e das rajadas com Choque) visíveis no instante `t`. */
export function raiosDoChoque(acumulos: number, semente: number, t: number, corpo: CorpoEmPx, opcoes: { reduzido?: boolean; rajadas?: Rajada[] } = {}): RaioDesenhado[] {
  const out: RaioDesenhado[] = [];
  const reduzido = !!opcoes.reduzido;
  if (acumulos > 0) {
    const S = reduzido ? INTERVALO_REDUZIDO_MS : passoDoChoque(acumulos);
    const kAtual = Math.floor(t / S);
    for (let k = kAtual - 1; k <= kAtual; k++) {
      if (k < 0) continue;
      const sem = Math.floor(semente * 977) + k * 131;
      const te = k * S + ruido(sem, 1) * 0.4 * S; // os intervalos ficam entre 0,6 S e 1,4 S
      const vida = reduzido ? 320 : VIDA_MIN_MS + ruido(sem, 2) * (VIDA_MAX_MS - VIDA_MIN_MS);
      const piscadas = reduzido ? 1 : 2 + (ruido(sem, 3) < 0.5 ? 1 : 0);
      const fase = fasePiscada(t - te, vida, piscadas);
      if (!fase) continue;
      const nRaios = !reduzido && ruido(sem, 4) < 0.25 ? 2 : 1; // às vezes 2
      for (let i = 0; i < nRaios; i++) {
        const raio = gerarRaio(sem * 7 + i * 1013, corpo, reduzido ? 0 : fase.blink);
        out.push({ ...raio, clarao: !reduzido && t - te < CLARAO_MS ? 1 - (t - te) / CLARAO_MS : 0 });
      }
    }
  }
  if (!reduzido) for (const j of opcoes.rajadas ?? []) if (j.elementos.includes("shock")) out.push(...rajadaDeRaios(j, semente, t, corpo));
  return out;
}

/** O Choque consumido (ou uma reação com Choque): 4 a 6 raios ao mesmo tempo, saindo do corpo inteiro, piscando juntos. */
function rajadaDeRaios(j: Rajada, semente: number, t: number, corpo: CorpoEmPx): RaioDesenhado[] {
  const idade = t - j.t0;
  const vida = 180;
  const fase = fasePiscada(idade, vida, 2);
  if (!fase) return [];
  const sem = Math.floor(semente * 313) + Math.floor(j.t0);
  const n = 4 + Math.floor(ruido(sem, 1) * 3);
  const out: RaioDesenhado[] = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + ruido(sem, 20 + i) * 0.7) / n) * Math.PI * 2; // espalhados em volta, de dentro para fora
    const origem = { x: Math.cos(a) * 0.3 * corpo.largura * (0.4 + 0.6 * ruido(sem, 40 + i)), y: corpo.altura * (0.5 + Math.sin(a) * 0.3 * (0.4 + 0.6 * ruido(sem, 60 + i))) };
    const raio = gerarRaio(sem * 11 + i * 17, corpo, fase.blink, { origem, ang: a + (ruido(sem, 80 + i) - 0.5) * 0.5 });
    out.push({ ...raio, clarao: idade < CLARAO_MS ? 1 - idade / CLARAO_MS : 0 });
  }
  return out;
}
