// Textos do Santuário do Herói: cada nível é liberado por um marco (não se compra).
// Monta o painel de baixo: efeito do nível atual, efeito do próximo nível e o marco que libera o próximo nível.
import { levelFromXp } from "../engine/progression";
import { workshopLevel, workshopMaxLevel } from "../engine/progression";
import type { Profile } from "../engine/profile";
import type { Content, Modifier, WorkshopDef, WorkshopUnlock } from "../engine/types";

const pct = (x: number) => Math.round(x * 100);

/** O efeito acumulado da melhoria no nível `nivel` (os efeitos somam por nível). */
export function efeitoDoSantuario(w: WorkshopDef, nivel: number): string {
  if (nivel <= 0) return "nenhum efeito ainda";
  const partes = w.effects.map((m: Modifier): string => {
    const n = "amount" in m ? (m as { amount: number }).amount * nivel : 0;
    switch (m.type) {
      case "gold": return `+${n} de ouro inicial`;
      case "maxHp": return `+${n} de vida máxima`;
      case "potionSlots": return `+${n} espaço de poção`;
      case "campfireHeal": return `a fogueira cura +${pct(n)}%`;
      case "shopDiscount": return `preços da loja −${pct(n)}%`;
      case "rareChance": return `+${pct(n)}% de chance de carta rara nas recompensas`;
      case "revive": return `uma vez por run, ao chegar a 0 de vida, volta com ${pct(n)}%`;
      default: return w.description;
    }
  });
  return partes.join("; ");
}

/** Quanto falta para o marco, quando dá para medir (null quando é tudo ou nada). */
export function progressoDoMarco(content: Content, profile: Profile, m: WorkshopUnlock): string | null {
  const c = m.condition;
  if (c.type === "heroLevel") {
    const xps = c.hero ? [profile.xp[c.hero] ?? 0] : [0, ...Object.values(profile.xp)];
    const nivel = Math.max(...xps.map((xp) => levelFromXp(content, xp)));
    return `nível ${Math.min(nivel, c.min)}/${c.min}`;
  }
  if (c.type === "runWonByHeroes") {
    const n = Object.values(profile.best).filter((b) => b.won && b.ascension >= (c.minAscension ?? 0)).length;
    return `${Math.min(n, c.min)}/${c.min} heróis`;
  }
  if (c.type === "bossDefeatedByHeroes") {
    const n = profile.chefesDerrotados?.[String(c.act)]?.length ?? 0;
    return `${Math.min(n, c.min)}/${c.min} heróis`;
  }
  return null;
}

export interface PainelSantuario {
  titulo: string;
  /** Efeito do nível atual (null no nível 0: ainda não há efeito). */
  atual: string | null;
  /** Efeito do próximo nível (null no nível máximo). */
  proximo: string | null;
  /** Marco que libera o próximo nível, em amarelo no pé do painel. */
  criterio: string;
}

export function painelDoSantuario(content: Content, profile: Profile, w: WorkshopDef): PainelSantuario {
  const lv = workshopLevel(profile, w.id);
  const max = workshopMaxLevel(w);
  const marco = w.unlocks[lv];
  const progresso = marco ? progressoDoMarco(content, profile, marco) : null;
  return {
    titulo: `${w.name} (nível ${lv}/${max})`,
    atual: lv > 0 ? `Nível atual: ${efeitoDoSantuario(w, lv)}` : null,
    proximo: lv < max ? `Próximo nível: ${efeitoDoSantuario(w, lv + 1)}` : null,
    criterio: lv >= max ? "Todos os níveis liberados" : marco ? `Desbloqueio: ${marco.description}${progresso ? ` (${progresso})` : ""}` : "",
  };
}

/** Linha de cada item na lista: só o que a melhoria faz (o marco do próximo nível fica no painel de baixo). */
export const linhaDoSantuario = (w: WorkshopDef): string => w.description;

// ---------- Tela nova: emblemas, marcos e totais ----------

/** Arquivo do emblema (em /assets/hud/santuario/) e cor de cada melhoria; as desconhecidas usam o brasão genérico. */
export const EMBLEMAS: Record<string, { arquivo: string; cor: string; simbolo: string }> = {
  "bolsa-de-viagem": { arquivo: "santuario_bolsa", cor: "#e8c040", simbolo: "simb_estrela" },
  "corpo-forte": { arquivo: "santuario_corpo", cor: "#e0607a", simbolo: "simb_coracao" },
  "bolso-extra": { arquivo: "santuario_bolso", cor: "#4fb8c8", simbolo: "simb_frasco" },
  "acampamento-melhor": { arquivo: "santuario_acampamento", cor: "#f08a3a", simbolo: "simb_brasa" },
  "mercador-amigo": { arquivo: "santuario_mercador", cor: "#8ccf5a", simbolo: "simb_mao" },
  "olho-para-raridades": { arquivo: "santuario_olho", cor: "#b07ae0", simbolo: "simb_mira" },
  "segunda-chance": { arquivo: "santuario_segunda_chance", cor: "#e8f0ff", simbolo: "simb_cura" },
};
export const emblemaDe = (id: string): { arquivo: string; cor: string; simbolo: string } => EMBLEMAS[id] ?? { arquivo: "", cor: "#b8bcd8", simbolo: "simb_estrela" };

