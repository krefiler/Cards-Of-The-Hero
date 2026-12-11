// Fases da Lua na tela (Bruxa Astral): as três luas do HUD em pixel art (24x24, desenhadas em código), a dica ao passar o
// mouse e o destaque do texto das cartas quando a fase atual bate com a condição. Puro: sem canvas nem DOM.
import { BLOQUEIO_DA_MINGUANTE, CARTAS_DA_CRESCENTE, DANO_DA_CHEIA, INSTABILIDADE_VOLATIL, NOMES_DAS_FASES, proximaFase } from "../engine";

/** Lado de uma lua em pixels internos (12 unidades de tela). */
export const LUA_PX = 24;

/** Cores de cada tipo de pixel da lua. */
export const CORES_DA_LUA: Record<string, string> = {
  "#": "#1a1c2c", // contorno
  o: "#f4e6b8",   // parte iluminada
  d: "#333c57",   // parte na sombra
  k: "#c9b98a",   // crateras
};

const cache = new Map<number, string[]>();

/**
 * Os 24x24 pixels da lua da fase (0 Crescente, 1 Cheia, 2 Minguante): "#" contorno, "o" iluminado, "d" sombra,
 * "k" cratera, "." vazio. A Crescente é iluminada à direita e a Minguante à esquerda.
 */
export function pixelsDaLua(fase: number): string[] {
  const feito = cache.get(fase);
  if (feito) return feito;
  const c = (LUA_PX - 1) / 2, r = 10.5;
  const dentro = (x: number, y: number, cx: number, rr: number) => (x - cx) ** 2 + (y - c) ** 2 <= rr * rr;
  // O disco que apaga a parte iluminada: empurrado para o lado de onde a luz vai embora.
  const sombra = fase === 0 ? c - 6.5 : c + 6.5;
  const linhas: string[] = [];
  for (let y = 0; y < LUA_PX; y++) {
    let linha = "";
    for (let x = 0; x < LUA_PX; x++) {
      if (!dentro(x, y, c, r + 1)) { linha += "."; continue; }
      if (!dentro(x, y, c, r)) { linha += "#"; continue; }
      const aceso = fase === 1 || !dentro(x, y, sombra, r - 0.5);
      linha += aceso ? "o" : "d";
    }
    linhas.push(linha);
  }
  if (fase === 1) {
    // Crateras da Lua Cheia: pequenas manchas.
    for (const [cx, cy, w] of [[8, 8, 3], [14, 13, 4], [9, 16, 2], [15, 6, 2]] as const) {
      for (let dy = 0; dy < (w > 2 ? 2 : 1); dy++) {
        const l = [...linhas[cy + dy]!];
        for (let dx = 0; dx < w; dx++) if (l[cx + dx] === "o") l[cx + dx] = "k";
        linhas[cy + dy] = l.join("");
      }
    }
  }
  cache.set(fase, linhas);
  return linhas;
}

/** Trechos horizontais de pixels iguais de uma linha: [coluna, tamanho, tipo]. Um `fillRect` por trecho, em vez de um por pixel. */
export function trechosDaLinha(linha: string): [number, number, string][] {
  const out: [number, number, string][] = [];
  let i = 0;
  while (i < linha.length) {
    const ch = linha[i]!;
    let j = i;
    while (j < linha.length && linha[j] === ch) j++;
    if (ch !== ".") out.push([i, j - i, ch]);
    i = j;
  }
  return out;
}

const BONUS = [
  `compra ${CARTAS_DA_CRESCENTE} carta a mais no início do turno`,
  `seus golpes causam +${DANO_DA_CHEIA} de dano`,
  `ganha ${BLOQUEIO_DA_MINGUANTE} de bloqueio ao encerrar o turno`,
];

/** O texto da dica do indicador: o bônus da fase atual e o da próxima (e os poderes que mudam a regra). */
export function dicaDaLua(fase: number, statuses: Record<string, number>): { title: string; body: string } {
  const prox = proximaFase(fase);
  const partes = [
    `Agora (${NOMES_DAS_FASES[fase]}): ${BONUS[fase]}.`,
    (statuses["eternalMoon"] ?? 0) > 0
      ? `Lua Eterna: a fase só avança por cartas. A próxima seria a ${NOMES_DAS_FASES[prox]}.`
      : `Próxima (${NOMES_DAS_FASES[prox]}): ${BONUS[prox]}.`,
  ];
  if ((statuses["eclipseTotal"] ?? 0) > 0) partes.push("Eclipse Total: os três bônus valem ao mesmo tempo.");
  return { title: `Lua ${NOMES_DAS_FASES[fase]}`, body: partes.join(" ") };
}

