// As runas da Carga Arcana do Espadachim Arcano. A folha nova (v12) não traz as runas: elas giram em volta da lâmina, desenhadas por cima.
//
//   runas/espadachim_arcano_lamina.json: um item por quadro da folha (0 a 53), { base_x, base_y, ponta_x, ponta_y, visivel }: a guarda
//     e a ponta da espada, em pixels da folha;
//   runas/runa_1.png a runa_6.png: tiras de 4 quadros de 24x24 (uma runa por ponto de Carga, na ordem em que foram ganhas).
//
// 1 runa por ponto de Carga Arcana, até 6; acima disso as 6 com o brilho pulsando mais forte. Elas giram numa elipse estreita ao longo da
// lâmina (centro no meio entre a base e a ponta, uma volta em ~3 s), igualmente espaçadas; metade da volta passa atrás do corpo e metade
// na frente. As runas não giram sobre si mesmas. Faltou um arquivo? `carregarRunasDaLamina` devolve null e o jogo segue sem as runas.
import { depsDoNavegador, type DepsDeCarregamento, type Fonte } from "./sprites";

export const RUNA_PX = 24;
export const RUNA_QUADROS = 4;
export const RUNA_FPS = 8;
export const RUNAS_MAX = 6;
/** Quantas runas aparecem fora do combate (seleção, mapa...). */
export const RUNAS_FORA_DO_COMBATE = 3;
/** Uma volta da órbita (ms). */
export const VOLTA_DAS_RUNAS_MS = 3000;
/** A runa nova sai da guarda e entra na órbita (ms). */
export const ENTRADA_DA_RUNA_MS = 250;
/** Sem Carga nenhuma: as runas entram na lâmina e disparam até o alvo (ms); a fração do tempo gasta entrando na lâmina. */
export const DISPARO_MS = 300;
export const DISPARO_ENTRADA = 0.4;
/** Semieixo menor da elipse (pixels da arte), perpendicular à lâmina; o maior é metade do comprimento da lâmina. Aberto (20): a runa de 24 px passa ao lado da lâmina em vez de cobri-la. */
export const ORBITA_LARGURA_PX = 20;
/** A transição suave quando a espada muda de pose (constante de tempo, ms) e o fade de quando a lâmina some do quadro (ms). */
export const SUAVIZA_MS = 60;
export const FADE_DA_LAMINA_MS = 150;

export interface PontoDaLamina { base_x: number; base_y: number; ponta_x: number; ponta_y: number; visivel: boolean }

export interface RunasDaLamina {
  /** A guarda e a ponta da espada em cada quadro da folha. */
  pontos: readonly PontoDaLamina[];
  /** As tiras runa_1 a runa_6. */
  tiras: readonly Fonte[];
}

/** Quantas runas aparecem para esta Carga: uma por ponto, de 0 a 6 (9 de Carga ainda são 6). */
export function quantidadeDeRunas(carga: number): number {
  return Math.max(0, Math.min(RUNAS_MAX, Math.floor(Number.isFinite(carga) ? carga : 0)));
}

/** Acima de 6 de Carga as seis runas brilham mais forte. */
export const sobrecarregada = (carga: number): boolean => carga > RUNAS_MAX;

/** O ponto da lâmina no quadro; undefined se o quadro não existe ou tem `visivel = false`. */
export function pontoDaLamina(r: Pick<RunasDaLamina, "pontos">, quadro: number): PontoDaLamina | undefined {
  const p = r.pontos[quadro];
  return p && p.visivel ? p : undefined;
}

/** O quadro da tira no instante `tempoMs`; parado no primeiro com "reduzir movimento". */
export function quadroDaRuna(tempoMs: number, reduzir = false): number {
  return reduzir ? 0 : Math.floor((Math.max(0, tempoMs) * RUNA_FPS) / 1000) % RUNA_QUADROS;
}

