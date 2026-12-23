// A fumaça da capa do Assassino. A folha nova (v5) vem SEM a fumaça: ela é desenhada ATRÁS do corpo, presa a um ponto de cada quadro.
//
//   sombra/assassino_sombra.json: um item por quadro da folha (0 a 53), { x, y, visivel }: onde o encaixe da fumaça cai, em pixels da folha;
//   sombra/sombra_capa_p.png, _m.png, _g.png: tiras de 8 quadros de 128x128 (pequena, média, grande), com o encaixe em (112, 64).
//
// Reaproveita de `lua-mao.ts` o ponto por quadro e o fade entre níveis. Faltou um arquivo? `carregarSombraDaCapa` devolve null e o jogo
// segue sem a fumaça, sem erro.
import { depsDoNavegador, type DepsDeCarregamento, type Fonte } from "./sprites";
import { pontoDaLua, transicaoDaLua, type PontoDaLua } from "./lua-mao";

export const SOMBRA_QUADRO_PX = 128;
export const SOMBRA_QUADROS = 8;
export const SOMBRA_FPS = 10;
/** O ponto do quadro da tira que cai no ponto do JSON (pixels da arte). */
export const SOMBRA_ENCAIXE = { x: 112, y: 64 } as const;
/** As tiras, na ordem dos níveis: 0 pequena (p), 1 média (m), 2 grande (g). */
export const TIRAS_DA_SOMBRA = ["sombra_capa_p", "sombra_capa_m", "sombra_capa_g"] as const;
/** O estouro de quando se gasta Sombra: a fumaça de antes cresce e some (ms) e quanto ela cresce. */
export const ESTOURO_MS = 300;
export const ESTOURO_ESCALA = 1.3;

/** O nível da fumaça para a Sombra que o herói tem: 0 → p; 1 e 2 → m; 3 ou mais → g. Fora do combate vale 0 (p). */
export function nivelDaSombra(sombra: number): 0 | 1 | 2 {
  return sombra >= 3 ? 2 : sombra >= 1 ? 1 : 0;
}

/** O quadro da tira no instante `tempoMs`; parado no primeiro com "reduzir movimento". */
export function quadroDaSombra(tempoMs: number, reduzir = false): number {
  return reduzir ? 0 : Math.floor((Math.max(0, tempoMs) * SOMBRA_FPS) / 1000) % SOMBRA_QUADROS;
}

export interface SombraDaCapa {
  pontos: readonly PontoDaLua[];
  tiras: readonly [Fonte, Fonte, Fonte];
}

export interface OpcoesDaSombra {
  escala: number;
  pixelsPorUnidade: number;
  pixelFisico: number;
  ancora: { x: number; y: number };
  quadro: number;
  tempoMs: number;
  reduzir?: boolean;
  /** Nível a mostrar; com `de` e `desdeMs`, o fade da troca (~0,3 s). */
  nivel: number;
  de?: number | null;
  desdeMs?: number;
  /** Gastou Sombra num golpe: a fumaça do nível de antes estoura (cresce e some) enquanto vale o nível novo. */
  estouro?: { nivel: number; desdeMs: number } | null;
}

/** O que sai: quantas camadas desenhou (0 se o quadro não mostra a fumaça). */
export function desenharSombraDaCapa(ctx: CanvasRenderingContext2D, s: SombraDaCapa, x: number, y: number, o: OpcoesDaSombra): number {
  const ponto = pontoDaLua(s, o.quadro);
  if (!ponto) return 0;
  const ppu = o.pixelsPorUnidade, fis = o.pixelFisico, k = o.escala / ppu;
  const snap = (v: number) => Math.round(v * ppu * fis) / (ppu * fis);
  const reduzir = o.reduzir ?? false;
  const sx = quadroDaSombra(o.tempoMs, reduzir) * SOMBRA_QUADRO_PX;
  const ex = snap(x) + (ponto.x - o.ancora.x) * k, ey = snap(y) + (ponto.y - o.ancora.y) * k; // onde o encaixe cai
  const camadas = transicaoDaLua(o.de ?? null, o.nivel, o.tempoMs - (o.desdeMs ?? -1e9), reduzir).map((c) => ({ nivel: c.fase, alfa: c.alfa, esc: 1 }));
  const dt = o.estouro ? o.tempoMs - o.estouro.desdeMs : ESTOURO_MS;
  if (o.estouro && !reduzir && dt >= 0 && dt < ESTOURO_MS) {
    const p = dt / ESTOURO_MS;
    camadas.unshift({ nivel: o.estouro.nivel, alfa: 0.8 * (1 - p), esc: 1 + (ESTOURO_ESCALA - 1) * p });
  }
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const antes = ctx.globalAlpha;
  for (const c of camadas) {
    const img = s.tiras[c.nivel === 0 || c.nivel === 1 || c.nivel === 2 ? c.nivel : 0];
    const lado = SOMBRA_QUADRO_PX * k * c.esc;
    // O encaixe fica fixo no ponto; a camada que estoura cresce em torno dele.
    const dx = ex - SOMBRA_ENCAIXE.x * k * c.esc, dy = ey - SOMBRA_ENCAIXE.y * k * c.esc;
    ctx.globalAlpha = antes * c.alfa;
    ctx.drawImage(img as unknown as CanvasImageSource, sx, 0, SOMBRA_QUADRO_PX, SOMBRA_QUADRO_PX, dx, dy, lado, lado);
  }
  ctx.globalAlpha = antes;
  ctx.restore();
  return camadas.length;
}

function validar(def: unknown, url: string): PontoDaLua[] {
  if (!Array.isArray(def) || def.length === 0) throw new Error(`Sombra inválida (${url}): esperava uma lista de quadros`);
  return def.map((p, i) => {
    const q = p as Partial<PontoDaLua> | null;
    if (!q || typeof q.x !== "number" || typeof q.y !== "number" || typeof q.visivel !== "boolean") throw new Error(`Sombra inválida (${url}): o quadro ${i} precisa de x, y e visivel`);
    return { x: q.x, y: q.y, visivel: q.visivel };
  });
}

/** Carrega o JSON e as três tiras; qualquer falha (arquivo que ainda não existe, tira curta) vira null: sem fumaça, sem erro. */
export async function carregarSombraDaCapa(json: string, pasta: string, deps: DepsDeCarregamento = depsDoNavegador): Promise<SombraDaCapa | null> {
  try {
    const pontos = validar(await deps.json(json), json);
    const tiras = await Promise.all(TIRAS_DA_SOMBRA.map(async (n) => {
      const img = await deps.imagem(`${pasta}${n}.png`);
      if (img.width < SOMBRA_QUADROS * SOMBRA_QUADRO_PX || img.height < SOMBRA_QUADRO_PX) throw new Error(`a tira ${n} tem ${img.width}x${img.height}`);
      return img;
    }));
    return { pontos, tiras: tiras as unknown as SombraDaCapa["tiras"] };
  } catch {
    return null;
  }
}
