// Melhorias entre runs: Essência, XP, nível por personagem, Pontos de Talento, árvore de talentos e Santuário do Herói.
// Tudo é função pura sobre o perfil e os dados (`content.progression`); nenhum talento ou melhoria é citado no código.
import { EngineError } from "./context";
import { scaleModifier } from "./modifiers";
import type { Profile } from "./profile";
import type { RunState } from "./run";
import type { Content, Modifier, TalentDef, TalentTreeDef, WorkshopDef } from "./types";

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
  return content.progression.levelXp.length;
}

/** Nível (0 a `maxLevel`) de quem tem `xp` de XP no total. */
export function levelFromXp(content: Content, xp: number): number {
  let level = 0;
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
  for (let i = 0; i < level; i++) into -= content.progression.levelXp[i]!;
  return { level, into, needed: content.progression.levelXp[level] ?? null };
}

export interface TalentPoints {
  /** Pontos ganhos (1 por nível; o nível 0 não tem nenhum). */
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
  const nivel = levelFromXp(content, characterXp(profile, character));
  // Nível = pontos de talento (o nível máximo é o teto, talentPointCap).
  const teto = content.progression.talentPointCap;
  const earned = teto !== undefined ? Math.min(nivel, teto) : nivel;
  const spent = content.progression.talents
    .filter((t) => t.character === character)
    .reduce((sum, t) => sum + t.costs.slice(0, talentLevel(profile, character, t.id)).reduce((a, b) => a + b, 0), 0);
  return { earned, spent, free: earned - spent };
}

export function talentsOf(content: Content, character: string): TalentDef[] {
  return content.progression.talents.filter((t) => t.character === character);
}

// ---------- Árvore nova (tronco + 3 ramos de 7 andares) ----------

/** A árvore nova do personagem, ou undefined se ele ainda usa os talentos soltos. */
export function treeOf(content: Content, character: string): TalentTreeDef | undefined {
  return content.progression.trees?.find((t) => t.character === character);
}

export type TalentState = "owned" | "available" | "locked" | "rejected";

/** O talento da árvore tem comprados em `floor` deste ramo? */
const ownedAt = (content: Content, profile: Profile, character: string, branch: string, floor: number): TalentDef[] =>
  talentsOf(content, character).filter((t) => t.branch === branch && t.floor === floor && talentLevel(profile, character, t.id) > 0);

/** Andares comprados em cada ramo (sem o tronco). */
function andaresPorRamo(content: Content, profile: Profile, character: string): Map<string, Set<number>> {
  const m = new Map<string, Set<number>>();
  for (const t of talentsOf(content, character)) {
    if (t.branch === undefined || t.branch === "tronco" || talentLevel(profile, character, t.id) === 0) continue;
    if (!m.has(t.branch)) m.set(t.branch, new Set());
    m.get(t.branch)!.add(t.floor!);
  }
  return m;
}

/** Um ramo é "fundo" (candidato a principal) quando tem talento do andar 3 ou acima. */
const fundo = (andares: Set<number> | undefined): boolean => !!andares && [...andares].some((f) => f >= 3);

/**
 * Por que o talento não pode ser comprado agora pelas regras da árvore (sem contar os pontos), ou null se pode:
 * andar anterior do mesmo ramo, a outra opção do andar, só 1 talento final entre os 3 ramos, e, fora do ramo principal,
 * até 2 talentos de suporte num único outro ramo, de baixo para cima (andares 1 e 2). O tronco e os personagens sem árvore não têm regra.
 */
export function treeBlock(content: Content, profile: Profile, character: string, talent: TalentDef): string | null {
  const tree = treeOf(content, character);
  if (!tree || talent.branch === undefined || talent.branch === "tronco") return null;
  const floor = talent.floor!;
  const ramo = talent.branch;
  const andares = andaresPorRamo(content, profile, character);
  const outros = [...andares.keys()].filter((b) => b !== ramo);
  const fundos = [...andares].filter(([, a]) => fundo(a)).map(([b]) => b);
  if (fundos.some((b) => b !== ramo)) {
    // Já há um ramo principal fundo: os outros ramos só podem ser o suporte.
    if (outros.some((b) => b !== fundos[0])) return REGRA_SUPORTE;
    if (floor >= 3) return floor === 7 ? "O talento final não pode ser suporte" : REGRA_UM_RAMO;
  } else if (!fundos.includes(ramo) && floor <= 2) {
    // Nenhum ramo fundo ainda.
    if (outros.length >= 2) return REGRA_SUPORTE;
  }
  if (floor > 1 && ownedAt(content, profile, character, ramo, floor - 1).length === 0) return `Compre antes um talento do andar ${floor - 1} deste ramo`;
  if (floor === 7) {
    const outro = talentsOf(content, character).find((t) => t.floor === 7 && t.id !== talent.id && talentLevel(profile, character, t.id) > 0);
    if (outro) return `Só 1 talento final pode ser comprado (você já tem ${outro.name})`;
  } else if (floor >= 2) {
    const irmao = ownedAt(content, profile, character, ramo, floor).find((t) => t.id !== talent.id);
    if (irmao) return `Você já escolheu ${irmao.name} neste andar`;
  }
  return null;
}

