// Peças compartilhadas pela run, pelas lojas e pelos eventos (puras, sobre JSON).
import { EngineError } from "./context";
import { createRng, nextFloat, nextInt, type RngState } from "./rng";
import type { RunPhase, RunState } from "./run";
import { sumModifiers } from "./modifiers";
import { ascensionMods } from "./ascension";
import type { CardDef, Content, PoolRarity, RelicDef } from "./types";

/** Semente derivada estável: depende só da semente da run e de um rótulo numérico. */
export function deriveSeed(seed: number, n: number): number {
  const rng = createRng((seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0);
  return Math.floor(nextFloat(rng) * 4294967296) >>> 0;
}

/** Cartas que o personagem pode encontrar em recompensas e lojas (as bloqueadas da run ficam de fora). */
export function cardPool(content: Content, run: RunState): CardDef[] {
  return Object.values(content.cards).filter(
    (c) => c.rarity !== "basic" && c.type !== "status" && c.type !== "curse" && !c.upgradeOf && (!c.character || c.character === run.character)
      && !run.locked.includes(c.id),
  );
}

/** Sorteia uma entrada: raridade por peso (só entre as que têm item), depois um item daquela raridade. */
export function pickWeighted<T extends { rarity: string }>(
  rng: RngState, pool: T[], weights: Record<PoolRarity, number>,
): T | null {
  if (pool.length === 0) return null;
  const present = (["common", "uncommon", "rare"] as PoolRarity[]).filter((r) => pool.some((x) => x.rarity === r));
  const weighted = present.filter((r) => weights[r] > 0);
  const candidates = weighted.length > 0 ? weighted : present;
  const weightOf = (r: PoolRarity) => (weighted.length > 0 ? weights[r] : 1);
  let roll = nextFloat(rng) * candidates.reduce((sum, r) => sum + weightOf(r), 0);
  let rarity = candidates[candidates.length - 1]!;
  for (const r of candidates) {
    if (roll < weightOf(r)) { rarity = r; break; }
    roll -= weightOf(r);
  }
  const list = pool.filter((x) => x.rarity === rarity);
  return list[nextInt(rng, list.length)]!;
}

/** Relíquias que o herói ainda não tem e que podem ser achadas (a inicial não entra). */
/** Relíquias que podem sair em elite, loja, baú e evento: sem as iniciais, as de chefe e as de outra classe. */
export function relicPool(content: Content, run: RunState): RelicDef[] {
  return Object.values(content.relics).filter((r) => r.rarity !== "starter" && r.rarity !== "boss" && relicAvailable(r, run));
}

/** Relíquias da recompensa de chefe. */
export function bossRelicPool(content: Content, run: RunState): RelicDef[] {
  return Object.values(content.relics).filter((r) => r.rarity === "boss" && relicAvailable(r, run));
}

function relicAvailable(r: RelicDef, run: RunState): boolean {
  return !run.relics.includes(r.id) && !run.locked.includes(r.id) && (r.character === undefined || r.character === run.character);
}

/**
 * Põe a relíquia na run (muta `r`): os modificadores dela passam a valer e o gancho `pickup` se aplica
 * (vida máxima a mais). Sem `content`, só entra na lista.
 */
export function gainRelic(content: Content | undefined, r: RunState, id: string): void {
  r.relics.push(id);
  const def = content?.relics[id];
  if (!def) return;
  if (def.modifiers) r.modifiers.push(...def.modifiers);
  for (const t of def.triggers) {
    if (t.on !== "pickup") continue;
    for (const e of t.effects) if (e.type === "gainMaxHp") { r.maxHp += e.amount; r.hp += e.amount; }
  }
}

export function clone(run: RunState): RunState {
  return JSON.parse(JSON.stringify(run)) as RunState;
}

export function assertPhase(run: RunState, phase: RunPhase): void {
  if (run.phase !== phase) throw new EngineError(`Ação inválida na fase "${run.phase}" (esperado "${phase}")`);
}


/** Semente a partir do que o jogador digitou: número vira ele mesmo; qualquer outro texto vira um hash estável. Vazio: null. */
export function seedFromText(text: string): number | null {
  const t = text.trim();
  if (t === "") return null;
  if (/^\d{1,10}$/.test(t) && Number(t) <= 0xffffffff) return Number(t) >>> 0;
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Espaços de poção da run: os do jogo mais os das melhorias entre runs e os da Ascensão (nunca negativo). */
export function potionSlotsOf(content: Content, run: RunState): number {
  return Math.max(0, content.run.potionSlots + sumModifiers(run.modifiers, "potionSlots") + ascensionMods(content, run.ascension).potionSlots);
}
