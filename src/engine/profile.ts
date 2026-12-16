// Perfil (meta): o que persiste de uma run para outra. É um objeto à parte da run e nunca é apagado quando ela termina.
// Os desbloqueios são dados (`content.unlocks`: condição + recompensa) avaliados por dois ganchos,
// `evaluateCombatEnd` (fim de cada combate) e `evaluateRunEnd` (fim da run). Não há condição de desbloqueio em nenhum outro lugar.
import { UNLOCK_HOOK_OF } from "./content";
import { sign, verify } from "./integrity";
import { adotarArvores, levelFromXp, settleRun, talentPoints, treeViolation, workshopMaxLevel, type RunSummary } from "./progression";
import type { RunState } from "./run";
import type { CombatState, Content, UnlockCondition, UnlockDef } from "./types";

export const PROFILE_VERSION = 9;
/**
 * Marcos que passaram a bloquear heróis na versão 3. Quem tem um perfil mais antigo já podia jogar com todos eles,
 * então esses marcos entram como cumpridos ao carregar o perfil.
 */
export const MARCOS_DOS_HEROIS_NOVOS = ["elite-do-ato-1", "tres-pocoes", "tres-elites-heroi", "chegar-ao-ato-2", "duas-vitorias-no-chefe-2", "chegar-ao-ato-3"];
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
  /** XP total por personagem (o nível sai daí). */
  xp: Record<string, number>;
  /** Níveis comprados na árvore de talentos, por personagem. */
  talents: Record<string, Record<string, number>>;
  /** Níveis comprados no Santuário do Herói (vale para todos os personagens). */
  workshop: Record<string, number>;
  /** Personagens cuja árvore de talentos nova já foi adotada (os talentos soltos antigos deles foram devolvidos como pontos). */
  arvores?: string[];
  /** Marcos do Santuário já cumpridos ("melhoria:nível"); o nível da melhoria vale quantos marcos dela foram cumpridos. */
  santuario?: string[];
  /** Melhorias do Santuário liberadas que o jogador desligou (ids). Ausente ou vazia: todas ligadas. */
  santuarioDesligado?: string[];
  /** Preferências da interface (Opções). Perfis antigos não têm: valem os padrões. */
  preferencias?: Preferencias;
  /** Epílogos já vistos: id do herói → capítulos (Diário). */
  epilogosVistos?: Record<string, number[]>;
  /** Vitórias contra cada monstro, por id (Bestiário do Diário). */
  bestiario?: Record<string, number>;
  /** Eventos de prenúncio já vistos (ids), para o Diário. */
  eventosVistos?: string[];
  /** Heróis que já derrotaram o chefe de cada ato (chave: o ato), para o marco "com 2 heróis diferentes". */
  chefesDerrotados?: Record<string, string[]>;
}

export interface Preferencias {
  /** Encerra o turno sozinho quando não há mais nenhuma carta jogável (padrão: ligado). */
  encerrarTurnoAuto?: boolean;
  /** O último personagem com que uma run foi começada (as telas de personagem e talentos abrem nele). */
  ultimoPersonagem?: string;
}

/** O perfil guardando o último personagem jogado (não altera o original). */
export function comUltimoPersonagem(profile: Profile, id: string): Profile {
  return { ...profile, preferencias: { ...profile.preferencias, ultimoPersonagem: id } };
}

/** "Encerrar turno automaticamente" do perfil (ligado quando o perfil nunca mexeu nisso). */
export function encerrarTurnoAuto(profile: Profile): boolean {
  return profile.preferencias?.encerrarTurnoAuto !== false;
}

/** O perfil com a preferência trocada (não altera o original). */
export function comEncerrarTurnoAuto(profile: Profile, ligado: boolean): Profile {
  return { ...profile, preferencias: { ...profile.preferencias, encerrarTurnoAuto: ligado } };
}

export function createProfile(): Profile {
  return { runs: 0, wins: {}, best: {}, unlocked: [], ascension: {}, xp: {}, talents: {}, workshop: {} };
}

