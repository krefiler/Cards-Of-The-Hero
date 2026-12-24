// Que som toca em cada evento do jogo. A escolha é feita aqui (funções puras, testáveis) e o som em si vem do
// mapa de dados `data/sons.json`: trocar uma camada por um arquivo .ogg não mexe no código.
import { TIPOS_DANO, type CombatEvent, type Content, type TipoDano } from "../engine";
import type { PesoDoGolpe } from "../render/impacto";
import mapaDeSons from "../../data/sons.json";
import mapaSintese from "../../data/sons_sintese.json";

export interface FiltroDeCamada { tipo: "lowpass" | "highpass" | "bandpass"; de: number; ate?: number; q?: number }
export interface CamadaDeSom {
  onda?: "square" | "sawtooth" | "triangle" | "sine" | "ruido";
  /** Frequência em Hz; `[de, ate]` desliza de uma à outra durante a camada. */
  freq?: number | [number, number];
  dur?: number;
  vol?: number;
  ataque?: number;
  atraso?: number;
  filtro?: FiltroDeCamada;
  /** Camada de arquivo (.ogg) no lugar da síntese. */
  arquivo?: string;
}
export type MapaDeSons = Record<string, CamadaDeSom[]>;

export const MAPA_DE_SONS: MapaDeSons = (mapaDeSons as unknown as { eventos: MapaDeSons }).eventos;
/** A versão sintetizada de cada evento: a reserva quando um arquivo não carrega. */
export const MAPA_DE_SINTESE: MapaDeSons = (mapaSintese as unknown as { eventos: MapaDeSons }).eventos;

/** Eventos de combate com variação aleatória de altura e volume (a interface nunca varia). */
export function eventoVaria(evento: string): boolean {
  return /^(lancamento|contato|bloqueio|tique)\./.test(evento) || evento === "peso" || evento === "esquiva";
}

/** Intervalo mínimo (s) entre dois toques de certos eventos (o hover não repete mais de uma vez a cada 100 ms). */
export const INTERVALOS_DE_SOM: Record<string, number> = (mapaDeSons as unknown as { intervalos?: Record<string, number> }).intervalos ?? {};

/** Por tipo de dano: o som de quando o golpe sai (`lancamento.*`) e o de quando acerta (`contato.*`). */
export const EVENTOS_POR_TIPO: readonly string[] = TIPOS_DANO.flatMap((t) => [`lancamento.${t}`, `contato.${t}`]);
/** Eventos do combate (peso e estrondo por faixa de dano, status, reações, cura, escudos, esquiva). */
export const EVENTOS_DE_COMBATE = [
  ...EVENTOS_POR_TIPO, "peso", "estrondo", "explosao.alquimia",
  "brasa", "gelo", "choque", "sublimacao", "reacao", "cura", "esquiva", "congelar", "gelo_quebra", "lua", "runa", "sombra", "coracao",
  "bloqueio.metal", "bloqueio.folhas", "bloqueio.arcano", "tique.brasa", "tique.sangramento", "tique.veneno",
];
/** Eventos da interface. */
export const EVENTOS_DE_INTERFACE = [
  "ui.hover", "ui.jogar", "ui.comprar", "ui.embaralhar", "ui.energia", "ui.fim_turno", "ui.ouro", "ui.vitoria", "ui.derrota", "ui.nivel",
  "ui.clique", "ui.hover_botao", "ui.pegar", "ui.cancelar", "ui.aba", "ui.painel_abrir", "ui.painel_fechar", "ui.pagina", "ui.talento", "ui.loja",
];
export const TODOS_OS_EVENTOS_DE_SOM: readonly string[] = [...EVENTOS_DE_COMBATE, ...EVENTOS_DE_INTERFACE];

/** Os sons que fazem a música cair ~5 dB por um instante: o estrondo do golpe enorme e o fim da luta. */
export const EVENTOS_QUE_ABAFAM_A_MUSICA: ReadonlySet<string> = new Set(["estrondo", "ui.vitoria", "ui.derrota"]);

/** O som do escudo conforme o herói: metal (Guerreiro, Assassino), folhas (Guardião, Elfa) ou arcano (os demais). */
export function bloqueioDoHeroi(personagem: string | undefined): string {
  if (personagem === "guerreiro" || personagem === "assassino") return "bloqueio.metal";
  if (personagem === "guardiao" || personagem === "elfa") return "bloqueio.folhas";
  return "bloqueio.arcano";
}