export type EstadoDoEmblema = "vazio" | "parcial" | "completo";
/** Nenhum nível: apagado; algum: colorido; todos: colorido com brilho dourado. */
export function estadoDoEmblema(nivel: number, max: number): EstadoDoEmblema {
  return nivel <= 0 ? "vazio" : nivel >= max ? "completo" : "parcial";
}

export interface MarcoDoSantuario {
  nivel: number;
  estado: "concluido" | "proximo" | "bloqueado";
  descricao: string;
  /** Progresso numérico do marco (só no próximo): quanto já vale e quanto falta chegar. */
  atual?: number;
  alvo?: number;
  /** Os heróis que já contam para o marco (nomes), quando o marco é por heróis. */
  herois?: string[];
}

/** O progresso medido do marco: valor atual, alvo e os heróis que já contam. */
export function progressoDoMarcoNumerico(content: Content, profile: Profile, m: WorkshopUnlock): { atual: number; alvo: number; herois: string[] } | null {
  const c = m.condition;
  const nome = (id: string): string => content.characters[id]?.name ?? id;
  if (c.type === "heroLevel") {
    const xps = c.hero ? [profile.xp[c.hero] ?? 0] : [0, ...Object.values(profile.xp)];
    return { atual: Math.min(Math.max(...xps.map((xp) => levelFromXp(content, xp))), c.min), alvo: c.min, herois: [] };
  }
  if (c.type === "runWonByHeroes") {
    const ids = Object.entries(profile.best).filter(([, b]) => b.won && b.ascension >= c.minAscension).map(([id]) => id);
    return { atual: Math.min(ids.length, c.min), alvo: c.min, herois: ids.map(nome) };
  }
  if (c.type === "bossDefeatedByHeroes") {
    const ids = profile.chefesDerrotados?.[String(c.act)] ?? [];
    return { atual: Math.min(ids.length, c.min), alvo: c.min, herois: ids.map(nome) };
  }
  if (c.type === "runWon") {
    const b = m.character ? profile.best[m.character] : undefined;
    const feito = m.character ? !!b && b.won && b.ascension >= (c.minAscension ?? 0) : false;
    return { atual: feito ? 1 : 0, alvo: 1, herois: [] };
  }
  return null;
}

/** Os marcos de uma melhoria, em ordem: o nível N é liberado pelo marco N. */
export function marcosDoSantuario(content: Content, profile: Profile, w: WorkshopDef): MarcoDoSantuario[] {
  const lv = workshopLevel(profile, w.id);
  return w.unlocks.map((m, i): MarcoDoSantuario => {
    const base = { nivel: i + 1, descricao: m.description };
    if (i < lv) return { ...base, estado: "concluido" };
    if (i > lv) return { ...base, estado: "bloqueado" };
    const p = progressoDoMarcoNumerico(content, profile, m);
    return { ...base, estado: "proximo", ...(p ? { atual: p.atual, alvo: p.alvo, herois: p.herois } : {}) };
  });
}

/** Níveis liberados no total (e quantos existem). */
export function totalDoSantuario(content: Content, profile: Profile): { liberados: number; total: number } {
  let liberados = 0, total = 0;
  for (const w of content.progression.workshop) {
    const max = workshopMaxLevel(w);
    total += max;
    liberados += Math.min(workshopLevel(profile, w.id), max);
  }
  return { liberados, total };
}

/** O primeiro emblema com nível incompleto (o que vem selecionado); 0 se estiver tudo liberado. */
export function primeiroIncompleto(content: Content, profile: Profile): number {
  const i = content.progression.workshop.findIndex((w) => workshopLevel(profile, w.id) < workshopMaxLevel(w));
  return i < 0 ? 0 : i;
}

/** Escala do fogo do altar: 0,7 sem nada liberado, 1,2 com tudo. */
export function escalaDoFogo(liberados: number, total: number): number {
  return 0.7 + 0.5 * (total > 0 ? Math.min(1, liberados / total) : 0);
}