export const REGRA_UM_RAMO = "Só um ramo completo";
export const REGRA_SUPORTE = "Já tem talentos de suporte em outro ramo";

/** Quantos talentos comprados há em cada ramo (sem o tronco). */
function contagemPorRamo(content: Content, profile: Profile, character: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of talentsOf(content, character)) {
    if (t.branch === undefined || t.branch === "tronco" || talentLevel(profile, character, t.id) === 0) continue;
    m.set(t.branch, (m.get(t.branch) ?? 0) + 1);
  }
  return m;
}

/** Estado de um nó da árvore para a tela: comprado, disponível (regras e pontos ok), rejeitado (a outra opção, ou outro final, foi escolhida) ou bloqueado. */
export function talentState(content: Content, profile: Profile, character: string, talent: TalentDef): TalentState {
  if (talentLevel(profile, character, talent.id) >= talent.costs.length) return "owned";
  const motivo = treeBlock(content, profile, character, talent);
  if (motivo === null) return "available";
  const rejeitado = motivo.startsWith("Você já escolheu") || motivo.startsWith("Só 1 talento final") || motivo === REGRA_UM_RAMO || motivo === REGRA_SUPORTE || motivo.startsWith("O talento final não pode");
  return rejeitado ? "rejected" : "locked";
}

/** Compra o próximo nível do talento com Pontos de Talento. Falha sem pontos, no nível máximo ou contra as regras da árvore. */
export function buyTalent(content: Content, profile: Profile, character: string, id: string): Profile {
  const talent = content.progression.talents.find((t) => t.id === id && t.character === character);
  if (!talent) throw new EngineError(`Talento desconhecido: ${id}`);
  const level = talentLevel(profile, character, id);
  if (level >= talent.costs.length) throw new EngineError(`${talent.name} já está no nível máximo`);
  const motivo = treeBlock(content, profile, character, talent);
  if (motivo) throw new EngineError(motivo);
  const cost = talent.costs[level]!;
  const points = talentPoints(content, profile, character);
  if (points.free < cost) throw new EngineError(`Pontos de Talento insuficientes (custa ${cost}, você tem ${points.free})`);
  const p = JSON.parse(JSON.stringify(profile)) as Profile;
  p.talents[character] = { ...(p.talents[character] ?? {}), [id]: level + 1 };
  if (treeOf(content, character) && !p.arvores?.includes(character)) p.arvores = [...(p.arvores ?? []), character];
  return p;
}

/**
 * Perfis antigos: quem passou a ter árvore nova perde os talentos soltos que tinha comprado no personagem (os pontos voltam, porque
 * saem do nível, que não muda) e a árvore fica marcada como adotada. Nível e XP não mudam; rodar de novo não faz nada.
 */
export function adotarArvores(content: Content, profile: Profile): Profile {
  const novas = (content.progression.trees ?? []).map((t) => t.character)
    .filter((c) => !profile.arvores?.includes(c) && Object.keys(profile.talents[c] ?? {}).length > 0);
  if (novas.length === 0) return profile;
  const p = JSON.parse(JSON.stringify(profile)) as Profile;
  for (const c of novas) delete p.talents[c];
  p.arvores = [...(p.arvores ?? []), ...novas];
  return p;
}

/** Confere se o que o perfil tem comprado numa árvore obedece às regras. Aceita a regra atual (1 ramo principal + até 2 suportes de baixo para cima num único outro ramo) e também a antiga (1 suporte de qualquer andar), para saves antigos continuarem carregando. */
export function treeViolation(content: Content, profile: Profile, character: string): string | null {
  const atual = violacaoRegraAtual(content, profile, character);
  if (atual === null) return null;
  const antiga = violacaoRegraAntiga(content, profile, character);
  return antiga === null ? null : atual;
}

