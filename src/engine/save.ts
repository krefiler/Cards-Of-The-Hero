// Salvar e restaurar a run. O estado da run já é um objeto simples (inclusive o estado do gerador de números aleatórios),
// então salvar é só envolvê-lo num JSON com o nome do formato e o número da versão.
// Restaurar valida o que veio (um arquivo importado pode estar errado) e nunca lança: devolve o motivo.
import { verify, sign } from "./integrity";
import { cappedHpBonus, scaleModifier } from "./modifiers";
import { possibleModifiers } from "./progression";
import { ascensionMods } from "./ascension";
import { scaleDown } from "./scaling";
import type { RunState } from "./run";
import type { Content, Modifier } from "./types";

/** Versão do formato do save. Muda sempre que o formato da `RunState` muda de um jeito que quebra saves antigos. */
export const SAVE_VERSION = 2;
export const SAVE_FORMAT = "cards-of-the-hero/run";

export type RestoreFailure = "invalid" | "version" | "content" | "tampered";

export type RestoreResult =
  | { ok: true; run: RunState }
  | { ok: false; reason: RestoreFailure; message: string; /** Versão do arquivo, se deu para ler. */ version?: number };

export function serializeRun(run: RunState): string {
  return makeSave(run);
}

/** Texto de save com a assinatura de `run` (também usado em testes para montar saves de propósito errados). */
export function makeSave(run: unknown): string {
  return JSON.stringify({ format: SAVE_FORMAT, version: SAVE_VERSION, run, sig: sign(JSON.stringify(run)) });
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
/**
 * Cartas que mudaram de id numa versão nova do jogo: um save antigo com o id da esquerda passa a ter a carta da direita (e a
 * versão melhorada `+` acompanha). A troca vale para qualquer lugar do save em que o id apareça (baralho, recompensa, loja...).
 */
export const CARTAS_RENOMEADAS: Readonly<Record<string, string>> = {
  "poeira-cosmica": "lua-nova",
  "mare-noturna": "mare-crescente",
  // Rework do Guerreiro (Fúria e Armadura): as cartas antigas que saíram do conjunto viram a mais parecida do novo.
  estocada: "golpe", "golpe-duplo": "golpe", frenesi: "golpe", machadada: "pancada", ira: "golpe-pesado",
  respirar: "aparar", adrenalina: "grito-de-guerra", berserker: "grito-de-guerra", rugido: "brado",
  "foco-tatico": "sangue-fervendo", "escudo-vivo": "placa-de-aco", "dobrar-defesa": "ultimo-bastiao",
  "sede-de-sangue": "retaliar", massacre: "desarmar", "dor-fortalece": "pele-de-ferro", "lamina-sedenta": "vinganca",
  // Revisão da Elfa (Marca e Mira): cartas renomeadas e as que saíram do conjunto viram a mais parecida do novo.
  esquiva: "salto-para-tras", "esquiva-rapida": "recuo-agil", "flecha-envenenada": "flecha-marcante", execucao: "tiro-de-misericordia",
  rajada: "flechas-gemeas", "aljava-cheia": "olho-treinado", "marca-mortal": "marcar-alvo",
  // Revisão da Maga (monta e detona): Meditar vira Escudo de Mana, Dissipar vira Canalizar e a carta Ressonância vira Convergência.
  meditar: "escudo-de-mana", dissipar: "canalizar-ressonancia", ressonancia: "convergencia",
};

/** Troca, em todo o valor `v` (e dentro dele), os ids de cartas renomeadas pelos novos. Devolve o valor trocado. */
export function migrarCartasRenomeadas<T>(v: T): T {
  const troca = (s: string): string => {
    const melhorada = s.endsWith("+");
    const novo = CARTAS_RENOMEADAS[melhorada ? s.slice(0, -1) : s];
    return novo === undefined ? s : melhorada ? `${novo}+` : novo;
  };
  const anda = (x: unknown): unknown => {
    if (typeof x === "string") return troca(x);
    if (Array.isArray(x)) return x.map(anda);
    if (isObj(x)) return Object.fromEntries(Object.entries(x).map(([k, val]) => [k, anda(val)]));
    return x;
  };
  return anda(v) as T;
}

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
  // A partir da versão 2 o save é assinado: uma edição à mão (vida, ouro...) quebra a assinatura.
  if (fileVersion === SAVE_VERSION && !verify(JSON.stringify(data.run), data.sig)) {
    return fail("tampered", "O save foi alterado fora do jogo e não pôde ser carregado", fileVersion);
  }
  if (data.version !== SAVE_VERSION) {
    return fail("version", `O save é da versão ${fileVersion} do formato e o jogo usa a ${SAVE_VERSION}. Ele não foi carregado nem apagado`, fileVersion);
  }
  // Cartas que mudaram de id depois que o save foi gravado (a assinatura já foi conferida acima, com o texto original).
  const run = migrarCartasRenomeadas(data.run);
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
  const clean = JSON.parse(JSON.stringify(run)) as RunState;
  const problem = implausible(content, clean);
  if (problem) return fail("tampered", `O save tem um estado impossível (${problem}) e não foi carregado`, fileVersion);
  return { ok: true, run: clean };
}

