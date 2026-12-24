// Geometria da tela. Funções puras, sem DOM.
//
// Duas medidas convivem: o canvas tem resolução interna de 960x540 pixels (INTERNAL_W x INTERNAL_H), e o
// desenho e os cliques usam uma grade de 480x270 "unidades de tela" (W x H), em que 1 unidade = 2 pixels
// internos. Texto, sombras e posições são arredondados para meia unidade, ou seja, para pixels internos inteiros.

import { SPRITES, SPRITES_ALIADOS, SPRITES_INIMIGOS } from "../render/catalogo";

/** Resolução interna do canvas (16:9). */
export const INTERNAL_W = 960;
export const INTERNAL_H = 540;
/** Pixels internos por unidade de tela. */
export const UNIT = 2;

export const W = INTERNAL_W / UNIT;
export const H = INTERNAL_H / UNIT;

export interface Rect { x: number; y: number; w: number; h: number }

/** A carta montada tem 132x184 pixels internos = 66x92 unidades. */
export const CARD_W = 66;
export const CARD_H = 92;
/** As cartas da mão são desenhadas a 80% (a ampliada, ao passar o mouse ou tocar, volta ao tamanho cheio e mais): a mão cabe inteira na tela. */
export const HAND_ESCALA = 0.8;
/** A carta de combate (moldura_carta.png) tem 106x155 pixels internos = 53x77,5 unidades: 1 pixel por pixel, sem leque. */
export const CARD_COMBATE_W = 53;
export const CARD_COMBATE_H = 77.5;
export const HAND_CARD_W = CARD_COMBATE_W;
export const HAND_CARD_H = CARD_COMBATE_H;
/** Espaço entre as cartas da mão (12 px) e quanto a carta erguida da mão cresce (1,3x). */
export const HAND_GAP = 6;
export const PREVIEW_ESCALA = 1.3;
/** A mão fica inteira na tela, encostada embaixo (só a margem de 1 unidade), e cobre um pouco do piso. */
export const HAND_Y = 179.5;
/** (Em desuso) y dos contadores de classe: agora no andar da barra do herói. */
export const INDICADOR_Y = 19;
export const HAND_CENTER_X = 235;
export const HAND_MAX_W = 325;

/**
 * CHÃO ÚNICO. Herói, aliados e inimigos apoiam os pés (a âncora 80,152 das folhas) numa mesma linha de chão. A linha fica em y = 150
 * (300 pixels internos de 540; as barras de vida e os status ficam logo abaixo e terminam acima da mão, que começa em 178).
 * Quem está na "fileira de trás" (aliados e inimigos nas posições pares, contando de 1) tem os pés `PROFUNDIDADE` unidades acima
 * do chão, escala `ESCALA_TRAS` (90%) e é desenhado antes, um pouco escurecido. O céu/parede fica acima da linha e o piso abaixo dela.
 */
export const CHAO_Y = 173.5;
export const PROFUNDIDADE = 13;
export const ESCALA_TRAS = 0.9;

/** O herói: perto da borda esquerda. Os pés (o chão) ficam em `HERO.y + HERO.h - 2` = `CHAO_Y`. */
export const HERO_CX = 86;
/** Embaixo dos pés: a barra de vida (4 de altura) a 2 unidades, o número a 8 e a 1ª fileira de ícones de status a 16 (termina em 27, antes da mão, que começa em 178). */
export const STATUS_DY = 16;

/**
 * Os "andares" do alto da tela (de cima para baixo): poções e menu (y 2 a 18, canto direito); a barra de vida de cada unidade, com o
 * número dentro (y 19 a 28); a fileira de ícones de status dela (y 29 a 40); a intenção dos inimigos, numa linha só para todos
 * (y 41 a 52); e só então as cabeças. O chão (y 196) é só dos corpos; o selo dos aliados fica logo abaixo dos pés.
 */
export const BARRA_Y = 23.5;
export const BARRA_H = 11.5;
/** Barra de vida do herói (80, 45, 132x23 px) e a do inimigo (141x23 px, y 47), em unidades. */
export const BARRA_HEROI: Rect = { x: 40, y: 22.5, w: 66, h: 11.5 };
export const BARRA_INIMIGO_W = 70.5;
/** Fileira de ícones de status: sob a barra do herói e sob o selo de intenção dos inimigos. */
export const CHIPS_Y = 54;
export const CHIPS_Y_HEROI = 36.5;
/** Selo de intenção (61x26 px) logo abaixo da barra do inimigo (y 79 px). */
export const INTENCAO_Y = 39.5;
export const INTENCAO_H = 13;
export const INTENCAO_W = 30.5;
/** Onde começa o contador de classe (Almas, Fúria, Sombra, luas, frascos): ao lado da barra do herói, no andar da barra. */
export const CONTADOR = { x: 127.5, y: 21.5 };
/** Onde o espaço reservado ao contador acaba (o mais largo, a Sombra, cabe): as barras dos inimigos começam depois daqui. */
export const CONTADOR_FIM = 0;
export const HERO: Rect = { x: HERO_CX - 32, y: CHAO_Y + 2 - 102, w: 64, h: 102 };
/**
 * A caixa do corpo visível do herói (hover e dica): do alto do sprite parado até os pés, medida na folha como a dos inimigos. `sprite` é o
 * `spriteAnimado` do personagem; sem medida (ou sem arte), vale a caixa padrão `HERO`.
 */
export function heroiRect(sprite?: string): Rect {
  const c = sprite !== undefined ? SPRITES[sprite] : undefined;
  if (!c?.corpoPx) return HERO;
  const [esq, dir, alt] = c.corpoPx;
  const k = (c.escalaDesenho ?? ESCALA_BASE) / UNIT;
  const meio = (v: number) => Math.round(v * UNIT) / UNIT;
  const top = meio(alt * k);
  return { x: meio(HERO_CX - esq * k), y: meio(CHAO_Y - top), w: meio((esq + dir) * k), h: top };
}
/** Encerrar turno: pequeno, no canto inferior direito, acima das pilhas. */
export const END_TURN: Rect = { x: 397.5, y: 209.5, w: 74.5, h: 20 };
/** Pilhas: montinhos de carta nos cantos de baixo (compra à esquerda, descarte à direita); o exaurido, um ícone menor junto do descarte. */
export const DRAW_PILE: Rect = { x: 10, y: 239.5, w: 36, h: 16 };
export const DISCARD_PILE: Rect = { x: 419, y: 238, w: 20, h: 19 };
export const EXHAUST_PILE: Rect = { x: 445, y: 238, w: 25.5, h: 19 };
/** A energia: orbe ao lado da mão, acima da pilha de compra. O ouro fica logo acima dela. */
export const ENERGY_ORB = { cx: 33.5, cy: 221.5, r: 13 };
export const OURO_POS = { x: 11.5, y: 193.5 };

/** Onde um personagem do campo está: centro e pé (chão) em unidades, escala relativa e fileira. */
export interface Lugar {
  cx: number;
  feet: number;
  escala: number;
  fileira: "tras" | "frente";
}

/**
 * Inimigos: do meio da tela para a direita (de x = 244 a 476, o lado direito começa em ~50%), espaçados por igual. Com 4 ou mais,
 * as posições pares (contando de 1) ficam atrás (pés 13 unidades acima, 90%) e o espaçamento encolhe para caber 5.
 */
export const ENEMY_ZONA = { x0: 253, x1: 476 };
export const ENEMY_W = 72;
export const ENEMY_H = 92;
/** A partir de quantos inimigos entra a segunda profundidade. */
export const INIMIGOS_EM_DUAS_FILEIRAS = 3;
/** Com 3 ou mais inimigos a zona se abre: de x 360 a 940 px, com a fileira de trás de verdade (pés 26 px acima, 90%), alternando frente e trás. */
export const ENEMY_ZONA_MULTI = { x0: 180, x1: 470 };
/** Quanto, no máximo, dois corpos vizinhos se sobrepõem (fração da largura do menor). */
export const SOBREPOSICAO_MAXIMA = 0.25;

/** Largura (unidades) do corpo do inimigo `defId`: a do sprite na escala única, ou a da caixa. */
function larguraDoInimigo(defId: string | undefined): number {
  const arte = defId !== undefined ? SPRITES_INIMIGOS[defId] : undefined;
  return arte ? Math.round((arte.largura * (arte.escalaDesenho ?? ESCALA_BASE) * arte.escala) / UNIT) : ENEMY_W;
}

const MARGEM_DIREITA = 6;
/** Com sprites largos que não cabem na zona dos inimigos, ela se abre para a esquerda (sobre a faixa dos aliados) até aqui. */
const ZONA_LARGA_X0 = 180;

/**
 * Posição do centro do inimigo `index` quando são menos de 4 e os sprites são largos: os corpos ficam lado a lado, com folgas iguais
 * (negativas se não cabem: aí se sobrepõem o mínimo). Null se a distribuição normal (partes iguais da zona) já os separa.
 */
function centroPorLargura(index: number, ids: (string | undefined)[]): number | null {
  const n = ids.length;
  const larg = ids.map(larguraDoInimigo);
  const zona = ENEMY_ZONA.x1 - ENEMY_ZONA.x0;
  const zonaLarga = ENEMY_ZONA.x1 - ZONA_LARGA_X0;
  if (n === 1) return null; // sozinho: no centro da zona (x 729 px), chefe ou não
  const normal = (i: number) => ENEMY_ZONA.x0 + ((i + 0.5) * zona) / n;
  let separa = true;
  for (let i = 0; i + 1 < n; i++) if (normal(i + 1) - normal(i) < (larg[i]! + larg[i + 1]!) / 2 + 2) separa = false;
  if (separa) return null;
  const soma = larg.reduce((a, b) => a + b, 0);
  const x0 = soma > zona ? ZONA_LARGA_X0 : ENEMY_ZONA.x0;
  const folga = ((soma > zona ? zonaLarga : zona) - soma) / (n - 1);
  let x = x0;
  for (let i = 0; i < index; i++) x += larg[i]! + folga;
  return x + larg[index]! / 2;
}

/** `ids`: os `defId` de todos os inimigos, para espaçar os sprites largos (sem ele, partes iguais da zona). */
/**
 * Os centros dos `n` inimigos (3 ou mais) na zona aberta, da esquerda para a direita, alternando frente e trás (os ímpares, contando de 0, vão atrás,
 * a 90%). Cada par vizinho se sobrepõe no máximo 25% da largura do menor; a folga que sobra na zona é repartida igualmente. Se nem assim cabem, os
 * corpos se apertam em proporção.
 */
function centrosEmFileiras(n: number, ids?: (string | undefined)[]): number[] {
  const w = Array.from({ length: n }, (_, i) => larguraDoInimigo(ids?.[i]) * (i % 2 === 1 ? ESCALA_TRAS : 1));
  const minimo = (i: number, j: number) => (w[i]! + w[j]!) / 2 - SOBREPOSICAO_MAXIMA * Math.min(w[i]!, w[j]!);
  const d: number[] = [];
  for (let i = 0; i + 1 < n; i++) {
    let di = minimo(i, i + 1);
    if (i > 0) di = Math.max(di, minimo(i - 1, i + 1) - d[i - 1]!); // o vizinho do mesmo lado (mesma fileira) também não passa de 25%
    d.push(di);
  }
  const zona = ENEMY_ZONA_MULTI.x1 - ENEMY_ZONA_MULTI.x0;
  const util = zona - w[0]! / 2 - w[n - 1]! / 2;
  const soma = d.reduce((a, b) => a + b, 0);
  const k = soma > util ? util / soma : 1;
  const extra = soma > util ? 0 : (util - soma) / (n - 1);
  let x = ENEMY_ZONA_MULTI.x0 + w[0]! / 2;
  const cs = [x];
  for (let i = 0; i + 1 < n; i++) { x += d[i]! * k + extra; cs.push(x); }
  return cs;
}

