// Motor de som: Web Audio. Cada evento é uma lista de camadas curtas e sobrepostas: arquivos (.mp3/.ogg gerados com o
// earshot, em public/assets/sons/) ou, onde não há arquivo (ou ele falhou ao carregar), a síntese estilo sfxr (osciladores,
// ruído, envelopes) de data/sons_sintese.json, que serve de reserva: nenhum evento fica mudo.
// O contexto só nasce depois do primeiro clique (`desbloquear`), como os navegadores exigem. O motor não conhece o
// navegador: recebe uma fábrica de contexto, o que o deixa testável.
import { barramentoDe, limitarPan, passaPeloMundo, temEco, type Barramento } from "./barramento";
import { INTERVALOS_DE_SOM, MAPA_DE_SONS, MAPA_DE_SINTESE, eventoVaria, type CamadaDeSom, type MapaDeSons } from "./sons";

/** O pedaço da Web Audio API que o motor usa (o `AudioContext` real serve; nos testes entra um falso). */
export interface ContextoDeSom {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly destination: unknown;
  readonly state?: string;
  resume?(): Promise<void>;
  createOscillator(): any;
  createGain(): any;
  createBufferSource(): any;
  createBiquadFilter(): any;
  createBuffer(canais: number, tamanho: number, taxa: number): any;
  /** Opcionais: sem eles o som toca pelo caminho de antes (sem limitador, eco nem posição). */
  createDynamicsCompressor?(): any;
  createConvolver?(): any;
  createStereoPanner?(): any;
  decodeAudioData?(dados: ArrayBuffer): Promise<any>;
}

export interface VolumesDoSom {
  /** Volume geral, de efeitos e de música (0 a 1). A música ainda não existe: o volume só fica guardado. */
  geral: number;
  efeitos: number;
  musica: number;
  mudo: boolean;
}

export const VOLUMES_PADRAO: VolumesDoSom = { geral: 0.8, efeitos: 1, musica: 0.7, mudo: false };
/** Variação leve de tom a cada toque (±5%). */
export const VARIACAO_DE_TOM = 0.05;
/** Intervalo mínimo entre dois toques do mesmo evento (s): evita dobrar o som quando o jogo o pede duas vezes seguidas. */
const INTERVALO_MIN_S = 0.025;
const MAX_CAMADAS_VIVAS = 40;

export const limitar01 = (v: number): number => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

/** Aplica a variação de tom: `rnd` em [0, 1) dá um fator entre 0,95 e 1,05. */
/** Variação do combate: altura (playbackRate) entre 0,94 e 1,06 e volume ±10%. */
export const VARIACAO_DE_ALTURA = 0.06;
export const VARIACAO_DE_VOLUME = 0.1;
export function taxaDeAltura(rnd: number): number {
  return 1 + (rnd * 2 - 1) * VARIACAO_DE_ALTURA;
}

export function variarTom(freq: number, rnd: number): number {
  return freq * (1 + (rnd * 2 - 1) * VARIACAO_DE_TOM);
}

/** O volume final dos efeitos: geral × efeitos, e zero no mudo. */
export function volumeDosEfeitos(v: VolumesDoSom): number {
  return v.mudo ? 0 : limitar01(v.geral) * limitar01(v.efeitos);
}

export class MotorDeSom {
  private ctx: ContextoDeSom | null = null;
  private ruido: unknown = null;
  private ultimo = new Map<string, number>();
  private vivas = 0;
  private arquivos = new Map<string, unknown>();
  /** Arquivos que não carregaram (o evento toca a síntese de reserva). */
  private falhos = new Set<string>();
  /** Quantas camadas já foram iniciadas (para os testes e para depurar). */
  camadasIniciadas = 0;
  /** Avisado a cada evento que de fato tocou (a música usa para cair ~5 dB no golpe enorme, na vitória e na derrota). */
  aoTocar?: (evento: string) => void;
  /** Eco e posição ligados (a opção "Eco e efeitos de ambiente") e o ato do combate em curso (null: fora do combate). */
  private ambienteLigado = true;
  private ato: number | null = null;

