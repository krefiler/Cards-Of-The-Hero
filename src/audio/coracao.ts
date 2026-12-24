// Vida baixa: o relógio único das batidas do coração. O som, a aura e as manchas de sangue usam a mesma batida.
// Sem navegador nem som: só números, para testar. O app liga isto ao áudio (src/ui/app.ts) e à tela (src/ui/render.ts).

import { VIDA_BAIXA_FRACAO, vidaBaixa } from "./musica";
/** A regra de "vida baixa" é uma só, a de musica.ts: vivo e abaixo de 30% (o combate em andamento quem confere é o app). */
export { VIDA_BAIXA_FRACAO, vidaBaixa };
/** Nesta fração de vida (ou menos) o perigo é máximo. */
export const VIDA_CRITICA_FRACAO = 0.05;
/** Batidas por minuto: 62 sem perigo, 100 no perigo máximo. */
export const BPM_BASE = 62;
export const BPM_EXTRA = 38;
/** Quanto à frente do relógio as batidas são agendadas no áudio (s). */
export const ANTECEDENCIA_S = 0.1;
/** Se o relógio saltou mais que isto entre dois quadros (aba em segundo plano, pausa), as batidas atrasadas são descartadas (s). */
export const SALTO_MAX_S = 0.5;
/** Primeira batida logo depois de ligar (s). */
export const ATRASO_DA_PRIMEIRA_S = 0.05;
/** Pulso de cada batida: sobe em 0,07 s e cai suave (constante de 0,25 s). */
export const PULSO_SOBE_S = 0.07;
export const PULSO_CAI_S = 0.25;
/** Entrada e saída do efeito (aura e manchas): ~0,5 s. */
export const ENTRADA_TAXA = 3.5;

/** 0 em 30% de vida ou mais, 1 em 5% ou menos, linear entre os dois. */
export function perigoDaFracao(fracao: number): number {
  if (!Number.isFinite(fracao) || fracao >= VIDA_BAIXA_FRACAO) return 0;
  return Math.min(1, Math.max(0, (VIDA_BAIXA_FRACAO - fracao) / (VIDA_BAIXA_FRACAO - VIDA_CRITICA_FRACAO)));
}
export const perigoDaVida = (hp: number, maxHp: number): number => (maxHp > 0 ? perigoDaFracao(hp / maxHp) : 0);

export const bpmDoPerigo = (perigo: number): number => BPM_BASE + BPM_EXTRA * Math.min(1, Math.max(0, perigo));
export const intervaloDoPerigo = (perigo: number): number => 60 / bpmDoPerigo(perigo);

/** Forma do pulso de uma batida, `d` segundos depois dela: 0 antes, sobe linear em 0,07 s e cai exponencialmente. Nunca pisca (0 a 1 suave). */
export function formaDoPulso(d: number): number {
  if (!(d >= 0)) return 0;
  return d < PULSO_SOBE_S ? d / PULSO_SOBE_S : Math.exp(-(d - PULSO_SOBE_S) / PULSO_CAI_S);
}

export interface PassoDoRelogio {
  /** Batidas a agendar no áudio (horas do relógio, até `antecedencia` à frente). */
  agendadas: number[];
  /** Batidas cuja hora chegou agora: é quando a aura pulsa e as manchas nascem. */
  batidas: number[];
}

/** O relógio das batidas: guarda a fila, a próxima e a última batida, na hora do relógio que o chamador escolheu. */
export class RelogioDasBatidas {
  private fila: number[] = [];
  private proxima = 0;
  private ligado = false;
  private fonte: string | null = null;
  private ultimoT = -Infinity;
  /** Hora da última batida que chegou (-Infinity: nenhuma). */
  ultima = -Infinity;

  get ativo(): boolean { return this.ligado; }
  get pendentes(): readonly number[] { return this.fila; }

  /** Recomeça: a primeira batida vem logo, sem juntar as que ficaram para trás. */
  private recomecar(t: number): void {
    this.fila = [];
    this.proxima = t + ATRASO_DA_PRIMEIRA_S;
    this.ultima = -Infinity;
  }