/** `ids`: os `defId` de todos os inimigos, para espaçar os sprites largos (sem ele, partes iguais da zona). */
export function enemyPlace(index: number, total = 3, ids?: (string | undefined)[]): Lugar {
  const n = Math.max(1, total);
  if (n >= INIMIGOS_EM_DUAS_FILEIRAS) {
    const tras = index % 2 === 1;
    return { cx: centrosEmFileiras(n, ids !== undefined && ids.length === n ? ids : undefined)[index]!, feet: tras ? CHAO_Y - PROFUNDIDADE : CHAO_Y, escala: tras ? ESCALA_TRAS : 1, fileira: tras ? "tras" : "frente" };
  }
  const porLargura = ids !== undefined && ids.length === n ? centroPorLargura(index, ids) : null;
  if (porLargura !== null) return { cx: porLargura, feet: CHAO_Y, escala: 1, fileira: "frente" };
  const largura = ENEMY_ZONA.x1 - ENEMY_ZONA.x0;
  return { cx: ENEMY_ZONA.x0 + ((index + 0.5) * largura) / n, feet: CHAO_Y, escala: 1, fileira: "frente" };
}

/** Extensão do corpo visível à esquerda e à direita do centro do inimigo, na tela (unidades), já espelhada; null sem a medida. */
function extensaoDoCorpo(arte: NonNullable<(typeof SPRITES_INIMIGOS)[string]>, escalaDoLugar: number): { esq: number; dir: number } | null {
  if (!arte.corpoPx) return null;
  const k = ((arte.escalaDesenho ?? ESCALA_BASE) * escalaDoLugar * arte.escala) / UNIT;
  const [e, d] = arte.corpoPx;
  return arte.espelhar ? { esq: d * k, dir: e * k } : { esq: e * k, dir: d * k };
}

/**
 * Caixa do inimigo `index` (de `total`): o corpo, do alto até 2 unidades abaixo dos pés. Com arte, fica centrada no corpo visível (que
 * nem sempre é simétrico em volta da âncora: espada, cauda), não no centro do quadro.
 */
export function enemyRect(index: number, total = 3, defId?: string, ids?: (string | undefined)[]): Rect {
  const p = enemyPlace(index, total, ids);
  const arte = defId !== undefined ? SPRITES_INIMIGOS[defId] : undefined;
  if (arte) {
    // Com arte: o corpo visível (do topo até a base, que sobe do chão para quem voa), na escala única do jogo.
    const k = ((arte.escalaDesenho ?? ESCALA_BASE) * p.escala * arte.escala) / UNIT;
    const meio = (v: number) => Math.round(v * UNIT) / UNIT; // em pixels internos inteiros (meias unidades): os pés podem cair em meia unidade
    const w = meio(arte.largura * k), topo = meio(arte.altura * k), base = meio(arte.baixo * k);
    const ext = extensaoDoCorpo(arte, p.escala);
    const centro = p.cx + (ext ? (ext.dir - ext.esq) / 2 : 0);
    return { x: meio(centro - w / 2), y: meio(p.feet - topo), w, h: topo - base };
  }
  const w = Math.round(ENEMY_W * p.escala), h = Math.round(ENEMY_H * p.escala);
  return { x: Math.round(p.cx - w / 2), y: Math.round(p.feet + 2 - h), w, h };
}

/** Folga (unidades) em volta do corpo na área de clique: 8 pixels internos. */
export const FOLGA_DO_CLIQUE = 4;

/** Largura mínima da barra do inimigo quando falta espaço (90 px). */
export const BARRA_INIMIGO_MIN = 45;

/**
 * Onde ficam a barra de vida, o selo de intenção e a fileira de status do inimigo `index`. Normal: a barra centrada nele (141 px; encurta até 90 px se
 * o vizinho está perto), o selo logo abaixo e os status abaixo do selo; sem espaço nem para a barra mínima, o selo vai ao lado da barra. Chefe
 * (`intencaoAoLado`): barra e selo à esquerda do corpo, na altura do peito, sempre legíveis (o sprite pode passar atrás do HUD do topo).
 */
export function hudDoInimigo(index: number, total = 3, defId?: string, ids?: (string | undefined)[]): { barra: Rect; selo: Rect; chipsY: number; cx: number } {
  const p = enemyPlace(index, total, ids);
  const arte = defId !== undefined ? SPRITES_INIMIGOS[defId] : undefined;
  const meio = (v: number) => Math.round(v * UNIT) / UNIT;
  if (arte?.intencaoAoLado) {
    const r = enemyRect(index, total, defId, ids);
    const ext = extensaoDoCorpo(arte, p.escala);
    const esq = Math.min(r.x, ext ? p.cx - ext.esq : r.x);
    const bw = BARRA_INIMIGO_W, x = meio(Math.max(2, esq - bw - 4));
    const y = meio(Math.max(BARRA_Y, r.y + 0.3 * r.h)); // na altura do peito
    const barra = { x, y, w: bw, h: BARRA_H };
    const selo = { x: meio(x + (bw - INTENCAO_W) / 2), y: y + BARRA_H + 1.5, w: INTENCAO_W, h: INTENCAO_H };
    return { barra, selo, chipsY: selo.y + selo.h + 2, cx: x + bw / 2 };
  }
  let espaco = Infinity;
  for (let k = 0; k < total; k++) if (k !== index) espaco = Math.min(espaco, Math.abs(enemyPlace(k, total, ids).cx - p.cx));
  const bw = meio(Math.min(BARRA_INIMIGO_W, Math.max(BARRA_INIMIGO_MIN, espaco - 1)));
  const barra = { x: meio(p.cx - bw / 2), y: BARRA_Y, w: bw, h: (BARRA_H * bw) / BARRA_INIMIGO_W };
  if (espaco - 1 < BARRA_INIMIGO_MIN + 1) { // sem espaço para a barra e o selo empilhados: o selo vai ao lado da barra
    const x = Math.min(W - 2 - INTENCAO_W, barra.x + barra.w + 1);
    return { barra, selo: { x, y: barra.y + (barra.h - INTENCAO_H) / 2, w: INTENCAO_W, h: INTENCAO_H }, chipsY: barra.y + barra.h + 2, cx: p.cx };
  }
  return { barra, selo: { x: Math.min(W - 2 - INTENCAO_W, Math.max(2, p.cx - INTENCAO_W / 2)), y: INTENCAO_Y, w: INTENCAO_W, h: INTENCAO_H }, chipsY: CHIPS_Y, cx: p.cx };
}

/** Barra de vida do inimigo `index`. */
export function barraDoInimigoRect(index: number, total = 3, ids?: (string | undefined)[], defId?: string): Rect {
  return hudDoInimigo(index, total, defId, ids).barra;
}

/**
 * As áreas de clique do inimigo `index`: o corpo visível (o maior entre a caixa e o que o sprite realmente cobre) com 8 px de folga, e a barra
 * de vida e o selo de intenção dele (sempre acima da cabeça, na linha fixa do alto).
 */
export function enemyHit(index: number, total = 3, defId?: string, ids?: (string | undefined)[]): { corpo: Rect; extras: Rect[] } {
  const r = enemyRect(index, total, defId, ids);
  const p = enemyPlace(index, total, ids);
  const arte = defId !== undefined ? SPRITES_INIMIGOS[defId] : undefined;
  const ext = arte ? extensaoDoCorpo(arte, p.escala) : null;
  const x0 = Math.min(r.x, ext ? p.cx - ext.esq : r.x), x1 = Math.max(r.x + r.w, ext ? p.cx + ext.dir : r.x + r.w);
  const f = FOLGA_DO_CLIQUE;
  const corpo = { x: x0 - f, y: r.y - f, w: x1 - x0 + 2 * f, h: r.h + 2 * f };
  const hud = hudDoInimigo(index, total, defId, ids);
  return { corpo, extras: [hud.barra, hud.selo] };
}

/**
 * Aliados: em linha logo à frente do herói (à direita dele), até ~45% da largura, alternando duas profundidades: as posições ímpares
 * (1ª, 3ª...) ficam na frente (pés no chão, escala 100%); as pares, atrás (pés 13 unidades acima, 90%, escurecidas). A de trás é
 * desenhada primeiro. O espaçamento encolhe para caber 7.
 */
/** Pixels internos por pixel da arte, na fileira da frente, para TODOS (herói, aliados e inimigos: as folhas são 160x160 com âncora 80,152). */
export const ESCALA_BASE = 2;
/** Largura e altura (em unidades) das formas simples dos aliados sem arte, no desenho-base (que é ampliado). */
export const ALLY_FORMA_W = 23;
export const ALLY_FORMA_H = 38;
/** Quanto o desenho-base da forma simples é ampliado na fileira da frente. */
export const ALLY_FORMA_ESCALA = 2.5;
/** Altura (em pixels da arte = unidades a 2x) usada para a área de um aliado sem arte ou desconhecido. */
export const ALLY_ALTURA_FORMA = 56;
export const ALLY_ZONA = { x0: 130, x1: 216 };
export const ALLY_PASSO_MAX = 40;
/** A partir de quantos aliados o campo passa para duas fileiras (a de trás deslocada meio passo) e a escala encolhe. */
export const ALLY_CAMPO_NORMAL = 5;
/** Com 5 ou mais aliados a zona vai até 58% da largura da tela, deixando ao menos 120 px (60 unidades) livres antes do inimigo mais à esquerda. */
export const ALLY_ZONA_PCT = 0.62;
export const ALLY_FOLGA_INIMIGO = 44;
/** Escala do sprite (e dos efeitos presos a ele) por quantidade de aliados: até 4 = 1,0; 5-6 = 0,75; 7 ou mais = 0,62 (os aliados de 288 são largos: com 0,85/0,75 se sobrepunham demais). */
export const fatorDoCampo = (total: number): number => (total >= 7 ? 0.62 : total >= ALLY_CAMPO_NORMAL ? 0.75 : 1);

/** Tamanho do aliado do Guardião por estágio de crescimento (0 a 3; o Adulto, estágio 3, mantém os 120%). Os aliados que não crescem ficam em 100%. */
export const FATOR_DE_CRESCIMENTO = [1, 1.1, 1.2, 1.2] as const;
export const fatorDoAliado = (stage: number, noGrowth?: boolean): number => (noGrowth ? 1 : FATOR_DE_CRESCIMENTO[Math.max(0, Math.min(3, stage))]!);

/** Altura do corpo (pixels da arte) do aliado `defId`: a do sprite (vezes o `fator` de crescimento), ou a da forma simples. */
export const alturaDoAliado = (defId: string | undefined, fator = 1): number => {
  const sprite = defId !== undefined ? SPRITES_ALIADOS[defId] : undefined;
  // Em pixels da arte de 160 (a 2x): a folha de 288 a 1 px por pixel vale metade de pixels dela.
  return sprite !== undefined ? sprite.altura * ((sprite.escalaDesenho ?? ESCALA_BASE) / ESCALA_BASE) * fator : ALLY_ALTURA_FORMA;
};

export type AllyPlace = Lugar;

/**
 * A escala é a mesma do herói (1 na frente, 0,9 atrás), em fator relativo à `ESCALA_BASE`, vezes `fatorDoCampo`. Até 4 aliados: uma linha
 * espaçada por igual. De 5 em diante: duas fileiras que alternam ao invocar (1º na frente, 2º atrás...), a de trás deslocada meio passo para
 * aparecer entre os da frente. `esq`: borda esquerda do inimigo mais à esquerda (limita a zona, com a folga de 120 px).
 */