  constructor(
    private readonly volumes: () => VolumesDoSom,
    private readonly criarContexto: () => ContextoDeSom | null,
    private readonly mapa: MapaDeSons = MAPA_DE_SONS,
    private readonly sorte: () => number = Math.random,
    private readonly carregarArquivo: (url: string) => Promise<ArrayBuffer> = (url) => fetch(url).then((r) => r.arrayBuffer()),
  ) {}

  get pronto(): boolean { return this.ctx !== null; }

  /** O contexto de áudio (nulo até o primeiro clique): a música usa o mesmo. */
  get contexto(): ContextoDeSom | null { return this.ctx; }

  /** O barramento do contexto (limitador, eco e posição), ou null antes do primeiro clique. */
  get barramento(): Barramento | null { return this.ctx ? barramentoDe(this.ctx) : null; }

  /**
   * Liga ou desliga o eco e a posição, e diz em que ato o combate está (null fora dele: sem eco). Troca o eco com fade.
   * Desligado, os efeitos soam como antes: sem envio, sem posição.
   */
  configurarAmbiente(ligado: boolean, ato: number | null): void {
    this.ambienteLigado = ligado;
    this.ato = ato;
    const b = this.barramento;
    if (b) b.definirAto(ligado ? ato : null);
  }

  /** Chamado no primeiro clique ou tecla: cria o contexto de áudio (e o acorda, se o navegador o deixou dormindo). */
  desbloquear(): void {
    if (!this.ctx) {
      try { this.ctx = this.criarContexto(); } catch { this.ctx = null; }
      if (this.ctx) this.precarregarArquivos();
    }
    if (this.ctx?.state === "suspended") void this.ctx.resume?.();
  }

  private precarregarArquivos(): void {
    const ctx = this.ctx;
    if (!ctx?.decodeAudioData) return;
    for (const camadas of Object.values(this.mapa)) {
      for (const c of camadas) {
        if (!c.arquivo || this.arquivos.has(c.arquivo)) continue;
        this.arquivos.set(c.arquivo, null);
        this.carregarArquivo(c.arquivo).then((d) => ctx.decodeAudioData!(d)).then((b) => this.arquivos.set(c.arquivo!, b)).catch(() => this.falhos.add(c.arquivo!));
      }
    }
  }

  /**
   * Toca um evento. Devolve quantas camadas começaram (0 no mudo, sem clique ainda, ou evento desconhecido).
   * `pan` (de -0,5 a 0,5) põe o som no lado da tela de quem ataca ou recebe o golpe; sem ele, e na interface, fica no centro.
   * `quando` agenda o toque numa hora do relógio do áudio (o coração da vida baixa); `volume` multiplica o volume do toque (0 a 1).
   */
  tocar(evento: string, opcoes: { pan?: number; quando?: number; volume?: number } = {}): number {
    let camadas = this.mapa[evento];
    const ctx = this.ctx;
    if (!camadas || !ctx) return 0;
    // Arquivo ainda não carregado (ou que falhou): a síntese equivalente toca no lugar, para o evento nunca ficar mudo.
    if (camadas.some((c) => c.arquivo && !this.arquivos.get(c.arquivo))) camadas = MAPA_DE_SINTESE[evento] ?? camadas.filter((c) => !c.arquivo || this.arquivos.get(c.arquivo));
    const v = this.volumes();
    const volume = volumeDosEfeitos(v);
    if (volume <= 0) return 0;
    const relogio = ctx.currentTime;
    const antes = this.ultimo.get(evento);
    if (antes !== undefined && relogio - antes < (INTERVALOS_DE_SOM[evento] ?? INTERVALO_MIN_S)) return 0;
    this.ultimo.set(evento, relogio);
    const agora = opcoes.quando !== undefined && Number.isFinite(opcoes.quando) ? Math.max(relogio, opcoes.quando) : relogio;
    const varia = eventoVaria(evento);
    const tom = this.sorte(); // um só tom por toque: as camadas continuam afinadas entre si
    const forca = (varia ? 1 + (this.sorte() * 2 - 1) * VARIACAO_DE_VOLUME : 1) * limitar01(opcoes.volume ?? 1); // combate: ±10% de volume
    const bus = barramentoDe(ctx);
    const combate = this.ambienteLigado && temEco(evento);
    const pan = combate && opcoes.pan !== undefined ? limitarPan(opcoes.pan) : null;
    const envio = combate && this.ato !== null ? bus.envioDoAto(this.ato) : null;
    const destino = passaPeloMundo(evento) ? bus.saidaMundo : bus.saida; // o mundo abafa música, combate e eco; interface e coração vão direto ao limitador
    let n = 0;
    for (const c of camadas) {
      if (this.vivas >= MAX_CAMADAS_VIVAS) break;
      if (this.camada(ctx, c, volume * forca, tom, agora, varia, bus, pan, envio, destino)) n++;
    }
    if (n > 0) this.aoTocar?.(evento);
    return n;
  }

