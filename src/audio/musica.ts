// Música chiptune sintetizada: um sequenciador de padrões de notas (data/musicas.json), sem arquivos de áudio.
// Cada faixa tem vozes (melodia, baixo, pad, percussão); o motor agenda as notas um pouco à frente do relógio do áudio,
// troca de faixa com crossfade e segue o volume de Música, o geral e o Mudo das Opções.
import type { ContextoDeSom, VolumesDoSom } from "./motor";
import { barramentoDe } from "./barramento";
import musicas from "../../data/musicas.json";

export interface VozDeMusica {
  nome: string;
  onda?: "square" | "sawtooth" | "triangle" | "sine";
  perc?: boolean;
  vol: number;
  /** Duração de um passo em tempos (padrão: o da faixa). */
  passo?: number;
  notas: string;
}
export interface FaixaDeMusica {
  descricao?: string;
  bpm: number;
  passo: number;
  loop: boolean;
  /** Duração do crossfade (s); padrão 1. */
  fade?: number;
  vozes: VozDeMusica[];
  /** Faixa gravada: caminho sem extensão ("/assets/musica/combate"); o motor acrescenta .ogg ou .mp3. As vozes viram reserva. */
  arquivo?: string;
  /** Abertura que toca uma vez antes do loop (também sem extensão); o loop começa exatamente no fim dela. */
  intro?: string;
  /** Ganho da faixa gravada (a gravação é bem mais alta que a síntese); padrão 0,45. */
  ganho?: number;
}
export type MapaDeMusicas = Record<string, FaixaDeMusica>;
export const MAPA_DE_MUSICAS: MapaDeMusicas = (musicas as unknown as { faixas: MapaDeMusicas }).faixas;

export const CROSSFADE_S = 1;
/** Ganho padrão das faixas gravadas: deixa a música abaixo dos efeitos. */
export const GANHO_DO_ARQUIVO = 0.45;
/** Fade curto quando a música para (vitória e derrota ficam só com os efeitos). */
export const FADE_DE_PARADA_S = 0.4;

/** A extensão dos arquivos de música: .ogg se o navegador toca Vorbis, senão .mp3. */
export function extensaoDeAudio(): "ogg" | "mp3" {
  try {
    const el = typeof document !== "undefined" ? (document.createElement("audio") as { canPlayType?: (t: string) => string }) : null;
    return el?.canPlayType?.('audio/ogg; codecs="vorbis"') ? "ogg" : "mp3";
  } catch {
    return "mp3";
  }
}
const ANTECEDENCIA_S = 0.4;

/** Música que reage: tempo de cada transição, corte do passa-baixa com a vida baixa, queda dos golpes enormes e volume na pausa. */
export const REACAO_TRANSICAO_S = 0.6;
export const VIDA_BAIXA_FRACAO = 0.3;
export const CORTE_VIDA_BAIXA_HZ = 1400;
export const CORTE_ABERTO_HZ = 20000;
export const QUEDA_DO_GOLPE_DB = -5;
export const VOLTA_DO_GOLPE_S = 0.8;
export const VOLUME_NA_PAUSA = 0.6;
const ATAQUE_DA_QUEDA_S = 0.05;
export const dbParaGanho = (db: number): number => Math.pow(10, db / 20);

/** A música está no estado de "vida baixa"? (herói abaixo de 30% no combate em andamento.) */
export function vidaBaixa(hp: number, maxHp: number): boolean {
  return maxHp > 0 && hp > 0 && hp / maxHp < VIDA_BAIXA_FRACAO;
}

/** O que a tela diz à música a cada quadro. */
export interface ReacaoDaMusica { vidaBaixa: boolean; pausa: boolean }

const SEMITOM: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** Frequência de uma nota ("C4", "F#3", "Bb2"), ou null se o texto não é uma nota. */
export function frequenciaDaNota(nota: string): number | null {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(nota);
  if (!m) return null;
  const semitons = SEMITOM[m[1]!]! + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (Number(m[3]) + 1) * 12;
  return 440 * Math.pow(2, (semitons - 69) / 12);
}

export interface NotaAgendada { passo: number; duracaoPassos: number; freqs: number[]; bateria?: "k" | "s" | "h" }

