// A lua na mão da Bruxa Astral. A folha nova (v3) vem SEM a lua: ela é desenhada por cima, no ponto da mão de cada quadro.
//
//   lua/bruxa_astral_lua.json: um item por quadro da folha (0 a 53), { x, y, visivel }, o centro da lua em pixels da folha;
//   lua/lua_crescente.png, lua_cheia.png, lua_minguante.png: tiras de 6 quadros de 64x64 (a lua em si, que gira/brilha).
//
// Tudo aqui é puro (sem canvas próprio): o desenho recebe o contexto e as medidas de quem chama. Faltou um arquivo? `carregarLuaDaMao`
// devolve null e o jogo segue sem a lua, sem erro.
import { depsDoNavegador, type DepsDeCarregamento, type Fonte } from "./sprites";

/** Lado do quadro da lua (pixels da arte) e quantos quadros tem cada tira. */
export const LUA_QUADRO_PX = 64;
export const LUA_QUADROS = 6;
/** Velocidade do brilho da lua (quadros por segundo). */
export const LUA_FPS = 8;
/** As fases do jogo (0 crescente, 1 cheia, 2 minguante) e o nome da tira de cada uma. */
export const TIRAS_DA_LUA = ["lua_crescente", "lua_cheia", "lua_minguante"] as const;
/** Fase usada fora do combate. */
export const FASE_FORA_DO_COMBATE = 1;
/** Quanto leva a troca de fase: a lua antiga some e a nova aparece (ms). */
export const TROCA_DA_LUA_MS = 300;
/** Amplitude da flutuação da lua (pixels da arte): 1 a 2 px. */
export const FLUTUACAO_DA_LUA_PX = 1.5;
/** Eclipse Total: as três luas menores giram em volta da mão (raio em pixels da arte, escala em relação à lua grande e volta em ms). */
export const ORBITA_RAIO_PX = 30;
export const ORBITA_ESCALA = 0.5;
export const ORBITA_VOLTA_MS = 3600;

export interface PontoDaLua { x: number; y: number; visivel: boolean }

export interface LuaDaMao {
  /** O centro da lua em cada quadro da folha. */
  pontos: readonly PontoDaLua[];
  /** As tiras, na ordem das fases do jogo (crescente, cheia, minguante). */
  tiras: readonly [Fonte, Fonte, Fonte];
}

/** O ponto da lua no quadro `quadro` da folha; undefined se o quadro não existe, e a lua não é desenhada com `visivel = false`. */
export function pontoDaLua(lua: Pick<LuaDaMao, "pontos">, quadro: number): PontoDaLua | undefined {
  const p = lua.pontos[quadro];
  return p && p.visivel ? p : undefined;
}

/** O quadro da tira que está na tela no instante `tempoMs`; parado no primeiro com "reduzir movimento". */
export function quadroDaLua(tempoMs: number, reduzir = false): number {
  if (reduzir) return 0;
  return Math.floor((Math.max(0, tempoMs) * LUA_FPS) / 1000) % LUA_QUADROS;
}

/** Deslocamento vertical da flutuação, em pixels inteiros da arte (-2 a 2); zero com "reduzir movimento". */
export function flutuacaoDaLua(tempoMs: number, reduzir = false): number {
  if (reduzir) return 0;
  return Math.round(Math.sin((tempoMs / 1000) * Math.PI) * FLUTUACAO_DA_LUA_PX);
}

/** A tira da fase (0, 1 ou 2); outro valor cai na cheia. */
export function tiraDaFase(lua: Pick<LuaDaMao, "tiras">, fase: number): Fonte {
  return lua.tiras[fase === 0 || fase === 1 || fase === 2 ? fase : FASE_FORA_DO_COMBATE];
}

/**
 * A troca de fase: a lua que sai e a que entra, cada uma com a sua opacidade (0 a 1) no instante `decorridoMs` desde a troca.
 * Sem troca em andamento (ou com "reduzir movimento") só a atual aparece, inteira.
 */