/** Perfil com tudo liberado (marcos cumpridos e Ascensão máxima): para testes e para quem quer jogar sem bloqueios. */
export function fullProfile(content: Content): Profile {
  return {
    ...createProfile(), unlocked: content.unlocks.map((u) => u.id),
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
  /** Níveis do Santuário liberados agora ("Bolsa de Viagem 2"), para o aviso de fim de run. */
  santuario: string[];
}

export interface RunEndResult extends UnlockResult {
  /** XP e nível da run que acabou. */
  summary: RunSummary;
}

function conditionMet(c: UnlockCondition, info: { combat?: CombatEndInfo; end?: RunEndInfo }, profile: Profile, content?: Content): boolean {
  const combat = info.combat;
  const end = info.end;
  switch (c.type) {
    case "bossDefeated": return !!combat && combat.combat.phase === "won" && combat.combat.kind === "boss" && combat.combat.act === c.act;
    case "elitesDefeated": return !!combat && combat.combat.phase === "won" && combat.run.stats.elites >= c.min;
    case "cardsInTurn": return !!combat && combat.combat.phase === "won" && combat.combat.stats.maxCardsInTurn >= c.min;
    case "reactionsInCombat": return !!combat && combat.combat.phase === "won" && combat.combat.stats.reactions >= c.min;
    case "runWon":
      return !!end && end.won
        && (c.minAscension === undefined || end.run.ascension >= c.minAscension)
        && (c.maxHpFraction === undefined || end.run.hp / end.run.maxHp < c.maxHpFraction)
        && (c.minGold === undefined || end.run.gold >= c.minGold);
    case "runsCompleted": return profile.runs >= c.min;
    case "eliteDefeated": return !!combat && combat.combat.phase === "won" && combat.combat.kind === "elite" && combat.combat.act === c.act;
    case "potionsInRun": return !!combat && combat.combat.phase === "won" && (combat.run.stats.potions ?? 0) >= c.min;
    case "runWonByHeroes": return heroesWonAt(profile, c.minAscension) >= c.min;
    case "bossDefeatedByHeroes": return (profile.chefesDerrotados?.[String(c.act)]?.length ?? 0) >= c.min;
    case "heroLevel": return !!content && maiorNivel(content, profile, c.hero) >= c.min;
  }
}

/** Nível do herói (pelo XP); sem herói, o maior nível entre todos. */
export function maiorNivel(content: Content, profile: Profile, hero?: string): number {
  const xps = hero ? [profile.xp[hero] ?? 0] : [0, ...Object.values(profile.xp)];
  return Math.max(...xps.map((xp) => levelFromXp(content, xp)));
}

/** Quantos heróis já venceram uma run numa Ascensão `minAscension` ou acima (pelo melhor resultado de cada um). */
export function heroesWonAt(profile: Profile, minAscension: number): number {
  return Object.values(profile.best).filter((b) => b.won && b.ascension >= minAscension).length;
}

function award(content: Content, profile: Profile, run: RunState, hook: UnlockDef["hook"], info: { combat?: CombatEndInfo; end?: RunEndInfo }): UnlockResult {
  const p: Profile = JSON.parse(JSON.stringify(profile)) as Profile;
  const newly: UnlockDef[] = [];
  // Quem derrotou o chefe de cada ato (para os marcos "com N heróis diferentes").
  const luta = info.combat?.combat;
  if (luta && luta.phase === "won" && luta.kind === "boss") {
    const chave = String(luta.act);
    const lista = p.chefesDerrotados?.[chave] ?? [];
    if (!lista.includes(run.character)) p.chefesDerrotados = { ...p.chefesDerrotados, [chave]: [...lista, run.character] };
  }
  for (const u of content.unlocks) {
    if (u.hook !== hook || p.unlocked.includes(u.id)) continue;
    if (u.character && u.character !== run.character) continue;
    if (!conditionMet(u.condition, info, p, content)) continue;
    p.unlocked.push(u.id);
    newly.push(u);
    if (u.reward.type === "ascension") {
      p.ascension[run.character] = Math.max(p.ascension[run.character] ?? 0, u.reward.level);
    }
  }
  // Santuário: cada nível de melhoria é liberado por um marco; o nível sobe para quantos marcos dela já foram cumpridos (o que já estava liberado continua).
  const santuario: string[] = [];
  for (const w of content.progression.workshop) {
    (w.unlocks ?? []).forEach((m, i) => {
      const chave = `${w.id}:${i + 1}`;
      if (p.santuario?.includes(chave) || UNLOCK_HOOK_OF[m.condition.type] !== hook) return;
      if (m.character && m.character !== run.character) return;
      if (!conditionMet(m.condition, info, p, content)) return;
      p.santuario = [...(p.santuario ?? []), chave];
      const nivel = p.santuario.filter((k) => k.startsWith(`${w.id}:`)).length;
      p.workshop[w.id] = Math.max(p.workshop[w.id] ?? 0, nivel);
      santuario.push(`${w.name} ${p.workshop[w.id]}`);
    });
  }
  return { profile: p, newly, santuario };
}

/** Gancho de fim de combate: avalia os marcos `combatEnd` (chefe derrotado, elites, cartas por turno, reações). */
export function evaluateCombatEnd(content: Content, profile: Profile, info: CombatEndInfo): UnlockResult {
  return award(content, profile, info.run, "combatEnd", { combat: info });
}

/**
 * Gancho de fim de run: registra a run (jogadas, vitórias, melhor resultado), libera o próximo nível de Ascensão
 * quando se vence em um nível e avalia os marcos `runEnd`. Abandonar é uma derrota (`won: false`).
 */
export function evaluateRunEnd(content: Content, profile: Profile, info: RunEndInfo): RunEndResult {
  const { run, won } = info;
  // XP primeiro (o Modo Equilibrado não rende nada), depois as estatísticas e os marcos.
  const settled = settleRun(content, profile, run, won);
  const p: Profile = settled.profile;
  p.runs += 1;
  if (won) p.wins[run.character] = (p.wins[run.character] ?? 0) + 1;
  const result: BestResult = { won, act: run.act, floor: run.position?.floor ?? 0, ascension: run.ascension };
  const old = p.best[run.character];
  if (!old || rank(result) > rank(old)) p.best[run.character] = result;
  // A Ascensão é por herói: vencer no nível máximo liberado (inclusive no A0) libera o seguinte para esse herói (até o último).
  if (won) {
    p.ascension[run.character] = Math.max(p.ascension[run.character] ?? 0, Math.min(run.ascension + 1, content.ascension.length));
  }
  return { ...award(content, p, run, "runEnd", { end: info }), summary: settled.summary };
}

function rank(r: BestResult): number {
  return (r.won ? 1e6 : 0) + r.ascension * 1e4 + r.act * 100 + r.floor;
}

/** Quanto falta para um marco, quando dá para medir (ex.: "3/5"); null quando é tudo ou nada. */
export function unlockProgress(profile: Profile, u: UnlockDef, content?: Content): string | null {
  if (profile.unlocked.includes(u.id)) return null;
  if (u.condition.type === "heroLevel" && content) return `nível ${Math.min(maiorNivel(content, profile, u.condition.hero), u.condition.min)}/${u.condition.min}`;
  if (u.condition.type === "runsCompleted") return `${Math.min(profile.runs, u.condition.min)}/${u.condition.min}`;
  if (u.condition.type === "runWonByHeroes") return `${Math.min(heroesWonAt(profile, u.condition.minAscension), u.condition.min)}/${u.condition.min} heróis`;
  return null;
}

// ---------- Salvar e restaurar o perfil ----------

export function serializeProfile(profile: Profile): string {
  return makeProfileFile(profile);
}

/** Texto do perfil com a assinatura (também usado em testes). */
export function makeProfileFile(profile: unknown): string {
  return JSON.stringify({ format: PROFILE_FORMAT, version: PROFILE_VERSION, profile, sig: sign(JSON.stringify(profile)) });
}

export type ProfileRestore =
  | { ok: true; profile: Profile }
  | { ok: false; reason: "invalid" | "version" | "tampered"; message: string };

const isNumMap = (v: unknown): v is Record<string, number> =>
  typeof v === "object" && v !== null && !Array.isArray(v) && Object.values(v).every((n) => Number.isInteger(n));

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Perfis da versão 1 (sem XP, talentos e Santuário do Herói) ganham esses campos vazios: nada do que já tinham se perde. */
function migrateProfile(p: Record<string, unknown>, from: number, content?: Content): Record<string, unknown> {
  let base = from === 1 ? { ...createProfile(), ...p } : p;
  if (from < 3) {
    // Antes da versão 3 todos os heróis estavam liberados: os marcos novos entram como cumpridos e ninguém perde nada.
    const unlocked = Array.isArray(base["unlocked"]) ? (base["unlocked"] as unknown[]) : [];
    base = { ...base, unlocked: [...unlocked, ...MARCOS_DOS_HEROIS_NOVOS.filter((id) => !unlocked.includes(id))] };
  }
  if (from < 4) base = migrarAscensaoPorHeroi(base, content);
  if (from < 5) base = migrarArvoresComRamo(base, content);
  if (from < 6) base = migrarNivelZeroA25(base, content);
  if (from < 7) base = migrarCurvaDeXp(base, content);
  if (from < 8) base = migrarSemEssencia(base);
  if (from < 9) base = migrarSantuarioLigavel(base);
  return base;
}

/**
 * Versão 5: as árvores ficaram mais caras e só aceitam 1 ramo completo + 1 suporte, com teto menor. Todos os talentos dos heróis com
 * árvore são devolvidos (os pontos saem do nível, que não muda). O nível do Santuário que o jogador já tinha continua.
 */
function migrarArvoresComRamo(base: Record<string, unknown>, content?: Content): Record<string, unknown> {
  if (!isObj(base["talents"]) || !content) return base;
  const talents = { ...(base["talents"] as Record<string, Record<string, number>>) };
  for (const t of content.progression.trees ?? []) delete talents[t.character];
  return { ...base, talents };
}

/**
 * Versão 6: os níveis passaram a ir de 0 a 25 e nível = pontos de talento, com XP mais cara por nível. O XP guardado continua o mesmo e o
 * nível sai dele de novo; quem ficou com mais talentos do que pontos recebe os talentos daquele herói de volta (os pontos voltam a ficar livres).
 */
function migrarNivelZeroA25(base: Record<string, unknown>, content?: Content): Record<string, unknown> {
  if (!isObj(base["talents"]) || !isNumMap(base["xp"]) || !content) return base;
  const talents = { ...(base["talents"] as Record<string, Record<string, number>>) };
  for (const ch of Object.keys(talents)) {
    if (!isNumMap(talents[ch])) continue;
    const perfil = { xp: base["xp"] as Record<string, number>, talents } as unknown as Profile;
    // O XP deste perfil está na curva da versão 6 (a conversão para a curva atual vem depois, na versão 7).
    const naCurvaV6 = { ...content, progression: { ...content.progression, levelXp: CURVA_DE_XP_V6 } };
    if (talentPoints(naCurvaV6, perfil, ch).free < 0) delete talents[ch];
  }
  return { ...base, talents };
}

/** XP para ir de cada nível ao seguinte até a versão 6: 180 no primeiro, +5 por nível (25 níveis, 6.000 no total). */
const CURVA_DE_XP_V6: number[] = Array.from({ length: 25 }, (_, i) => 180 + 5 * i);

/**
 * Versão 7: a curva de XP ficou mais íngreme (180 no primeiro nível, +20 por nível: 10.500 no total). O perfil guarda o XP total e o nível sai
 * dele, então sem conversão todo herói perderia níveis. Cada herói mantém o nível que tinha na curva antiga e a mesma fração do nível já
 * percorrida; no nível máximo fica exatamente no total da curva nova. Nunca reduz o nível nem mexe nos talentos (os pontos são o nível).
 */
function migrarCurvaDeXp(base: Record<string, unknown>, content?: Content): Record<string, unknown> {
  if (!isNumMap(base["xp"]) || !content) return base;
  const nova = content.progression.levelXp;
  if (nova.length !== CURVA_DE_XP_V6.length) return base;
  const xp: Record<string, number> = {};
  for (const [ch, total] of Object.entries(base["xp"] as Record<string, number>)) {
    let nivel = 0;
    let resto = total;
    while (nivel < CURVA_DE_XP_V6.length && resto >= CURVA_DE_XP_V6[nivel]!) resto -= CURVA_DE_XP_V6[nivel++]!;
    const ate = nova.slice(0, nivel).reduce((a, b) => a + b, 0);
    xp[ch] = nivel >= nova.length ? ate : ate + Math.floor((resto * nova[nivel]!) / CURVA_DE_XP_V6[nivel]!);
  }
  return { ...base, xp };
}

/**
 * Versão 8: a Essência deixou de existir (o Santuário é liberado só por marcos e o XP da run é calculado direto). O campo `essence` do perfil
 * antigo é descartado; XP, níveis, talentos e níveis do Santuário ficam exatamente como estavam.
 */
function migrarSemEssencia(base: Record<string, unknown>): Record<string, unknown> {
  const { essence: _essencia, ...resto } = base;
  return resto;
}

/**
 * Versão 9: as melhorias do Santuário liberadas por marcos podem ser desligadas e ligadas. O perfil antigo não tinha essa escolha, então
 * a lista de melhorias desligadas começa vazia (tudo ligado, como antes). O resto do perfil fica exatamente como estava.
 */
function migrarSantuarioLigavel(base: Record<string, unknown>): Record<string, unknown> {
  if (Array.isArray(base["santuarioDesligado"])) return base;
  return { ...base, santuarioDesligado: [] };
}

/**
 * Versão 4: a Ascensão passou a subir por herói (vencer no A0 libera o A1 daquele herói) e as relíquias fortes passaram a ser liberadas
 * por vitórias em Ascensão. O perfil antigo guarda o melhor resultado de cada herói, então o que ele já conquistou é recalculado daí:
 * cada herói que venceu no nível N fica com o N+1 liberado, e os marcos de vitória em Ascensão que esse histórico já cumpre entram como cumpridos.
 */
function migrarAscensaoPorHeroi(base: Record<string, unknown>, content?: Content): Record<string, unknown> {
  if (!isObj(base["best"]) || !isNumMap(base["ascension"]) || !Array.isArray(base["unlocked"])) return base;
  const best = base["best"] as Record<string, BestResult>;
  const ascension = { ...(base["ascension"] as Record<string, number>) };
  const ultimo = content?.ascension.length ?? MAX_ASCENSION;
  for (const [heroi, b] of Object.entries(best)) {
    if (isObj(b) && b.won === true && Number.isInteger(b.ascension)) ascension[heroi] = Math.max(ascension[heroi] ?? 0, Math.min(b.ascension + 1, ultimo));
  }
  const unlocked = [...(base["unlocked"] as string[])];
  if (content) {
    const perfil = { best } as Profile;
    for (const u of content.unlocks) {
      if (unlocked.includes(u.id) || u.hook !== "runEnd") continue;
      const c = u.condition;
      let cumprido = false;
      if (c.type === "runWonByHeroes") cumprido = heroesWonAt(perfil, c.minAscension) >= c.min;
      else if (c.type === "runWon" && c.minAscension !== undefined && c.maxHpFraction === undefined && c.minGold === undefined) {
        cumprido = Object.entries(best).some(([h, b]) => (!u.character || u.character === h) && b.won && b.ascension >= c.minAscension!);
      }
      if (cumprido) unlocked.push(u.id);
    }
  }
  return { ...base, ascension, unlocked };
}

export function restoreProfile(text: string, content?: Content): ProfileRestore {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, reason: "invalid", message: "O perfil salvo não é um JSON válido" };
  }
  const d = data as { format?: unknown; version?: unknown; profile?: unknown };
  if (typeof d !== "object" || d === null || d.format !== PROFILE_FORMAT) return { ok: false, reason: "invalid", message: "Isto não é um perfil do jogo" };
  if (d.version !== PROFILE_VERSION && d.version !== 8 && d.version !== 7 && d.version !== 6 && d.version !== 5 && d.version !== 4 && d.version !== 3 && d.version !== 2 && d.version !== 1) {
    return { ok: false, reason: "version", message: `O perfil é da versão ${String(d.version)} e o jogo usa a ${PROFILE_VERSION}. Ele não foi alterado` };
  }
  if (!isObj(d.profile)) return { ok: false, reason: "invalid", message: "O perfil salvo está corrompido" };
  // O perfil da versão 2 é assinado: editar o XP ou os talentos à mão quebra a assinatura.
  if (typeof d.version === "number" && d.version >= 2 && !verify(JSON.stringify(d.profile), (d as { sig?: unknown }).sig)) {
    return { ok: false, reason: "tampered", message: "O perfil foi alterado fora do jogo e não pôde ser carregado" };
  }
  const p = migrateProfile(d.profile, d.version as number, content);
  const talentsOk = isObj(p.talents) && Object.values(p.talents).every(isNumMap);
  if (!Number.isInteger(p.runs) || !isNumMap(p.wins) || !isNumMap(p.ascension) || !Array.isArray(p.unlocked)
    || !(p.unlocked as unknown[]).every((x) => typeof x === "string") || !isObj(p.best)
    || !isNumMap(p.xp) || !talentsOk || !isNumMap(p.workshop)
    || (p.santuarioDesligado !== undefined && !(Array.isArray(p.santuarioDesligado) && (p.santuarioDesligado as unknown[]).every((x) => typeof x === "string")))
    || (p.arvores !== undefined && !(Array.isArray(p.arvores) && (p.arvores as unknown[]).every((x) => typeof x === "string")))
    || (p.epilogosVistos !== undefined && !(isObj(p.epilogosVistos) && Object.values(p.epilogosVistos).every((v) => Array.isArray(v) && v.every((n) => Number.isInteger(n)))))
    || (p.eventosVistos !== undefined && !(Array.isArray(p.eventosVistos) && (p.eventosVistos as unknown[]).every((x) => typeof x === "string")))
    || (p.chefesDerrotados !== undefined && !(isObj(p.chefesDerrotados) && Object.values(p.chefesDerrotados).every((v) => Array.isArray(v) && v.every((x) => typeof x === "string"))))
    || (p.bestiario !== undefined && !(isObj(p.bestiario) && isNumMap(p.bestiario)))
    || (p.preferencias !== undefined && !(isObj(p.preferencias) && (p.preferencias["encerrarTurnoAuto"] === undefined || typeof p.preferencias["encerrarTurnoAuto"] === "boolean")
      && (p.preferencias["ultimoPersonagem"] === undefined || typeof p.preferencias["ultimoPersonagem"] === "string")))) {
    return { ok: false, reason: "invalid", message: "O perfil salvo está corrompido" };
  }
  const lido = JSON.parse(JSON.stringify(p)) as Profile;
  // Perfil antigo: quem ganhou árvore nova devolve os talentos soltos como pontos (nível e XP ficam como estão).
  const profile = content ? adotarArvores(content, lido) : lido;
  const problem = content ? implausibleProfile(content, profile) : null;
  if (problem) return { ok: false, reason: "tampered", message: `O perfil tem valores impossíveis (${problem}) e não pôde ser carregado` };
  return { ok: true, profile };
}