/**
 * As camadas sonoras de um golpe que acertou: o contato do tipo (tinido, pancada, estalo...), o baque grave do médio
 * para cima e o estrondo só do enorme. (O lançamento toca antes, quando o golpe sai.)
 */
export function camadasDoGolpe(peso: PesoDoGolpe, tipo: TipoDano): string[] {
  const camadas = [`contato.${tipo}`];
  if (peso !== "leve") camadas.push("peso");
  if (peso === "enorme") camadas.push("estrondo");
  return camadas;
}

/** O que o som precisa saber da tela agora. */
export interface ContextoDoSom {
  view?: { enemies: { defId: string; statuses?: Record<string, number> }[]; allies: { uid: number; defId: string }[] };
  personagem?: string;
}

/** Sons de um evento do combate (os golpes que acertam vêm do efeito de tremor, que sabe o peso e o tipo). */
export function sonsDoEvento(ev: CombatEvent, content: Content, ctx: ContextoDoSom = {}): string[] {
  switch (ev.type) {
    case "cardPlayed": {
      const t = content.cards[ev.card.id]?.tipoDano;
      return t ? ["ui.jogar", `lancamento.${t}`] : ["ui.jogar"];
    }
    case "enemyAction": {
      const defId = ctx.view?.enemies[ev.enemy]?.defId;
      const acao = defId ? content.enemies[defId]?.actions.find((a) => a.id === ev.action) : undefined;
      return acao?.intent === "attack" && acao.tipoDano ? [`lancamento.${acao.tipoDano}`] : [];
    }
    case "allyAttack": {
      const defId = ctx.view?.allies.find((a) => a.uid === ev.uid)?.defId;
      const t = defId ? content.allies[defId]?.tipoDano : undefined;
      return t ? [`lancamento.${t}`] : [];
    }
    case "draw": return ["ui.comprar"];
    case "shuffle": return ["ui.embaralhar"];
    case "block": return ev.amount > 0 ? [ev.target === "player" ? bloqueioDoHeroi(ctx.personagem) : "bloqueio.metal"] : [];
    case "heal": return ev.amount > 0 ? ["cura"] : [];
    case "dodge": return ["esquiva"];
    case "status":
      // O gelo se desfez (perdeu o último ponto): estala. Vem antes do descarte de quem perde ou gasta pontos.
      if (ev.status === "frozen" && ev.amount < 0 && ev.total === 0) return ["gelo_quebra"];
      if (ev.amount <= 0) return []; // perder ou gastar pontos (Carga, Sombra...) não toca nada
      if (ev.status === "frozen") return ["congelar"];
      if (ev.status === "arcaneCharge" && ev.target === "player") return ["runa"];
      if (ev.status === "umbra" && ev.target === "player") return ["sombra"];
      return ev.status === "burn" ? ["brasa"] : ev.status === "chill" ? ["gelo"] : ev.status === "shock" ? ["choque"] : [];
    case "moon": return ev.from !== ev.phase ? ["lua"] : [];
    case "reaction": return ["reacao"];
    case "detonation": return ["explosao.alquimia"];
    case "death": {
      // Inimigo que morre ainda congelado: o gelo estala junto (uma vez; se já tinha descongelado, o estalo veio do status).
      const congelado = ev.target !== "player" && (ctx.view?.enemies[ev.target]?.statuses?.["frozen"] ?? 0) > 0;
      return [...(congelado ? ["gelo_quebra"] : []), ...(ev.sublimacao ? ["sublimacao"] : [])];
    }
    case "gold": return ev.amount > 0 ? ["ui.ouro"] : [];
    case "combatEnd": return [ev.result === "won" ? "ui.vitoria" : "ui.derrota"]; // sem música no fim da luta: só o efeito
    default: return [];
  }
}

/** O som de um tique de dano ao longo do tempo (Brasa, Sangramento, Veneno): curto; sem som próprio, o contato do tipo. */
export function somDoTique(tipo: TipoDano): string {
  return tipo === "fogo" ? "tique.brasa" : tipo === "sangue" ? "tique.sangramento" : tipo === "veneno" ? "tique.veneno" : `contato.${tipo}`;
}