  private camada(ctx: ContextoDeSom, c: CamadaDeSom, volume: number, tom: number, agora: number, varia: boolean, bus: Barramento, pan: number | null, envio: any, destino: any): boolean {
    const t0 = agora + (c.atraso ?? 0);
    const dur = Math.max(0.02, c.dur ?? 0.15);
    const ganho = ctx.createGain();
    const pico = Math.max(0.0001, (c.vol ?? 0.3) * volume);
    const ataque = Math.min(dur * 0.8, Math.max(0.002, c.ataque ?? 0.004));
    if (c.arquivo) ganho.gain.setValueAtTime(pico, t0); // arquivo: o envelope já está no som
    else {
      ganho.gain.setValueAtTime(0.0001, t0);
      ganho.gain.linearRampToValueAtTime(pico, t0 + ataque);
      ganho.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    }

    let fonte: any;
    if (c.arquivo) {
      const buffer = this.arquivos.get(c.arquivo);
      if (!buffer) return false; // ainda carregando: perde só esta vez
      fonte = ctx.createBufferSource();
      fonte.buffer = buffer;
      fonte.playbackRate.value = varia ? taxaDeAltura(tom) : 1; // interface: sem variação
    } else if (c.onda === "ruido") {
      fonte = ctx.createBufferSource();
      fonte.buffer = this.bufferDeRuido(ctx);
      fonte.loop = true;
      fonte.playbackRate.value = variarTom(1, tom);
    } else {
      fonte = ctx.createOscillator();
      fonte.type = c.onda ?? "square";
      const [de, ate] = Array.isArray(c.freq) ? c.freq : [c.freq ?? 440, c.freq ?? 440];
      fonte.frequency.setValueAtTime(variarTom(de, tom), t0);
      if (ate !== de) fonte.frequency.exponentialRampToValueAtTime(Math.max(1, variarTom(ate, tom)), t0 + dur);
    }

    let saida: any = fonte;
    if (c.filtro) {
      const f = ctx.createBiquadFilter();
      f.type = c.filtro.tipo;
      f.Q.value = c.filtro.q ?? 1;
      f.frequency.setValueAtTime(variarTom(c.filtro.de, tom), t0);
      if (c.filtro.ate !== undefined) f.frequency.exponentialRampToValueAtTime(Math.max(1, variarTom(c.filtro.ate, tom)), t0 + dur);
      saida.connect(f);
      saida = f;
    }
    saida.connect(ganho);
    // Posição (só no combate) e envio ao eco, em paralelo ao som seco; tudo termina no limitador.
    const panner = pan !== null ? bus.criarPan(pan) : null;
    let fim: any = ganho;
    if (panner) { ganho.connect(panner); fim = panner; }
    fim.connect(destino);
    if (envio) fim.connect(envio);
    this.vivas++;
    this.camadasIniciadas++;
    fonte.onended = () => { this.vivas = Math.max(0, this.vivas - 1); };
    fonte.start(t0);
    fonte.stop(t0 + (c.arquivo ? (fonte.buffer.duration ?? dur) / (fonte.playbackRate?.value || 1) : dur) + 0.05);
    return true;
  }

  private bufferDeRuido(ctx: ContextoDeSom): unknown {
    if (this.ruido) return this.ruido;
    const n = Math.floor(ctx.sampleRate * 1);
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0) as Float32Array;
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.ruido = b;
    return b;
  }
}

/** O contexto de áudio do navegador (ou nada, onde não existe: testes, servidor). */
export function contextoDoNavegador(): ContextoDeSom | null {
  const g = globalThis as unknown as { AudioContext?: new () => ContextoDeSom; webkitAudioContext?: new () => ContextoDeSom };
  const C = g.AudioContext ?? g.webkitAudioContext;
  return C ? new C() : null;
}
