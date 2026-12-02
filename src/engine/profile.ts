// Perfil (meta): o que persiste de uma run para outra. É um objeto à parte da run e nunca é apagado quando ela termina.
// Os desbloqueios são dados (`content.unlocks`: condição + recompensa) avaliados por dois ganchos,
// `evaluateCombatEnd` (fim de cada combate) e `evaluateRunEnd` (fim da run). Não há condição de desbloqueio em nenhum outro lugar.
import type { RunState } from "./run";
import type { CombatState, Content, UnlockCondition, UnlockDef } from "./types";

export const PROFILE_VERSION = 1;
export const PROFILE_FORMAT = "cards-of-the-hero/profile";
export const MAX_ASCENSION = 8;

export interface BestResult {
  won: boolean;
  act: number;
  floor: number;
  ascension: number;
}

export interface Profile {
  /** Runs terminadas (vitória, derrota ou abandono). */
  runs: number;
  /** Vitórias por personagem. */
  wins: Record<string, number>;
  /** Melhor resultado por personagem: vencer vale mais que chegar longe. */
  best: Record<string, BestResult>;
  /** Ids dos marcos já cumpridos. */
  unlocked: string[];
  /** Maior nível de Ascensão liberado por personagem (0 ou ausente: nenhum). */
  ascension: Record<string, number>;
}

export function createProfile(): Profile {
  return { runs: 0, wins: {}, best: {}, unlocked: [], ascension: {} };
}

/** Perfil com tudo liberado (marcos cumpridos e Ascensão máxima): para testes e para quem quer jogar sem bloqueios. */
export function fullProfile(content: Content): Profile {
  return {
    runs: 0, wins: {}, best: {}, unlocked: content.unlocks.map((u) => u.id),
    ascension: Object.fromEntries(Object.keys(content.characters).map((id) => [id, content.ascension.length])),
  };
}

// ---------- O que está bloqueado ----------

/** Ids de personagens, cartas, relíquias e eventos que são recompensa de algum marco e ainda não foram liberados. */
export function lockedIds(content: Content, profile: Profile): string[] {
  const locked: string[] = [];
  for (const u of content.unlocks) {
    if (profile.unlocked.includes(u.id) || u.reward.type === "ascension") continue;
    locked.push(...u.reward.ids);
  }
  return locked;
}

export function isCharacterUnlocked(content: Content, profile: Profile, character: string): boolean {
  return !lockedIds(content, profile).includes(character);
}

/** Maior nível de Ascensão que o jogador pode escolher com este personagem. */
export function maxAscension(content: Content, profile: Profile, character: string): number {
  return Math.min(profile.ascension[character] ?? 0, content.ascension.length);
}

// ---------- Avaliação dos marcos ----------

export interface CombatEndInfo {
  /** A run depois de `finishCombat` (já com a contagem de elites). */
  run: RunState;
  /** O combate encerrado. */
  combat: CombatState;
}

export interface RunEndInfo {
  run: RunState;
  won: boolean;
}

export interface UnlockResult {
  profile: Profile;
  /** Marcos cumpridos agora, na ordem dos dados. */
  newly: UnlockDef[];
}

function conditionMet(c: UnlockCondition, info: { combat?: CombatEndInfo; end?: RunEndInfo }, profile: Profile): boolean {
  const combat = info.combat;
  const end = info.end;
  switch (c.type) {
    case "bossDefeated": return !!combat && combat.combat.phase === "won" && combat.combat.kind === "boss" && combat.combat.act === c.act;
    case "elitesDefeated": return !!combat && combat.combat.phase === "won" && combat.run.stats.elites >= c.min;
    case "cardsInTurn": return !!combat && combat.combat.phase === "won" && combat.combat.stats.maxCardsInTurn >= c.min;
    case "reactionsInCombat": return !!combat && combat.combat.phase === "won" && combat.combat.stats.reactions >= c.min;
    case "runWon":
      return !!end && end.won
        && (c.maxHpFraction === undefined || end.run.hp / end.run.maxHp < c.maxHpFraction)
        && (c.minGold === undefined || end.run.gold >= c.minGold);
    case "runsCompleted": return profile.runs >= c.min;
  }
}

