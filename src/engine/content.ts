import { MAX_LINKS } from "./map";
import { STATUSES } from "./statuses";
import type {
  ActConfig, CardDef, EnemyBehavior, CharacterDef, Condition, Content, PotionDef, EncounterDef, Effect, EnemyDef, RunConfig,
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
  if (e.type === "addCard") {
    check(isInt(e.count) && e.count > 0, `${where}: count deve ser inteiro > 0`);
    check(["drawPile", "discardPile", "hand"].includes(e.to), `${where}: "to" inválido`);
    if (e.if) validateCondition(e.if, where);
    return;
  }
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
      `${where}: inimigos só usam damage, block, applyStatus e addCard`,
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
  act: ActConfig;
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
    act: raw.act,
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
    check(["attack", "skill", "power", "status"].includes(c.type), `carta ${c.id}: tipo "${c.type}" inválido`);
    if (c.costIf) {
      check(isInt(c.costIf.cost) && c.costIf.cost >= 0, `carta ${c.id}: costIf.cost inválido`);
      validateCondition(c.costIf.if, `carta ${c.id}`);
      check(c.costIf.if.type === "hpBelowHalf" || (c.costIf.if.type === "hasStatus" && c.costIf.if.who === "self"),
        `carta ${c.id}: costIf só aceita condições sobre o próprio herói`);
    }
    const unplayable = c.keywords?.includes("unplayable") ?? false;
    check(c.effects.length > 0 || unplayable, `carta ${c.id}: sem efeitos`);
    check(c.type !== "status" || unplayable, `carta ${c.id}: carta de estado deve ser injogável`);
    for (const k of c.keywords ?? []) {
      check(["exhaust", "ethereal", "innate", "retain", "unplayable"].includes(k), `carta ${c.id}: palavra-chave "${k}" desconhecida`);
    }
    for (const e of c.onTurnEndInHand ?? []) validateEffect(e, `carta ${c.id} (fim do turno na mão)`, "card");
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
    validateBehavior(en.behavior, en.id, actions);
    en.phases?.forEach((ph, i) => {
      check(ph.whenHpBelow > 0 && ph.whenHpBelow < 1, `inimigo ${en.id}: fase ${i + 2} com whenHpBelow fora de (0,1)`);
      if (i > 0) check(ph.whenHpBelow < en.phases![i - 1]!.whenHpBelow, `inimigo ${en.id}: fases devem ter limites decrescentes`);
      validateBehavior(ph.behavior, `${en.id} (fase ${i + 2})`, actions);
    });
    if (en.flee) check(en.flee.hpBelow > 0 && en.flee.hpBelow <= 1, `inimigo ${en.id}: flee.hpBelow inválido`);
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

  // addCard precisa de cartas que existam.
  const effectLists = [
    ...Object.values(content.cards).flatMap((c) => [c.effects, c.onTurnEndInHand ?? []]),
    ...Object.values(content.enemies).flatMap((en) => en.actions.map((a) => a.effects)),
    ...Object.values(content.potions).map((p) => p.effects),
  ];
  for (const e of effectLists.flat()) {
    if (e.type === "addCard") check(e.card in content.cards, `addCard: carta "${e.card}" não existe`);
  }

  validateRun(content);
  validateAct(content);
  return content;
}

function validateBehavior(b: EnemyBehavior, who: string, actions: Record<string, unknown>): void {
  if (b.type === "cycle") {
    check(b.order.length > 0, `inimigo ${who}: ciclo vazio`);
    for (const id of [...(b.intro ?? []), ...b.order]) check(id in actions, `inimigo ${who}: ação "${id}" não existe`);
  } else {
    check(b.options.length > 0, `inimigo ${who}: sem opções`);
    check(isInt(b.maxRepeat) && b.maxRepeat > 0, `inimigo ${who}: maxRepeat inválido`);
    for (const o of b.options) {
      check(o.action in actions, `inimigo ${who}: ação "${o.action}" não existe`);
      check(o.weight > 0, `inimigo ${who}: peso deve ser > 0`);
    }
  }
}

function validateAct(content: Content): void {
  const a = content.act;
  check(isInt(a.floors) && a.floors >= 6, "ato: floors deve ser inteiro >= 6");
  check(isInt(a.minRooms) && isInt(a.maxRooms) && a.minRooms >= 1 && a.minRooms <= a.maxRooms, "ato: minRooms/maxRooms inválidos");
  check(a.restFloor === a.floors - 1, "ato: restFloor deve ser o andar anterior ao chefe");
  check(a.eliteFromFloor >= 2 && a.eliteFromFloor < a.restFloor, "ato: eliteFromFloor fora do intervalo");
  check(isInt(a.maxElites) && a.maxElites >= 0, "ato: maxElites inválido");
  check(isInt(a.minRests) && a.minRests >= 0, "ato: minRests inválido");
  const [rLo, rHi] = a.restFloors;
  check(rLo >= 2 && rHi < a.restFloor && rLo <= rHi, "ato: restFloors inválido");
  check(a.easyFloors[0] === 1 && a.easyFloors[1] < a.hardFloors[0] && a.hardFloors[1] < a.restFloor, "ato: faixas easy/hard inválidas");
  check(a.campfireHeal > 0 && a.campfireHeal <= 1, "ato: campfireHeal inválido");
  // Uma sala tem até MAX_LINKS pais: o grupo precisa de uma opção a mais para nunca repetir o do combate anterior.
  const need = MAX_LINKS + 1;
  for (const [name, pool] of [["easy", a.easy], ["hard", a.hard]] as const) {
    check(pool.length >= need, `ato: o grupo ${name} precisa de pelo menos ${need} encontros`);
    for (const id of pool) check(id in content.encounters, `ato: encontro "${id}" não existe`);
  }
  check(a.elites.length > 0, "ato: sem elites");
  for (const id of a.elites) check(id in content.encounters, `ato: elite "${id}" não existe`);
  check(a.boss in content.encounters, `ato: chefe "${a.boss}" não existe`);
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
  for (const c of Object.values(content.cards)) {
    check(!c.character || c.character in content.characters, `carta ${c.id}: personagem "${c.character}" não existe`);
  }
}
