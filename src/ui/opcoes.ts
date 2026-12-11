// Opções do jogador (não fazem parte do save nem do perfil): hoje, só "reduzir movimento".
import type { KeyValueStore } from "./storage";

export interface Opcoes {
  /** Sem tremor de tela, recuo dos golpes, tremor do herói e avanço dos inimigos. */
  reduzirMovimento: boolean;
  /** Partículas leves do cenário (poeira, névoa, brasas). Ausente = ligado. */
  efeitosDeCenario?: boolean;
  /** Tom de luz ambiente do ato sobre os sprites. Ausente = desligado (opção do código; ainda sem item no menu). */
  luzAmbiente?: boolean;
}

export const OPCOES_KEY = "cardsofthehero.opcoes";

/**
 * Lê as opções guardadas. Sem opções guardadas, segue a preferência do sistema ("reduzir movimento" nas configurações
 * de acessibilidade), que `prefereMenosMovimento` informa.
 */
export function carregarOpcoes(store: KeyValueStore | null, prefereMenosMovimento = false): Opcoes {
  try {
    const texto = store?.getItem(OPCOES_KEY);
    if (texto) {
      const o = JSON.parse(texto) as Partial<Opcoes>;
      if (typeof o.reduzirMovimento === "boolean") {
        return {
          reduzirMovimento: o.reduzirMovimento,
          ...(typeof o.efeitosDeCenario === "boolean" ? { efeitosDeCenario: o.efeitosDeCenario } : {}),
          ...(typeof o.luzAmbiente === "boolean" ? { luzAmbiente: o.luzAmbiente } : {}),
        };
      }
    }
  } catch {
    /* opções ilegíveis: vale o padrão */
  }
  return { reduzirMovimento: prefereMenosMovimento };
}

export function guardarOpcoes(store: KeyValueStore | null, opcoes: Opcoes): void {
  try {
    store?.setItem(OPCOES_KEY, JSON.stringify(opcoes));
  } catch {
    /* armazenamento cheio ou bloqueado: a opção vale só nesta sessão */
  }
}
