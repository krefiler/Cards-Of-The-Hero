// Melhorias entre runs: Essência, XP, nível por personagem, Pontos de Talento, árvore de talentos e Santuário do Herói.
// Tudo é função pura sobre o perfil e os dados (`content.progression`); nenhum talento ou melhoria é citado no código.
import { EngineError } from "./context";
import { scaleModifier } from "./modifiers";
import type { Profile } from "./profile";
import type { RunState } from "./run";
import type { Content, Modifier, TalentDef, WorkshopDef } from "./types";

// ---------- Essência e XP de uma run ----------

/** Andares vencidos até agora: os atos já concluídos mais as salas do ato atual (a sala em que se caiu em combate não conta). */
export function floorsCleared(content: Content, run: RunState): number {
  const before = content.acts.slice(0, Math.max(0, run.act - 1)).reduce((sum, a) => sum + a.floors, 0);
  const inRoomFight = run.phase === "combat" || run.phase === "dead";
  return before + Math.max(0, run.path.length - (inRoomFight ? 1 : 0));
}

export interface EssenceBreakdown {
  floors: number;
  elites: number;
  bosses: number;
  victory: number;
  /** Multiplicador de Ascensão. */
  multiplier: number;
  total: number;
}

/** Essência da run: 2 por andar, 5 por elite, 20 por chefe, +40 na vitória, × (1 + 0,1 × Ascensão), arredondada para baixo. */
export function essenceFor(content: Content, run: RunState, won: boolean): EssenceBreakdown {
  const e = content.progression.essence;
  const parts = {
    floors: floorsCleared(content, run) * e.perFloor,
    elites: run.stats.elites * e.perElite,
    bosses: run.stats.bosses * e.perBoss,
    victory: won ? e.victory : 0,
  };
  const multiplier = 1 + e.perAscension * run.ascension;
  const total = Math.floor((parts.floors + parts.elites + parts.bosses + parts.victory) * multiplier + 1e-9);
  return { ...parts, multiplier, total };
}

// ---------- Nível ----------

export function maxLevel(content: Content): number {
  return content.progression.levelXp.length + 1;
}

/** Nível (1 a `maxLevel`) de quem tem `xp` de XP no total. */
export function levelFromXp(content: Content, xp: number): number {
  let level = 1;
  let left = xp;
  for (const need of content.progression.levelXp) {
    if (left < need) break;
    left -= need;
    level++;
  }
  return level;
}

export interface LevelProgress {
  level: number;
  /** XP já acumulado dentro do nível atual. */
  into: number;
  /** XP que falta para o próximo nível a partir do início do nível atual (null no nível máximo). */
  needed: number | null;
}

export function levelProgress(content: Content, xp: number): LevelProgress {
  const level = levelFromXp(content, xp);
  let into = xp;
  for (let i = 0; i < level - 1; i++) into -= content.progression.levelXp[i]!;
  return { level, into, needed: content.progression.levelXp[level - 1] ?? null };
}

export interface TalentPoints {
  /** Pontos ganhos (1 por nível acima do 1º). */
  earned: number;
  spent: number;
  free: number;
}

export function characterXp(profile: Profile, character: string): number {
  return profile.xp[character] ?? 0;
}

export function talentLevel(profile: Profile, character: string, id: string): number {
  return profile.talents[character]?.[id] ?? 0;
}

export function talentPoints(content: Content, profile: Profile, character: string): TalentPoints {
  const earned = levelFromXp(content, characterXp(profile, character)) - 1;
  const spent = content.progression.talents
    .filter((t) => t.character === character)
    .reduce((sum, t) => sum + t.costs.slice(0, talentLevel(profile, character, t.id)).reduce((a, b) => a + b, 0), 0);
  return { earned, spent, free: earned - spent };
}

export function talentsOf(content: Content, character: string): TalentDef[] {
  return content.progression.talents.filter((t) => t.character === character);
}

/** Compra o próximo nível do talento com Pontos de Talento. Falha sem pontos ou no nível máximo. */
export function buyTalent(content: Content, profile: Profile, character: string, id: string): Profile {
  const talent = content.progression.talents.find((t) => t.id === id && t.character === character);
  if (!talent) throw new EngineError(`Talento desconhecido: ${id}`);
  const level = talentLevel(profile, character, id);
  if (level >= talent.costs.length) throw new EngineError(`${talent.name} já está no nível máximo`);
  const cost = talent.costs[level]!;
  const points = talentPoints(content, profile, character);
  if (points.free < cost) throw new EngineError(`Pontos de Talento insuficientes (custa ${cost}, você tem ${points.free})`);
  const p = JSON.parse(JSON.stringify(profile)) as Profile;
  p.talents[character] = { ...(p.talents[character] ?? {}), [id]: level + 1 };
  return p;
}