/** Lê o padrão de uma voz: cada nota, com quantos passos dura ("-" segura a anterior). Inválido → null. */
export function lerPadrao(voz: VozDeMusica): { notas: NotaAgendada[]; passos: number } | null {
  const fichas = voz.notas.trim().split(/\s+/).filter(Boolean);
  const notas: NotaAgendada[] = [];
  for (let i = 0; i < fichas.length; i++) {
    const f = fichas[i]!;
    if (f === ".") continue;
    if (f === "-") {
      const ultima = notas[notas.length - 1];
      if (!ultima) return null;
      ultima.duracaoPassos++;
      continue;
    }
    if (voz.perc) {
      if (f !== "k" && f !== "s" && f !== "h") return null;
      notas.push({ passo: i, duracaoPassos: 1, freqs: [], bateria: f });
    } else {
      const freqs = f.split("+").map(frequenciaDaNota);
      if (freqs.some((x) => x === null)) return null;
      notas.push({ passo: i, duracaoPassos: 1, freqs: freqs as number[] });
    }
  }
  return { notas, passos: fichas.length };
}

/** Quanto dura a faixa (tempos): a voz mais longa. */
export function duracaoEmTempos(f: FaixaDeMusica): number {
  return Math.max(...f.vozes.map((v) => v.notas.trim().split(/\s+/).length * (v.passo ?? f.passo)));
}

interface FaixaAtiva {
  id: string;
  faixa: FaixaDeMusica;
  ganho: any;
  /** Hora do áudio em que o tempo 0 da faixa toca. */
  t0: number;
  /** Índice da próxima nota a agendar em cada voz, e a volta do loop em que ela está. */
  proximo: number[];
  padroes: { notas: NotaAgendada[]; passos: number; passo: number }[];
  voltas: number[];
  /** A voz já agendou tudo (vinheta sem loop). */
  fim: boolean[];
  agendando: boolean;
  fimDoFade?: number;
  /** A vinheta (sem loop) terminou de tocar. */
  acabou: boolean;
  /** Faixa gravada: pára as fontes quando a faixa some. */
  parar?: () => void;
}

export class MotorDeMusica {
  private mestre: any = null;
  /** Nós da reação (passa-baixa, volume da pausa e queda dos golpes), entre o mestre e o barramento; nulos onde o contexto não os cria. */
  private filtro: any = null;
  private ganhoPausa: any = null;
  private ganhoQueda: any = null;
  private reacao: ReacaoDaMusica = { vidaBaixa: false, pausa: false };
  private reacaoAplicada: ReacaoDaMusica = { vidaBaixa: false, pausa: false };
  private reacaoLigada = true;
  private ruido: unknown = null;
  private ativas: FaixaAtiva[] = [];
  private ultimoVolume = -1;
  atual: string | null = null;
  /** Buffers decodificados (cache), arquivos que falharam e os que estão sendo baixados. */
  private buffers = new Map<string, unknown>();
  private falhos = new Set<string>();
  private baixando = new Set<string>();
  /** Quantas notas foram agendadas (testes e depuração). */
  notasAgendadas = 0;