/** Regra atual: no máximo 2 ramos com talentos; no máximo 1 ramo com andar 3+; se um ramo tem andar 3+, o outro só tem andares 1 e 2; andar anterior, 1 opção por andar, 1 final. */
function violacaoRegraAtual(content: Content, profile: Profile, character: string): string | null {
  if (!treeOf(content, character)) return null;
  const andares = andaresPorRamo(content, profile, character);
  const ramos = [...andares.keys()];
  if (ramos.length > 2) return "talentos em mais de 2 ramos";
  const fundos = ramos.filter((b) => fundo(andares.get(b)));
  if (fundos.length > 1) return "mais de um ramo completo";
  if (fundos.length === 1) {
    const outro = ramos.find((b) => b !== fundos[0]);
    if (outro !== undefined && [...andares.get(outro)!].some((f) => f > 2)) return "suporte acima do andar 2";
  }
  let finais = 0;
  for (const t of talentsOf(content, character)) {
    if (talentLevel(profile, character, t.id) === 0 || t.branch === undefined || t.branch === "tronco") continue;
    if (t.floor! > 1 && ownedAt(content, profile, character, t.branch, t.floor! - 1).length === 0) return `${t.name} sem o andar anterior`;
    if (t.floor === 7) finais++;
    else if (ownedAt(content, profile, character, t.branch, t.floor!).length > 1) return `duas opções do mesmo andar (${t.name})`;
  }
  return finais > 1 ? "mais de um talento final" : null;
}

/** Regra antiga (1 ramo completo + 1 suporte de qualquer andar até o 6): só para aceitar saves antigos. */
function violacaoRegraAntiga(content: Content, profile: Profile, character: string): string | null {
  if (!treeOf(content, character)) return null;
  const conta = contagemPorRamo(content, profile, character);
  const principais = [...conta].filter(([, n]) => n >= 2).map(([b]) => b);
  if (principais.length > 1) return "mais de um ramo completo";
  // Sem ramo com 2+ talentos, o ramo com mais talentos conta como o principal (ex.: 1 talento em cada de 2 ramos = principal + suporte).
  const principal = principais[0] ?? [...conta].filter(([, n]) => n > 0).sort((x, y) => y[1] - x[1])[0]?.[0];
  if ([...conta].filter(([b]) => b !== principal).reduce((s, [, n]) => s + n, 0) > 1) return "mais de um talento de suporte";
  let finais = 0;
  for (const t of talentsOf(content, character)) {
    if (talentLevel(profile, character, t.id) === 0 || t.branch === undefined || t.branch === "tronco") continue;
    const suporte = principais.length === 1 && t.branch !== principais[0];
    if (suporte && t.floor === 7) return `${t.name}: o talento final não pode ser suporte`;
    if (!suporte && t.floor! > 1 && ownedAt(content, profile, character, t.branch, t.floor! - 1).length === 0) return `${t.name} sem o andar anterior`;
    if (t.floor === 7) finais++;
    else if (ownedAt(content, profile, character, t.branch, t.floor!).length > 1) return `duas opções do mesmo andar (${t.name})`;
  }
  return finais > 1 ? "mais de um talento final" : null;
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

/** As melhorias do Santuário não se compram mais com Essência: cada nível é liberado por um marco (WorkshopDef.unlocks). */
export function buyWorkshop(content: Content, profile: Profile, id: string): Profile {
  const def = content.progression.workshop.find((w) => w.id === id);
  if (!def) throw new EngineError(`Melhoria desconhecida: ${id}`);
  if (def.unlocks) throw new EngineError(`${def.name}: os níveis do Santuário são liberados por marcos`);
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
  if (content.progression.workshop.some((w) => w.unlocks)) throw new EngineError("O Santuário agora é liberado por marcos: não há o que resetar");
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
  /** Essência a mais que a XP acima do nível máximo virou (0 antes de chegar lá). */
  essenceFromXp: number;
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
  // Depois do nível máximo a XP não rende mais pontos: a parte que passou do total do último nível vira Essência (na mesma proporção em que nasceu).
  const totalAteOMaximo = content.progression.levelXp.reduce((a, b) => a + b, 0);
  const sobra = Math.max(0, p.xp[run.character]! - Math.max(characterXp(profile, run.character), totalAteOMaximo));
  const essenceFromXp = content.progression.xpPerEssence > 0 ? Math.floor(sobra / content.progression.xpPerEssence) : 0;
  p.essence += essenceFromXp;
  return {
    profile: p,
    summary: {
      character: run.character, won, balanced: run.balanced, ascension: run.ascension, floors: floorsCleared(content, run),
      elites: run.stats.elites, bosses: run.stats.bosses, essence, xp, levelBefore: before, levelAfter: after, pointsGained: after - before, essenceFromXp,
    },
  };
}
