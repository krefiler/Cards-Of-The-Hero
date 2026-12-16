// Faísca de impacto padrão: 6–10 pixels quadrados que se espalham por ~200 ms no ponto atingido, na cor do tipo de dano.
// Feita só com partículas desenhadas no código (sem arte): serve a todo dano que não tem efeito próprio no contato.

import type { TipoDano } from "../engine";

export type TipoDeDano = "fisico" | "fogo" | "gelo" | "raio" | "sangue" | "natureza" | "sombra";

export const TIPOS_DE_DANO: readonly TipoDeDano[] = ["fisico", "fogo", "gelo", "raio", "sangue", "natureza", "sombra"];

/** Cor da faísca de cada tipo (o núcleo, mais claro, é desenhado por cima em branco). */
export const COR_DA_FAISCA: Record<TipoDeDano, string> = {
  fisico: "#fff2b0", // branco-amarelo
  fogo: "#ff8a1f", // laranja
  gelo: "#6fc4ff", // azul
  raio: "#ffe93a", // amarelo
  sangue: "#d62828", // vermelho
  natureza: "#6fcf4f", // verde
  sombra: "#9a55d6", // roxo
};

export const FAISCA_MS = 200;
export const FAISCA_MIN = 6;
export const FAISCA_MAX = 10;

/** O tipo de dano pela origem (status, relíquia...): o que não é conhecido é pancada. */
export function tipoDaFonte(id: string | undefined, sangramento = false): TipoDano {
  if (sangramento) return "sangue";
  switch (id) {
    case "burn": case "flameAura": return "fogo";
    case "chill": case "frozen": return "gelo";
    case "shock": case "overload": return "raio";
    case "poison": case "slowToxin": return "veneno";
    case "rooted": return "natureza";
    case "bleed": return "sangue";
    case "shadow": return "sombra";
    default: return "contundente";
  }
}

/** A cor da faísca de um tipo de dano. */
export function faiscaDoTipo(t: TipoDano | undefined): TipoDeDano {
  switch (t) {
    case "fogo": case "gelo": case "raio": case "sombra": case "sangue": case "natureza": return t;
    case "veneno": case "alquimia": return "natureza";
    case "arcano": return "sombra";
    default: return "fisico"; // lâmina, contundente, perfurante e mordida: branco-amarelo
  }
}

export interface Particula { dx: number; dy: number; tam: number; nucleo: boolean }

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** As partículas de uma faísca (deslocamento final em unidades internas): de 6 a 10, em direções espalhadas. */
export function particulasDaFaisca(seed: number): Particula[] {
  const rnd = mulberry(seed * 2654435761 + 12345);
  const n = FAISCA_MIN + Math.floor(rnd() * (FAISCA_MAX - FAISCA_MIN + 1));
  const lista: Particula[] = [];
  for (let i = 0; i < n; i++) {
    const ang = ((i + rnd() * 0.8) / n) * Math.PI * 2;
    const dist = 7 + rnd() * 8;
    lista.push({ dx: Math.cos(ang) * dist, dy: Math.sin(ang) * dist * 0.8 - 2, tam: rnd() < 0.3 ? 2 : 1, nucleo: i % 3 === 0 });
  }
  return lista;
}

/** Desenha a faísca `tMs` depois do golpe, em (x, y) (unidades internas). `quadrado(x, y, w, h, cor)` pinta um pixel/retângulo. */
export function desenharFaisca(
  quadrado: (x: number, y: number, w: number, h: number, cor: string, alfa: number) => void,
  x: number, y: number, tMs: number, tipo: TipoDeDano, seed: number,
): void {
  if (tMs < 0 || tMs >= FAISCA_MS) return;
  const t = tMs / FAISCA_MS;
  const sai = 1 - (1 - t) * (1 - t); // sai rápido e desacelera
  const alfa = t < 0.5 ? 1 : 1 - (t - 0.5) / 0.5;
  for (const p of particulasDaFaisca(seed)) {
    const px = Math.round(x + p.dx * sai), py = Math.round(y + p.dy * sai + t * t * 3); // uma queda leve no fim
    quadrado(px, py, p.tam, p.tam, p.nucleo ? "#ffffff" : COR_DA_FAISCA[tipo], alfa);
  }
}