  constructor(
    private readonly contexto: () => ContextoDeSom | null,
    private readonly volumes: () => VolumesDoSom,
    private readonly mapa: MapaDeMusicas = MAPA_DE_MUSICAS,
    private readonly buscar: (url: string) => Promise<ArrayBuffer> = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(`música ${url}: ${r.status}`); return r.arrayBuffer(); }),
    private readonly extensao: () => string = extensaoDeAudio,
  ) {}

  private url(base: string): string { return `${base}.${this.extensao()}`; }

  /** Baixa e decodifica um arquivo uma vez só (cache); falha vira reserva sintetizada. */
  private carregar(ctx: ContextoDeSom, base: string): void {
    const url = this.url(base);
    if (this.buffers.has(url) || this.falhos.has(url) || this.baixando.has(url)) return;
    if (!ctx.decodeAudioData) { this.falhos.add(url); return; } // sem como decodificar: fica a reserva sintetizada
    this.baixando.add(url);
    this.buscar(url).then((d) => ctx.decodeAudioData!(d)).then((b) => { this.buffers.set(url, b); }).catch(() => { this.falhos.add(url); }).finally(() => this.baixando.delete(url));
  }

  /** Começa a baixar a faixa antes de ela ser pedida (ex.: "combate" quando a run começa). */
  precarregar(id: string): void {
    const ctx = this.contexto();
    const f = this.mapa[id];
    if (!ctx || !f?.arquivo) return;
    this.carregar(ctx, f.arquivo);
    if (f.intro) this.carregar(ctx, f.intro);
  }

  /** A faixa gravada está pronta (todos os arquivos dela decodificados)? Falhou → reserva. */
  private estadoDoArquivo(f: FaixaDeMusica): "pronto" | "esperando" | "falhou" | "sem" {
    if (!f.arquivo) return "sem";
    const urls = [f.arquivo, ...(f.intro ? [f.intro] : [])].map((b) => this.url(b));
    if (urls.some((u) => this.falhos.has(u))) return "falhou";
    return urls.every((u) => this.buffers.has(u)) ? "pronto" : "esperando";
  }

  /** O volume da música: geral × música, e zero no mudo. */
  volumeAgora(): number {
    const v = this.volumes();
    return v.mudo ? 0 : Math.min(1, Math.max(0, v.geral)) * Math.min(1, Math.max(0, v.musica));
  }

  /** Pede a faixa `id` (ou `null`: silêncio, com fade curto). A troca acontece em `atualizar`, quando a faixa estiver pronta. */
  tocar(id: string | null): void {
    this.atual = id;
  }

  /** Faz a faixa pedida (`atual`) ser a que toca: baixa o arquivo se preciso e então troca com crossfade. */
  private garantir(ctx: ContextoDeSom, vol: number): void {
    const id = this.atual;
    const faixa = id ? this.mapa[id] : undefined;
    if (!id || !faixa) { this.desvanecer(ctx, FADE_DE_PARADA_S, null); return; }
    if (this.ativas.some((a) => a.id === id && a.fimDoFade === undefined)) return; // já toca
    let estado = this.estadoDoArquivo(faixa);
    if (estado === "esperando") { this.precarregar(id); estado = this.estadoDoArquivo(faixa); } // sem como decodificar, falha já aqui
    if (estado === "esperando") return; // a faixa anterior segue até a nova estar pronta
    if (estado === "pronto" && vol <= 0) return; // mudo: o arquivo não começa (e começa, com fade, quando o som voltar)
    this.desvanecer(ctx, faixa.fade ?? CROSSFADE_S, id);
    if (estado === "pronto") this.iniciarArquivo(ctx, id, faixa);
    else this.iniciarSintese(ctx, id, faixa);
  }

  /** Fade out das faixas que tocam (menos `exceto`). */
  private desvanecer(ctx: ContextoDeSom, fade: number, exceto: string | null): void {
    const agora = ctx.currentTime;
    for (const a of this.ativas) {
      if (a.fimDoFade !== undefined || a.id === exceto) continue;
      a.agendando = false;
      a.ganho.gain.cancelScheduledValues?.(agora);
      a.ganho.gain.setValueAtTime(a.ganho.gain.value ?? 1, agora);
      a.ganho.gain.linearRampToValueAtTime(0.0001, agora + fade);
      a.fimDoFade = agora + fade + 0.1;
    }
  }

  /** Faixa gravada: a intro toca uma vez e o loop começa exatamente no fim dela, no mesmo relógio do AudioContext. */
  private iniciarArquivo(ctx: ContextoDeSom, id: string, faixa: FaixaDeMusica): void {
    const agora = ctx.currentTime;
    const fade = faixa.fade ?? CROSSFADE_S;
    const alvo = faixa.ganho ?? GANHO_DO_ARQUIVO;
    const ganho = ctx.createGain();
    ganho.gain.setValueAtTime(0.0001, agora);
    ganho.gain.linearRampToValueAtTime(alvo, agora + fade);
    ganho.connect(this.garantirMestre(ctx));
    const fontes: any[] = [];
    let t = agora + 0.05;
    if (faixa.intro) {
      const buf = this.buffers.get(this.url(faixa.intro)) as { duration: number };
      const f = ctx.createBufferSource();
      f.buffer = buf; f.loop = false; f.connect(ganho); f.start(t);
      fontes.push(f);
      t += buf.duration;
    }
    const buf = this.buffers.get(this.url(faixa.arquivo!)) as { duration: number };
    const f = ctx.createBufferSource();
    f.buffer = buf; f.loop = faixa.loop; f.connect(ganho); f.start(t);
    fontes.push(f);
    this.ativas.push({
      id, faixa, ganho, t0: agora, proximo: [], padroes: [], voltas: [], fim: [], agendando: false, acabou: false,
      parar: () => { for (const x of fontes) { try { x.stop(); } catch { /* já parou */ } } },
    });
  }

  /** Reserva (e faixas só sintetizadas): o sequenciador de vozes. */
  private iniciarSintese(ctx: ContextoDeSom, id: string, faixa: FaixaDeMusica): void {
    const agora = ctx.currentTime;
    const fade = faixa.fade ?? CROSSFADE_S;
    const ganho = ctx.createGain();
    ganho.gain.setValueAtTime(0.0001, agora);
    ganho.gain.linearRampToValueAtTime(1, agora + fade);
    ganho.connect(this.garantirMestre(ctx));
    const padroes = faixa.vozes.map((v) => ({ ...(lerPadrao(v) ?? { notas: [], passos: 0 }), passo: v.passo ?? faixa.passo }));
    this.ativas.push({ id, faixa, ganho, t0: agora + 0.05, proximo: faixa.vozes.map(() => 0), padroes, voltas: faixa.vozes.map(() => 0), fim: faixa.vozes.map(() => false), agendando: true, acabou: false });
  }

  private garantirMestre(ctx: ContextoDeSom): any {
    if (!this.mestre) {
      this.mestre = ctx.createGain();
      const saida = barramentoDe(ctx).saida;
      // mestre → pausa → queda dos golpes → passa-baixa → barramento; se algum nó não existe, a música liga direto no que há.
      try {
        const pausa = ctx.createGain();
        const queda = ctx.createGain();
        const filtro = ctx.createBiquadFilter();
        filtro.type = "lowpass";
        filtro.frequency.value = CORTE_ABERTO_HZ;
        this.mestre.connect(pausa); pausa.connect(queda); queda.connect(filtro); filtro.connect(saida);
        this.ganhoPausa = pausa; this.ganhoQueda = queda; this.filtro = filtro;
      } catch {
        this.ganhoPausa = this.ganhoQueda = this.filtro = null;
        this.mestre.connect(saida);
      }
    }
    return this.mestre;
  }

  /** Liga e desliga a reação da música (a opção "Eco e efeitos de ambiente"); desligada, tudo volta ao normal. */
  configurarReacao(ligada: boolean): void { this.reacaoLigada = ligada; }

  /** Diz à música o estado do jogo: vida baixa (passa-baixa) e menu de pausa aberto (60%). Aplica com transição de 0,6 s. */
  reagir(r: ReacaoDaMusica): void { this.reacao = { ...r }; }

  /** Golpe enorme, vitória ou derrota: a música cai ~5 dB e volta em ~0,8 s. */
  abafar(): void {
    const ctx = this.contexto();
    const g = this.ganhoQueda?.gain;
    if (!ctx || !g || !this.reacaoLigada) return;
    const agora = ctx.currentTime;
    g.cancelScheduledValues?.(agora);
    g.setValueAtTime?.(g.value ?? 1, agora);
    g.linearRampToValueAtTime?.(dbParaGanho(QUEDA_DO_GOLPE_DB), agora + ATAQUE_DA_QUEDA_S);
    g.linearRampToValueAtTime?.(1, agora + ATAQUE_DA_QUEDA_S + VOLTA_DO_GOLPE_S);
  }

  /** Muda o parâmetro para `alvo` em 0,6 s, a partir do valor de agora (sem estalo). */
  private transicao(p: any, alvo: number, agora: number): void {
    if (!p) return;
    p.cancelScheduledValues?.(agora);
    p.setValueAtTime?.(p.value ?? alvo, agora);
    if (p.linearRampToValueAtTime) p.linearRampToValueAtTime(alvo, agora + REACAO_TRANSICAO_S);
    else p.value = alvo;
  }

  private aplicarReacao(agora: number): void {
    const r = this.reacaoLigada ? this.reacao : { vidaBaixa: false, pausa: false };
    const a = this.reacaoAplicada;
    if (r.vidaBaixa !== a.vidaBaixa) this.transicao(this.filtro?.frequency, r.vidaBaixa ? CORTE_VIDA_BAIXA_HZ : CORTE_ABERTO_HZ, agora);
    if (r.pausa !== a.pausa) this.transicao(this.ganhoPausa?.gain, r.pausa ? VOLUME_NA_PAUSA : 1, agora);
    this.reacaoAplicada = { ...r };
  }

  /** A cada quadro: volume, notas à frente do relógio e limpeza das faixas que já sumiram. */
  atualizar(): void {
    const ctx = this.contexto();
    if (!ctx) return;
    const vol = this.volumeAgora();
    this.garantir(ctx, vol);
    if (this.mestre && vol !== this.ultimoVolume) { this.mestre.gain.value = vol; this.ultimoVolume = vol; }
    const agora = ctx.currentTime;
    if (this.mestre) this.aplicarReacao(agora);
    if (vol <= 0) { for (const a of this.ativas) this.avancarSemTocar(a, agora); } // no mudo o relógio da música segue, sem criar notas
    else for (const a of this.ativas) if (a.agendando) this.agendar(ctx, a, agora + ANTECEDENCIA_S);
    for (const a of this.ativas) if (a.fimDoFade !== undefined && a.fimDoFade <= agora) a.parar?.();
    this.ativas = this.ativas.filter((a) => a.fimDoFade === undefined || a.fimDoFade > agora);
  }

  private avancarSemTocar(a: FaixaAtiva, agora: number): void {
    if (a.agendando) this.agendarCom(null, a, agora + ANTECEDENCIA_S, agora);
  }

  private agendar(ctx: ContextoDeSom, a: FaixaAtiva, ate: number): void {
    this.agendarCom(ctx, a, ate, ate - ANTECEDENCIA_S);
  }

  /** Agenda, em cada voz, as notas que caem antes de `ate` (hora do áudio). Sem `ctx`, só avança (mudo). */
  private agendarCom(ctx: ContextoDeSom | null, a: FaixaAtiva, ate: number, agora: number): void {
    const seg = 60 / a.faixa.bpm; // um tempo
    const totalTempos = duracaoEmTempos(a.faixa);
    a.faixa.vozes.forEach((voz, vi) => {
      const pad = a.padroes[vi]!;
      if (pad.notas.length === 0) a.fim[vi] = true;
      while (!a.fim[vi]) {
        if (a.proximo[vi]! >= pad.notas.length) {
          if (!a.faixa.loop) { a.fim[vi] = true; break; }
          a.voltas[vi]!++;
          a.proximo[vi] = 0;
          continue;
        }
        const n = pad.notas[a.proximo[vi]!]!;
        const t = a.t0 + (a.voltas[vi]! * totalTempos + n.passo * pad.passo) * seg;
        if (t > ate) break;
        if (ctx && t >= agora - 0.03) this.nota(ctx, a, voz, n, t, n.duracaoPassos * pad.passo * seg); // nota que já passou (aba em segundo plano) não toca
        a.proximo[vi]!++;
      }
    });
    if (!a.faixa.loop && a.fim.every(Boolean)) { a.acabou = true; a.agendando = false; }
  }

  private nota(ctx: ContextoDeSom, a: FaixaAtiva, voz: VozDeMusica, n: NotaAgendada, t: number, dur: number): void {
    this.notasAgendadas++;
    if (voz.perc) { this.bateria(ctx, a, n.bateria!, t, voz.vol); return; }
    for (const f of n.freqs) {
      const osc = ctx.createOscillator();
      osc.type = voz.onda ?? "square";
      osc.frequency.setValueAtTime(f, t);
      const g = ctx.createGain();
      const pico = Math.max(0.0001, voz.vol / Math.sqrt(n.freqs.length));
      const ataque = Math.min(0.03, dur * 0.3);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(pico, t + ataque);
      g.gain.setValueAtTime(pico, t + Math.max(ataque, dur * 0.7));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.98 + 0.05);
      osc.connect(g);
      g.connect(a.ganho);
      osc.start(t);
      osc.stop(t + dur + 0.1);
    }
  }

  private bateria(ctx: ContextoDeSom, a: FaixaAtiva, tipo: "k" | "s" | "h", t: number, vol: number): void {
    const g = ctx.createGain();
    g.connect(a.ganho);
    if (tipo === "k") {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      g.gain.setValueAtTime(vol * 1.6, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(g); o.start(t); o.stop(t + 0.2);
      return;
    }
    const r = ctx.createBufferSource();
    r.buffer = this.bufferDeRuido(ctx);
    r.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = tipo === "s" ? "bandpass" : "highpass";
    f.frequency.setValueAtTime(tipo === "s" ? 1800 : 7000, t);
    const dur = tipo === "s" ? 0.1 : 0.035;
    g.gain.setValueAtTime(tipo === "s" ? vol : vol * 0.6, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    r.connect(f); f.connect(g); r.start(t); r.stop(t + dur + 0.02);
  }

  private bufferDeRuido(ctx: ContextoDeSom): unknown {
    if (this.ruido) return this.ruido;
    const n = Math.floor(ctx.sampleRate);
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0) as Float32Array;
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.ruido = b;
    return b;
  }

  /** As faixas que estão tocando agora (sem as que já só desvanecem). */
  get tocando(): string[] {
    return this.ativas.filter((a) => a.fimDoFade === undefined).map((a) => a.id);
  }
  /** As que ainda soam, inclusive as que estão em fade out. */
  get soando(): string[] {
    return this.ativas.map((a) => a.id);
  }
}