/** Limites do que se alcança jogando de verdade. */
const MAX_GOLD = 10_000;
const MAX_DECK = 150;
const MAX_FIGHTS = 300;

/**
 * Confere os números do save com o que o jogo pode produzir: vida dentro do máximo (e o máximo igual ao da criação da run),
 * melhorias entre runs dentro do que a árvore de talentos e o Santuário do Herói dão, ouro e baralho em tamanhos razoáveis.
 * Devolve o motivo do primeiro problema, ou null.
 */
export function implausible(content: Content, run: RunState): string | null {
  const ch = content.characters[run.character]!;
  if (run.hp < 1 || run.hp > run.maxHp) return "vida fora do máximo";
  // A run pode ter começado com uma vida base anterior do herói (`vidasAnteriores`): qualquer uma delas vale.
  const possiveis = [ch.maxHp, ...(ch.vidasAnteriores ?? [])].map((base) =>
    scaleDown(base, ascensionMods(content, run.ascension).playerMaxHp) + cappedHpBonus(run.modifiers, base, content.progression.hpBonusCap));
  const deEventos = run.vidaDeEventos ?? 0;
  if (!Number.isInteger(deEventos) || deEventos < 0 || deEventos > 40) return "vida de eventos fora do possível";
  // Relíquias que dão vida máxima ao serem pegas (Coração do Colosso): o ganho fica na run, então conta no máximo possível.
  const deReliquias = run.relics.reduce((n, id) => n + (content.relics[id]?.triggers ?? [])
    .filter((t) => t.on === "pickup").flatMap((t) => t.effects).reduce((s, e) => s + (e.type === "gainMaxHp" ? e.amount : 0), 0), 0);
  if (!possiveis.some((expected) => run.maxHp === expected + deEventos + deReliquias)) return "vida máxima diferente da possível";
  if (run.gold < 0 || run.gold > MAX_GOLD) return "ouro fora do possível";
  if (run.deck.length > MAX_DECK) return "baralho grande demais";
  if (new Set(run.deck.map((c) => c.uid)).size !== run.deck.length || run.deck.some((c) => c.uid >= run.nextUid)) return "cartas repetidas";
  if (new Set(run.relics).size !== run.relics.length) return "relíquias repetidas";
  if (run.fights < 0 || run.fights > MAX_FIGHTS || run.removals < 0 || run.removals > 100) return "contadores fora do possível";
  if (run.stats.elites < 0 || run.stats.bosses < 0) return "estatísticas negativas";
  const slots = content.run.potionSlots + run.modifiers.reduce((n, m) => (m.type === "potionSlots" ? n + m.amount : n), 0);
  if (run.potions.length > slots) return "poções demais";
  if (run.balanced && run.modifiers.length > 0) return "Modo Equilibrado com melhorias";
  // Melhorias: só as que a árvore e o Santuário do Herói dão, até o nível máximo.
  const key = (m: Modifier) => JSON.stringify({ ...m, amount: undefined });
  const room = new Map<string, number>();
  for (const m of possibleModifiers(content, run.character)) room.set(key(m), (room.get(key(m)) ?? 0) + ("amount" in m ? m.amount : 1));
  // As relíquias da run também dão melhorias (ex.: Selo do Mercador, −10% na loja): somam ao espaço permitido.
  for (const id of run.relics) for (const m of content.relics[id]?.modifiers ?? []) room.set(key(m), (room.get(key(m)) ?? 0) + ("amount" in m ? m.amount : 1));
  for (const m of run.modifiers) {
    const left = room.get(key(m));
    const need = "amount" in m ? m.amount : 1;
    if (left === undefined || !(need > 0) || need > left) return `melhoria "${m.type}" que não existe ou passa do máximo`;
    room.set(key(m), left - need);
  }
  return null;
}