function award(content: Content, profile: Profile, run: RunState, hook: UnlockDef["hook"], info: { combat?: CombatEndInfo; end?: RunEndInfo }): UnlockResult {
  const p: Profile = JSON.parse(JSON.stringify(profile)) as Profile;
  const newly: UnlockDef[] = [];
  for (const u of content.unlocks) {
    if (u.hook !== hook || p.unlocked.includes(u.id)) continue;
    if (u.character && u.character !== run.character) continue;
    if (!conditionMet(u.condition, info, p)) continue;
    p.unlocked.push(u.id);
    newly.push(u);
    if (u.reward.type === "ascension") {
      p.ascension[run.character] = Math.max(p.ascension[run.character] ?? 0, u.reward.level);
    }
  }
  return { profile: p, newly };
}

/** Gancho de fim de combate: avalia os marcos `combatEnd` (chefe derrotado, elites, cartas por turno, reações). */
export function evaluateCombatEnd(content: Content, profile: Profile, info: CombatEndInfo): UnlockResult {
  return award(content, profile, info.run, "combatEnd", { combat: info });
}

/**
 * Gancho de fim de run: registra a run (jogadas, vitórias, melhor resultado), libera o próximo nível de Ascensão
 * quando se vence em um nível e avalia os marcos `runEnd`. Abandonar é uma derrota (`won: false`).
 */
export function evaluateRunEnd(content: Content, profile: Profile, info: RunEndInfo): UnlockResult {
  const { run, won } = info;
  const p: Profile = JSON.parse(JSON.stringify(profile)) as Profile;
  p.runs += 1;
  if (won) p.wins[run.character] = (p.wins[run.character] ?? 0) + 1;
  const result: BestResult = { won, act: run.act, floor: run.position?.floor ?? 0, ascension: run.ascension };
  const old = p.best[run.character];
  if (!old || rank(result) > rank(old)) p.best[run.character] = result;
  // Vencer em um nível de Ascensão libera o seguinte (até o último).
  if (won && run.ascension > 0) {
    p.ascension[run.character] = Math.max(p.ascension[run.character] ?? 0, Math.min(run.ascension + 1, content.ascension.length));
  }
  return award(content, p, run, "runEnd", { end: info });
}

function rank(r: BestResult): number {
  return (r.won ? 1e6 : 0) + r.ascension * 1e4 + r.act * 100 + r.floor;
}

/** Quanto falta para um marco, quando dá para medir (ex.: "3/5"); null quando é tudo ou nada. */
export function unlockProgress(profile: Profile, u: UnlockDef): string | null {
  if (profile.unlocked.includes(u.id)) return null;
  if (u.condition.type === "runsCompleted") return `${Math.min(profile.runs, u.condition.min)}/${u.condition.min}`;
  return null;
}

// ---------- Salvar e restaurar o perfil ----------

export function serializeProfile(profile: Profile): string {
  return JSON.stringify({ format: PROFILE_FORMAT, version: PROFILE_VERSION, profile });
}

export type ProfileRestore =
  | { ok: true; profile: Profile }
  | { ok: false; reason: "invalid" | "version"; message: string };

const isNumMap = (v: unknown): v is Record<string, number> =>
  typeof v === "object" && v !== null && !Array.isArray(v) && Object.values(v).every((n) => Number.isInteger(n));

export function restoreProfile(text: string): ProfileRestore {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, reason: "invalid", message: "O perfil salvo não é um JSON válido" };
  }
  const d = data as { format?: unknown; version?: unknown; profile?: Partial<Profile> };
  if (typeof d !== "object" || d === null || d.format !== PROFILE_FORMAT) return { ok: false, reason: "invalid", message: "Isto não é um perfil do jogo" };
  if (d.version !== PROFILE_VERSION) {
    return { ok: false, reason: "version", message: `O perfil é da versão ${String(d.version)} e o jogo usa a ${PROFILE_VERSION}. Ele não foi alterado` };
  }
  const p = d.profile;
  if (!p || !Number.isInteger(p.runs) || !isNumMap(p.wins) || !isNumMap(p.ascension) || !Array.isArray(p.unlocked)
    || !p.unlocked.every((x) => typeof x === "string") || typeof p.best !== "object" || p.best === null) {
    return { ok: false, reason: "invalid", message: "O perfil salvo está corrompido" };
  }
  return { ok: true, profile: JSON.parse(JSON.stringify(p)) as Profile };
}
