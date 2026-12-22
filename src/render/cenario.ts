// Cenário do combate: qual imagem de fundo usar (por ato, tipo de sala e semente), as partículas leves de cada ato
// e a luz ambiente. Nada aqui desenha o herói, os inimigos nem a interface: é só o que fica atrás deles.
import type { EncounterKind } from "../engine/types";

export type TipoDeCenario = "combate" | "elite" | "chefe" | "fogueira" | "loja" | "evento" | "tesouro";

/**
 * Quantas imagens existem em public/assets/cenarios/ato<N>/ (ato<N>_combate_<n>.webp, n de 1 até a contagem; os outros tipos
 * têm uma só, ato<N>_<tipo>.webp). A lista é
 * explícita para o jogo saber, sem pedir arquivos que não existem; o teste `cenario.test.ts` confere com o disco.
 */
export const CENARIOS_DISPONIVEIS: Readonly<Record<number, Partial<Record<TipoDeCenario, number>>>> = {
  1: { combate: 3, elite: 1, chefe: 1, fogueira: 1, loja: 1, evento: 1, tesouro: 1 },
  2: { combate: 3, elite: 1, chefe: 1, fogueira: 1, loja: 1, evento: 1, tesouro: 1 },
  3: { combate: 3, elite: 1, chefe: 1, fogueira: 1, loja: 1, evento: 1, tesouro: 1 },
};

/** Se não há imagem do tipo pedido, tenta estes, em ordem (chefe → elite → combate). */
const ALTERNATIVAS: Record<TipoDeCenario, readonly TipoDeCenario[]> = {
  combate: [],
  elite: ["combate"],
  chefe: ["elite", "combate"],
  fogueira: ["combate"],
  loja: ["combate"],
  evento: ["combate"],
  tesouro: ["evento", "combate"],
};

export const caminhoDoCenario = (ato: number, tipo: TipoDeCenario, n: number): string =>
  `/assets/cenarios/ato${ato}/ato${ato}_${tipo}${tipo === "combate" ? `_${n}` : ""}.webp`;

/** O tipo de cenário de uma luta (normal → combate, elite → elite, chefe → chefe). */
export const tipoDeCenarioDaLuta = (kind: EncounterKind): TipoDeCenario => (kind === "boss" ? "chefe" : kind === "elite" ? "elite" : "combate");