export type RotuloDeFase = "Crescente" | "Cheia" | "Minguante";
const ROTULOS: { texto: string; fase: number }[] = [
  { texto: "Crescente:", fase: 0 }, { texto: "Cheia:", fase: 1 }, { texto: "Minguante:", fase: 2 },
  { texto: "Cresc:", fase: 0 }, { texto: "Ming:", fase: 2 },
  // Rótulos do Alquimista: valem com Instabilidade 3+ (fase -1 = "não é de fase").
  { texto: "Volátil:", fase: -1 }, { texto: "Volát:", fase: -1 },
];

/** A fase de uma linha que começa com "Crescente:", "Cheia:" ou "Minguante:" (também as abreviações), ou null. */
export function faseDaLinha(linha: string): number | null {
  const l = ROTULOS.find((r) => linha.startsWith(r.texto));
  return l ? l.fase : null;
}

/** A condição de fase da carta bate com a fase de agora? (o Eclipse Total liga as três) */
/** A linha começa com "Volát:" (o efeito só vale com Instabilidade 3+)? */
export const ehLinhaVolatil = (linha: string): boolean => linha.startsWith("Volát:") || linha.startsWith("Volátil:");

/** O "Volátil:" da carta vale agora? */
export const volatilAtivo = (instabilidade: number | null): boolean => instabilidade !== null && instabilidade >= INSTABILIDADE_VOLATIL;

export function faseBate(fase: number | null, statuses: Record<string, number>, da: number): boolean {
  return fase !== null && (fase === da || (statuses["eclipseTotal"] ?? 0) > 0);
}

export interface Trecho { texto: string; destaque: boolean; /** Número que subiu por um talento: pintado de verde. */ verde?: boolean }

/** Tira as marcas de número aumentado (`MARCA_ABRE`/`MARCA_FECHA`) das linhas e parte os trechos nelas; o verde segue pelas linhas se a marca não fechou. */
export function partirMarcas(linhas: Trecho[][]): Trecho[][] {
  let verde = false;
  return linhas.map((partes) => partes.flatMap((p) => {
    const out: Trecho[] = [];
    let atual = "";
    const fecha = () => { if (atual) out.push({ texto: atual, destaque: p.destaque, ...(verde ? { verde: true } : {}) }); atual = ""; };
    for (const ch of p.texto) {
      if (ch === "\u0001") { fecha(); verde = true; } else if (ch === "\u0002") { fecha(); verde = false; } else atual += ch;
    }
    fecha();
    return out;
  }));
}

/**
 * Parte as linhas já quebradas do texto de uma carta em trechos, marcando como destaque o que vem depois de um rótulo
 * de fase ("Cheia: cause 9.") até o ponto final, quando a fase atual é aquela. O destaque continua pelas linhas seguintes.
 */
export function destacarFases(linhas: string[], fase: number | null, statuses: Record<string, number>, instabilidade: number | null = null): Trecho[][] {
  let ativo = false;
  return linhas.map((linha) => {
    const trechos: Trecho[] = [];
    let atual = "";
    const fecha = () => { if (atual) trechos.push({ texto: atual, destaque: ativo }); atual = ""; };
    for (let i = 0; i < linha.length; i++) {
      const rotulo = ROTULOS.find((r) => linha.startsWith(r.texto, i) && (i === 0 || linha[i - 1] === " "));
      if (rotulo) {
        fecha();
        ativo = rotulo.fase === -1 ? volatilAtivo(instabilidade) : faseBate(fase, statuses, rotulo.fase);
        atual = rotulo.texto;
        i += rotulo.texto.length - 1;
        continue;
      }
      atual += linha[i];
      if (linha[i] === "." && ativo) { fecha(); ativo = false; }
    }
    fecha();
    return trechos;
  });
}