/** O brilho extra (0 a 1) por cima da runa: só com sobrecarga, pulsando (~1,5 vezes por segundo). */
export function brilhoDaRuna(tempoMs: number, sobrecarga: boolean, reduzir = false): number {
  if (!sobrecarga) return 0;
  return reduzir ? 0.6 : 0.6 + 0.4 * Math.sin((tempoMs / 1000) * Math.PI * 3);
}

export interface Ponto { x: number; y: number }
export interface Lamina { base: Ponto; ponta: Ponto }

/**
 * A runa no ângulo `theta` da órbita: centro no meio da lâmina, semieixo maior ao longo dela (metade do comprimento) e menor
 * perpendicular. `frente` é quando passa na frente do corpo (a metade da volta em que sin(theta) > 0).
 */
export function posicaoNaOrbita(l: Lamina, theta: number): Ponto & { frente: boolean } {
  const cx = (l.base.x + l.ponta.x) / 2, cy = (l.base.y + l.ponta.y) / 2;
  const dx = l.ponta.x - l.base.x, dy = l.ponta.y - l.base.y;
  const comp = Math.hypot(dx, dy) || 1;
  const ux = dx / comp, uy = dy / comp, vx = -uy, vy = ux;
  const a = comp / 2, b = ORBITA_LARGURA_PX;
  const along = a * Math.cos(theta), side = b * Math.sin(theta);
  return { x: cx + ux * along + vx * side, y: cy + uy * along + vy * side, frente: Math.sin(theta) > 0 };
}

/** Com "reduzir movimento": a runa `i` de `n` parada ao longo da lâmina, igualmente espaçada entre a guarda e a ponta. */
export function posicaoParada(l: Lamina, i: number, n: number): Ponto {
  const t = (i + 1) / (n + 1);
  return { x: l.base.x + (l.ponta.x - l.base.x) * t, y: l.base.y + (l.ponta.y - l.base.y) * t };
}

/** A espada suavizada entre os quadros da folha: onde a lâmina está agora, e a opacidade (some com `visivel = false`). */
export interface EstadoDaLamina { lamina: Lamina | null; alfa: number; tempoMs: number | null }
export const estadoNovoDaLamina = (): EstadoDaLamina => ({ lamina: null, alfa: 0, tempoMs: null });

/** Anda a suavização um passo: a lâmina segue a do quadro (sem salto) e a opacidade sobe ou desce em ~0,15 s. Devolve o próprio estado. */
export function atualizarLamina(e: EstadoDaLamina, alvo: PontoDaLamina | undefined, tempoMs: number, reduzir = false): EstadoDaLamina {
  const dt = e.tempoMs === null ? Infinity : Math.max(0, tempoMs - e.tempoMs);
  e.tempoMs = tempoMs;
  if (alvo) {
    const novo: Lamina = { base: { x: alvo.base_x, y: alvo.base_y }, ponta: { x: alvo.ponta_x, y: alvo.ponta_y } };
    const f = reduzir || !e.lamina || !Number.isFinite(dt) ? 1 : 1 - Math.exp(-dt / SUAVIZA_MS);
    const l = e.lamina;
    e.lamina = f >= 1 || !l ? novo : {
      base: { x: l.base.x + (novo.base.x - l.base.x) * f, y: l.base.y + (novo.base.y - l.base.y) * f },
      ponta: { x: l.ponta.x + (novo.ponta.x - l.ponta.x) * f, y: l.ponta.y + (novo.ponta.y - l.ponta.y) * f },
    };
  }
  const passo = reduzir || !Number.isFinite(dt) ? 1 : dt / FADE_DA_LAMINA_MS;
  e.alfa = alvo ? Math.min(1, e.alfa + passo) : Math.max(0, e.alfa - passo);
  return e;
}

/** O que mudou na Carga: a runa nova que entra (a quantidade de antes e quando) e, se zerou, o disparo. */
export interface MudancaDasRunas {
  entrada?: { de: number; desdeMs: number } | null;
  disparo?: { n: number; desdeMs: number; alvos: readonly Ponto[] } | null;
}