/** Tira todos os talentos do personagem e devolve os pontos (eles vêm do nível, que não muda). Falha se não há nenhum. */
export function resetTalents(content: Content, profile: Profile, character: string): Profile {
  if (!content.characters[character]) throw new EngineError(`Personagem desconhecido: ${character}`);
  if (Object.values(profile.talents[character] ?? {}).every((lv) => lv === 0)) throw new EngineError("Não há talentos para resetar");
  const p = JSON.parse(JSON.stringify(profile)) as Profile;
  delete p.talents[character];
  return p;
}

// ---------- Santuário do Herói ----------

export function workshopLevel(profile: Profile, id: string): number {
  return profile.workshop[id] ?? 0;
}

/** Custo em Essência do próximo nível (null se já está no máximo). */
export function workshopCost(profile: Profile, def: WorkshopDef): number | null {
  return def.costs[workshopLevel(profile, def.id)] ?? null;
}

/** Compra o próximo nível da melhoria com Essência. Falha sem Essência suficiente ou no nível máximo. */
export function buyWorkshop(content: Content, profile: Profile, id: string): Profile {
  const def = content.progression.workshop.find((w) => w.id === id);
  if (!def) throw new EngineError(`Melhoria desconhecida: ${id}`);
  const cost = workshopCost(profile, def);
  if (cost === null) throw new EngineError(`${def.name} já está no nível máximo`);
  if (profile.essence < cost) throw new EngineError(`Essência insuficiente (custa ${cost}, você tem ${profile.essence})`);
  const p = JSON.parse(JSON.stringify(profile)) as Profile;
  p.essence -= cost;
  p.workshop[id] = workshopLevel(profile, id) + 1;
  return p;
}

/** Essência gasta nas melhorias já compradas do Santuário do Herói. */
export function workshopSpent(content: Content, profile: Profile): number {
  return content.progression.workshop.reduce((sum, w) => sum + w.costs.slice(0, workshopLevel(profile, w.id)).reduce((a, b) => a + b, 0), 0);
}

/** Desfaz todas as compras do Santuário do Herói e devolve toda a Essência gasta. Falha se não há nenhuma compra. */
export function resetWorkshop(content: Content, profile: Profile): Profile {
  const spent = workshopSpent(content, profile);
  if (spent === 0) throw new EngineError("Não há melhorias do Santuário do Herói para resetar");
  const p = JSON.parse(JSON.stringify(profile)) as Profile;
  p.essence += spent;
  p.workshop = {};
  return p;
}

// ---------- Modificadores ativos ----------

/** Os modificadores que o personagem leva para uma run: talentos dele e Santuário do Herói, já multiplicados pelo nível comprado. */
export function activeModifiers(content: Content, profile: Profile, character: string): Modifier[] {
  const out: Modifier[] = [];
  for (const t of talentsOf(content, character)) {
    const level = talentLevel(profile, character, t.id);
    if (level > 0) out.push(...t.effects.map((m) => scaleModifier(m, level)));
  }
  for (const w of content.progression.workshop) {
    const level = workshopLevel(profile, w.id);
    if (level > 0) out.push(...w.effects.map((m) => scaleModifier(m, level)));
  }
  return out;
}

/** Todos os modificadores que o personagem poderia ter na run, com talentos e Santuário do Herói no nível máximo (limite do que é possível). */
export function possibleModifiers(content: Content, character: string): Modifier[] {
  return [
    ...talentsOf(content, character).flatMap((t) => t.effects.map((m) => scaleModifier(m, t.costs.length))),
    ...content.progression.workshop.flatMap((w) => w.effects.map((m) => scaleModifier(m, w.costs.length))),
  ];
}

// ---------- Fim da run ----------

export interface RunSummary {
  character: string;
  won: boolean;
  balanced: boolean;
  ascension: number;
  floors: number;
  elites: number;
  bosses: number;
  essence: EssenceBreakdown;
  xp: number;
  levelBefore: number;
  levelAfter: number;
  /** Pontos de Talento novos (níveis subidos). */
  pointsGained: number;
}

/**
 * Soma a Essência e o XP da run ao perfil. O Modo Equilibrado não rende nada (a run só conta para as demais estatísticas
 * e para os desbloqueios, tratados fora daqui).
 */
export function settleRun(content: Content, profile: Profile, run: RunState, won: boolean): { profile: Profile; summary: RunSummary } {
  const p = JSON.parse(JSON.stringify(profile)) as Profile;
  const essence = run.balanced
    ? { floors: 0, elites: 0, bosses: 0, victory: 0, multiplier: 1, total: 0 }
    : essenceFor(content, run, won);
  const xp = essence.total * content.progression.xpPerEssence;
  const before = levelFromXp(content, characterXp(p, run.character));
  p.essence += essence.total;
  p.xp[run.character] = characterXp(p, run.character) + xp;
  const after = levelFromXp(content, p.xp[run.character]!);
  return {
    profile: p,
    summary: {
      character: run.character, won, balanced: run.balanced, ascension: run.ascension, floors: floorsCleared(content, run),
      elites: run.stats.elites, bosses: run.stats.bosses, essence, xp, levelBefore: before, levelAfter: after, pointsGained: after - before,
    },
  };
}
