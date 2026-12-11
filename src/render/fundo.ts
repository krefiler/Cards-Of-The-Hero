// Fundo animado da tela inicial e do login: um cenário de combate ou de chefe dos 3 atos, sorteado ao abrir, com um zoom
// lento e um deslocamento leve; a cada ~12 s ele cede lugar a outro, numa fusão de 1,5 s. Puro (sem DOM): quem desenha é o Renderer.
import { CENARIOS_DISPONIVEIS, caminhoDoCenario } from "./cenario";

export interface CenarioDoFundo { ato: number; caminho: string }

/** Tempo que um cenário fica sozinho na tela antes de começar a fusão para o próximo. */
export const FUNDO_TROCA_MS = 12_000;
/** Duração da fusão entre dois cenários. */
export const FUNDO_FUSAO_MS = 1_500;
/** Duração da ida do zoom (de 1,00 a 1,06); a volta leva o mesmo tempo. */
export const FUNDO_ZOOM_MS = 20_000;
export const FUNDO_ZOOM_MAX = 1.06;
/** Deslocamento máximo (unidades da tela de 480x270), alcançado junto com o zoom máximo. Cabe sempre na sobra que o zoom cria. */
export const FUNDO_DESLOC_X = 10;
export const FUNDO_DESLOC_Y = 5;
/** Um quadro mais longo que isto (aba oculta, travada) não conta: o relógio do fundo para em vez de saltar. */
export const FUNDO_DT_MAX_MS = 100;

/** Todos os cenários de combate e de chefe dos 3 atos (12 imagens), na ordem dos atos. */
export function cenariosDoFundo(disponiveis = CENARIOS_DISPONIVEIS): CenarioDoFundo[] {
  const lista: CenarioDoFundo[] = [];
  for (const ato of Object.keys(disponiveis).map(Number).sort((a, b) => a - b)) {
    const d = disponiveis[ato]!;
    for (let n = 1; n <= (d.combate ?? 0); n++) lista.push({ ato, caminho: caminhoDoCenario(ato, "combate", n) });
    if ((d.chefe ?? 0) > 0) lista.push({ ato, caminho: caminhoDoCenario(ato, "chefe", 1) });
  }
  return lista;
}

export interface Enquadramento { zoom: number; dx: number; dy: number }

/** Zoom e deslocamento depois de `ms` de vida do cenário: vai e volta (suave nas pontas) a cada 2 x 20 s. `reduzir`: parado. */
export function enquadramento(ms: number, sentido: 1 | -1, reduzir: boolean): Enquadramento {
  if (reduzir) return { zoom: 1, dx: 0, dy: 0 };
  const fase = (ms % (2 * FUNDO_ZOOM_MS)) / FUNDO_ZOOM_MS; // 0..2
  const tri = fase <= 1 ? fase : 2 - fase; // 0..1..0
  const p = 0.5 - 0.5 * Math.cos(tri * Math.PI); // suaviza o começo e o fim de cada ida e volta
  return { zoom: 1 + (FUNDO_ZOOM_MAX - 1) * p, dx: sentido * FUNDO_DESLOC_X * p, dy: -sentido * FUNDO_DESLOC_Y * p };
}

export interface CamadaDoFundo { cenario: CenarioDoFundo; enq: Enquadramento; alpha: number }

export class FundoAnimado {
  readonly lista: CenarioDoFundo[];
  private atual: number;
  private proximo: number | null = null;
  private tAtual = 0;
  private tProximo = 0;
  private tFusao = 0;
  private sentidoAtual: 1 | -1 = 1;
  private sentidoProximo: 1 | -1 = 1;

  constructor(private readonly rnd: () => number = Math.random, lista: CenarioDoFundo[] = cenariosDoFundo()) {
    this.lista = lista;
    this.atual = Math.min(lista.length - 1, Math.floor(rnd() * lista.length));
    this.sentidoAtual = rnd() < 0.5 ? 1 : -1;
  }

  get atualIndice(): number { return this.atual; }
  get proximoIndice(): number | null { return this.proximo; }
  /** O cenário que está (ou vai ficar) em primeiro plano. */
  get cenario(): CenarioDoFundo { return this.lista[this.atual]!; }

  /**
   * Avança `dtMs` (no máximo FUNDO_DT_MAX_MS por chamada). `pronto(caminho)`: a imagem já carregou? A fusão só começa com a
   * próxima imagem pronta, para nunca piscar. Sem cenários, não faz nada.
   */
  atualizar(dtMs: number, pronto: (caminho: string) => boolean = () => true): void {
    if (this.lista.length === 0) return;
    const dt = Math.max(0, Math.min(dtMs, FUNDO_DT_MAX_MS));
    this.tAtual += dt;
    if (this.proximo === null) {
      if (this.tAtual < FUNDO_TROCA_MS || this.lista.length < 2) return;
      let n = Math.floor(this.rnd() * (this.lista.length - 1)); // qualquer um menos o atual
      if (n >= this.atual) n++;
      this.proximo = n;
      this.sentidoProximo = this.rnd() < 0.5 ? 1 : -1;
      this.tProximo = 0;
      this.tFusao = 0;
    }
    if (!pronto(this.lista[this.proximo]!.caminho)) return; // espera a imagem; o atual segue com o zoom
    this.tProximo += dt;
    this.tFusao += dt;
    if (this.tFusao >= FUNDO_FUSAO_MS) {
      this.atual = this.proximo;
      this.tAtual = this.tProximo;
      this.sentidoAtual = this.sentidoProximo;
      this.proximo = null;
      this.tFusao = 0;
    }
  }

  /** As camadas a desenhar, de baixo para cima: o atual (opaco) e, durante a fusão, o próximo com a opacidade subindo. */
  camadas(reduzir: boolean): CamadaDoFundo[] {
    if (this.lista.length === 0) return [];
    const r: CamadaDoFundo[] = [{ cenario: this.lista[this.atual]!, enq: enquadramento(this.tAtual, this.sentidoAtual, reduzir), alpha: 1 }];
    if (this.proximo !== null && this.tFusao > 0) {
      r.push({ cenario: this.lista[this.proximo]!, enq: enquadramento(this.tProximo, this.sentidoProximo, reduzir), alpha: Math.min(1, this.tFusao / FUNDO_FUSAO_MS) });
    }
    return r;
  }
}