export function allyPlace(index: number, total: number, esq?: number): AllyPlace {
  const frente = index % 2 === 0;
  const campo = fatorDoCampo(total);
  if (total < ALLY_CAMPO_NORMAL) {
    const passo = total <= 1 ? 0 : Math.min(ALLY_PASSO_MAX, (ALLY_ZONA.x1 - ALLY_ZONA.x0) / (total - 1));
    return { cx: ALLY_ZONA.x0 + index * passo, feet: frente ? CHAO_Y : CHAO_Y - PROFUNDIDADE, escala: frente ? 1 : ESCALA_TRAS, fileira: frente ? "frente" : "tras" };
  }
  const nFrente = Math.ceil(total / 2), nTras = Math.floor(total / 2);
  const x1 = Math.min(W * ALLY_ZONA_PCT, esq === undefined ? Infinity : esq - ALLY_FOLGA_INIMIGO) - 18 * campo; // centro mais à direita
  const vao = nFrente - 1 + (nTras === nFrente ? 0.5 : 0); // em passos
  const passo = Math.min(ALLY_PASSO_MAX, Math.max(8, (x1 - ALLY_ZONA.x0) / vao));
  const k = Math.floor(index / 2);
  return {
    cx: ALLY_ZONA.x0 + (frente ? k : k + 0.5) * passo,
    feet: frente ? CHAO_Y : CHAO_Y - PROFUNDIDADE,
    escala: (frente ? 1 : ESCALA_TRAS) * campo,
    fileira: frente ? "frente" : "tras",
  };
}

/** A distância (em unidades) entre dois aliados da mesma fileira no campo de `total` aliados: o espaço de cada selo. */
export function passoDosAliados(total: number, esq?: number): number {
  if (total < 2) return ALLY_PASSO_MAX;
  const a = allyPlace(0, total, esq), b = allyPlace(total >= ALLY_CAMPO_NORMAL ? 2 : 1, total, esq);
  return Math.abs(b.cx - a.cx);
}

/**
 * Área do aliado `index` (de `total`): do alto do corpo até o chão. `altura` é a do desenho (pixels da arte; veja `alturaDoAliado`).
 * Serve para o mouse, a mira e as setas de intenção.
 */
export function allyRect(index: number, total = index + 1, altura = ALLY_ALTURA_FORMA, esq?: number): Rect {
  const p = allyPlace(index, total, esq);
  const h = Math.round((altura * ESCALA_BASE * p.escala) / UNIT);
  const w = Math.round(h * 0.55);
  return { x: Math.round(p.cx - w / 2), y: p.feet - h, w, h };
}

/** Selo de intenção do inimigo `index` (ver `hudDoInimigo`). */
export function intentRect(index: number, total = 3, defId?: string, ids?: (string | undefined)[]): Rect {
  return hudDoInimigo(index, total, defId, ids).selo;
}

// ---------- Carta ampliada (só ao passar o mouse na mão) ----------

/** A carta sob o mouse cresce para cerca de 1,3x (84 / 66 unidades) e fica encostada na base da tela. */
export const PREVIEW_W = CARD_COMBATE_W * PREVIEW_ESCALA;
export const PREVIEW_H = CARD_COMBATE_H * PREVIEW_ESCALA;
/** Quanto a carta ampliada sobe além de encostar na base da tela (unidades; 6 = 12 pixels internos). */
export const PREVIEW_RISE = 0;

/** A carta ampliada da mão: centrada na carta sob o mouse, encostada na base da tela, sem passar do botão de encerrar o turno. */
export function previewRect(card: Rect): Rect {
  const x = Math.round((card.x + card.w / 2 - PREVIEW_W / 2) * UNIT) / UNIT;
  return { x: Math.max(4, Math.min(x, END_TURN.x - 4 - PREVIEW_W)), y: H - PREVIEW_H - PREVIEW_RISE, w: PREVIEW_W, h: PREVIEW_H };
}

// ---------- Poderes ativos ----------

export const POWER_ICON = 16;
/** Os Poderes e as relíquias do combate começam à direita do herói (que, em 2x, ocupa o alto da esquerda): x = 100. */
export const HUD_X0 = 100;

/** Ícone do Poder `index`: fileira no alto, logo à direita do herói (`dx` a desloca, para abrir espaço ao rosto do herói) (16 unidades = 32 pixels internos). */
/**
 * Os Poderes ativos ficam na coluna do herói, logo abaixo das duas fileiras de ícones de status dele (que terminam em y 53) e acima
 * da cabeça (o sprite começa em y 96): junto da barra de vida, nunca soltos no meio da arena.
 */
export const PODERES_X0 = 40;
export const PODERES_Y = 49;
export function powerRect(index: number, dx = 0): Rect {
  return { x: PODERES_X0 + dx + index * (POWER_ICON + 3), y: PODERES_Y, w: POWER_ICON, h: POWER_ICON };
}

// ---------- Dicas (tooltips) ----------

function overlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/**
 * Onde pôr uma dica de `size` junto do elemento `anchor`: embaixo, em cima, à direita ou à esquerda, na primeira
 * posição que cabe na tela sem cobrir nenhum retângulo de `avoid` (personagens, inimigos, intenções). Se nenhuma
 * serve, usa a que cobre menos (a primeira dentro da tela).
 */
export function placeTooltip(anchor: Rect, size: { w: number; h: number }, avoid: Rect[]): Rect {
  const clampX = (x: number) => Math.max(2, Math.min(W - size.w - 2, x));
  const cx = anchor.x + anchor.w / 2 - size.w / 2;
  const cy = anchor.y + anchor.h / 2 - size.h / 2;
  const candidates: Rect[] = [
    { x: clampX(cx), y: anchor.y + anchor.h + 2, ...size },
    { x: clampX(cx), y: anchor.y - size.h - 2, ...size },
    { x: anchor.x + anchor.w + 2, y: Math.max(2, Math.min(H - size.h - 2, cy)), ...size },
    { x: anchor.x - size.w - 2, y: Math.max(2, Math.min(H - size.h - 2, cy)), ...size },
  ];
  const fits = (r: Rect) => r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H;
  const free = (r: Rect) => fits(r) && !overlap(r, anchor) && !avoid.some((a) => overlap(r, a));
  const direct = candidates.find(free);
  if (direct) return direct;
  // Nenhuma posição colada ao elemento serve: procura a posição livre mais próxima dele.
  const ax = anchor.x + anchor.w / 2, ay = anchor.y + anchor.h / 2;
  let best: Rect | null = null;
  let bestDist = Infinity;
  for (let y = 0; y <= H - size.h; y += 2) {
    for (let x = 0; x <= W - size.w; x += 2) {
      const r = { x, y, ...size };
      if (!free(r)) continue;
      const d = (x + size.w / 2 - ax) ** 2 + (y + size.h / 2 - ay) ** 2;
      if (d < bestDist) { best = r; bestDist = d; }
    }
  }
  return best ?? candidates.find(fits) ?? candidates[0]!;
}

export function entityRect(ref: "player" | number, totalDeInimigos = 3, defId?: string, ids?: (string | undefined)[]): Rect {
  return ref === "player" ? HERO : enemyRect(ref, totalDeInimigos, defId, ids);
}

