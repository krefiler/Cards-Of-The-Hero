import { STATUSES } from "./statuses";
import type {
  CardDef, CharacterDef, Condition, Content, PotionDef, EncounterDef, Effect, EnemyDef, RunConfig,
} from "./types";

function fail(msg: string): never {
  throw new Error(`Conteúdo inválido: ${msg}`);
}
function check(cond: unknown, msg: string): asserts cond {
  if (!cond) fail(msg);
}
const isInt = (n: unknown): n is number => Number.isInteger(n);

function validateCondition(c: Condition, where: string): void {
  check(["hpBelowHalf", "hasStatus", "intendsAttack"].includes(c.type), `${where}: condição desconhecida "${c.type}"`);
  if (c.type === "hasStatus") {
    check(c.status in STATUSES, `${where}: status "${c.status}" não existe`);
    check(c.who === "self" || c.who === "target", `${where}: "who" inválido`);
  }
}

function validateEffect(e: Effect, where: string, side: "card" | "enemy"): void {
  const scaled = e.type === "damage" && (e.scaleBlock ?? 0) > 0;
  check(isInt(e.amount) && (e.amount > 0 || (scaled && e.amount === 0)), `${where}: amount deve ser inteiro > 0`);
  if (e.if) validateCondition(e.if, where);
  if (e.type === "damage") {
    if (e.hits !== undefined) check(isInt(e.hits) && e.hits > 0, `${where}: hits deve ser inteiro > 0`);
    if (e.scaleBlock !== undefined) check(e.scaleBlock > 0, `${where}: scaleBlock deve ser > 0`);
    if (e.bonus) {
      check(isInt(e.bonus.amount) && e.bonus.amount > 0, `${where}: bonus deve ser inteiro > 0`);
      validateCondition(e.bonus.if, where);
    }
  }
  if (e.type === "block" && e.per !== undefined) {
    check(e.per === "hand" || e.per === "block", `${where}: "per" inválido`);
  }
  if (side === "enemy") {
    check(
      e.type === "damage" || e.type === "block" || e.type === "applyStatus",
      `${where}: inimigos só usam damage, block e applyStatus`,
    );
    check(!e.if && !(e.type === "damage" && (e.bonus || e.scaleBlock)) && !(e.type === "block" && e.per),
      `${where}: inimigos não usam condições nem escalas`);
  } else {
    check(
      ["damage", "block", "draw", "gainEnergy", "loseHp", "applyStatus"].includes(e.type),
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
  potions: PotionDef[];
  run: RunConfig;
}

/** Valida os dados e monta o índice por id. Falha cedo com mensagem clara. */
export function buildContent(raw: RawContent): Content {
  const content: Content = {
    cards: indexById(raw.cards, "carta"),
    enemies: indexById(raw.enemies, "inimigo"),
    characters: indexById(raw.characters, "personagem"),
    encounters: indexById(raw.encounters, "encontro"),
    potions: indexById(raw.potions, "poção"),
    run: raw.run,
  };

  // Cada `upgrade` vira uma carta `<id>+`, validada como qualquer outra.
  for (const base of raw.cards) {
    if (!base.upgrade) continue;
    const { upgrade, ...rest } = base;
    const id = `${base.id}+`;
    check(!(id in content.cards), `carta duplicada: ${id}`);
    check(!rest.description || upgrade.description, `carta ${base.id}: a melhoria precisa de nova description`);
    const changes = Object.fromEntries(Object.entries(upgrade).filter(([, v]) => v !== undefined));
    const derived = { ...rest, ...changes, id, name: `${base.name}+`, upgradeOf: base.id } as CardDef;
    check(JSON.stringify({ ...derived, id: 0, name: 0, upgradeOf: 0 }) !== JSON.stringify({ ...rest, id: 0, name: 0, upgradeOf: 0 }),
      `carta ${base.id}: a melhoria não muda nada`);
    content.cards[id] = derived;
  }

  for (const c of Object.values(content.cards)) {
    check(isInt(c.cost) && c.cost >= 0, `carta ${c.id}: custo inválido`);
    check(["enemy", "self", "allEnemies"].includes(c.target), `carta ${c.id}: target inválido`);
    check(["attack", "skill", "power"].includes(c.type), `carta ${c.id}: tipo "${c.type}" inválido`);
    if (c.costIf) {
      check(isInt(c.costIf.cost) && c.costIf.cost >= 0, `carta ${c.id}: costIf.cost inválido`);
      validateCondition(c.costIf.if, `carta ${c.id}`);
      check(c.costIf.if.type === "hpBelowHalf" || (c.costIf.if.type === "hasStatus" && c.costIf.if.who === "self"),
        `carta ${c.id}: costIf só aceita condições sobre o próprio herói`);
    }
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

  for (const p of Object.values(content.potions)) {
    check(["enemy", "self", "allEnemies"].includes(p.target), `poção ${p.id}: target inválido`);
    check(["common", "uncommon", "rare"].includes(p.rarity), `poção ${p.id}: raridade inválida`);
    check(p.effects.length > 0, `poção ${p.id}: sem efeitos`);
    for (const e of p.effects) {
      validateEffect(e, `poção ${p.id}`, "card");
      if (e.type === "damage") check(p.target !== "self", `poção ${p.id}: dano exige target enemy ou allEnemies`);
    }
  }

  validateRun(content);
  return content;
}

function validateRun(content: Content): void {
  const r = content.run;
  check(isInt(r.startingGold) && r.startingGold >= 0, "run: startingGold inválido");
  check(isInt(r.choices) && r.choices > 0, "run: choices inválido");
  for (const kind of ["normal", "elite", "boss"] as const) {
    const [lo, hi] = r.gold[kind];
    check(isInt(lo) && isInt(hi) && lo >= 0 && lo <= hi, `run: faixa de ouro inválida (${kind})`);
    const w = r.rarityWeights[kind];
    check(w.common >= 0 && w.uncommon >= 0 && w.rare >= 0 && w.common + w.uncommon + w.rare > 0, `run: pesos de raridade inválidos (${kind})`);
  }
  check(isInt(r.potionSlots) && r.potionSlots >= 0, "run: potionSlots inválido");
  for (const kind of ["normal", "elite", "boss"] as const) {
    const c = r.potionChance[kind];
    check(c >= 0 && c <= 1, `run: potionChance inválida (${kind})`);
  }
  const pw = r.potionRarityWeights;
  check(pw.common >= 0 && pw.uncommon >= 0 && pw.rare >= 0 && pw.common + pw.uncommon + pw.rare > 0, "run: pesos de poção inválidos");
  check(r.fightOrder.length > 0, "run: fightOrder vazio");
  for (const id of r.fightOrder) check(id in content.encounters, `run: encontro "${id}" não existe`);
  for (const c of Object.values(content.cards)) {
    check(!c.character || c.character in content.characters, `carta ${c.id}: personagem "${c.character}" não existe`);
  }
}
