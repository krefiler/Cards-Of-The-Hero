// Melhorias entre runs: XP, nível por personagem, Pontos de Talento, árvore de talentos e Santuário do Herói.
// Tudo é função pura sobre o perfil e os dados (`content.progression`); nenhum talento ou melhoria é citado no código.
import { EngineError } from "./context";
import { scaleModifier } from "./modifiers";
import type { Profile } from "./profile";
import type { RunState } from "./run";
import type { Content, Modifier, TalentDef, TalentTreeDef, WorkshopDef } from "./types";

// ---------- XP de uma run ----------

/** Andares vencidos até agora: os atos já concluídos mais as salas do ato atual (a sala em que se caiu em combate não conta). */
export function floorsCleared(content: Content, run: RunState): number {
  const before = content.acts.slice(0, Math.max(0, run.act - 1)).reduce((sum, a) => sum + a.floors, 0);
  const inRoomFight = run.phase === "combat" || run.phase === "dead";
  return before + Math.max(0, run.path.length - (inRoomFight ? 1 : 0));
}

export interface RunXpBreakdown {
  floors: number;
  elites: number;
  bosses: number;
  victory: number;
  /** Multiplicador de Ascensão. */
  multiplier: number;
  /** XP da run (antes do teto de nível). */
  total: number;
}

/**
 * XP da run: 4 por andar, 10 por elite, 40 por chefe, +80 na vitória, × (1 + 0,1 × Ascensão), arredondado para baixo
 * até um múltiplo de `round` (2: o mesmo arredondamento de quando o XP era 2 × a antiga moeda da run).
 */
