// Salvar e restaurar a run. O estado da run já é um objeto simples (inclusive o estado do gerador de números aleatórios),
// então salvar é só envolvê-lo num JSON com o nome do formato e o número da versão.
// Restaurar valida o que veio (um arquivo importado pode estar errado) e nunca lança: devolve o motivo.
import type { RunState } from "./run";
import type { Content } from "./types";

/** Versão do formato do save. Muda sempre que o formato da `RunState` muda de um jeito que quebra saves antigos. */
export const SAVE_VERSION = 2;
export const SAVE_FORMAT = "cards-of-the-hero/run";

export type RestoreFailure = "invalid" | "version" | "content";

export type RestoreResult =
  | { ok: true; run: RunState }
  | { ok: false; reason: RestoreFailure; message: string; /** Versão do arquivo, se deu para ler. */ version?: number };

export function serializeRun(run: RunState): string {
  return JSON.stringify({ format: SAVE_FORMAT, version: SAVE_VERSION, run });
}

const PHASES = ["heritage", "map", "combat", "reward", "campfire", "shop", "event", "treasure"];

const fail = (reason: RestoreFailure, message: string, version?: number): RestoreResult => ({ ok: false, reason, message, version });

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");

/**
 * Lê um save. Falha (sem lançar) se o texto não for JSON, não for um save do jogo, tiver outra versão,
 * ou citar cartas, relíquias, poções ou personagens que o conteúdo atual não tem.
 * Runs terminadas (vitória ou derrota) não são salvas, então não voltam.
 */
export function restoreRun(content: Content, text: string): RestoreResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return fail("invalid", "O arquivo não é um JSON válido");
  }
  if (!isObj(data) || data.format !== SAVE_FORMAT) return fail("invalid", "Isto não é um save de Cards of the Hero");
  if (!isInt(data.version)) return fail("invalid", "O save não tem número de versão");
  const fileVersion: number = data.version;
  if (data.version === 1 && isObj(data.run)) {
    // Saves da versão 1 não tinham melhorias entre runs: entram como uma run normal, sem nenhuma.
    const old = data.run;
    const stats = isObj(old.stats) ? old.stats : {};
    data.run = { modifiers: [], balanced: false, reviveUsed: false, heritage: null, ...old, stats: { bosses: 0, ...stats } };
    data.version = SAVE_VERSION;
  }
  if (data.version !== SAVE_VERSION) {
    return fail("version", `O save é da versão ${fileVersion} do formato e o jogo usa a ${SAVE_VERSION}. Ele não foi carregado nem apagado`, fileVersion);
  }
  const run = data.run;
  const bad = (why: string) => fail("invalid", `Save corrompido: ${why}`, data.version as number);
  if (!isObj(run)) return bad("sem a run");
  if (!isInt(run.seed) || !isObj(run.rng) || !isInt(run.rng.state)) return bad("semente ou gerador de números inválidos");
  if (typeof run.character !== "string") return bad("personagem");
  for (const k of ["hp", "maxHp", "gold", "removals", "nextUid", "act", "fights", "ascension"]) {
    if (!isInt(run[k])) return bad(`campo "${k}"`);
  }
  if (!PHASES.includes(run.phase as string)) return bad(`fase "${String(run.phase)}"`);
  if (!isStrings(run.potions) || !isStrings(run.relics) || !isStrings(run.seenEvents) || !isStrings(run.locked)) return bad("listas de ids");
  if (!Array.isArray(run.deck) || !run.deck.every((c) => isObj(c) && isInt(c.uid) && typeof c.id === "string")) return bad("baralho");
  if (!Array.isArray(run.modifiers) || !run.modifiers.every((m) => isObj(m) && typeof m.type === "string")) return bad("melhorias");
  if (typeof run.balanced !== "boolean" || typeof run.reviveUsed !== "boolean") return bad("modo e segunda chance");
  if (run.heritage !== null && !isStrings(run.heritage)) return bad("herança");
  if (!isObj(run.stats) || !isInt(run.stats.elites) || !isInt(run.stats.bosses)) return bad("estatísticas");
  if (!isObj(run.map) || !Array.isArray(run.map.floors) || !Array.isArray(run.nextMaps) || !Array.isArray(run.path)) return bad("mapa");

  if (!(run.character in content.characters)) return fail("content", `Personagem "${run.character}" não existe nesta versão`, data.version);
  const unknown = [
    ...run.deck.map((c) => (c as { id: string }).id).filter((id) => !(id in content.cards)),
    ...run.relics.filter((id) => !(id in content.relics)),
    ...run.potions.filter((id) => !(id in content.potions)),
  ];
  if (unknown.length > 0) return fail("content", `O save usa conteúdo que não existe: ${[...new Set(unknown)].join(", ")}`, data.version);
  if ((run.act as number) < 1 || (run.act as number) > content.acts.length) return bad("ato fora do intervalo");
  if ((run.ascension as number) < 0 || (run.ascension as number) > content.ascension.length) return bad("nível de Ascensão");
  if ((run.deck as unknown[]).length === 0) return bad("baralho vazio");
  return { ok: true, run: JSON.parse(JSON.stringify(run)) as RunState };
}