/** Confere o perfil com o que se alcança jogando: nada negativo, níveis dentro do máximo, pontos de talento que existem. */
export function implausibleProfile(content: Content, p: Profile): string | null {
  const nums = [p.runs, ...Object.values(p.wins), ...Object.values(p.xp), ...Object.values(p.ascension), ...Object.values(p.workshop)];
  if (nums.some((n) => n < 0)) return "valor negativo";
  if (Object.values(p.ascension).some((n) => n > content.ascension.length)) return "Ascensão acima do último nível";
  if (p.unlocked.some((id) => !content.unlocks.some((u) => u.id === id))) return "marco que não existe";
  for (const w of content.progression.workshop) if ((p.workshop[w.id] ?? 0) > workshopMaxLevel(w)) return `${w.name} acima do nível máximo`;
  for (const id of Object.keys(p.workshop)) if (!content.progression.workshop.some((w) => w.id === id)) return "melhoria que não existe";
  for (const [ch, levels] of Object.entries(p.talents)) {
    if (!content.characters[ch]) return "personagem que não existe";
    for (const [id, lv] of Object.entries(levels)) {
      const t = content.progression.talents.find((x) => x.id === id && x.character === ch);
      if (!t || lv < 0 || lv > t.costs.length) return "talento que não existe ou acima do máximo";
    }
    if (talentPoints(content, p, ch).free < 0) return "mais talentos do que pontos";
    if (treeViolation(content, p, ch)) return `talentos fora das regras da árvore (${treeViolation(content, p, ch)})`;
  }
  return null;
}
