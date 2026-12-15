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