  /**
   * Avança até a hora `t` do relógio `fonte` ("audio" ou "jogo"). Ao ligar, ao trocar de relógio e depois de um salto grande
   * (pausa, aba em segundo plano) nada acumula: segue da próxima batida.
   */
  passo(t: number, ativo: boolean, perigo: number, fonte: string, antecedencia = ANTECEDENCIA_S): PassoDoRelogio {
    const vazio: PassoDoRelogio = { agendadas: [], batidas: [] };
    if (!ativo) {
      this.ligado = false; this.fila = []; this.ultima = -Infinity; this.fonte = null; this.ultimoT = t;
      return vazio;
    }
    if (!this.ligado || fonte !== this.fonte || t - this.ultimoT > SALTO_MAX_S || t < this.ultimoT) {
      this.ligado = true;
      this.fonte = fonte;
      this.recomecar(t);
    }
    this.ultimoT = t;
    const agendadas: number[] = [];
    const batidas: number[] = [];
    const intervalo = intervaloDoPerigo(perigo);
    while (this.proxima < t + antecedencia) {
      agendadas.push(this.proxima);
      this.fila.push(this.proxima);
      this.proxima += intervalo;
    }
    while (this.fila.length > 0 && this.fila[0]! <= t) { this.ultima = this.fila.shift()!; batidas.push(this.ultima); }
    return { agendadas, batidas };
  }

  /** O pulso agora (0 a 1) na hora `t`. */
  pulso(t: number): number { return formaDoPulso(t - this.ultima); }
}

/** Volume do coração pelo perigo: de 0,62 a 0,92 (vezes o volume de efeitos). */
export const volumeDoCoracao = (perigo: number): number => 0.62 + 0.3 * Math.min(1, Math.max(0, perigo));

/** A opacidade da aura: base + pulso, como no protótipo. Com "reduzir movimento": fixa e fraca, sem pulso. */
export function opacidadeDaAura(perigo: number, pulso: number, reduzirMovimento = false): number {
  if (reduzirMovimento) return 0.22;
  return 0.3 + 0.16 * perigo + (0.36 + 0.12 * perigo) * Math.min(1, Math.max(0, pulso));
}

/** O quanto do efeito está presente (0 a 1): sobe e desce em ~0,5 s. */
export function suavizarNivel(nivel: number, ligado: boolean, dtS: number): number {
  const alvo = ligado ? 1 : 0;
  const n = nivel + (alvo - nivel) * Math.min(1, Math.max(0, dtS) * ENTRADA_TAXA);
  return Math.abs(n - alvo) < 0.004 ? alvo : n;
}

export interface EntradaDoEfeito {
  /** O efeito deve estar ligado: vida baixa mostrada, combate em andamento (nem vitória, nem derrota, nem fora do combate). */
  ativo: boolean;
  perigo: number;
  /** De onde vem o relógio: "audio" (currentTime, com som) ou "jogo" (tempo do jogo: mudo ou antes do primeiro clique). */
  fonte: "audio" | "jogo";
  /** A hora atual nesse relógio (s). */
  t: number;
}

/** O estado do efeito de vida baixa: o relógio das batidas, o quanto ele está presente, o pulso e o tempo visual. */
export class EfeitoDeVidaBaixa {
  readonly relogio = new RelogioDasBatidas();
  /** 0 a 1: sobe e desce em ~0,5 s (aura e manchas). */
  nivel = 0;
  /** O perigo atual (fica no último valor enquanto o efeito some). */
  perigo = 0;
  /** O pulso da última batida (0 a 1); cai sozinho depois que o efeito desliga. */
  pulso = 0;
  /** Relógio visual (s): soma dos intervalos dos quadros; as manchas contam a vida delas nele. */
  tVisual = 0;
  /** Batidas que chegaram e a tela ainda não usou (as manchas nascem nelas). */
  private novas = 0;

  get ligado(): boolean { return this.relogio.ativo; }

  atualizar(dtS: number, e: EntradaDoEfeito): PassoDoRelogio {
    const dt = Math.min(Math.max(0, dtS), SALTO_MAX_S);
    this.tVisual += dt;
    if (e.ativo) this.perigo = Math.min(1, Math.max(0, e.perigo));
    const passo = this.relogio.passo(e.t, e.ativo, this.perigo, e.fonte);
    this.novas = Math.min(8, this.novas + passo.batidas.length);
    this.nivel = suavizarNivel(this.nivel, e.ativo, dt);
    this.pulso = e.ativo ? this.relogio.pulso(e.t) : this.pulso * Math.exp(-dt / PULSO_CAI_S);
    return passo;
  }

  /** A tela pergunta quantas batidas chegaram desde a última vez. */
  consumirBatidas(): number { const n = this.novas; this.novas = 0; return n; }
  /** Há algo para desenhar? */
  get visivel(): boolean { return this.nivel > 0.002; }
}