/** Mistura a semente num inteiro sem sinal (para sortear a variação sem repetir o padrão da semente). */
function misturar(semente: number): number {
  let h = (semente | 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * O caminho da imagem do cenário: o tipo pedido (uma variação sorteada pela semente); sem nenhuma, o tipo mais próximo do
 * mesmo ato; sem nenhuma, null (o jogo desenha os retângulos de antes).
 */
export function escolherCenario(ato: number, tipo: TipoDeCenario, semente: number, disponiveis: Readonly<Record<number, Partial<Record<TipoDeCenario, number>>>> = CENARIOS_DISPONIVEIS): string | null {
  for (const t of [tipo, ...ALTERNATIVAS[tipo]]) {
    const n = disponiveis[ato]?.[t] ?? 0;
    if (n > 0) return caminhoDoCenario(ato, t, 1 + (misturar(semente) % n));
  }
  return null;
}

// ---------------------------------------------------------------- Partículas

type Forma = "poeira" | "folha" | "nevoa" | "fagulha" | "brasa" | "cinza";

interface Particula { forma: Forma; x: number; y: number; vx: number; vy: number; fase: number; tam: number }

/** Quantas partículas de cada forma por ato (na tela cheia); no celular vale a metade. */
const POR_ATO: Record<number, readonly (readonly [Forma, number])[]> = {
  1: [["poeira", 14], ["folha", 5]],
  2: [["nevoa", 5], ["fagulha", 8]],
  3: [["brasa", 14], ["cinza", 10]],
};

function gerador(semente: number): () => number {
  let a = misturar(semente) || 1;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Luz ambiente de cada ato: o tom que cobre os sprites (opção do código, desligada por padrão). */
export const LUZ_AMBIENTE: Record<number, string> = {
  1: "rgba(255,176,96,0.10)",
  2: "rgba(120,150,230,0.12)",
  3: "rgba(255,96,48,0.12)",
};

/** Largura e altura do mundo em unidades (a tela de 480x270). */
export interface Mundo { w: number; h: number; chaoY: number }

export class ParticulasDeCenario {
  private ps: Particula[] = [];
  private tempo = 0;

  /** `intensidade` 1 = tela cheia; 0,5 = celular. */
  constructor(readonly ato: number, semente: number, private readonly mundo: Mundo, intensidade = 1) {
    const rnd = gerador(semente * 31 + ato);
    const lista = POR_ATO[ato] ?? POR_ATO[1]!;
    for (const [forma, n] of lista) {
      const total = Math.max(1, Math.round(n * intensidade));
      for (let i = 0; i < total; i++) this.ps.push(this.nova(forma, rnd, true));
    }
  }

  get quantidade(): number { return this.ps.length; }

  private nova(forma: Forma, rnd: () => number, inicial: boolean): Particula {
    const { w, h, chaoY } = this.mundo;
    const x = rnd() * w;
    const fase = rnd() * Math.PI * 2;
    switch (forma) {
      case "poeira": return { forma, x, y: inicial ? rnd() * chaoY : chaoY * (0.4 + rnd() * 0.6), vx: 1.2 + rnd() * 1.5, vy: -0.5 - rnd() * 0.8, fase, tam: 1 };
      case "folha": return { forma, x, y: inicial ? rnd() * chaoY : -4, vx: 2 + rnd() * 2, vy: 4 + rnd() * 3, fase, tam: 2 };
      case "nevoa": return { forma, x: inicial ? x : -40, y: chaoY - 6 + rnd() * 40, vx: 1.5 + rnd() * 2, vy: 0, fase, tam: 50 + rnd() * 40 };
      case "fagulha": return { forma, x, y: inicial ? chaoY * (0.3 + rnd() * 0.7) : chaoY, vx: 0.5 + rnd(), vy: -2 - rnd() * 2, fase, tam: 1 };
      case "brasa": return { forma, x, y: inicial ? rnd() * h : h + 2, vx: 0.5 + rnd(), vy: -(5 + rnd() * 5), fase, tam: 1 };
      case "cinza": return { forma, x, y: inicial ? rnd() * h : h + 2, vx: 1 + rnd() * 1.5, vy: -(2 + rnd() * 3), fase, tam: 1 };
    }
  }

  /** Avança `dtMs`. Quem sai da tela volta pelo lado de onde nasce. */
  atualizar(dtMs: number): void {
    const s = Math.min(dtMs, 100) / 1000;
    this.tempo += s;
    const { w, h } = this.mundo;
    const rnd = gerador(Math.floor(this.tempo * 1000));
    this.ps = this.ps.map((p) => {
      const balanço = Math.sin(this.tempo * 0.9 + p.fase);
      const x = p.x + (p.vx + (p.forma === "folha" || p.forma === "cinza" ? balanço * 3 : 0)) * s;
      const y = p.y + p.vy * s;
      const fora = x > w + 60 || y > h + 6 || y < -6;
      return fora ? this.nova(p.forma, rnd, false) : { ...p, x, y };
    });
  }

  /** Desenha em unidades do jogo (o contexto já está na escala da tela). */
  desenhar(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const p of this.ps) {
      const pisca = 0.5 + 0.5 * Math.sin(this.tempo * 2.2 + p.fase);
      const x = Math.round(p.x), y = Math.round(p.y);
      switch (p.forma) {
        case "poeira": ctx.fillStyle = `rgba(255,214,120,${0.25 + 0.4 * pisca})`; ctx.fillRect(x, y, 1, 1); break;
        case "folha": ctx.fillStyle = Math.floor(p.fase * 3) % 2 ? "rgba(168,128,52,0.8)" : "rgba(96,140,56,0.8)"; ctx.fillRect(x, y, 3, 2); ctx.fillRect(x + 1, y + 1, 1, 1); break;
        case "nevoa": {
          const g = ctx.createRadialGradient(x, y, 0, x, y, p.tam) as CanvasGradient | undefined;
          if (!g) break;
          g.addColorStop(0, "rgba(196,210,230,0.16)"); g.addColorStop(1, "rgba(196,210,230,0)");
          ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.22); ctx.translate(-x, -y);
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, p.tam, 0, Math.PI * 2); ctx.fill(); ctx.restore();
          break;
        }
        case "fagulha": ctx.fillStyle = `rgba(255,190,90,${0.3 + 0.6 * pisca})`; ctx.fillRect(x, y, 1, 1); break;
        case "brasa": ctx.fillStyle = `rgba(255,${110 + Math.round(70 * pisca)},50,${0.45 + 0.4 * pisca})`; ctx.fillRect(x, y, 1, 1); break;
        case "cinza": ctx.fillStyle = "rgba(170,170,180,0.4)"; ctx.fillRect(x, y, 1, 1); break;
      }
    }
    ctx.restore();
  }
}
