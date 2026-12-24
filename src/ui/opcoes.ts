// Opções do jogador (não fazem parte do save nem do perfil): hoje, só "reduzir movimento".
import { VOLUMES_PADRAO, type VolumesDoSom } from "../audio/motor";
import type { KeyValueStore } from "./storage";

export interface Opcoes {
  /** Sem tremor de tela, recuo dos golpes, tremor do herói e avanço dos inimigos. */
  reduzirMovimento: boolean;
  /** Partículas leves do cenário (poeira, névoa, brasas). Ausente = ligado. */
  efeitosDeCenario?: boolean;
  /** Tom de luz ambiente do ato sobre os sprites. Ausente = desligado (opção do código; ainda sem item no menu). */
  luzAmbiente?: boolean;
  /** Volumes de 0 a 1 (ausentes = o padrão do jogo) e "mudo". A música ainda não existe: o volume só fica guardado. */
  volumeGeral?: number;
  volumeEfeitos?: number;
  volumeMusica?: number;
  mudo?: boolean;
  /** "Eco e efeitos de ambiente": eco por ato, posição dos sons e música que reage. Ausente = ligado; desligado, tudo soa como antes do eco. */
  ecoEAmbiente?: boolean;
}

const volumeOuNada = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : undefined);

/** Os volumes que o motor de som usa, com o padrão onde a opção não existe. */
export function volumesDe(o: Opcoes): VolumesDoSom {
  return {
    geral: o.volumeGeral ?? VOLUMES_PADRAO.geral,
    efeitos: o.volumeEfeitos ?? VOLUMES_PADRAO.efeitos,
    musica: o.volumeMusica ?? VOLUMES_PADRAO.musica,
    mudo: o.mudo ?? VOLUMES_PADRAO.mudo,
  };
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
          ...(volumeOuNada(o.volumeGeral) !== undefined ? { volumeGeral: volumeOuNada(o.volumeGeral)! } : {}),
          ...(volumeOuNada(o.volumeEfeitos) !== undefined ? { volumeEfeitos: volumeOuNada(o.volumeEfeitos)! } : {}),
          ...(volumeOuNada(o.volumeMusica) !== undefined ? { volumeMusica: volumeOuNada(o.volumeMusica)! } : {}),
          ...(typeof o.mudo === "boolean" ? { mudo: o.mudo } : {}),
          ...(typeof o.ecoEAmbiente === "boolean" ? { ecoEAmbiente: o.ecoEAmbiente } : {}),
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

/** Última escolha de Ascensão de cada herói (preferência local, fora do save e do perfil). */
export const ASCENSOES_KEY = "cardsofthehero.ascensoes";

export function carregarAscensoes(store: KeyValueStore | null): Record<string, number> {
  try {
    const o = JSON.parse(store?.getItem(ASCENSOES_KEY) ?? "{}") as unknown;
    if (!o || typeof o !== "object") return {};
    return Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === "number" && Number.isFinite(v) && v >= 0));
  } catch {
    return {};
  }
}

export function guardarAscensoes(store: KeyValueStore | null, ascensoes: Record<string, number>): void {
  try {
    store?.setItem(ASCENSOES_KEY, JSON.stringify(ascensoes));
  } catch {
    /* armazenamento cheio ou bloqueado: a escolha vale só nesta sessão */
  }
}