export function transicaoDaLua(de: number | null, para: number, decorridoMs: number, reduzir = false): { fase: number; alfa: number }[] {
  if (de === null || de === para || reduzir || decorridoMs >= TROCA_DA_LUA_MS) return [{ fase: para, alfa: 1 }];
  const p = Math.max(0, decorridoMs) / TROCA_DA_LUA_MS;
  return [{ fase: de, alfa: 1 - p }, { fase: para, alfa: p }];
}

/** Os centros das três luas menores do Eclipse Total no instante `tempoMs` (pixels da arte, a partir do centro da lua grande). */
export function posicoesDaOrbita(tempoMs: number, reduzir = false): { dx: number; dy: number }[] {
  const base = reduzir ? 0 : (tempoMs / ORBITA_VOLTA_MS) * Math.PI * 2;
  return [0, 1, 2].map((i) => {
    const a = base + (i * Math.PI * 2) / 3 - Math.PI / 2;
    return { dx: Math.round(Math.cos(a) * ORBITA_RAIO_PX), dy: Math.round(Math.sin(a) * ORBITA_RAIO_PX * 0.6) };
  });
}

export interface OpcoesDaLua {
  /** Pixels internos por pixel da folha do herói (1 = 1:1). */
  escala: number;
  /** Pixels internos por unidade do contexto e pixels físicos por pixel interno (como em `OpcoesDeDesenho`). */
  pixelsPorUnidade: number;
  pixelFisico: number;
  /** A âncora da folha do herói (pixels da folha): o ponto (x, y) do chão cai nela. */
  ancora: { x: number; y: number };
  /** O quadro da folha do herói que está na tela. */
  quadro: number;
  /** Instante do relógio do jogo (ms): move o brilho e a flutuação. */
  tempoMs: number;
  reduzir?: boolean;
  /** Fase a mostrar; com `de` e `desdeMs`, a troca em andamento. */
  fase: number;
  de?: number | null;
  desdeMs?: number;
  /** Eclipse Total ativo: no lugar da lua grande, as três luas menores em órbita. */
  eclipse?: boolean;
  /** O clarão de dano: a lua também vira branca. */
  flash?: boolean;
  /** O contorno de destaque (como o do herói): a mesma silhueta, deslocada. */
  contorno?: { cor: string; px: number; alfa?: number };
  /** Cria canvas fora da tela para o clarão e o contorno (sem ele, esses dois são ignorados). */
  criarCanvas?: DepsDeCarregamento["criarCanvas"];
}

/** Silhuetas já pintadas (cor, fase, quadro) para o clarão e o contorno. */
const silhuetas = new WeakMap<object, Map<string, ReturnType<NonNullable<DepsDeCarregamento["criarCanvas"]>>>>();

function silhuetaDaLua(img: Fonte, quadro: number, cor: string, criar: NonNullable<DepsDeCarregamento["criarCanvas"]>): CanvasImageSource | null {
  const mapa = silhuetas.get(img) ?? new Map();
  silhuetas.set(img, mapa);
  const chave = `${quadro}|${cor}`;
  let c = mapa.get(chave);
  if (!c) {
    c = criar(LUA_QUADRO_PX, LUA_QUADRO_PX);
    const g = c.getContext("2d");
    if (!g) return null;
    g.clearRect(0, 0, LUA_QUADRO_PX, LUA_QUADRO_PX);
    g.drawImage(img as unknown as CanvasImageSource, quadro * LUA_QUADRO_PX, 0, LUA_QUADRO_PX, LUA_QUADRO_PX, 0, 0, LUA_QUADRO_PX, LUA_QUADRO_PX);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = cor;
    g.fillRect(0, 0, LUA_QUADRO_PX, LUA_QUADRO_PX);
    g.globalCompositeOperation = "source-over";
    mapa.set(chave, c);
  }
  return c as unknown as CanvasImageSource;
}

const OITO: readonly (readonly [number, number])[] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

/**
 * Desenha a lua da fase atual (ou as três do Eclipse) no ponto da mão do quadro `quadro`. (`x`, `y`) é o chão do herói, o mesmo
 * ponto do `SpriteAnimado.desenhar`. Devolve quantas luas desenhou (0 se o quadro não mostra a lua).
 */