export function inside(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

export function insideCircle(c: { cx: number; cy: number; r: number }, x: number, y: number): boolean {
  return (x - c.cx) ** 2 + (y - c.cy) ** 2 <= c.r ** 2;
}

/** Posição das cartas da mão. Com muitas cartas elas se sobrepõem; a carta sob o mouse sobe. */
export function handRects(count: number, hover = -1): Rect[] {
  // Lado a lado, sem leque: 12 px entre as cartas; com muitas, elas se sobrepõem para caber entre a energia e o "Encerrar".
  const step = count <= 1 ? 0 : Math.min(HAND_CARD_W + HAND_GAP, (HAND_MAX_W - HAND_CARD_W) / (count - 1));
  const total = HAND_CARD_W + step * (count - 1);
  const x0 = Math.round((HAND_CENTER_X - total / 2) * UNIT) / UNIT;
  const base = Array.from({ length: count }, (_, i): Rect => ({ x: Math.round((x0 + step * i) * UNIT) / UNIT, y: HAND_Y, w: HAND_CARD_W, h: HAND_CARD_H }));
  // A carta sob o mouse ocupa o espaço da ampliada (cresce, sobe e vai para a frente das vizinhas).
  if (hover >= 0 && hover < count) base[hover] = previewRect(base[hover]!);
  return base;
}

/** Índice da carta sob o ponto, ou -1. A carta mais à direita fica por cima, e a elevada tem prioridade. */
export function handIndexAt(count: number, x: number, y: number, hover = -1): number {
  const rects = handRects(count, hover);
  if (hover >= 0 && hover < count && inside(rects[hover]!, x, y)) return hover;
  const base = handRects(count);
  for (let i = count - 1; i >= 0; i--) if (inside(base[i]!, x, y)) return i;
  return -1;
}

/** Maior escala inteira em que a grade de 480x270 unidades cabe na janela (mínimo 1). */
export function integerScale(windowW: number, windowH: number): number {
  return Math.max(1, Math.floor(Math.min(windowW / W, windowH / H)));
}

export interface DisplayMetrics {
  /** Pixels físicos por pixel interno (inteiro, mínimo 1). */
  scale: number;
  /** Tamanho do canvas em pixels físicos: sempre 960x540 vezes `scale`. */
  width: number;
  height: number;
  /** Tamanho exibido em pixels CSS (o canvas físico dividido pelo devicePixelRatio). */
  cssWidth: number;
  cssHeight: number;
}

/**
 * Como exibir a tela de 960x540: a escala é inteira e medida em pixels *físicos* (janela × devicePixelRatio),
 * o canvas tem exatamente esse tamanho físico e o CSS o reduz de volta ao tamanho da janela. Sobra de espaço
 * vira barra nas bordas (o fundo da página), sem esticar a imagem. A proporção 16:9 é sempre mantida.
 */
export function displayMetrics(windowW: number, windowH: number, dpr = 1, inteiraPreferida = true): DisplayMetrics {
  const ratio = dpr > 0 ? dpr : 1;
  const fit = Math.min((windowW * ratio) / INTERNAL_W, (windowH * ratio) / INTERNAL_H);
  const whole = Math.floor(fit);
  // Escala inteira quando a sobra é pequena; senão a fracionada (vizinho mais próximo) para o jogo ocupar a janela.
  const inteira = inteiraPreferida && whole >= 1 && (whole / fit) ** 2 >= 1 - SOBRA_MAXIMA;
  const scale = Math.max(MENOR_ESCALA, inteira ? whole : fit);
  const width = Math.floor(INTERNAL_W * scale);
  const height = Math.floor(INTERNAL_H * scale);
  return { scale, width, height, cssWidth: width / ratio, cssHeight: height / ratio };
}

/** Quanto da área do jogo pode ficar vazia com a escala inteira antes de passar à fracionada. */
export const SOBRA_MAXIMA = 0.15;
/** Menor escala permitida (janelas bem pequenas). */
export const MENOR_ESCALA = 0.25;

/**
 * Onde pôr o canvas na janela, em pixels CSS: centrado, mas com o canto em pixel *físico* inteiro. Centralizar por CSS
 * (flex) pode cair em meio pixel físico, e o navegador reamostra o canvas inteiro, o que borra tudo.
 */
export function canvasOffset(windowW: number, windowH: number, dpr = 1, inteiraPreferida = true, margens: Margens = SEM_MARGENS): { left: number; top: number } {
  const ratio = dpr > 0 ? dpr : 1;
  const m = displayMetrics(windowW, windowH, ratio, inteiraPreferida);
  const left = Math.max(0, Math.floor((Math.floor(windowW * ratio) - m.width) / 2));
  const top = Math.max(0, Math.floor((Math.floor(windowH * ratio) - m.height) / 2));
  return { left: left / ratio + margens.esquerda, top: top / ratio + margens.topo };
}

/** Margens do sistema (entalhe, barras), em pixels CSS: o jogo ocupa só o que sobra. */
export interface Margens { topo: number; direita: number; baixo: number; esquerda: number }
export const SEM_MARGENS: Margens = { topo: 0, direita: 0, baixo: 0, esquerda: 0 };

/**
 * Celular deitado ocupa a tela toda (menos as margens do sistema) com escala fracionária; em retrato o jogo pede para girar.
 * `pe` é a janela cheia; devolve o tamanho útil para `displayMetrics`.
 */
export function areaUtil(windowW: number, windowH: number, margens: Margens): { w: number; h: number } {
  return { w: Math.max(1, windowW - margens.esquerda - margens.direita), h: Math.max(1, windowH - margens.topo - margens.baixo) };
}

/** Em retrato num aparelho de toque o jogo não cabe: mostra "Gire o celular". */
export function pedeGirar(toque: boolean, windowW: number, windowH: number): boolean {
  return toque && windowH > windowW;
}

/** Converte coordenadas da janela em pixels internos. */
export function toGameCoords(
  clientX: number, clientY: number, canvasLeft: number, canvasTop: number, scale: number,
): { x: number; y: number } {
  return { x: Math.floor((clientX - canvasLeft) / scale), y: Math.floor((clientY - canvasTop) / scale) };
}

// ---------- Telas fora do combate ----------

/** Telas de escolha de carta: a carta de combate (53x77,5) ampliada: 1,35x na recompensa, 1,5x na herança. */
export const REWARD_SCALE = 1.1; // deixa uma faixa livre embaixo da carta erguida para as caixinhas das palavras-chave
export const HERANCA_SCALE = 1.6;
export const REWARD_CARD_W = CARD_COMBATE_W * REWARD_SCALE;
export const REWARD_CARD_H = CARD_COMBATE_H * REWARD_SCALE;
/** Recompensa: o painel, a placa do título, a lista de itens à esquerda (só os que existem, empilhados) e os botões. */
export const REWARD_PAINEL: Rect = { x: 40, y: 40, w: 400, h: 225 };
export const REWARD_TITULO: Rect = { x: 145, y: 27, w: 190, h: 38 }; // centrada na borda de cima do painel (a moldura tem 12 unidades)
const REWARD_ITEM_W = 111, REWARD_ITEM_H = 31.5, REWARD_ITEM_VAO = 6; // 12 px entre os itens
const REWARD_CARTA_Y = 96;
/** A divisória entre os itens e as cartas, e o centro da área das cartas (mudam com a posição do painel). */
export const REWARD_DIVISOR = { x: 177, y: 79, h: 125 };
export const REWARD_CARTAS_CX = { v: 300.5 };
const REWARD_ITENS: Rect[] = [{ x: 61, y: 85.35, w: REWARD_ITEM_W, h: REWARD_ITEM_H }, { x: 61, y: 122.85, w: REWARD_ITEM_W, h: REWARD_ITEM_H }, { x: 61, y: 160.35, w: REWARD_ITEM_W, h: REWARD_ITEM_H }];
/** A linha do item `i` (0 ouro, 1 poção, 2 relíquia). */
export function rewardItemRect(i: number): Rect {
  return REWARD_ITENS[i]!;
}
export const REWARD_SKIP: Rect = { x: 204, y: 222, w: 92, h: 22 };
export const REWARD_CONTINUE: Rect = { x: 304, y: 222, w: 92, h: 22 };
/**
 * Posiciona a recompensa: os itens que existem (ouro sempre; poção e relíquia se houver) empilhados com 12 px entre eles e o grupo centralizado na
 * altura das cartas (sem buraco onde falta um item); e o painel deslocado para a direita se a fileira de relíquias da run (no alto à esquerda)
 * chegar nele, para não cobri-la. Os retângulos são compartilhados com o clique.
 */
export function aplicarLayoutDaRecompensa(c: { potion: boolean; relic: boolean; relicasNaRun: number }): void {
  const relicsDireita = c.relicasNaRun > 0 ? 6 + 19.5 * Math.min(c.relicasNaRun, RELIC_POR_LINHA) - 3 + 5 : 0;
  const x = Math.max(40, relicsDireita), w = Math.min(400, 476 - x);
  Object.assign(REWARD_PAINEL, { x, w });
  const L = x + PAINEL_RESPIRO, R = x + w - PAINEL_RESPIRO;
  const presentes = [true, c.potion, c.relic];
  const n = presentes.filter(Boolean).length;
  const centroY = REWARD_CARTA_Y + (CARD_COMBATE_H * REWARD_SCALE) / 2;
  let y = centroY - (n * REWARD_ITEM_H + (n - 1) * REWARD_ITEM_VAO) / 2;
  presentes.forEach((tem, i) => {
    if (tem) { Object.assign(REWARD_ITENS[i]!, { x: L, y }); y += REWARD_ITEM_H + REWARD_ITEM_VAO; }
    else Object.assign(REWARD_ITENS[i]!, { x: -200, y: -200 });
  });
  Object.assign(REWARD_POTION, REWARD_ITENS[1]);
  Object.assign(REWARD_RELIC, REWARD_ITENS[2]);
  Object.assign(REWARD_DIVISOR, { x: L + REWARD_ITEM_W + 5 });
  const cartasX0 = REWARD_DIVISOR.x + 5;
  REWARD_CARTAS_CX.v = Math.round((cartasX0 + R) / 2 * 2) / 2;
  Object.assign(REWARD_TITULO, { x: x + w / 2 - 95 });
  const cx = REWARD_CARTAS_CX.v;
  Object.assign(REWARD_SKIP, { x: cx - 4 - 92 });
  Object.assign(REWARD_CONTINUE, { x: cx + 4 });
  Object.assign(REWARD_DECK, { x: L });
}
/** Abre a lista das cartas do baralho na hora de escolher a recompensa. */
export const REWARD_DECK: Rect = { x: 61, y: 222, w: 72, h: 22 };
/** Fecha a lista do baralho. */
export const DECK_CLOSE: Rect = { x: 190, y: 231, w: 100, h: 22 };
/** O painel das listas de cartas (baralho, melhorar, remover): a grade de cartas cabe dentro dele, com a barra de rolagem na lateral e o botão no rodapé. */
export const LISTA_PAINEL: Rect = { x: 4, y: 30, w: 472, h: 236 };


/** Cartas da escolha, lado a lado: na recompensa dentro do painel (à direita dos itens); na herança, à direita do herói. */
export type TelaDeCartas = "recompensa" | "heranca" | "evento";
export function rewardCardRect(index: number, count: number, tela: TelaDeCartas = "recompensa"): Rect {
  const k = tela === "heranca" ? HERANCA_SCALE : tela === "evento" ? 1.1 : REWARD_SCALE;
  const w = CARD_COMBATE_W * k, h = CARD_COMBATE_H * k, gap = tela === "heranca" ? 11 : tela === "evento" ? 10 : 6;
  const total = count * w + (count - 1) * gap;
  const cx = tela === "heranca" ? 285 : tela === "evento" ? 240 : REWARD_CARTAS_CX.v;
  return { x: Math.round((cx - total / 2) * 2) / 2 + index * (w + gap), y: tela === "heranca" ? 102 : tela === "evento" ? 150 : REWARD_CARTA_Y, w, h };
}

export function rewardIndexAt(count: number, x: number, y: number, tela: TelaDeCartas = "recompensa"): number {
  for (let i = 0; i < count; i++) if (inside(rewardCardRect(i, count, tela), x, y)) return i;
  return -1;
}

export const CAMP_REST: Rect = { x: 52, y: 181, w: 183, h: 64 };
export const CAMP_UPGRADE: Rect = { x: 245, y: 181, w: 182, h: 64 };
/** Prévia de melhoria (fogueira e evento): as duas cartas grandes e os botões de cancelar e confirmar. */
export const UPGRADE_SCALE = 2.1;
export const UPGRADE_CANCEL: Rect = { x: 100, y: 224, w: 130, h: 22 };
export const UPGRADE_CONFIRM: Rect = { x: 250, y: 224, w: 130, h: 22 };
/** O painel da confirmação de melhoria/remoção (a carta atual e a melhorada lado a lado). */
export const UPGRADE_PAINEL: Rect = { x: 60, y: 14, w: 360, h: 253 };

export const GRID = { cols: 7, rows: 2, x0: 36, y0: 60, dx: 59, dy: 84 };

/** Quadro da `slot`-ésima carta visível do baralho (0 = canto superior esquerdo). */
export function gridRect(slot: number): Rect {
  return {
    x: GRID.x0 + (slot % GRID.cols) * GRID.dx,
    y: GRID.y0 + Math.floor(slot / GRID.cols) * GRID.dy,
    w: CARD_COMBATE_W,
    h: CARD_COMBATE_H,
  };
}

/** A área da grade de cartas, para a barra de rolagem. */
export const LISTA_VISAO: Rect = { x: GRID.x0, y: GRID.y0, w: GRID.dx * GRID.cols - 6, h: GRID.dy * GRID.rows - 6 };

/** Índice (no baralho) da carta sob o ponto, considerando a linha rolada; -1 se nenhuma. */
export function gridIndexAt(deckSize: number, scrollRows: number, x: number, y: number): number {
  for (let slot = 0; slot < GRID.cols * GRID.rows; slot++) {
    const index = scrollRows * GRID.cols + slot;
    if (index >= deckSize) break;
    if (inside(gridRect(slot), x, y)) return index;
  }
  return -1;
}

export function maxScrollRows(deckSize: number): number {
  return Math.max(0, Math.ceil(deckSize / GRID.cols) - GRID.rows);
}

// ---------- Poções ----------

export const REWARD_POTION: Rect = { x: 61, y: 122.85, w: 111, h: 31.5 }; // a linha da poção, no painel
/** Botão para pegar a poção que sobrou da recompensa, já no mapa. */
export const MAP_POTION: Rect = { x: 366, y: 48, w: 108, h: 18 };

export type PotionScreen = "reward" | "campfire" | "shop";

/** Poções carregadas: os próprios espaços de poção da barra do topo (nada de etiqueta solta por cima das relíquias). */
export function potionChipRect(index: number, _screen: PotionScreen, slots = 3): Rect {
  return potionSlotRect(index, slots);
}

export function potionChipAt(count: number, screen: PotionScreen, x: number, y: number, slots = 3): number {
  for (let i = 0; i < count; i++) if (inside(potionChipRect(i, screen, slots), x, y)) return i;
  return -1;
}

// ---------- Mapa ----------

/** Espaço vertical entre andares: até 22, menos em atos com mais andares. */
export function floorStep(floors: number): number {
  return Math.min(22, Math.floor(232 / (floors - 1)));
}

/**
 * O mapa novo (marcos de pedra, trilhas carimbadas e props; ver `mapa-ato.ts`) está em uso? Quem desenha o mapa diz, por ato, conforme a pasta
 * `mapa/ato<N>/` existe; o clique e o desenho leem daqui. Sem ele, valem os medalhões redondos de antes.
 */
let mapaNovo = false;
export const definirMapaNovo = (v: boolean): void => { mapaNovo = v; };
export const mapaNovoAtivo = (): boolean => mapaNovo;
/** Os marcos do mapa novo: 64 px da arte a 1,5x (48 unidades), o do chefe 128 px (96); o pé da peça fica `peDy` unidades abaixo da posição da sala. */
export const MARCO = { lado: 48, chefe: 96, peDy: 8 };

/** Lado do medalhão de sala (unidades): 48 px da arte, 24 unidades (o marco novo, 32). */
export function nodeSize(_floors = 12): number {
  return mapaNovo ? MARCO.lado : 24;
}

/** Espaço horizontal entre andares (unidades): ~108 px na imagem alvo, 54 unidades; o mapa rola para caber todos. */
export function passoDoMapa(_floors = 12): number {
  return 54;
}

/** Lado do medalhão do chefe (o último andar): 96 px da arte, 48 unidades. */
export const BOSS_SIZE = 48;
export const tamanhoDoChefe = (): number => (mapaNovo ? MARCO.chefe : BOSS_SIZE);
/** O mapa corre da esquerda (o início) para a direita (o chefe): x do medalhão de início, passo entre andares. */
/** O mapa usa a altura entre a placa do título (y 55) e a legenda (y 232): ~80 px (40 u) entre fileiras de 4 salas, mais espaço com menos salas. */
export const MAPA = { inicioX: 38, yMeio: 143, dy: 40 };
export const dyDoMapa = (count: number): number => (count >= 4 ? 40 : count === 3 ? 46 : 56);

/** Rolagem horizontal do mapa (unidades), animada pelo App; as posições abaixo já descontam. */
let mapaRolagem = 0;
export const rolagemDoMapa = (): number => mapaRolagem;
export function definirRolagemDoMapa(v: number): void { mapaRolagem = v; }
/** x do centro do andar `floor` (0 = o início) sem a rolagem. */
export const xDoAndar = (floor: number, floors = 12): number => MAPA.inicioX + floor * passoDoMapa(floors);
/** Rolagem máxima: até o chefe (com meia largura do medalhão e uma folga) caber na tela de 480. */
export function rolagemMaximaDoMapa(floors: number): number {
  return Math.max(0, xDoAndar(floors, floors) + tamanhoDoChefe() / 2 + 12 - 480);
}
/** Rolagem de repouso: a sala atual (ou o início) a ~1/3 da tela, sempre visível. */
export function rolagemAlvoDoMapa(floors: number, andarAtual: number): number {
  return Math.min(rolagemMaximaDoMapa(floors), Math.max(0, xDoAndar(andarAtual, floors) - 130));
}

/** Centro da sala no mapa: o andar 1 fica à esquerda e o chefe à direita; as salas do andar se empilham na vertical. */
export function nodeCenter(floor: number, index: number, count: number, floors = 12): { x: number; y: number } {
  const m = nodeCenterMundo(floor, index, count, floors);
  return { x: m.x - mapaRolagem, y: m.y };
}

/** O centro da sala no mundo do mapa (sem a rolagem): o que o mapa novo usa para carimbar trilhas e espalhar props. */
export function nodeCenterMundo(floor: number, index: number, count: number, floors = 12): { x: number; y: number } {
  return { x: xDoAndar(floor, floors), y: Math.round(MAPA.yMeio + (index - (count - 1) / 2) * dyDoMapa(count)) };
}

/** Onde a trilha encosta na sala: o centro do medalhão ou, no marco, a base dele. */
export function nodeTrilha(c: { x: number; y: number }): { x: number; y: number } {
  return mapaNovo ? { x: c.x, y: c.y + MARCO.peDy - 4 } : c;
}

export function nodeRect(floor: number, index: number, count: number, floors = 12): Rect {
  const c = nodeCenter(floor, index, count, floors);
  const size = floor >= floors ? tamanhoDoChefe() : nodeSize(floors);
  // Medalhão: centrado na sala. Marco: com o pé (a base) um pouco abaixo da sala.
  return mapaNovo ? { x: c.x - size / 2, y: c.y + MARCO.peDy - size, w: size, h: size } : { x: c.x - size / 2, y: c.y - size / 2, w: size, h: size };
}

/** O medalhão de início (a bandeira), à esquerda do andar 1: só enfeite, de onde saem as trilhas. */
export const MAPA_INICIO = { x: MAPA.inicioX, y: MAPA.yMeio, size: 24 };
/** Placa do ato, no topo, e a legenda embaixo (unidades). */
export const MAPA_PLACA: Rect = { x: 126, y: 31, w: 229, h: 24 };
export const MAPA_LEGENDA: Rect = { x: 88, y: 245, w: 304, h: 19 };

/** Sala sob o ponto (com uma folga de 2 unidades), ou null. `floorSizes[f-1]` é o número de salas do andar f. */
export function mapNodeAt(floorSizes: number[], x: number, y: number): { floor: number; index: number } | null {
  for (let f = 1; f <= floorSizes.length; f++) {
    for (let i = 0; i < floorSizes[f - 1]!; i++) {
      const r = nodeRect(f, i, floorSizes[f - 1]!, floorSizes.length);
      if (inside({ x: r.x - 2, y: r.y - 2, w: r.w + 4, h: r.h + 4 }, x, y)) return { floor: f, index: i };
    }
  }
  return null;
}

// ---------- Relíquias e poções (ícones) ----------

export const RELIC_SIZE = 12;

/**
 * Relíquias nas telas fora do combate: cada uma num espaço igual ao de poção (16,5 u, 3 u entre eles), logo abaixo do retrato; a fileira segue para a direita
 * e, depois de RELIC_POR_LINHA (a placa do título começa logo adiante), quebra para a linha de baixo (sempre à esquerda, longe do mapa e do herói).
 */
export const RELIC_POR_LINHA = 6;
export const RELIC_ROW_MAX = 24;
export function relicBarRect(index: number): Rect {
  const col = index % RELIC_POR_LINHA, lin = Math.floor(index / RELIC_POR_LINHA);
  return { x: 6 + col * 19.5, y: 39 + lin * 19.5, w: 16.5, h: 16.5 };
}

/** Relíquias no combate: uma fileira de ícones de 32 px na faixa do alto, à direita do "Turno N" (nunca na arena). */
export function relicCombatRect(index: number): Rect {
  return { x: 112 + index * 19.5, y: 2, w: 16.5, h: 16.5 };
}

export function relicIndexAt(count: number, rectOf: (i: number) => Rect, x: number, y: number): number {
  for (let i = 0; i < count; i++) if (inside(rectOf(i), x, y)) return i;
  return -1;
}

/** Espaços de poção no combate: canto superior direito, sob a barra do topo. */
export function potionSlotRect(index: number, slots: number): Rect {
  const w = 16.5, gap = 3; // 33 px, espaço de 6 px; os três espaços começam em x 740 px
  const x0 = 425.5 - (slots * w + (slots - 1) * gap);
  return { x: x0 + index * (w + gap), y: 4.5, w, h: 16.5 };
}

export function potionSlotAt(slots: number, held: number, x: number, y: number): number {
  for (let i = 0; i < held; i++) if (inside(potionSlotRect(i, slots), x, y)) return i;
  return -1;
}

/** Relíquia que a elite deu, na tela de recompensa. */
export const REWARD_RELIC: Rect = { x: 61, y: 160.35, w: 111, h: 31.5 }; // a linha da relíquia
/** Botão "Pegar" da relíquia da recompensa (dentro do painel dela). */
export const REWARD_RELIC_TAKE: Rect = REWARD_RELIC;
/** Botão para pegar a relíquia que sobrou da recompensa, já no mapa (acima do da poção). */
export const MAP_RELIC: Rect = { x: 366, y: 26, w: 108, h: 18 };
/** Botão para pegar a relíquia do baú aberto. */
export const TREASURE_TAKE: Rect = { x: 343, y: 146, w: 98, h: 20 };
/** Fim de run: o painel, a placa do título, o herói, as linhas de estatística, a barra de XP e os dois botões. */
export const RESUMO_PAINEL: Rect = { x: 85, y: 58, w: 310, h: 198 };
export const RESUMO_TITULO: Rect = { x: 145, y: 45, w: 190, h: 38 };
export const RESUMO_VOLTAR: Rect = { x: 125, y: 211, w: 108, h: 24 };
export const RESUMO_NOVA: Rect = { x: 246, y: 211, w: 108, h: 24 };

// ---------- Loja ----------

// A loja: o cenário (a carroça, a barraca) fica no alto; embaixo, o painel das cartas, o das relíquias e o das poções, e os botões à direita.
/** Respiro dos painéis: da ponta do painel ao conteúdo (a moldura de 24 px + 18 px) e da placa do título (centrada na borda de cima) ao conteúdo (14 px). */
export const PAINEL_RESPIRO = 21; // 12 da moldura (24 px) + 9 (18 px)
export const PLACA_ATE_CONTEUDO = 7;
export const LOJA_CARTA_SCALE = 0.9;
const LOJA_CARTA_W = CARD_COMBATE_W * LOJA_CARTA_SCALE, LOJA_CARTA_H = CARD_COMBATE_H * LOJA_CARTA_SCALE;
const LOJA_ITEM_W = 37.5; // a largura do preço, que é a do item (relíquia ou poção em cima do pedestal)
const LOJA_ITEM_H = 47.5;
const LOJA_Y = 56;
export const LOJA_CARTAS: Rect = { x: 10, y: LOJA_Y, w: 325, h: PAINEL_RESPIRO + LOJA_CARTA_H + 1.5 + 11.5 + 1 + 6.5 + PAINEL_RESPIRO }; // as 5 cartas do herói; o painel cresce com o conteúdo
/** Os painéis das relíquias e das poções (2 itens cada, só do tamanho deles) numa coluna à direita; Remover e Sair embaixo do painel das cartas. */
const LOJA_PAINEL_ITENS_W = 2 * PAINEL_RESPIRO + 2 * LOJA_ITEM_W + 12;
const LOJA_PAINEL_ITENS_H = 2 * PAINEL_RESPIRO + LOJA_ITEM_H;
const LOJA_COLUNA_X = LOJA_CARTAS.x + LOJA_CARTAS.w + 6;
export const LOJA_RELIQUIAS: Rect = { x: LOJA_COLUNA_X, y: LOJA_Y, w: LOJA_PAINEL_ITENS_W, h: LOJA_PAINEL_ITENS_H };
export const LOJA_POCOES: Rect = { x: LOJA_COLUNA_X, y: LOJA_Y + LOJA_PAINEL_ITENS_H + 6, w: LOJA_PAINEL_ITENS_W, h: LOJA_PAINEL_ITENS_H };
const LOJA_BOTOES_Y = LOJA_CARTAS.y + LOJA_CARTAS.h + 10;
const LOJA_BOTOES_X = LOJA_CARTAS.x + (LOJA_CARTAS.w - 88 * 2 - 12) / 2;
export const SHOP_REMOVE: Rect = { x: LOJA_BOTOES_X, y: LOJA_BOTOES_Y, w: 88, h: 31 };
export const SHOP_LEAVE: Rect = { x: LOJA_BOTOES_X + 88 + 12, y: LOJA_BOTOES_Y + 4.25, w: 88, h: 22.5 };

/** A carta `index` da loja: as 5 espaçadas por igual entre as margens de 21 do painel. */
export function shopCardRect(index: number): Rect {
  const w = LOJA_CARTA_W, h = LOJA_CARTA_H, gap = (LOJA_CARTAS.w - 2 * PAINEL_RESPIRO - 5 * w) / 4;
  return { x: LOJA_CARTAS.x + PAINEL_RESPIRO + index * (w + gap), y: LOJA_CARTAS.y + PAINEL_RESPIRO, w, h };
}

/** Relíquias e poções à venda, cada uma num pedestal (ícone, pedestal e preço), com o mesmo vão nas pontas e entre os dois. */
export function shopRelicRect(index: number): Rect {
  return { x: LOJA_RELIQUIAS.x + PAINEL_RESPIRO + index * (LOJA_ITEM_W + 12), y: LOJA_RELIQUIAS.y + PAINEL_RESPIRO, w: LOJA_ITEM_W, h: LOJA_ITEM_H };
}

export function shopPotionRect(index: number): Rect {
  return { x: LOJA_POCOES.x + PAINEL_RESPIRO + index * (LOJA_ITEM_W + 12), y: LOJA_POCOES.y + PAINEL_RESPIRO, w: LOJA_ITEM_W, h: LOJA_ITEM_H };
}

export type ShopHit =
  | { kind: "card" | "relic" | "potion"; index: number }
  | { kind: "remove" | "leave" };

/** O que está sob o ponto na loja (ou null). `n` são as quantidades de cada tipo à venda. */
export function shopHitAt(n: { cards: number; relics: number; potions: number }, x: number, y: number): ShopHit | null {
  for (let i = 0; i < n.cards; i++) if (inside(shopCardRect(i), x, y)) return { kind: "card", index: i };
  for (let i = 0; i < n.relics; i++) if (inside(shopRelicRect(i), x, y)) return { kind: "relic", index: i };
  for (let i = 0; i < n.potions; i++) if (inside(shopPotionRect(i), x, y)) return { kind: "potion", index: i };
  if (inside(SHOP_REMOVE, x, y)) return { kind: "remove" };
  if (inside(SHOP_LEAVE, x, y)) return { kind: "leave" };
  return null;
}

// ---------- Evento e tesouro ----------

/** Botão da escolha `index` do evento (até 3, empilhados). */
export function eventOptionRect(index: number): Rect {
  return { x: 113, y: EVENT_COLUNA.opcoesY + index * 28, w: 254, h: 24 };
}

/** Onde caem o nome, o texto e as escolhas do evento (o painel cresce com o conteúdo; o desenho e o clique leem daqui). */
export const EVENT_COLUNA = { nomeY: 115, textoY: 132, opcoesY: 156 };


export function eventOptionAt(count: number, x: number, y: number): number {
  for (let i = 0; i < count; i++) if (inside(eventOptionRect(i), x, y)) return i;
  return -1;
}

export const EVENT_PAINEL: Rect = { x: 92, y: 10, w: 296, h: 249 };
export const EVENT_IMAGEM: Rect = { x: 113, y: 31, w: 254, h: 56 };
export const EVENT_CONTINUE: Rect = { x: 170, y: 228, w: 140, h: 22 };

/**
 * O painel do evento dimensionado pelo conteúdo, com margens fixas: a imagem, o nome, o texto (quantas linhas tiver) e as escolhas
 * (ou as linhas do desfecho e o botão Continuar). Centrado na vertical. Aplica nos retângulos que o desenho e o clique compartilham.
 */
export function restaurarLayoutDoEvento(): void {
  aplicarLayoutDoEvento({ linhasDoTexto: 2, opcoes: 3, desfecho: false });
  Object.assign(EVENT_CONTINUE, { y: 232 });
}

export function aplicarLayoutDoEvento(c: { linhasDoTexto: number; opcoes: number; desfecho: boolean }): void {
  const IMAGEM_H = 56, PAD = PAINEL_RESPIRO, MARGEM = PAINEL_RESPIRO;
  const nomeDy = PAD + IMAGEM_H + 4, textoDy = nomeDy + 17;
  const corpoDy = textoDy + c.linhasDoTexto * (c.desfecho ? 13 : 11) + 4;
  const fim = c.desfecho ? corpoDy + 6 + 22 : corpoDy + c.opcoes * 28 - 4;
  const h = fim + MARGEM;
  const y = Math.max(4, Math.round((270 - h) / 2));
  Object.assign(EVENT_PAINEL, { y, h });
  Object.assign(EVENT_IMAGEM, { y: y + PAD });
  EVENT_COLUNA.nomeY = y + nomeDy; EVENT_COLUNA.textoY = y + textoDy; EVENT_COLUNA.opcoesY = y + corpoDy;
  Object.assign(EVENT_CONTINUE, { y: y + corpoDy + 6 });
}

export const TREASURE_CHEST: Rect = { x: 110, y: 110, w: 120, h: 98 };
export const TREASURE_PAINEL: Rect = { x: 317, y: 60, w: 150, h: 134 };
export const TREASURE_BUTTON: Rect = { x: 343, y: 168, w: 98, h: 20 };

/** O que decide o tamanho do painel do tesouro. */
export interface ConteudoDoTesouro {
  aberto: boolean;
  /** Aberto com relíquia: quantas linhas tem a descrição dela. */
  linhasDaDescricao: number;
  /** Os dois botões (Pegar relíquia / Seguir sem a relíquia) em vez de só Continuar. */
  oferece: boolean;
  /** Aberto com relíquia (o cabeçalho com ícone e nome, e a descrição); sem ela, só o texto do ouro. */
  comRelic: boolean;
  /** Largura da placa do título e do bloco de texto mais largo (cabeçalho, linha da descrição, linha do ouro), em unidades. */
  larguraDaPlaca?: number;
  larguraDoTexto?: number;
}

/** Medidas do painel do tesouro (unidades = 2 px): margens e espaços entre os blocos. */
export const TESOURO_MEDIDAS = { placaDentro: 23, aposPlaca: 7, entreBlocos: 6, embaixo: PAINEL_RESPIRO, lateral: PAINEL_RESPIRO, minW: 150, maxW: 230, botaoW: 98, botaoH: 20, cabecalhoH: 22, ouroH: 12 };

/**
 * O painel do tesouro dimensionado só pelo que existe: topo = o pedaço da placa que entra no painel + 12 px; cada bloco presente (cabeçalho com
 * ícone e nome, descrição, texto do ouro, botões) com 10-12 px entre eles; 14 px embaixo. Largura = a maior entre a placa, o botão e o texto
 * mais largo + 20 px de cada lado (260 a 380 px). Centrado na vertical no baú. `y` dos blocos relativo ao topo do painel.
 */
export function layoutDoTesouro(c: ConteudoDoTesouro): { painel: Rect; botao: Rect; pegar: Rect; cabecalhoY: number; regraY: number; textoY: number; ouroY: number } {
  const M = TESOURO_MEDIDAS;
  const conteudo = Math.max(c.larguraDaPlaca ?? 160, M.botaoW, c.aberto ? c.larguraDoTexto ?? 0 : 0);
  const w = Math.min(M.maxW, Math.max(M.minW, conteudo + 2 * M.lateral));
  let cursor = M.placaDentro + M.aposPlaca;
  let cabecalhoY = 0, regraY = 0, textoY = 0, ouroY = 0;
  if (c.aberto && c.comRelic) {
    cabecalhoY = cursor; cursor += M.cabecalhoH;
    regraY = cursor + M.entreBlocos / 2; cursor += M.entreBlocos;
    textoY = cursor; cursor += c.linhasDaDescricao * 11 - 2 + M.entreBlocos;
  } else if (c.aberto) {
    ouroY = cursor; cursor += M.ouroH + M.entreBlocos;
  }
  const botoes = c.aberto && c.oferece ? M.botaoH * 2 + 4 : M.botaoH;
  const botaoDy = cursor;
  const h = cursor + botoes + M.embaixo;
  const centroY = TREASURE_CHEST.y + TREASURE_CHEST.h / 2;
  const x = 355 - w / 2, y = Math.max(26, Math.round(centroY - h / 2));
  const by = y + botaoDy + (botoes - M.botaoH);
  const bx = x + (w - M.botaoW) / 2;
  return {
    painel: { x, y, w, h }, botao: { x: bx, y: by, w: M.botaoW, h: M.botaoH }, pegar: { x: bx, y: y + botaoDy, w: M.botaoW, h: M.botaoH },
    cabecalhoY, regraY, textoY, ouroY,
  };
}

/** Aplica o layout calculado nos retângulos do tesouro (que o clique e o desenho compartilham). */
export function aplicarLayoutDoTesouro(c: ConteudoDoTesouro): ReturnType<typeof layoutDoTesouro> {
  const l = layoutDoTesouro(c);
  Object.assign(TREASURE_PAINEL, l.painel);
  Object.assign(TREASURE_BUTTON, l.botao);
  Object.assign(TREASURE_TAKE, l.pegar);
  return l;
}

// ---------- Escolha de personagem ----------

/** Retrato do herói na faixa do alto da seleção: 48 unidades de lado (o rosto de 48 px em 2x, sem fração) e 4 de espaço entre eles. */
export const SELECT_TILE = 48;
const SELECT_GAP = 4;
export const SELECT_Y = 3;

/** Retrato do personagem `index` na faixa do alto (uma fileira com os 9, na ordem de liberação). */
export function characterTileRect(index: number): Rect {
  return { x: 8 + index * (SELECT_TILE + SELECT_GAP), y: SELECT_Y, w: SELECT_TILE, h: SELECT_TILE };
}
/** Painel de bronze à direita: nome, abas, atributos, mecânica e o baralho inicial. */
export const SELECT_DETAIL: Rect = { x: 160, y: 54, w: 312, h: 185 };
/** Folga do conteúdo do painel até a borda dele: 12 da moldura nova (24 px) + 2. */
export const SELECT_PAD = 14;
/** Abas do painel (Baralho, Talentos, Feitos e o Santuário geral). */
export function selectTabRect(i: number): Rect {
  const larguras = [58, 66, 54, 78]; // Baralho, Talentos, Feitos, Santuário: cada rótulo cabe inteiro
  const x = SELECT_DETAIL.x + SELECT_PAD + larguras.slice(0, i).reduce((s, w) => s + w + 4, 0);
  return { x, y: SELECT_DETAIL.y + SELECT_PAD + 19, w: larguras[i] ?? 58, h: 13 };
}
/** Caixa do baralho inicial (ou dos feitos), no pé do painel. */
export const SELECT_DECK: Rect = { x: SELECT_DETAIL.x + SELECT_PAD, y: SELECT_DETAIL.y + 106, w: SELECT_DETAIL.w - 2 * SELECT_PAD, h: 65 };
/** Seletor da aba Feitos ("Deste herói" | "Todos"), no alto da caixa; e o mesmo seletor no alto da lista completa de Feitos. */
export function feitosSeletorRect(i: number): Rect {
  return { x: SELECT_DECK.x + 6 + i * 92, y: SELECT_DECK.y + 8, w: i === 0 ? 88 : 56, h: 13 };
}
export function feitosSeletorTelaRect(i: number): Rect {
  return { x: 172 + i * 92, y: 4, w: i === 0 ? 88 : 56, h: 14 };
}
/** Escala das cartas do baralho inicial (a carta de combate de 106x155 px, 53x77,5 unidades, reduzida para caber na caixa). */
export const SELECT_CARTA_ESCALA = 0.7;
/** Mini-carta `i` de `n` no baralho inicial (a própria carta de combate, reduzida; mesma linha, espaços iguais). */
export function miniCartaRect(i: number, n: number): Rect {
  const w = 53 * SELECT_CARTA_ESCALA, h = 77.5 * SELECT_CARTA_ESCALA;
  const gap = n > 5 ? 3 : 8;
  const total = n * w + (n - 1) * gap;
  return { x: SELECT_DECK.x + (SELECT_DECK.w - total) / 2 + i * (w + gap), y: SELECT_DECK.y + 8, w, h };
}
/** Relíquia inicial (na linha de atributos) e a linha da mecânica: passar o mouse ou tocar mostra o texto inteiro. */
export const SELECT_RELIC: Rect = { x: SELECT_DETAIL.x + SELECT_PAD + 74, y: SELECT_DETAIL.y + 49, w: 144, h: 16 };
export const SELECT_MECANICA: Rect = { x: SELECT_DETAIL.x + SELECT_PAD, y: SELECT_DETAIL.y + 66, w: SELECT_DETAIL.w - 2 * SELECT_PAD, h: 33 };
/** Botão "Jogar" (peça botao_grande) no canto de baixo à direita. */
export const SELECT_PLAY_BUTTON: Rect = { x: 336, y: 243, w: 136, h: 22 };
/** "Voltar" no canto de baixo à esquerda da seleção. */
export const SELECT_BACK: Rect = { x: 8, y: 245, w: 52, h: 18 };

/** Botão "Opções" no canto de cima da tela inicial e logo abaixo do "Encerrar turno" no combate. */
export const OPCOES_TITLE_BUTTON: Rect = { x: 344, y: 6, w: 28, h: 16 };
export const OPCOES_COMBAT_BUTTON: Rect = { x: 455, y: 4.5, w: 18, h: 16.5 };
/** Tela cheia (só no computador): ao lado do menu, entre ele e as poções. */
export const TELA_CHEIA_BUTTON: Rect = { x: 433, y: 4.5, w: 18, h: 16.5 };
/** Linhas da tela de Opções (as mesmas das listas de desbloqueios e do Santuário do Herói). */
export const OPCOES_LINHAS = 5;

/** Botão de menu/opções na barra de cima do mapa, da loja e da fogueira (entre "PV" e "Ouro"; o canto direito é do botão de tela cheia do navegador). */
export const OPCOES_RUN_BUTTON: Rect = { x: 455, y: 4.5, w: 18, h: 16.5 }; // o mesmo lugar do combate: a barra do topo é igual em todas as telas
/** "Encerrar run" nas Opções abertas durante a run (abaixo do bloco de som; pede um segundo clique para confirmar). */
export const OPCOES_ENCERRAR_RUN: Rect = { x: 16, y: 198, w: 448, h: 22 };

/** Bloco de som da tela de Opções: Mudo e três volumes (geral, efeitos, música), em linhas baixas logo abaixo das de ligar e desligar. */
export const OPC_SOM_LINHAS = 5; // Mudo, três volumes e "Eco e efeitos de ambiente"
export const OPC_SOM_H = 15;
export function opcSomRect(linhas: number, i: number): Rect {
  return { x: 16, y: 24 + linhas * 27 + 3 + i * (OPC_SOM_H + 2), w: 448, h: OPC_SOM_H };
}
/** A barra de volume de uma linha do bloco de som. */
export function opcSomBarra(linhas: number, i: number): Rect {
  const r = opcSomRect(linhas, i);
  return { x: r.x + 200, y: r.y + 4, w: 150, h: 7 };
}
/** Que linha do bloco de som está sob (x, y), ou -1. */
export function opcSomAt(linhas: number, x: number, y: number): number {
  for (let i = 0; i < OPC_SOM_LINHAS; i++) if (inside(opcSomRect(linhas, i), x, y)) return i;
  return -1;
}

/** Botão "Voltar" no canto de cima (escolha de personagem e desbloqueios). */
export const BACK_BUTTON: Rect = { x: 392, y: 4, w: 84, h: 14 };
/** Botão de voltar do Santuário, mais largo para "Voltar (Esc)" caber inteiro. */
export const SANTUARIO_BACK_BUTTON: Rect = { x: 380, y: 4, w: 96, h: 14 };
/** Ascensão na escolha: caixa "Ascensão - 0 +" no pé da seleção. */
export const ASC_BOX: Rect = { x: 216, y: 245, w: 114, h: 18 };
export const ASC_MINUS: Rect = { x: 272, y: 247, w: 14, h: 14 };
export const ASC_PLUS: Rect = { x: 310, y: 247, w: 14, h: 14 };
/** Semente (opcional): o ícone e, ao lado dele, o campo. */
export const SEED_ICON: Rect = { x: 64, y: 247, w: 14, h: 14 };
export const SEED_FIELD: Rect = { x: 80, y: 247, w: 60, h: 14 };
/** Liga e desliga o Modo Equilibrado ("Equilibrado" inteiro). */
export const BALANCED_BUTTON: Rect = { x: 142, y: 245, w: 72, h: 18 };

// ---------- Tela inicial e desbloqueios ----------

/**
 * Onde cada botão do menu fica (na ordem de `app.titleButtons`): Continuar e Nova jornada dividem o botão grande; Exportar, Importar e
 * Sair ficam nas Opções e na Conta (retângulo vazio: nunca recebem clique).
 */
const MENU_SLOTS: Rect[] = [
  { x: 246, y: 62, w: 152, h: 46 }, { x: 246, y: 62, w: 152, h: 46 }, { x: 270, y: 112, w: 104, h: 12 },
  { x: 250, y: 130, w: 144, h: 22 }, { x: 250, y: 156, w: 144, h: 22 },
  { x: 0, y: 0, w: 0, h: 0 }, { x: 0, y: 0, w: 0, h: 0 }, { x: 0, y: 0, w: 0, h: 0 },
];
export function titleButtonRect(index: number): Rect {
  return MENU_SLOTS[index] ?? MENU_SLOTS[MENU_SLOTS.length - 1]!;
}

/** O botão do menu sob (x, y); `visiveis[i]` diz se o botão `i` está na tela (Continuar e Nova jornada nunca aparecem juntos). */
export function titleButtonAt(count: number, x: number, y: number, visiveis?: readonly boolean[]): number {
  for (let i = 0; i < count; i++) if (visiveis?.[i] !== false && inside(titleButtonRect(i), x, y)) return i;
  return -1;
}

/** O herói do menu (clique abre a página dele) e o logotipo da tela de título e do canto. */
export const MENU_HEROI: Rect = { x: 40, y: 90, w: 110, h: 160 };
export const LOGO_TITULO: Rect = { x: 214, y: 14, w: 172, h: 155 };
export const LOGO_CANTO: Rect = { x: 8, y: 5, w: 48, h: 43 };
/** Faixa com o nome e a frase do herói, embaixo no menu. */
export const MENU_FRASE: Rect = { x: 142, y: 200, w: 190, h: 56 };
/** Chão do herói da tela de título e do menu (os pés), e o centro dele. */
export const TITULO_HEROI_X = 95, TITULO_HEROI_PES = 246;


/** Linha `index` das listas de desbloqueios e do Santuário do Herói, com a rolagem `scroll` (em pixels) já descontada. */
export function listRowIndexAt(count: number, x: number, y: number, scroll = 0): number {
  if (!inside(LIST_VIEW, x, y)) return -1;
  for (let i = 0; i < count; i++) if (inside(unlockRowRect(i, scroll), x, y)) return i;
  return -1;
}

/** Área das listas de linhas (desbloqueios e Santuário): da faixa do título até a linha de informação. */
export const LIST_VIEW: Rect = { x: 16, y: 24, w: 448, h: 216 };
export const LIST_ROW_H = 27;

/** Linha do marco `index` nas listas de desbloqueios e do Santuário, deslocada pela rolagem em pixels. */
export function unlockRowRect(index: number, scroll = 0): Rect {
  return { x: 16, y: 24 + index * LIST_ROW_H - scroll, w: 448, h: 25 };
}

/** Rolagem máxima (px) de uma lista de `count` linhas de `rowH` px numa área de `viewH` px (0 se cabe tudo). */
export function maxScrollPx(count: number, rowH: number, viewH: number): number {
  return Math.max(0, count * rowH - 2 - viewH);
}

// ---------- Árvore de talentos (grade de retratos à esquerda, a árvore do escolhido à direita) ----------

/** Altura da linha da lista simples (personagens sem árvore nova). */
export const TALENT_ROW_H = 29;
/** Área rolável dos talentos (a árvore ou a lista), abaixo da faixa de personagens e do cabeçalho. */
export const TALENT_VIEW: Rect = { x: 8, y: 58, w: 458, h: 184 };
/** Altura de um andar da árvore e do nó dentro dele. */
export const TREE_ROW_H = 23;
export const TREE_NODE_H = 21;
const TREE_GAP = 6;
/** Largura de cada coluna (um ramo) da árvore. */
export const TREE_COL_W = Math.floor((TALENT_VIEW.w - 2 * TREE_GAP) / 3);
export const TREE_FLOORS = 7;

/** Faixa de personagens no alto da tela de talentos: `count` botões lado a lado. */
export function talentChipRect(index: number, count: number): Rect {
  const n = Math.max(1, count);
  const gap = 3;
  const w = Math.floor((W - 16 - (n - 1) * gap) / n);
  return { x: 8 + index * (w + gap), y: 20, w, h: 18 };
}
export function talentChipAt(count: number, x: number, y: number): number {
  for (let i = 0; i < count; i++) if (inside(talentChipRect(i, count), x, y)) return i;
  return -1;
}

/** Entrada mínima do desenho da árvore: o ramo, o andar e a posição (0 ou 1) do talento. */
export interface TalentSlot { branch?: string; floor?: number; slot?: number }
export interface TalentLayout { nodes: Rect[]; height: number; columns: number[] }

// ---------- Árvore nova (960x540: a árvore à esquerda, o painel de detalhe à direita; tudo cabe sem rolagem) ----------

/**
 * GRADE ÚNICA DA TELA DE TALENTOS (unidades; 1 unidade = 2 px da tela de 960x540). A moldura do fundo termina 6 unidades (12 px)
 * para dentro da borda; a área útil começa 12 unidades (24 px) depois, nos 4 lados. Tudo se alinha a ela.
 */
export const ARV_MOLDURA = 6;
export const ARV_MARGEM = 12;
export const ARV_UTIL: Rect = { x: ARV_MOLDURA + ARV_MARGEM, y: ARV_MOLDURA + ARV_MARGEM, w: W - 2 * (ARV_MOLDURA + ARV_MARGEM), h: H - 2 * (ARV_MOLDURA + ARV_MARGEM) };
/** O cabeçalho (nome, nível, pontos e Voltar) ocupa o alto da área útil; as duas áreas começam logo abaixo, com o mesmo topo e a mesma base. */
export const ARV_CABECALHO_H = 24;
const ARV_AREAS_Y = ARV_UTIL.y + ARV_CABECALHO_H;
const ARV_AREAS_H = ARV_UTIL.y + ARV_UTIL.h - ARV_AREAS_Y;
/** O painel de detalhe: 300 px (150 unidades) de largura, 24 px de espaço até a árvore e até a moldura. */
export const ARV_PAINEL_W = 150;
export const ARV_ENTRE = 12;
export const ARVORE_PAINEL: Rect = { x: ARV_UTIL.x + ARV_UTIL.w - ARV_PAINEL_W, y: ARV_AREAS_Y, w: ARV_PAINEL_W, h: ARV_AREAS_H };
export const ARVORE_VIEW: Rect = { x: ARV_UTIL.x, y: ARV_AREAS_Y, w: ARVORE_PAINEL.x - ARV_ENTRE - ARV_UTIL.x, h: ARV_AREAS_H };
/** Padding interno do painel (20 px). */
export const ARV_PAINEL_PAD = 10;
/** Botão Voltar no canto direito da área útil, e a linha do cabeçalho (o nome, "Pontos" e o botão partem do mesmo topo). */
export const ARV_VOLTAR: Rect = { x: ARV_UTIL.x + ARV_UTIL.w - 84, y: ARV_UTIL.y, w: 84, h: 14 };
/** Distância entre os andares 1 a 7 e o tronco: o tronco fica na base da área; os 7 andares, distribuídos por igual até a faixa dos nomes. */
export const ARV_ROW_H = 23;
export const ARV_FAIXA_NOMES_H = 16;
/** Lado do nó de um andar comum, do final (aro maior) e do tronco (aro de tronco). */
export const ARV_NO = 17;
export const ARV_FINAL = 20;
export const ARV_TRONCO = 20;
/** Coluna dos números dos andares, na lateral esquerda da área da árvore. */
export const ARV_NUMEROS_X = ARVORE_VIEW.x + 1;
/** Largura de uma coluna (um ramo): as 3 dividem a área por igual e o eixo de cada uma fica no meio dela. */
export const ARV_COL_W = Math.floor(ARVORE_VIEW.w / 3);
export const arvEixoX = (coluna: number): number => ARVORE_VIEW.x + Math.round(((coluna + 0.5) * ARVORE_VIEW.w) / 3);
/** y do centro do tronco (a meia altura da última fileira) e dos andares 1 a 7 (ARV_ROW_H entre eles, do tronco para cima). */
export const ARV_TRONCO_Y = ARVORE_VIEW.y + ARVORE_VIEW.h - 14;
export const arvCentroY = (floor: number): number => (floor <= 0 ? ARV_TRONCO_Y : ARV_TRONCO_Y - 30 - (floor - 1) * ARV_ROW_H);
/** y da barra que liga os dois nós do tronco aos eixos dos 3 ramos. */
export const ARV_BARRA_Y = arvCentroY(0) - 15;
/** Distância do centro de um nó de 2 opções ao eixo. */
export const ARV_LADO = 28;
/** Botões do painel, lado a lado na largura útil e alinhados na base (padding de 20 px). */
const ARV_BOTAO_W = Math.floor((ARV_PAINEL_W - 2 * ARV_PAINEL_PAD - 6) / 2);
export const APRENDER_BUTTON: Rect = { x: ARVORE_PAINEL.x + ARV_PAINEL_PAD, y: ARVORE_PAINEL.y + ARVORE_PAINEL.h - ARV_PAINEL_PAD - 15, w: ARV_BOTAO_W, h: 15 };
export const REFAZER_BUTTON: Rect = { x: ARVORE_PAINEL.x + ARVORE_PAINEL.w - ARV_PAINEL_PAD - ARV_BOTAO_W, y: APRENDER_BUTTON.y, w: ARV_BOTAO_W, h: 15 };

// ---------- Santuário do Herói (mesma moldura, grade e painel da árvore de talentos) ----------

/** O botão Voltar do Santuário é o mesmo da árvore (canto direito do cabeçalho). */
export const SANT_VOLTAR: Rect = ARV_VOLTAR;
/** Área da cena (altar e emblemas) e painel de detalhe (300 px, como o da árvore). */
export const SANT_CENA: Rect = ARVORE_VIEW;
export const SANT_PAINEL: Rect = ARVORE_PAINEL;
/** Botão Liga/Desliga da melhoria selecionada, no pé do painel, acima do total liberado (só para melhoria liberada). */
export const SANT_ALTERNAR: Rect = { x: SANT_PAINEL.x + ARV_PAINEL_PAD, y: SANT_PAINEL.y + SANT_PAINEL.h - ARV_PAINEL_PAD - 5 - 3 - 26 - 6 - 17, w: SANT_PAINEL.w - 2 * ARV_PAINEL_PAD, h: 14 };
/** Escala da arte (2 px por unidade) aplicada ao pedestal e ao emblema: o aro de 112 px vira 42 unidades. */
export const SANT_ESCALA = 0.75;
export const SANT_PEDESTAL = 56 * SANT_ESCALA;
export const SANT_EMBLEMA = 64 * SANT_ESCALA;
/** O altar (arte de 200x240 px) em 0,8: assenta na base da cena, ao centro do arco; a boca do braseiro fica a 8 unidades do topo. */
export const SANT_ALTAR_ESCALA = 0.8;
export const SANT_CENTRO_X = 152;
export const SANT_ALTAR: Rect = { x: SANT_CENTRO_X - (100 * SANT_ALTAR_ESCALA) / 2, y: SANT_CENA.y + SANT_CENA.h - 120 * SANT_ALTAR_ESCALA, w: 100 * SANT_ALTAR_ESCALA, h: 120 * SANT_ALTAR_ESCALA };
export const SANT_BOCA_Y = SANT_ALTAR.y + 8;
/** Centro do emblema `i` de `n` no arco: de baixo à esquerda, subindo até o alto e descendo até baixo à direita. */
export function santEmblemaCentro(i: number, n: number): { x: number; y: number } {
  const a = ((185 - (n <= 1 ? 95 : (i * 190) / (n - 1))) * Math.PI) / 180;
  return { x: SANT_CENTRO_X + 110 * Math.cos(a), y: 200 - 126 * Math.sin(a) };
}
/** Caixa de clique do emblema: o aro, o pedestal e os pontinhos de nível embaixo. */
export function santEmblemaRect(i: number, n: number): Rect {
  const c = santEmblemaCentro(i, n), m = SANT_PEDESTAL / 2;
  return { x: c.x - m, y: c.y - m, w: SANT_PEDESTAL, h: SANT_PEDESTAL + 10 };
}
export function santEmblemaAt(n: number, x: number, y: number): number {
  for (let i = 0; i < n; i++) if (inside(santEmblemaRect(i, n), x, y)) return i;
  return -1;
}

/**
 * Posição de cada talento (na ordem dada). Com `branches` (ids dos 3 ramos) é a árvore: um eixo por ramo, o andar 1 e o 7 no eixo,
 * os andares 2 a 6 com as duas opções lado a lado e o tronco embaixo, ao centro. Sem `branches` é uma lista simples de linhas.
 */
export function talentLayout(talents: readonly TalentSlot[], branches: readonly string[] | null): TalentLayout {
  const V = TALENT_VIEW;
  if (!branches) {
    return { nodes: talents.map((_, i) => ({ x: V.x, y: V.y + i * TALENT_ROW_H, w: V.w, h: TALENT_ROW_H - 2 })), height: talents.length * TALENT_ROW_H, columns: [] };
  }
  const columns = branches.map((_, c) => arvEixoX(c));
  const meio = ARVORE_VIEW.x + ARVORE_VIEW.w / 2;
  const tronco = talents.filter((t) => t.branch === "tronco");
  const nodes = talents.map((t): Rect => {
    const floor = t.floor ?? 0;
    const cy = arvCentroY(floor);
    const quadrado = (cx: number, lado: number): Rect => ({ x: Math.round(cx - lado / 2), y: Math.round(cy - lado / 2), w: lado, h: lado });
    if (t.branch === "tronco") {
      const i = Math.max(0, tronco.indexOf(t));
      return quadrado(meio + (i - (tronco.length - 1) / 2) * 34, ARV_TRONCO);
    }
    const c = Math.max(0, branches.indexOf(t.branch ?? ""));
    if (floor === 1) return quadrado(columns[c]!, ARV_NO);
    if (floor === TREE_FLOORS) return quadrado(columns[c]!, ARV_FINAL);
    return quadrado(columns[c]! + (t.slot === 1 ? ARV_LADO : -ARV_LADO), ARV_NO);
  });
  return { nodes, height: 0, columns };
}

/** Nó sob o ponto (x, y); -1 se nenhum. `scroll` só vale para a lista simples. */
export function talentNodeAt(layout: TalentLayout, x: number, y: number, scroll = 0): number {
  if (layout.columns.length > 0) {
    // Árvore: o nó e uma folga de 2 unidades em volta (dedo).
    return layout.nodes.findIndex((r) => inside({ x: r.x - 2, y: r.y - 2, w: r.w + 4, h: r.h + 4 }, x, y));
  }
  if (!inside(TALENT_VIEW, x, y)) return -1;
  return layout.nodes.findIndex((r) => inside({ ...r, y: r.y - scroll }, x, y));
}

/** Rolagem máxima (px) de um desenho de altura `height` na área dos talentos (a árvore não rola). */
export function talentMaxScroll(layout: TalentLayout): number {
  return layout.columns.length > 0 ? 0 : Math.max(0, layout.height - 2 - TALENT_VIEW.h);
}

/** Vizinho do nó `from` na direção (dx, dy) — o mais próximo daquele lado —, ou -1. */
export function talentNeighbor(layout: TalentLayout, from: number, dx: number, dy: number): number {
  const a = layout.nodes[from];
  if (!a) return -1;
  const ax = a.x + a.w / 2, ay = a.y + a.h / 2;
  const arvore = layout.columns.length > 0;
  const linha = arvore ? ARV_ROW_H : TREE_ROW_H;
  let best = -1, bestScore = Infinity;
  layout.nodes.forEach((r, i) => {
    if (i === from) return;
    const ddx = r.x + r.w / 2 - ax, ddy = r.y + r.h / 2 - ay;
    const along = dx !== 0 ? ddx * dx : ddy * dy;
    const across = dx !== 0 ? Math.abs(ddy) : Math.abs(ddx);
    if (along <= 0.5) return;
    if (dx !== 0 && across > linha / 2) return;
    const score = dx !== 0 ? along + across * 4 : along * 4 + across;
    if (score < bestScore) { bestScore = score; best = i; }
  });
  return best;
}

/** Barra de rolagem de uma área: a trilha (6 px, à direita da área) e o polegar; null quando tudo cabe. */
export function barraDeRolagem(view: Rect, contentH: number, scroll: number): { trilha: Rect; polegar: Rect } | null {
  if (contentH <= view.h) return null;
  const trilha = { x: view.x + view.w + 2, y: view.y, w: 4, h: view.h };
  const h = Math.max(8, Math.round(view.h * view.h / contentH));
  const max = contentH - view.h;
  const y = trilha.y + Math.round((trilha.h - h) * Math.min(1, Math.max(0, scroll / max)));
  return { trilha, polegar: { x: trilha.x, y, w: trilha.w, h } };
}

export function characterPanelAt(count: number, x: number, y: number): number {
  for (let i = 0; i < Math.min(count, 9); i++) if (inside(characterTileRect(i), x, y)) return i;
  return -1;
}

// ---------- Conta (login e save na nuvem) ----------

/** Botão "Conta" no canto da tela inicial. */
export const CONTA_BUTTON: Rect = { x: 376, y: 6, w: 98, h: 16 };

export interface LayoutDeConta {
  /** Caixas dos campos de texto (o rótulo fica 10 unidades acima). */
  campos: Rect[];
  /** Caixa de seleção do aceite da privacidade (null se a tela não tem). */
  aceite: Rect | null;
  /** Área do texto de privacidade (acima da caixa de seleção), ou null. */
  textoDePrivacidade: Rect | null;
  /** Os links "Termos de Uso" e "Política de Privacidade" sob a caixa de aceite (só na tela Criar conta). */
  links: { termos: Rect; privacidade: Rect } | null;
  botoes: Rect[];
  /** Onde as linhas de texto livre da tela (mensagens, dados da conta) começam. */
  linhasY: number;
}

/**
 * Posição de tudo numa tela de formulário: `nCampos` campos, aceite opcional e `nBotoes` botões, de cima para baixo.
 * Com 4 campos ou mais (Criar conta) o formulário é compacto, para caber na tela com os links dos Termos e da Privacidade.
 */
export function contaLayout(nCampos: number, comAceite: boolean, nBotoes: number, linhasAntes = 0): LayoutDeConta {
  const compacto = nCampos >= 4;
  let y = (compacto ? 22 : 36) + linhasAntes * 10;
  const campos: Rect[] = [];
  for (let i = 0; i < nCampos; i++) {
    campos.push({ x: 130, y: y + 10, w: 220, h: 16 });
    y += compacto ? 28 : 34;
  }
  let textoDePrivacidade: Rect | null = null;
  let aceite: Rect | null = null;
  let links: LayoutDeConta["links"] = null;
  if (comAceite && compacto) {
    aceite = { x: 130, y: y + 2, w: 12, h: 12 };
    links = { termos: { x: 130, y: y + 17, w: 94, h: 10 }, privacidade: { x: 230, y: y + 17, w: 144, h: 10 } };
    y += 32;
  } else if (comAceite) {
    textoDePrivacidade = { x: 130, y: y + 2, w: 220, h: 36 };
    aceite = { x: 130, y: y + 40, w: 12, h: 12 };
    y += 58;
  }
  const passo = compacto ? 18 : 20;
  const botoes: Rect[] = [];
  for (let i = 0; i < nBotoes; i++) botoes.push({ x: 150, y: y + i * passo, w: 180, h: 16 });
  return { campos, aceite, textoDePrivacidade, links, botoes, linhasY: y + nBotoes * passo + 2 };
}

// ---------- Lore: fala antes do chefe, epílogo e Diário ----------

/** Caixa de diálogo antes do chefe (embaixo, sobre a mão) e o botão "Pular" no canto dela. */
export const FALA_BOX: Rect = { x: 40, y: 142, w: 400, h: 92 };
export const FALA_PULAR: Rect = { x: FALA_BOX.x + FALA_BOX.w - 52, y: FALA_BOX.y + 4, w: 48, h: 13 };
/** Abas do Diário (Heróis, Bestiário) e a área rolável embaixo delas. */
export const DIARIO_ABAS: Rect[] = [{ x: 16, y: 22, w: 96, h: 14 }, { x: 116, y: 22, w: 96, h: 14 }];
export const DIARIO_VIEW: Rect = { x: 16, y: 42, w: 448, h: 198 };
export const DIARIO_HEROI_H = 74;
export const DIARIO_BICHO_H = 17;

export function diarioAbaAt(x: number, y: number): number {
  return DIARIO_ABAS.findIndex((r) => inside(r, x, y));
}
