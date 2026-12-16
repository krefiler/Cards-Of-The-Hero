// Que faixa de música toca em cada momento do jogo (função pura, testável).

export type TipoDeCombate = "normal" | "elite" | "boss";

export interface MomentoDoJogo {
  /** A tela em que o jogador está (a de combate conta mesmo com as Opções abertas por cima). */
  tela: string;
  combate?: { tipo: TipoDeCombate; fase2: boolean; resultado: "won" | "lost" | null };
}

const TELAS_DE_VIAGEM: ReadonlySet<string> = new Set(["map", "shop", "campfire", "reward", "event", "treasure"]);

/** A faixa do momento: menu, viagem, combate (normal, elite, chefe, chefe na fase 2) ou a vinheta do fim da luta. */
export function faixaDoMomento(m: MomentoDoJogo): string {
  if (m.tela === "combat" && m.combate) {
    const c = m.combate;
    if (c.resultado === "won") return "vitoria";
    if (c.resultado === "lost") return "derrota";
    if (c.tipo === "boss") return c.fase2 ? "chefe_fase2" : "chefe";
    return c.tipo === "elite" ? "elite" : "combate";
  }
  if (m.tela === "won") return "vitoria";
  if (TELAS_DE_VIAGEM.has(m.tela)) return "viagem";
  return "menu";
}