export function desenharLuaNaMao(ctx: CanvasRenderingContext2D, lua: LuaDaMao, x: number, y: number, o: OpcoesDaLua): number {
  const ponto = pontoDaLua(lua, o.quadro);
  if (!ponto) return 0;
  const ppu = o.pixelsPorUnidade, fis = o.pixelFisico, k = o.escala / ppu; // pixel da arte, em unidades do contexto
  const snap = (v: number) => Math.round(v * ppu * fis) / (ppu * fis);
  const reduzir = o.reduzir ?? false;
  const qd = quadroDaLua(o.tempoMs, reduzir);
  const cx = snap(x) + (ponto.x - o.ancora.x) * k;
  const cy = snap(y) + (ponto.y - o.ancora.y + flutuacaoDaLua(o.tempoMs, reduzir)) * k;
  const luas = o.eclipse
    ? posicoesDaOrbita(o.tempoMs, reduzir).map((p, i) => ({ fase: i, alfa: 1, dx: p.dx, dy: p.dy, esc: ORBITA_ESCALA }))
    : transicaoDaLua(o.de ?? null, o.fase, o.tempoMs - (o.desdeMs ?? -1e9), reduzir).map((t) => ({ ...t, dx: 0, dy: 0, esc: 1 }));
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const antes = ctx.globalAlpha;
  for (const l of luas) {
    const img = tiraDaFase(lua, l.fase);
    const lado = LUA_QUADRO_PX * l.esc * k;
    const dx = cx + l.dx * k - lado / 2, dy = cy + l.dy * k - lado / 2;
    const sx = qd * LUA_QUADRO_PX;
    if (o.contorno && o.criarCanvas) {
      const sil = silhuetaDaLua(img, qd, o.contorno.cor, o.criarCanvas);
      if (sil) {
        ctx.globalAlpha = antes * l.alfa * (o.contorno.alfa ?? 1);
        const d = o.contorno.px / ppu;
        for (const [ox, oy] of OITO) ctx.drawImage(sil, 0, 0, LUA_QUADRO_PX, LUA_QUADRO_PX, dx + ox * d, dy + oy * d, lado, lado);
      }
    }
    ctx.globalAlpha = antes * l.alfa;
    const branca = o.flash && o.criarCanvas ? silhuetaDaLua(img, qd, "#ffffff", o.criarCanvas) : null;
    if (branca) ctx.drawImage(branca, 0, 0, LUA_QUADRO_PX, LUA_QUADRO_PX, dx, dy, lado, lado);
    else ctx.drawImage(img as unknown as CanvasImageSource, sx, 0, LUA_QUADRO_PX, LUA_QUADRO_PX, dx, dy, lado, lado);
  }
  ctx.globalAlpha = antes;
  ctx.restore();
  return luas.length;
}

/** Valida o JSON da lua: uma lista de { x, y, visivel }. */
function validar(def: unknown, url: string): PontoDaLua[] {
  if (!Array.isArray(def) || def.length === 0) throw new Error(`Lua inválida (${url}): esperava uma lista de quadros`);
  return def.map((p, i) => {
    const q = p as Partial<PontoDaLua> | null;
    if (!q || typeof q.x !== "number" || typeof q.y !== "number" || typeof q.visivel !== "boolean") throw new Error(`Lua inválida (${url}): o quadro ${i} precisa de x, y e visivel`);
    return { x: q.x, y: q.y, visivel: q.visivel };
  });
}

/** Carrega o JSON e as três tiras. Qualquer falha (arquivo que ainda não existe, tira curta) vira null: sem lua, mas sem erro. */
export async function carregarLuaDaMao(json: string, pasta: string, deps: DepsDeCarregamento = depsDoNavegador): Promise<LuaDaMao | null> {
  try {
    const pontos = validar(await deps.json(json), json);
    const tiras = await Promise.all(TIRAS_DA_LUA.map(async (n) => {
      const img = await deps.imagem(`${pasta}${n}.png`);
      if (img.width < LUA_QUADROS * LUA_QUADRO_PX || img.height < LUA_QUADRO_PX) throw new Error(`a tira ${n} tem ${img.width}x${img.height}`);
      return img;
    }));
    return { pontos, tiras: tiras as unknown as LuaDaMao["tiras"] };
  } catch {
    return null;
  }
}
