import { STATUSES } from "./statuses";
import type {
  CardDef, CharacterDef, Content, EncounterDef, Effect, EnemyDef,
} from "./types";

function fail(msg: string): never {
  throw new Error(`Conteúdo inválido: ${msg}`);
}
function check(cond: unknown, msg: string): asserts cond {
  if (!cond) fail(msg);
}
const isInt = (n: unknown): n is number => Number.isInteger(n);

function validateEffect(e: Effect, where: string, side: "card" | "enemy"): void {
  check(isInt(e.amount) && e.amount > 0, `${where}: amount deve ser inteiro > 0`);
  if (e.type === "damage" && e.hits !== undefined) {
    check(isInt(e.hits) && e.hits > 0, `${where}: hits deve ser inteiro > 0`);
  }
  if (side === "enemy") {
    check(
      e.type === "damage" || e.type === "block" || e.type === "applyStatus",
      `${where}: inimigos só usam damage, block e applyStatus`,
    );
  } else {
    check(
      ["damage", "block", "draw", "gainEnergy", "applyStatus"].includes(e.type),
      `${where}: efeito desconhecido "${e.type}"`,
    );
  }
  if (e.type === "applyStatus") {
    check(e.status in STATUSES, `${where}: status "${e.status}" não existe`);
    check(e.to === undefined || e.to === "target" || e.to === "self", `${where}: "to" inválido`);
  }
}

function indexById<T extends { id: string }>(list: T[], kind: string): Record<string, T> {
  const out: Record<string, T> = {};
  for (const item of list) {
    check(typeof item.id === "string" && item.id, `${kind} sem id`);
    check(!(item.id in out), `${kind} duplicado: ${item.id}`);
    out[item.id] = item;
  }
  return out;
}

export interface RawContent {
  cards: CardDef[];
  enemies: EnemyDef[];
  characters: CharacterDef[];
  encounters: EncounterDef[];
}

/** Valida os dados e monta o índice por id. Falha cedo com mensagem clara. */
export function buildContent(raw: RawContent): Content {
  const content: Content = {
    cards: indexById(raw.cards, "carta"),
    enemies: indexById(raw.enemies, "inimigo"),
    characters: indexById(raw.characters, "personagem"),
    encounters: indexById(raw.encounters, "encontro"),
  };

  for (const c of Object.values(content.cards)) {
    check(isInt(c.cost) && c.cost >= 0, `carta ${c.id}: custo inválido`);
    check(["enemy", "self", "allEnemies"].includes(c.target), `carta ${c.id}: target inválido`);
    check(c.effects.length > 0, `carta ${c.id}: sem efeitos`);
    for (const k of c.keywords ?? []) {
      check(["exhaust", "ethereal", "innate", "retain"].includes(k), `carta ${c.id}: palavra-chave "${k}" desconhecida`);
    }
    for (const e of c.effects) {
      validateEffect(e, `carta ${c.id}`, "card");
      if (e.type === "damage") {
        check(c.target !== "self", `carta ${c.id}: dano exige target enemy ou allEnemies`);
      }
    }
  }

  for (const en of Object.values(content.enemies)) {
    check(isInt(en.maxHp) && en.maxHp > 0, `inimigo ${en.id}: maxHp inválido`);
    const actions = indexById(en.actions, `ação de ${en.id}`);
    for (const a of en.actions) {
      for (const e of a.effects) validateEffect(e, `ação ${en.id}/${a.id}`, "enemy");
    }
    const b = en.behavior;
    if (b.type === "cycle") {
      check(b.order.length > 0, `inimigo ${en.id}: ciclo vazio`);
      for (const id of b.order) check(id in actions, `inimigo ${en.id}: ação "${id}" não existe`);
    } else {
      check(b.options.length > 0, `inimigo ${en.id}: sem opções`);
      check(isInt(b.maxRepeat) && b.maxRepeat > 0, `inimigo ${en.id}: maxRepeat inválido`);
      for (const o of b.options) {
        check(o.action in actions, `inimigo ${en.id}: ação "${o.action}" não existe`);
        check(o.weight > 0, `inimigo ${en.id}: peso deve ser > 0`);
      }
    }
  }

  for (const ch of Object.values(content.characters)) {
    check(ch.starterDeck.length > 0, `personagem ${ch.id}: baralho vazio`);
    check(isInt(ch.handSize) && ch.handSize > 0, `personagem ${ch.id}: handSize inválido`);
    for (const id of ch.starterDeck) check(id in content.cards, `personagem ${ch.id}: carta "${id}" não existe`);
  }

  for (const enc of Object.values(content.encounters)) {
    check(enc.enemies.length > 0, `encontro ${enc.id}: vazio`);
    for (const id of enc.enemies) check(id in content.enemies, `encontro ${enc.id}: inimigo "${id}" não existe`);
  }

  return content;
}