export interface OpcoesDasRunas extends MudancaDasRunas {
  escala: number;
  pixelsPorUnidade: number;
  pixelFisico: number;
  ancora: { x: number; y: number };
  tempoMs: number;
  /** Quantas runas (0 a 6) e se brilham mais forte. */
  n: number;
  sobrecarga?: boolean;
  reduzir?: boolean;
}

export interface RunaDesenhada {
  /** Qual tira (0 a 5), o quadro nela, o canto superior esquerdo e o lado em unidades, a opacidade, o brilho extra e a camada. */
  tira: number; quadro: number; x: number; y: number; lado: number; alfa: number; brilho: number; frente: boolean;
}

const suave = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Onde cada runa cai agora, em unidades da tela, e em que camada (`frente` = depois do corpo). Pura: o estado da lâmina já vem
 * suavizado por `atualizarLamina`. Vazio se a lâmina não está visível neste quadro.
 */
export function calcularRunas(est: EstadoDaLamina, x: number, y: number, o: OpcoesDasRunas): RunaDesenhada[] {
  const l = est.lamina;
  if (!l || est.alfa <= 0) return [];
  const ppu = o.pixelsPorUnidade, fis = o.pixelFisico, k = o.escala / ppu;
  const snap = (v: number) => Math.round(v * ppu * fis) / (ppu * fis);
  const ox = snap(x), oy = snap(y);
  const aTela = (p: Ponto): Ponto => ({ x: ox + (p.x - o.ancora.x) * k, y: oy + (p.y - o.ancora.y) * k });
  const reduzir = o.reduzir ?? false;
  const quadro = quadroDaRuna(o.tempoMs, reduzir);
  const brilho = brilhoDaRuna(o.tempoMs, o.sobrecarga ?? false, reduzir);
  const lado = RUNA_PX * k;
  const saida: RunaDesenhada[] = [];
  const poe = (tira: number, c: Ponto, alfa: number, frente: boolean) => {
    saida.push({ tira, quadro, x: snap(c.x - lado / 2), y: snap(c.y - lado / 2), lado, alfa: alfa * est.alfa, brilho, frente });
  };

  // Disparo: as runas entram na lâmina e vão até o alvo, juntas (~0,3 s); com "reduzir movimento" só somem.
  const d = o.disparo;
  if (d && !reduzir) {
    const t = (o.tempoMs - d.desdeMs) / DISPARO_MS;
    if (t >= 0 && t < 1) {
      const ponta = aTela(l.ponta);
      for (let j = 0; j < d.n; j++) {
        const noMeio = aTela(posicaoParada(l, j, d.n));
        const orbita = aTela(posicaoNaOrbita(l, (o.tempoMs / VOLTA_DAS_RUNAS_MS) * Math.PI * 2 + (j * Math.PI * 2) / d.n));
        let c: Ponto;
        if (t < DISPARO_ENTRADA) {
          const e = suave(t / DISPARO_ENTRADA);
          c = { x: lerp(orbita.x, noMeio.x, e), y: lerp(orbita.y, noMeio.y, e) };
        } else {
          const e = (t - DISPARO_ENTRADA) / (1 - DISPARO_ENTRADA);
          const alvo = d.alvos.length > 0 ? d.alvos[j % d.alvos.length]! : ponta;
          const p = e * e; // acelera até chegar
          c = { x: lerp(noMeio.x, alvo.x, p), y: lerp(noMeio.y, alvo.y, p) };
        }
        poe(j, c, t > 0.85 ? (1 - t) / 0.15 : 1, true);
      }
    }
  }

  const n = Math.max(0, Math.min(RUNAS_MAX, Math.floor(o.n)));
  const volta = (o.tempoMs / VOLTA_DAS_RUNAS_MS) * Math.PI * 2;
  const en = o.entrada;
  const e = en && !reduzir ? Math.max(0, Math.min(1, (o.tempoMs - en.desdeMs) / ENTRADA_DA_RUNA_MS)) : 1;
  const de = en && e < 1 ? Math.min(en.de, n) : n;
  const espaco = de + (n - de) * suave(e); // o espaçamento passa suave de n-1 para n runas
  for (let i = 0; i < n; i++) {
    if (reduzir) { poe(i, aTela(posicaoParada(l, i, n)), 1, true); continue; }
    const orb = posicaoNaOrbita(l, volta + (i * Math.PI * 2) / Math.max(1, espaco));
    const nova = en && e < 1 && i >= de;
    if (nova) {
      const g = suave(e), guarda = l.base;
      poe(i, aTela({ x: lerp(guarda.x, orb.x, g), y: lerp(guarda.y, orb.y, g) }), g, orb.frente);
    } else poe(i, aTela(orb), 1, orb.frente);
  }
  return saida;
}