export function runXpFor(content: Content, run: RunState, won: boolean): RunXpBreakdown {
  const e = content.progression.runXp;
  const parts = {
    floors: floorsCleared(content, run) * e.perFloor,
    elites: run.stats.elites * e.perElite,
    bosses: run.stats.bosses * e.perBoss,
    victory: won ? e.victory : 0,
  };
  const multiplier = 1 + e.perAscension * run.ascension;
  const round = e.round > 0 ? e.round : 1;
  const total = Math.floor((parts.floors + parts.elites + parts.bosses + parts.victory) * multiplier / round + 1e-9) * round;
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

/** Nível máximo que o XP leva o herói numa run da Ascensão dada (o nível máximo se não houver teto). */
export function ascensionLevelCap(content: Content, ascension: number): number {
  const lista = content.progression.ascensionLevelCap;
  const max = maxLevel(content);
  if (!lista || lista.length === 0) return max;
  return Math.min(max, lista[Math.min(Math.max(0, ascension), lista.length - 1)]!);
}

/** XP total necessário para chegar ao início do nível dado. */
export function xpToReachLevel(content: Content, level: number): number {
  return content.progression.levelXp.slice(0, level).reduce((a, b) => a + b, 0);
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

/**
 * Por que o talento não pode ser comprado agora pelas regras da árvore (sem contar os pontos), ou null se pode:
 * andar anterior do mesmo ramo, a outra opção do andar, e só 1 talento final entre os 3 ramos. Os pontos podem ir para 1, 2 ou 3 ramos,
 * sem limite de ramos. O tronco e os personagens sem árvore não têm regra.
 */
export function treeBlock(content: Content, profile: Profile, character: string, talent: TalentDef): string | null {
  const tree = treeOf(content, character);
  if (!tree || talent.branch === undefined || talent.branch === "tronco") return null;
  const floor = talent.floor!;
  const ramo = talent.branch;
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
  const rejeitado = motivo.startsWith("Você já escolheu") || motivo.startsWith("Só 1 talento final");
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

/**
 * Confere se o que o perfil tem comprado numa árvore obedece às regras (andar anterior do mesmo ramo, 1 opção por andar, 1 final).
 * Não há limite de ramos: os pontos podem ir para 1, 2 ou 3 ramos. Também aceita saves das regras antigas de suporte, em que um único
 * talento de suporte podia estar num andar alto sem o andar anterior. Devolve o problema, ou null.
 */
export function treeViolation(content: Content, profile: Profile, character: string): string | null {
  if (!treeOf(content, character)) return null;
  let finais = 0;
  const semAnterior: TalentDef[] = [];
  for (const t of talentsOf(content, character)) {
    if (talentLevel(profile, character, t.id) === 0 || t.branch === undefined || t.branch === "tronco") continue;
    if (t.floor! > 1 && ownedAt(content, profile, character, t.branch, t.floor! - 1).length === 0) semAnterior.push(t);
    if (t.floor === 7) finais++;
    else if (ownedAt(content, profile, character, t.branch, t.floor!).length > 1) return `duas opções do mesmo andar (${t.name})`;
  }
  if (finais > 1) return "mais de um talento final";
  if (semAnterior.length === 0) return null;
  // Regra antiga: 1 único talento de suporte, de qualquer andar até o 6, sem o andar anterior.
  const so = semAnterior[0]!;
  const conta = contagemPorRamo(content, profile, character);
  const sozinhoNoRamo = (conta.get(so.branch!) ?? 0) === 1;
  if (semAnterior.length === 1 && sozinhoNoRamo && so.floor !== 7 && violacaoRegraAntiga(content, profile, character) === null) return null;
  return `${so.name} sem o andar anterior`;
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

/** Nível máximo da melhoria: um nível por marco que a libera. */
export function workshopMaxLevel(def: WorkshopDef): number {
  return def.unlocks.length;
}

// Os níveis do Santuário não se compram nem se desfazem: cada um é liberado por um marco (`WorkshopDef.unlocks`, ver `profile.ts`).

/** A melhoria está liberada mas foi desligada pelo jogador. */
export function workshopDesligado(profile: Profile, id: string): boolean {
  return workshopLevel(profile, id) > 0 && (profile.santuarioDesligado ?? []).includes(id);
}

/** A melhoria está valendo na run: tem algum nível liberado e não foi desligada. */
export function workshopLigado(profile: Profile, id: string): boolean {
  return workshopLevel(profile, id) > 0 && !workshopDesligado(profile, id);
}

/** Nível que a melhoria aplica na run: o nível liberado se estiver ligada, 0 se estiver desligada ou bloqueada. */
export function workshopNivelEfetivo(profile: Profile, id: string): number {
  return workshopDesligado(profile, id) ? 0 : workshopLevel(profile, id);
}

/**
 * Liga ou desliga uma melhoria liberada (não altera o original). Melhoria ainda bloqueada (nível 0) não pode ser alternada: volta o mesmo perfil.
 * Depois de liberada (pelo menos 1 nível), a melhoria pode ser desligada e ligada de novo, para testar builds: desligada, ela vale nível 0.
 */
export function alternarSantuario(profile: Profile, id: string): Profile {
  if (workshopLevel(profile, id) <= 0) return profile;
  const antes = profile.santuarioDesligado ?? [];
  const depois = antes.includes(id) ? antes.filter((x) => x !== id) : [...antes, id];
  return { ...profile, santuarioDesligado: depois };
}

// ---------- Modificadores ativos ----------

/** Os modificadores que o personagem leva para uma run: talentos dele e Santuário do Herói, já multiplicados pelo nível liberado (melhoria desligada não entra). */
export function activeModifiers(content: Content, profile: Profile, character: string): Modifier[] {
  const out: Modifier[] = [];
  for (const t of talentsOf(content, character)) {
    const level = talentLevel(profile, character, t.id);
    if (level > 0) out.push(...t.effects.map((m) => scaleModifier(m, level)));
  }
  for (const w of content.progression.workshop) {
    const level = workshopNivelEfetivo(profile, w.id);
    if (level > 0) out.push(...w.effects.map((m) => scaleModifier(m, level)));
  }
  return out;
}

/** Todos os modificadores que o personagem poderia ter na run, com talentos e Santuário do Herói no nível máximo (limite do que é possível). */
export function possibleModifiers(content: Content, character: string): Modifier[] {
  return [
    ...talentsOf(content, character).flatMap((t) => t.effects.map((m) => scaleModifier(m, t.costs.length))),
    ...content.progression.workshop.flatMap((w) => w.effects.map((m) => scaleModifier(m, workshopMaxLevel(w)))),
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
  /** XP da run por origem, antes do teto de nível. */
  runXp: RunXpBreakdown;
  /** XP que entrou no perfil (o que passa do teto da Ascensão ou do nível máximo é descartado). */
  xp: number;
  levelBefore: number;
  levelAfter: number;
  /** Pontos de Talento novos (níveis subidos). */
  pointsGained: number;
  /** Nível máximo que o XP leva o herói nesta Ascensão; null quando não limita (o teto é o nível máximo). */
  levelCap: number | null;
  /** O teto da Ascensão foi atingido (ou já estava atingido) nesta run: o XP que passaria dele foi perdido. */
  xpCapped: boolean;
  /** XP da run que foi descartado (teto da Ascensão ou nível máximo). */
  xpLost: number;
}

/**
 * Soma o XP da run ao perfil. O Modo Equilibrado não rende nada (a run só conta para as demais estatísticas
 * e para os desbloqueios, tratados fora daqui).
 */
export function settleRun(content: Content, profile: Profile, run: RunState, won: boolean): { profile: Profile; summary: RunSummary } {
  const p = JSON.parse(JSON.stringify(profile)) as Profile;
  const runXp = run.balanced
    ? { floors: 0, elites: 0, bosses: 0, victory: 0, multiplier: 1, total: 0 }
    : runXpFor(content, run, won);
  const xpDaRun = runXp.total;
  const xpAntes = characterXp(p, run.character);
  const before = levelFromXp(content, xpAntes);
  // Teto de nível da Ascensão jogada: o XP que passaria dele se perde (nada fica guardado) e quem já está no teto ou acima não ganha XP,
  // mas nunca perde nível. Sem teto de Ascensão o limite é o total do nível máximo: o XP além dele também se descarta.
  const teto = ascensionLevelCap(content, run.ascension);
  const limitado = teto < maxLevel(content);
  const xpNoTeto = xpToReachLevel(content, teto);
  const xp = Math.max(0, Math.min(xpDaRun, xpNoTeto - xpAntes));
  const xpCapped = limitado && !run.balanced && xpAntes + xpDaRun >= xpNoTeto;
  p.xp[run.character] = xpAntes + xp;
  const after = levelFromXp(content, p.xp[run.character]!);
  return {
    profile: p,
    summary: {
      character: run.character, won, balanced: run.balanced, ascension: run.ascension, floors: floorsCleared(content, run),
      elites: run.stats.elites, bosses: run.stats.bosses, runXp, xp, levelBefore: before, levelAfter: after, pointsGained: after - before,
      levelCap: limitado ? teto : null, xpCapped, xpLost: xpDaRun - xp,
    },
  };
}
