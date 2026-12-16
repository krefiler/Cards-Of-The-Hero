// Árvore de talentos: regras de apresentação puras (estado visual de cada nó, ramo principal, suporte, alternativa, cores).
// Sem canvas nem DOM; o desenho fica em `render.ts` e a posição dos nós em `layout.ts`.
import { talentLevel, talentState, talentsOf, treeOf, type Content, type Profile, type TalentDef } from "../engine";

/** Como o nó aparece: bloqueado (cadeado), disponível (contorno pulsando), aprendido (aceso), alternativa descartada (X) ou final exclusivo bloqueado por outro final (cadeado). */
export type EstadoVisual = "bloqueado" | "disponivel" | "aprendido" | "descartado" | "finalBloqueado";

export function estadoVisual(content: Content, profile: Profile, character: string, t: TalentDef): EstadoVisual {
  const e = talentState(content, profile, character, t);
  if (e === "owned") return "aprendido";
  if (e === "available") return "disponivel";
  if (e === "rejected") return t.floor === 7 ? "finalBloqueado" : "descartado";
  return "bloqueado";
}

/** O ramo em que o herói mais investiu (o "principal"), ou null sem nenhum talento de ramo. Empate: o primeiro na ordem da árvore. */
export function ramoPrincipal(content: Content, profile: Profile, character: string): string | null {
  const tree = treeOf(content, character);
  if (!tree) return null;
  let melhor: string | null = null, mais = 0;
  for (const b of tree.branches) {
    const n = talentsOf(content, character).filter((t) => t.branch === b.id && talentLevel(profile, character, t.id) > 0).length;
    if (n > mais) { mais = n; melhor = b.id; }
  }
  return melhor;
}

/** O talento aprendido é de suporte (de um ramo que não é o principal)? */
export function ehSuporte(content: Content, profile: Profile, character: string, t: TalentDef): boolean {
  if (t.branch === undefined || t.branch === "tronco" || talentLevel(profile, character, t.id) === 0) return false;
  const principal = ramoPrincipal(content, profile, character);
  return principal !== null && principal !== t.branch;
}

/** As alternativas do mesmo andar: a outra opção do andar (2 a 6) ou os finais dos outros ramos (andar 7). */
export function alternativasDe(content: Content, character: string, t: TalentDef): TalentDef[] {
  if (t.branch === undefined || t.branch === "tronco" || t.floor === undefined) return [];
  const todos = talentsOf(content, character);
  if (t.floor === 7) return todos.filter((x) => x.floor === 7 && x.id !== t.id);
  return todos.filter((x) => x.branch === t.branch && x.floor === t.floor && x.id !== t.id);
}

/** Cor padrão de um ramo sem `color` nos dados, e a do tronco. */
export const COR_DO_TRONCO = "#c9a85a";
export const COR_SEM_RAMO = "#8fa6c4";

export function corDoRamo(content: Content, character: string, branch: string | undefined): string {
  if (branch === undefined || branch === "tronco") return COR_DO_TRONCO;
  return treeOf(content, character)?.branches.find((b) => b.id === branch)?.color ?? COR_SEM_RAMO;
}

/** O símbolo do talento (campo `icon`; sem ele, o do andar 7 ou um genérico). */
export function simboloDe(t: TalentDef): string {
  return t.icon ?? (t.floor === 7 && t.branch ? `final_${t.branch}` : "simb_espiral");
}

/** A letra do placeholder do símbolo (inicial do nome depois de `simb_`/`final_`). */
export function letraDoSimbolo(icon: string): string {
  return (icon.replace(/^(simb|final)_/, "").charAt(0) || "?").toUpperCase();
}

/** Onde fica a arte do símbolo (a pasta `public/assets/hud/arvore/`). */
export function caminhoDoSimbolo(icon: string): string {
  return icon.startsWith("final_") ? `/assets/hud/arvore/finais/${icon}.png` : `/assets/hud/arvore/simbolos/${icon}.png`;
}

const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** `#rrggbb` com transparência. */
export function corComAlfa(hex: string, alfa: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${Math.round(alfa * 100) / 100})`;
}

/** Mistura `a` com `b` (t = 0 devolve a, 1 devolve b). */
export function misturar(a: string, b: string, t: number): string {
  const [r1, g1, b1] = rgb(a), [r2, g2, b2] = rgb(b);
  const h = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, "0");
  return `#${h(r1, r2)}${h(g1, g2)}${h(b1, b2)}`;
}