/** Desenha uma das camadas (`frente` ou a de trás) das runas já calculadas, 1:1, com o brilho extra por cima quando há sobrecarga. */
export function desenharRunas(ctx: CanvasRenderingContext2D, r: RunasDaLamina, lista: readonly RunaDesenhada[], frente: boolean): number {
  let n = 0;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const antes = ctx.globalAlpha;
  for (const q of lista) {
    if (q.frente !== frente) continue;
    const img = r.tiras[q.tira];
    if (!img) continue;
    ctx.globalAlpha = antes * q.alfa;
    ctx.drawImage(img as unknown as CanvasImageSource, q.quadro * RUNA_PX, 0, RUNA_PX, RUNA_PX, q.x, q.y, q.lado, q.lado);
    if (q.brilho > 0) {
      const op = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = antes * q.alfa * Math.min(1, q.brilho) * 0.55;
      ctx.drawImage(img as unknown as CanvasImageSource, q.quadro * RUNA_PX, 0, RUNA_PX, RUNA_PX, q.x, q.y, q.lado, q.lado);
      ctx.globalCompositeOperation = op;
    }
    n++;
  }
  ctx.globalAlpha = antes;
  ctx.restore();
  return n;
}

function validar(def: unknown, url: string): PontoDaLamina[] {
  if (!Array.isArray(def) || def.length === 0) throw new Error(`Lâmina inválida (${url}): esperava uma lista de quadros`);
  return def.map((p, i) => {
    const q = p as Partial<PontoDaLamina> | null;
    if (!q || ![q.base_x, q.base_y, q.ponta_x, q.ponta_y].every((v) => typeof v === "number") || typeof q.visivel !== "boolean") {
      throw new Error(`Lâmina inválida (${url}): o quadro ${i} precisa de base_x, base_y, ponta_x, ponta_y e visivel`);
    }
    return { base_x: q.base_x!, base_y: q.base_y!, ponta_x: q.ponta_x!, ponta_y: q.ponta_y!, visivel: q.visivel };
  });
}

/** Carrega o JSON e as seis tiras; qualquer falha (arquivo que ainda não existe, tira curta) vira null: sem runas, sem erro. */
export async function carregarRunasDaLamina(json: string, pasta: string, deps: DepsDeCarregamento = depsDoNavegador): Promise<RunasDaLamina | null> {
  try {
    const pontos = validar(await deps.json(json), json);
    const tiras = await Promise.all(Array.from({ length: RUNAS_MAX }, async (_, i) => {
      const nome = `runa_${i + 1}`;
      const img = await deps.imagem(`${pasta}${nome}.png`);
      if (img.width < RUNA_QUADROS * RUNA_PX || img.height < RUNA_PX) throw new Error(`a tira ${nome} tem ${img.width}x${img.height}`);
      return img;
    }));
    return { pontos, tiras: tiras as unknown as Fonte[] };
  } catch {
    return null;
  }
}
