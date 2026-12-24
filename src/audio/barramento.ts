// Barramento único do áudio: efeitos e música passam por um limitador suave antes do destino, e os efeitos de combate
// ganham um eco por ato (envio paralelo com reverb gerado por código). Só Web Audio nativo. Cada nó novo é opcional:
// se o contexto não o tem (navegador antigo, contexto falso dos testes), o som segue pelo caminho de antes, sem erro.

/** Limitador suave: um DynamicsCompressor com limiar baixo, razão alta, ataque rápido e soltura curta. */
export const LIMITADOR = { limiarDb: -6, razao: 12, ataqueS: 0.003, solturaS: 0.15, joelhoDb: 6 } as const;

export interface EcoDoAto {
  /** Duração da cauda (s). */
  dur: number;
  /** Quanto do som seco volta pelo eco (0 a 1). */
  envio: number;
  /** Corte do passa-baixa da resposta (Hz): quanto menor, mais escuro. */
  corteHz: number;
}
/** O eco de cada ato: floresta (curto, claro), catacumbas (longo), cume (médio e mais escuro). */
export const ECO_POR_ATO: Readonly<Record<number, EcoDoAto>> = {
  1: { dur: 0.5, envio: 0.08, corteHz: 7000 },
  2: { dur: 1.6, envio: 0.18, corteHz: 4500 },
  3: { dur: 1.0, envio: 0.12, corteHz: 2200 },
};
/** Fade ao trocar de eco (ao mudar de ato, entrar e sair do combate). */
export const FADE_DO_ECO_S = 0.5;
/** Posição estéreo: de -0,5 (esquerda) a 0,5 (direita); o centro é 0. */
export const PAN_MAX = 0.5;

export const limitarPan = (p: number): number => (Number.isFinite(p) ? Math.min(PAN_MAX, Math.max(-PAN_MAX, p)) : 0);

/** Interface e música são secas: só os efeitos de combate recebem eco. */
export const temEco = (evento: string): boolean => !evento.startsWith("ui.");

/** A resposta ao impulso do eco: ruído com queda exponencial (−60 dB no fim) e passa-baixa de um polo. Um canal por vez. */
export function gerarImpulso(taxa: number, dur: number, corteHz: number, saida: Float32Array, rnd: () => number = Math.random): void {
  const n = Math.min(saida.length, Math.max(1, Math.floor(taxa * dur)));
  const k = Math.log(1000) / dur; // 60 dB de queda em `dur`
  const a = 1 - Math.exp((-2 * Math.PI * corteHz) / taxa);
  let y = 0;
  for (let i = 0; i < saida.length; i++) {
    if (i >= n) { saida[i] = 0; continue; }
    y += a * ((rnd() * 2 - 1) - y);
    saida[i] = y * Math.exp((-k * i) / taxa);
  }
}

/** O pedaço da Web Audio API que o barramento usa; tudo além do básico é opcional. */
export interface ContextoDoBarramento {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly destination: unknown;
  createGain(): any;
  createBuffer(canais: number, tamanho: number, taxa: number): any;
  createDynamicsCompressor?(): any;
  createConvolver?(): any;
  createStereoPanner?(): any;
}

interface CadeiaDeEco { envio: any; nivel: any; alvo: number }

export class Barramento {
  /** Onde cada fonte liga: o limitador, ou o destino quando o contexto não tem compressor. */
  readonly saida: any;
  readonly limitador: any | null = null;
  private cadeias = new Map<number, CadeiaDeEco>();
  private atoAtual: number | null = null;

  constructor(private readonly ctx: ContextoDoBarramento) {
    let lim: any = null;
    try {
      lim = ctx.createDynamicsCompressor?.() ?? null;
      if (lim) {
        const p = (nome: string, v: number) => { if (lim[nome]) lim[nome].value = v; };
        p("threshold", LIMITADOR.limiarDb); p("ratio", LIMITADOR.razao); p("attack", LIMITADOR.ataqueS); p("release", LIMITADOR.solturaS); p("knee", LIMITADOR.joelhoDb);
        lim.connect(ctx.destination);
      }
    } catch { lim = null; }
    this.limitador = lim;
    this.saida = lim ?? ctx.destination;
  }

  get temPan(): boolean { return typeof this.ctx.createStereoPanner === "function"; }
  get temEco(): boolean { return typeof this.ctx.createConvolver === "function"; }

  /** Um panner estéreo com a posição pedida (limitada), ou null onde não existe. */
  criarPan(pan: number): any | null {
    if (!this.temPan) return null;
    try {
      const p = this.ctx.createStereoPanner!();
      if (p?.pan) p.pan.value = limitarPan(pan);
      return p ?? null;
    } catch { return null; }
  }

  /** A entrada do eco do ato (para ligar uma camada de som em paralelo), ou null sem eco. */
  envioDoAto(ato: number): any | null {
    return this.cadeia(ato)?.envio ?? null;
  }

  private cadeia(ato: number): CadeiaDeEco | null {
    const feita = this.cadeias.get(ato);
    if (feita) return feita;
    const eco = ECO_POR_ATO[ato];
    if (!eco || !this.temEco) return null;
    try {
      const ctx = this.ctx;
      const conv = ctx.createConvolver!();
      const taxa = ctx.sampleRate;
      const n = Math.max(1, Math.floor(taxa * eco.dur));
      const buf = ctx.createBuffer(2, n, taxa);
      for (let c = 0; c < 2; c++) gerarImpulso(taxa, eco.dur, eco.corteHz, buf.getChannelData(c) as Float32Array);
      conv.buffer = buf;
      const envio = ctx.createGain();
      const nivel = ctx.createGain();
      nivel.gain.value = 0;
      envio.connect(conv);
      conv.connect(nivel);
      nivel.connect(this.saida);
      const c: CadeiaDeEco = { envio, nivel, alvo: 0 };
      this.cadeias.set(ato, c);
      return c;
    } catch { return null; }
  }

  /** Eco do ato `ato` (ou nenhum, com null): o anterior some e o novo sobe, em 0,5 s. */
  definirAto(ato: number | null): void {
    if (ato === this.atoAtual) return;
    const agora = this.ctx.currentTime;
    if (this.atoAtual !== null) this.rampa(this.cadeias.get(this.atoAtual), 0, agora);
    this.atoAtual = ato;
    if (ato !== null) {
      const c = this.cadeia(ato);
      if (c) this.rampa(c, ECO_POR_ATO[ato]!.envio, agora);
    }
  }

  get ato(): number | null { return this.atoAtual; }

  /** O nível (0 a 1) a que o eco do ato está indo agora. */
  nivelDoAto(ato: number): number { return this.cadeias.get(ato)?.alvo ?? 0; }

  private rampa(c: CadeiaDeEco | undefined, alvo: number, agora: number): void {
    if (!c) return;
    const g = c.nivel.gain;
    c.alvo = alvo;
    g.cancelScheduledValues?.(agora);
    g.setValueAtTime?.(g.value ?? 0, agora);
    if (g.linearRampToValueAtTime) g.linearRampToValueAtTime(alvo, agora + FADE_DO_ECO_S);
    else g.value = alvo;
  }
}

const barramentos = new WeakMap<object, Barramento>();
/** O barramento do contexto (um só: efeitos e música dividem o mesmo limitador). */
export function barramentoDe(ctx: ContextoDoBarramento): Barramento {
  let b = barramentos.get(ctx);
  if (!b) { b = new Barramento(ctx); barramentos.set(ctx, b); }
  return b;
}
