import { MAX_LINKS } from "./map";
import { STATUSES } from "./statuses";
import type {
  ActConfig, AllyDef, AscensionLevel, CardDef, EnemyBehavior, CharacterDef, Condition, Content, PotionDef, EncounterDef, Effect, EnemyDef, EventDef,
  EventEffect, ReactionDef, RelicDef, RoomRule, RunConfig, UnlockCondition, UnlockDef, ProgressionConfig, Modifier,
} from "./types";

function fail(msg: string): never {
  throw new Error(`Conteúdo inválido: ${msg}`);
}
function check(cond: unknown, msg: string): asserts cond {
  if (!cond) fail(msg);
}
const isInt = (n: unknown): n is number => Number.isInteger(n);
const RELIC_HOOKS = ["combatStart", "combatEnd", "turnStart", "cardPlayed", "enemyDefeated", "shuffle", "rest", "reaction", "attackHit", "fullMoon", "potionUsed", "sacrifice", "pickup", "hpLost"];
/** Ganchos que podem disparar várias vezes no mesmo turno (a cada golpe, carta, reação...). */
const RELIC_REPEATING_HOOKS = ["cardPlayed", "attackHit", "reaction", "sacrifice", "potionUsed", "hpLost", "shuffle", "enemyDefeated", "fullMoon"];
/** Efeitos que dão recurso: num gancho que se repete, precisam de limite (é por eles que um combo vira laço). */
const RELIC_RESOURCE_EFFECTS = ["gainEnergy", "draw", "gainSouls", "gainCombo", "summonAlly", "growAllies"];
/** Status que crescem sozinhos (Força a cada turno ou a cada perda de vida): relíquia não pode dá-los; dá Força direto, sob o teto. */
const RELIC_FORBIDDEN_STATUSES = ["ritual", "pain", "bloodthirst"];
/** Modificadores de run que uma relíquia pode carregar. */
const RELIC_MODIFIERS = ["gold", "potionSlots", "campfireHeal", "shopDiscount", "rareChance", "revive"];

function validateCondition(c: Condition, where: string): void {
  check(["hpBelowHalf", "hasStatus", "intendsAttack", "combo", "fase", "instability", "souls", "ambush", "targetHpBelowHalf"].includes(c.type), `${where}: condição desconhecida "${c.type}"`);
  if (c.type === "combo") check(isInt(c.min) && c.min > 0, `${where}: combo.min deve ser inteiro > 0`);
  if (c.type === "instability") check(isInt(c.min) && c.min > 0, `${where}: instability.min deve ser inteiro > 0`);
  if (c.type === "souls") check(isInt(c.min) && c.min > 0, `${where}: souls.min deve ser inteiro > 0`);
  if (c.type === "fase") check(["crescente", "cheia", "minguante"].includes(c.fase), `${where}: fase inválida "${c.fase}"`);
  if (c.type === "hasStatus") {
    check(c.status in STATUSES, `${where}: status "${c.status}" não existe`);
    check(c.who === "self" || c.who === "target", `${where}: "who" inválido`);
    check(c.min === undefined || (isInt(c.min) && c.min > 0), `${where}: min deve ser inteiro > 0`);
  }
}

function validateEffect(e: Effect, where: string, side: "card" | "enemy"): void {
  if (e.type === "addCard") {
    check(isInt(e.count) && e.count > 0, `${where}: count deve ser inteiro > 0`);
    check(["drawPile", "discardPile", "hand"].includes(e.to), `${where}: "to" inválido`);
    if (e.if) validateCondition(e.if, where);
    return;
  }
  if (e.type === "summon") {
    check(side === "enemy", `${where}: só inimigos invocam`);
    check(isInt(e.count) && e.count > 0, `${where}: summon.count deve ser inteiro > 0`);
    check(isInt(e.max) && e.max >= e.count, `${where}: summon.max deve ser inteiro >= count`);
    check(typeof e.enemy === "string" && e.enemy.length > 0, `${where}: summon sem inimigo`);
    return;
  }
  if (e.type === "removeStatus") {
    check(side === "card", `${where}: inimigos não removem status`);
    check(e.statuses.length > 0 && e.statuses.every((id) => id in STATUSES), `${where}: removeStatus com status inexistente`);
    check(e.to === undefined || e.to === "target" || e.to === "self", `${where}: "to" inválido`);
    if (e.if) validateCondition(e.if, where);
    return;
  }
  if (e.type === "doubleStatus") {
    check(side === "card", `${where}: inimigos não dobram status`);
    check(e.status in STATUSES, `${where}: status "${e.status}" não existe`);
    if (e.if) validateCondition(e.if, where);
    return;
  }
  if (e.type === "repeat") {
    check(side === "card", `${where}: inimigos não repetem efeitos`);
    check(isInt(e.times) && e.times > 1, `${where}: repeat.times deve ser inteiro > 1`);
    check(e.effects.length > 0, `${where}: repeat sem efeitos`);
    for (const inner of e.effects) {
      check(inner.type !== "repeat", `${where}: repeat não aninha`);
      validateEffect(inner, `${where} (repetido)`, side);
    }
    if (e.if) validateCondition(e.if, where);
    return;
  }
  if (e.type === "bleedBurst") {
    check(side === "card", `${where}: inimigos não usam bleedBurst`);
    if (e.if) validateCondition(e.if, where);
    return;
  }
  if (e.type === "discard") {
    check(side === "card", `${where}: inimigos não descartam`);
    check(isInt(e.count) && e.count > 0, `${where}: discard.count deve ser inteiro > 0`);
    return;
  }
  if (e.type === "heal") {
    check(side === "card", `${where}: inimigos não curam`);
    const hasAmount = e.amount !== undefined, hasPercent = e.percent !== undefined, hasSoul = e.perSoul !== undefined;
    check([hasAmount, hasPercent, hasSoul].filter(Boolean).length === 1, `${where}: heal precisa de amount ou de percent (só um; ou perSoul)`);
    check(!hasSoul || (isInt(e.perSoul) && e.perSoul! > 0), `${where}: heal.perSoul deve ser inteiro > 0`);
    check(!hasAmount || (isInt(e.amount) && e.amount > 0), `${where}: heal.amount deve ser inteiro > 0`);
    check(!hasPercent || (isInt(e.percent) && e.percent! > 0 && e.percent! <= 100), `${where}: heal.percent deve ser inteiro de 1 a 100`);
    if (e.if) validateCondition(e.if, where);
    return;
  }
  if (e.type === "gainInstability" || e.type === "cleanse") {
    check(side === "card", `${where}: inimigos não usam ${e.type}`);
    check(isInt(e.type === "cleanse" ? e.count : e.amount) && (e.type === "cleanse" ? e.count : e.amount) > 0, `${where}: ${e.type} deve ser inteiro > 0`);
    if (e.if) validateCondition(e.if, where);
    return;
  }
  if (e.type === "spendInstability") {
    check(side === "card", `${where}: inimigos não gastam Instabilidade`);
    if (e.if) validateCondition(e.if, where);
    return;
  }
  if (e.type === "detonate") {
    check(side === "card", `${where}: inimigos não Detonam`);
    check(isInt(e.perPoint) && e.perPoint > 0, `${where}: detonate.perPoint deve ser inteiro > 0`);
    if (e.if) validateCondition(e.if, where);
    return;
  }
  if (e.type === "gainSouls" || e.type === "spendSouls" || e.type === "sacrifice") {
    check(side === "card", `${where}: inimigos não usam ${e.type}`);
    if (e.type === "gainSouls") check(isInt(e.amount) && e.amount > 0, `${where}: gainSouls.amount deve ser inteiro > 0`);
    if (e.type === "spendSouls") check((e.all === true) !== (e.amount !== undefined) && (e.amount === undefined || (isInt(e.amount) && e.amount > 0)), `${where}: spendSouls precisa de amount inteiro > 0 ou de all`);
    if (e.if) validateCondition(e.if, where);
    return;
  }
  if (e.type === "spendStatus") {
    check(side === "card", `${where}: inimigos não gastam status`);
    check(e.status in STATUSES, `${where}: status "${e.status}" não existe`);
    check((e.all === true) !== (e.amount !== undefined) && (e.amount === undefined || (isInt(e.amount) && e.amount > 0)), `${where}: spendStatus precisa de amount inteiro > 0 ou de all`);
    if (e.if) validateCondition(e.if, where);
    return;
  }
  if (e.type === "gainCombo") {
    check(side === "card", `${where}: inimigos não ganham Combo`);
    check(isInt(e.amount) && e.amount > 0, `${where}: gainCombo.amount deve ser inteiro > 0`);
    if (e.if) validateCondition(e.if, where);
    return;
  }
  if (e.type === "advancePhase") {
    check(side === "card", `${where}: inimigos não avançam a fase da lua`);
    check(e.times === undefined || (isInt(e.times) && e.times > 0), `${where}: advancePhase.times deve ser inteiro > 0`);
    if (e.if) validateCondition(e.if, where);
    return;
  }
  if (e.type === "summonAlly" || e.type === "buffAllies" || e.type === "growAllies" || e.type === "healAllies" || e.type === "alliesAttack") {
    check(side === "card", `${where}: inimigos não usam ${e.type}`);
    if (e.type === "summonAlly") {
      check(typeof e.ally === "string" && e.ally.length > 0, `${where}: summonAlly sem aliado`);
      check(e.count === undefined || (isInt(e.count) && e.count > 0), `${where}: summonAlly.count deve ser inteiro > 0`);
      check(e.hp === undefined || (isInt(e.hp) && e.hp > 0), `${where}: summonAlly.hp deve ser inteiro > 0`);
    }
    if (e.type === "buffAllies") {
      check(isInt(e.hp) && isInt(e.attack) && e.hp >= 0 && e.attack >= 0 && e.hp + e.attack > 0, `${where}: buffAllies precisa de hp e/ou attack inteiros`);
    }
    if (e.type === "healAllies") check(isInt(e.amount) && e.amount > 0, `${where}: healAllies.amount deve ser inteiro > 0`);
    if (e.if) validateCondition(e.if, where);
    return;
  }
  if (e.type === "gainMaxHp") {
    check(side === "card", `${where}: inimigos não ganham vida máxima`);
    check(isInt(e.amount) && e.amount > 0, `${where}: gainMaxHp.amount deve ser inteiro > 0`);
    return;
  }
  if (e.type === "gainGold") {
    check(side === "card", `${where}: inimigos não ganham ouro`);
    check(isInt(e.amount) && e.amount > 0, `${where}: gainGold.amount deve ser inteiro > 0`);
    if (e.if) validateCondition(e.if, where);
    return;
  }
  const scaled = e.type === "damage" && ((e.scaleBlock ?? 0) > 0 || e.scaleTargetStatus !== undefined || (e.perCombo ?? 0) > 0
    || (e.perCardPlayed ?? 0) > 0 || e.scaleSelfStatus !== undefined || (e.perInstability ?? 0) > 0 || (e.perAllyAttack ?? 0) > 0 || (e.perAlly ?? 0) > 0 || (e.perSoul ?? 0) > 0 || (e.perUltimoDano ?? 0) > 0);
  check(isInt(e.amount) && (e.amount > 0 || (scaled && e.amount === 0)), `${where}: amount deve ser inteiro > 0`);
  if (e.if) validateCondition(e.if, where);
  if (e.type === "damage") {
    if (e.hits !== undefined) check(isInt(e.hits) && e.hits > 0, `${where}: hits deve ser inteiro > 0`);
    if (e.scaleBlock !== undefined) check(e.scaleBlock > 0, `${where}: scaleBlock deve ser > 0`);
    if (e.scaleTargetStatus) {
      check(e.scaleTargetStatus.status in STATUSES, `${where}: scaleTargetStatus com status inexistente`);
      check(e.scaleTargetStatus.mult > 0, `${where}: scaleTargetStatus.mult deve ser > 0`);
    }
    if (e.random) check(side === "card", `${where}: inimigos não sorteiam alvo`);
    if (e.perCardPlayedMax !== undefined) check(isInt(e.perCardPlayedMax) && e.perCardPlayedMax > 0 && (e.perCardPlayed ?? 0) > 0, `${where}: perCardPlayedMax deve ser inteiro > 0 e usado com perCardPlayed`);
    if (e.onKillOthers !== undefined) check(side === "card" && isInt(e.onKillOthers) && e.onKillOthers > 0, `${where}: onKillOthers deve ser inteiro > 0 (só cartas)`);
    if (e.area !== undefined) check(side === "enemy" && e.area === true, `${where}: area só vale em ataques de inimigo`);
    for (const k of ["perCombo", "perCardPlayed", "perInstability", "perAlly", "perAllyAttack", "perSoul", "onKillSouls", "onKillEnergy", "perUltimoDano"] as const) {
      if (e[k] !== undefined) check(side === "card" && e[k]! > 0, `${where}: ${k} deve ser > 0 (só cartas)`);
    }
    if (e.scaleSelfStatus) {
      check(side === "card" && e.scaleSelfStatus.status in STATUSES && e.scaleSelfStatus.mult > 0, `${where}: scaleSelfStatus inválido`);
    }
    if (e.others !== undefined) {
      check(side === "card" && e.others > 0 && e.others <= 1, `${where}: others deve ficar entre 0 e 1 (só cartas)`);
    }
    if (e.bonus) {
      check(isInt(e.bonus.amount) && e.bonus.amount > 0, `${where}: bonus deve ser inteiro > 0`);
      validateCondition(e.bonus.if, where);
    }
  }
  if (e.type === "block" && e.per !== undefined) {
    check(e.per === "hand" || e.per === "block" || e.per === "retained" || e.per === "instability" || e.per === "ally" || e.per === "armor", `${where}: "per" inválido`);
  }
  if (side === "enemy") {
    check(
      e.type === "damage" || e.type === "block" || e.type === "applyStatus",
      `${where}: inimigos só usam damage, block, applyStatus, addCard e summon`,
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
    check(e.to === undefined || e.to === "target" || e.to === "self"
      || ((e.to === "allEnemies" || e.to === "otherEnemies" || e.to === "randomEnemy") && side === "card"), `${where}: "to" inválido`);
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
  relics: RelicDef[];
  events: EventDef[];
  reactions: ReactionDef[];
  /** Tipos de aliado (opcional: sem eles nenhuma carta invoca). */
  allies?: AllyDef[];
  /** Atos em ordem (o primeiro é o ato 1). */
  acts: ActConfig[];
  run: RunConfig;
  /** Regras de Ascensão, uma entrada por nível (opcional: sem ela não há níveis). */
  ascension?: AscensionLevel[];
  /** Marcos de desbloqueio (opcional: sem ele nada é bloqueado). */
  unlocks?: UnlockDef[];
  /** XP, nível, talentos e Santuário do Herói (opcional: sem ela não há melhorias entre runs). */
  progression?: ProgressionConfig;
}

/** Sem dados de progressão: nada rende XP, e não há talentos nem Santuário do Herói. */
export const NO_PROGRESSION: ProgressionConfig = {
  runXp: { perFloor: 0, perElite: 0, perBoss: 0, victory: 0, perAscension: 0, round: 1 },
  levelXp: [], hpBonusCap: 0.3, talents: [], workshop: [],
};

/** Valida os dados e monta o índice por id. Falha cedo com mensagem clara. */
export function buildContent(raw: RawContent): Content {
  const content: Content = {
    cards: indexById(raw.cards, "carta"),
    enemies: indexById(raw.enemies, "inimigo"),
    characters: indexById(raw.characters, "personagem"),
    encounters: indexById(raw.encounters, "encontro"),
    potions: indexById(raw.potions, "poção"),
    relics: indexById(raw.relics, "relíquia"),
    events: indexById(raw.events, "evento"),
    reactions: indexById(raw.reactions, "reação"),
    allies: indexById(raw.allies ?? [], "aliado"),
    acts: raw.acts,
    run: raw.run,
    ascension: raw.ascension ?? [],
    unlocks: raw.unlocks ?? [],
    progression: raw.progression ?? NO_PROGRESSION,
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
    check(["attack", "skill", "power", "status", "curse"].includes(c.type), `carta ${c.id}: tipo "${c.type}" inválido`);
    if (c.costIf) {
      check(isInt(c.costIf.cost) && c.costIf.cost >= 0, `carta ${c.id}: costIf.cost inválido`);
      validateCondition(c.costIf.if, `carta ${c.id}`);
      check(c.costIf.if.type === "hpBelowHalf" || (c.costIf.if.type === "hasStatus" && c.costIf.if.who === "self"),
        `carta ${c.id}: costIf só aceita condições sobre o próprio herói`);
    }
    const unplayable = c.keywords?.includes("unplayable") ?? false;
    check(c.effects.length > 0 || unplayable, `carta ${c.id}: sem efeitos`);
    check((c.type !== "status" && c.type !== "curse") || unplayable, `carta ${c.id}: carta de estado ou maldição deve ser injogável`);
    for (const k of c.keywords ?? []) {
      check(["exhaust", "ethereal", "innate", "retain", "unplayable", "potion"].includes(k), `carta ${c.id}: palavra-chave "${k}" desconhecida`);
    }
    for (const e of c.onTurnEndInHand ?? []) validateEffect(e, `carta ${c.id} (fim do turno na mão)`, "card");
    for (const e of c.onDraw ?? []) validateEffect(e, `carta ${c.id} (ao ser comprada)`, "card");
    for (const e of c.effects) {
      validateEffect(e, `carta ${c.id}`, "card");
      check(e.type !== "gainGold", `carta ${c.id}: gainGold só vale em relíquias`);
      if (e.type === "damage") {
        check(c.target !== "self", `carta ${c.id}: dano exige target enemy ou allEnemies`);
      }
    }
  }

  for (const al of Object.values(content.allies)) {
    check(isInt(al.maxHp) && al.maxHp > 0, `aliado ${al.id}: maxHp inválido`);
    check(isInt(al.attack) && al.attack >= 0, `aliado ${al.id}: attack inválido`);
    check(al.temporary === undefined || (isInt(al.temporary) && al.temporary > 0), `aliado ${al.id}: temporary inválido`);
    check(al.thorns === undefined || (isInt(al.thorns) && al.thorns > 0), `aliado ${al.id}: thorns inválido`);
    check(al.cor === undefined || /^#[0-9a-fA-F]{6}$/.test(al.cor), `aliado ${al.id}: cor deve ser #rrggbb`);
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
    check(ch.dificuldade === undefined || [1, 2, 3].includes(ch.dificuldade), `personagem ${ch.id}: dificuldade deve ser 1, 2 ou 3`);
    check(ch.cor === undefined || /^#[0-9a-fA-F]{6}$/.test(ch.cor), `personagem ${ch.id}: cor deve ser #rrggbb`);
    for (const id of ch.starterDeck) {
      check(id in content.cards, `personagem ${ch.id}: carta "${id}" não existe`);
      const owner = content.cards[id]!.character;
      check(!owner || owner === ch.id, `personagem ${ch.id}: a carta inicial "${id}" é de outro personagem (${owner})`);
    }
    for (const v of ch.vidasAnteriores ?? []) check(isInt(v) && v > 0 && v !== ch.maxHp, "personagem " + ch.id + ": vidasAnteriores inválida (" + v + ")");
    if (ch.startingRelic !== undefined) {
      check(ch.startingRelic in content.relics, `personagem ${ch.id}: relíquia "${ch.startingRelic}" não existe`);
      check(content.relics[ch.startingRelic]!.rarity === "starter", `personagem ${ch.id}: a relíquia inicial deve ser "starter"`);
    }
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
      check(e.type !== "gainGold", `poção ${p.id}: gainGold só vale em relíquias`);
      if (e.type === "damage") check(p.target !== "self", `poção ${p.id}: dano exige target enemy ou allEnemies`);
    }
  }

  const pairs = new Set<string>();
  for (const r of Object.values(content.reactions)) {
    const [x, y] = r.elements;
    check(x !== y && STATUSES[x]?.element === true && STATUSES[y]?.element === true, `reação ${r.id}: os dois elementos devem ser status elementais diferentes`);
    const key = [x, y].sort().join("+");
    check(!pairs.has(key), `reação ${r.id}: já existe reação para ${key}`);
    pairs.add(key);
    check(r.target === "target" || r.target === "allEnemies", `reação ${r.id}: target inválido`);
    check(r.effects.length > 0, `reação ${r.id}: sem efeitos`);
    for (const e of r.effects) {
      validateEffect(e, `reação ${r.id}`, "card");
      check(["damage", "applyStatus", "block", "draw"].includes(e.type), `reação ${r.id}: efeito "${e.type}" não vale em reações`);
    }
  }

  for (const r of Object.values(content.relics)) {
    check(["starter", "common", "uncommon", "rare", "boss"].includes(r.rarity), `relíquia ${r.id}: raridade inválida`);
    check(r.triggers.length > 0 || (r.modifiers?.length ?? 0) > 0, `relíquia ${r.id}: sem gatilhos`);
    if (r.character !== undefined) {
      check(r.character in content.characters, `relíquia ${r.id}: personagem "${r.character}" não existe`);
      check(r.rarity !== "starter", `relíquia ${r.id}: relíquia inicial não leva "character"`);
    }
    for (const m of r.modifiers ?? []) {
      check(RELIC_MODIFIERS.includes(m.type), `relíquia ${r.id}: modificador "${m.type}" não vale em relíquias`);
      check(typeof (m as { amount?: unknown }).amount === "number" && (m as { amount: number }).amount > 0, `relíquia ${r.id}: modificador sem valor`);
    }
    r.triggers.forEach((t, i) => {
      const where = `relíquia ${r.id} (gatilho ${i + 1})`;
      check(RELIC_HOOKS.includes(t.on), `${where}: gancho "${t.on}" desconhecido`);
      check(t.effects.length > 0, `${where}: sem efeitos`);
      if (t.turn !== undefined) {
        check(isInt(t.turn) && t.turn > 0, `${where}: turn deve ser inteiro > 0`);
        check(t.on === "turnStart", `${where}: turn só vale em turnStart`);
      }
      if (t.cardType !== undefined) {
        check(["attack", "skill", "power", "status"].includes(t.cardType), `${where}: cardType inválido`);
        check(t.on === "cardPlayed", `${where}: cardType só vale em cardPlayed`);
      }
      if (t.targetStatus !== undefined) {
        check(t.targetStatus in STATUSES, `${where}: targetStatus "${t.targetStatus}" não existe`);
        check(t.on === "attackHit", `${where}: targetStatus só vale em attackHit`);
      }
      if (t.encounter !== undefined) {
        check(["normal", "elite", "boss"].includes(t.encounter), `${where}: encounter inválido`);
        check(t.on !== "rest" && t.on !== "pickup", `${where}: encounter só vale nos ganchos de combate`);
      }
      if (t.cardNumber !== undefined) {
        check(isInt(t.cardNumber) && t.cardNumber > 0, `${where}: cardNumber deve ser inteiro > 0`);
        check(t.on === "cardPlayed", `${where}: cardNumber só vale em cardPlayed`);
      }
      check(t.once === undefined || t.once === "combat", `${where}: once inválido`);
      if (t.limit !== undefined) {
        check(Object.keys(t.limit).length > 0 && Object.values(t.limit).every((n) => isInt(n) && n > 0), `${where}: limit deve ter turn/combat inteiros > 0`);
        check(t.on !== "rest" && t.on !== "pickup", `${where}: limit só vale nos ganchos de combate`);
      }
      const limitado = t.once !== undefined || t.limit !== undefined || t.cardNumber !== undefined;
      for (const e of t.effects) {
        if (RELIC_REPEATING_HOOKS.includes(t.on) && !limitado) {
          const recurso = RELIC_RESOURCE_EFFECTS.includes(e.type) || (e.type === "applyStatus" && e.status === "strength");
          check(!recurso, `${where}: "${e.type}" num gancho que se repete precisa de once, limit ou cardNumber`);
        }
        if (e.type === "applyStatus") check(!RELIC_FORBIDDEN_STATUSES.includes(e.status), `${where}: relíquia não pode dar "${e.status}" (cresce sem teto)`);
      }
      for (const e of t.effects) {
        validateEffect(e, where, "card");
        if (t.on === "rest") check(e.type === "heal" || e.type === "gainGold", `${where}: descansar só aceita heal e gainGold`);
        check((t.on === "pickup") === (e.type === "gainMaxHp"), `${where}: gainMaxHp só vale em pickup (e pickup só aceita gainMaxHp)`);
        if (e.type === "damage") check(t.on === "cardPlayed", `${where}: dano só vale em cardPlayed (o alvo é o da carta)`);
      }
    });
  }

  // addCard precisa de cartas que existam.
  const effectLists = [
    ...Object.values(content.cards).flatMap((c) => [c.effects, c.onTurnEndInHand ?? [], c.onDraw ?? []]),
    ...Object.values(content.enemies).flatMap((en) => en.actions.map((a) => a.effects)),
    ...Object.values(content.potions).map((p) => p.effects),
    ...Object.values(content.relics).flatMap((r) => r.triggers.map((t) => t.effects)),
  ];
  for (const e of effectLists.flat()) {
    if (e.type === "addCard") check(e.card in content.cards, `addCard: carta "${e.card}" não existe`);
    if (e.type === "summon") check(e.enemy in content.enemies, `summon: inimigo "${e.enemy}" não existe`);
    if (e.type === "summonAlly") check(e.ally in content.allies, `summonAlly: aliado "${e.ally}" não existe`);
  }
  for (const en of Object.values(content.enemies)) {
    check(en.act === undefined || (isInt(en.act) && en.act >= 1), `inimigo ${en.id}: act inválido`);
  }

  validateRun(content);
  for (const ev of Object.values(content.events)) validateEvent(content, ev);
  check(content.acts.length > 0, "sem atos");
  content.acts.forEach((a, i) => validateAct(content, a, i + 1));
  validateAscension(content);
  validateWorkshopUnlocks(content);
  validateUnlocks(content);
  validateProgression(content);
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

const EVENT_EFFECTS = ["gold", "loseHp", "heal", "addCard", "removeCard", "upgradeCard", "randomCard", "pickCard", "relic", "potion", "maxHp", "nextCombat", "chance", "fight"];

function validateEventEffects(content: Content, effects: EventEffect[], where: string, nested = false): void {
  for (const e of effects) {
    check(EVENT_EFFECTS.includes(e.type), `${where}: efeito "${e.type}" desconhecido`);
    switch (e.type) {
      case "gold": check(isInt(e.amount) && e.amount !== 0, `${where}: gold.amount deve ser inteiro != 0`); break;
      case "loseHp": check(isInt(e.amount) && e.amount > 0, `${where}: loseHp.amount deve ser inteiro > 0`); break;
      case "heal": check(isInt(e.percent) && e.percent > 0 && e.percent <= 100, `${where}: heal.percent deve ser de 1 a 100`); break;
      case "addCard": check(e.card in content.cards, `${where}: carta "${e.card}" não existe`); break;
      case "maxHp": check(isInt(e.amount) && e.amount > 0, `${where}: maxHp.amount deve ser inteiro > 0`); break;
      case "nextCombat":
        check(e.ally === undefined || e.ally in content.allies, `${where}: aliado "${e.ally}" não existe`);
        check(e.ally !== undefined || isInt(e.damageLowest) || isInt(e.draw), `${where}: nextCombat sem efeito`);
        break;
      case "removeCard": check(isInt(e.count) && e.count > 0, `${where}: removeCard.count deve ser inteiro > 0`); break;
      case "pickCard": check(isInt(e.count) && e.count > 0, `${where}: pickCard.count deve ser inteiro > 0`); break;
      case "randomCard":
      case "relic": check(["common", "uncommon", "rare"].includes(e.rarity), `${where}: raridade inválida`); break;
      case "chance":
        check(e.p > 0 && e.p < 1, `${where}: chance.p deve estar entre 0 e 1`);
        check(e.then.length > 0, `${where}: chance sem "then"`);
        validateEventEffects(content, e.then, where, true);
        validateEventEffects(content, e.else ?? [], where, true);
        break;
      case "fight":
        check(!nested, `${where}: a luta não pode estar dentro de um sorteio`);
        check(e.encounter in content.encounters, `${where}: encontro "${e.encounter}" não existe`);
        check(isInt(e.gold) && e.gold >= 0 && isInt(e.extraCards) && e.extraCards >= 0, `${where}: fight com ouro/cartas inválidos`);
        break;
    }
  }
}

function validateEvent(content: Content, ev: EventDef): void {
  check((ev.ato === undefined) === (ev.heroi === undefined), `evento ${ev.id}: ato e heroi andam juntos`);
  check(ev.heroi === undefined || ev.heroi in content.characters, `evento ${ev.id}: herói "${ev.heroi}" não existe`);
  check(ev.ato === undefined || (isInt(ev.ato) && ev.ato >= 1 && ev.ato <= content.acts.length), `evento ${ev.id}: ato inválido`);
  check(typeof ev.name === "string" && ev.name.length > 0 && typeof ev.text === "string", `evento ${ev.id}: nome/texto ausentes`);
  check(ev.options.length >= 2 && ev.options.length <= 3, `evento ${ev.id}: deve ter de 2 a 3 escolhas`);
  ev.options.forEach((o, i) => {
    const where = `evento ${ev.id} (escolha ${i + 1})`;
    check(o.text.length > 0 && o.description.length > 0, `${where}: sem texto ou descrição`);
    validateEventEffects(content, o.effects, where);
    const fights = o.effects.filter((e) => e.type === "fight").length;
    check(fights === 0 || (fights === 1 && o.effects.at(-1)!.type === "fight"), `${where}: a luta deve ser o último efeito, e só uma`);
  });
}

function validateRoomRule(r: RoomRule, what: string, floors: number): void {
  check(isInt(r.fromFloor) && r.fromFloor >= 2 && r.fromFloor < floors - 1, `ato: ${what}.fromFloor fora do intervalo`);
  check(isInt(r.min) && isInt(r.max) && r.min >= 0 && r.min <= r.max, `ato: ${what}.min/max inválidos`);
}

function validateAct(content: Content, a: ActConfig, n: number): void {
  const label = n === 1 ? "ato" : `ato ${n}`;
  check(isInt(a.floors) && a.floors >= 6, `${label}: floors deve ser inteiro >= 6`);
  check(isInt(a.minRooms) && isInt(a.maxRooms) && a.minRooms >= 1 && a.minRooms <= a.maxRooms, `${label}: minRooms/maxRooms inválidos`);
  check(a.restFloor === a.floors - 1, `${label}: restFloor deve ser o andar anterior ao chefe`);
  check(a.eliteFromFloor >= 2 && a.eliteFromFloor < a.restFloor, `${label}: eliteFromFloor fora do intervalo`);
  check(isInt(a.maxElites) && a.maxElites >= 0, `${label}: maxElites inválido`);
  check(isInt(a.minRests) && a.minRests >= 0, `${label}: minRests inválido`);
  const [rLo, rHi] = a.restFloors;
  check(rLo >= 2 && rHi < a.restFloor && rLo <= rHi, `${label}: restFloors inválido`);
  check(a.easyFloors[0] === 1 && a.easyFloors[1] < a.hardFloors[0] && a.hardFloors[1] < a.restFloor, `${label}: faixas easy/hard inválidas`);
  check(a.campfireHeal > 0 && a.campfireHeal <= 1, `${label}: campfireHeal inválido`);
  const sh = a.shops;
  check(isInt(sh.min) && isInt(sh.max) && sh.min >= 0 && sh.min <= sh.max, `${label}: shops.min/max inválidos`);
  check(isInt(sh.fromFloor) && sh.fromFloor >= 2 && sh.fromFloor < a.restFloor, `${label}: shops.fromFloor fora do intervalo`);
  // Uma sala tem até MAX_LINKS pais: o grupo precisa de uma opção a mais para nunca repetir o do combate anterior.
  const need = MAX_LINKS + 1;
  for (const [name, pool] of [["easy", a.easy], ["hard", a.hard]] as const) {
    check(pool.length >= need, `${label}: o grupo ${name} precisa de pelo menos ${need} encontros`);
    for (const id of pool) check(id in content.encounters, `${label}: encontro "${id}" não existe`);
  }
  check(a.elites.length > 0, `${label}: sem elites`);
  for (const id of a.elites) check(id in content.encounters, `${label}: elite "${id}" não existe`);
  check(a.boss in content.encounters, `${label}: chefe "${a.boss}" não existe`);
  check(typeof a.name === "string" && a.name.length > 0, `${label}: sem nome`);
  validateRoomRule(a.eventRooms, "eventRooms", a.floors);
  validateRoomRule(a.treasure, "treasure", a.floors);
  check(a.treasure.max <= 1, `${label}: no máximo 1 tesouro por mapa`);
  check(a.eventPool.length > 0, `${label}: sem eventos`);
  check(new Set(a.eventPool).size === a.eventPool.length, `${label}: eventos repetidos`);
  for (const id of a.eventPool) check(id in content.events, `${label}: evento "${id}" não existe`);
  for (const kind of ["normal", "elite", "boss"] as const) {
    const [lo, hi] = a.gold[kind];
    check(isInt(lo) && isInt(hi) && lo >= 0 && lo <= hi, `${label}: faixa de ouro inválida (${kind})`);
  }
}

function validateRun(content: Content): void {
  const r = content.run;
  check(isInt(r.startingGold) && r.startingGold >= 0, "run: startingGold inválido");
  check(isInt(r.choices) && r.choices > 0, "run: choices inválido");
  check(r.actHeal > 0 && r.actHeal <= 1, "run: actHeal inválido");
  const t = r.treasure;
  check(t.goldChance > 0 && t.goldChance < 1, "run: treasure.goldChance inválido");
  check(isInt(t.gold[0]) && isInt(t.gold[1]) && t.gold[0] >= 0 && t.gold[0] <= t.gold[1], "run: faixa de ouro do tesouro inválida");
  check(["common", "uncommon", "rare"].includes(t.relicRarity), "run: treasure.relicRarity inválida");
  if (r.enemyScale) {
    for (const what of ["hp", "damage"] as const) for (const kind of ["normal", "elite", "boss"] as const) {
      const m = r.enemyScale[what]?.[kind];
      check(typeof m === "number" && m > 0 && m <= 3, "run: enemyScale." + what + "." + kind + " inválido");
    }
  }
  if (r.eliteRelic) {
    check(isInt(r.eliteRelic.guaranteedPerAct) && r.eliteRelic.guaranteedPerAct >= 0, "run: eliteRelic.guaranteedPerAct inválido");
    check(r.eliteRelic.chance >= 0 && r.eliteRelic.chance <= 1, "run: eliteRelic.chance inválida");
  }
  for (const kind of ["normal", "elite", "boss"] as const) {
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
  for (const kind of ["elite", "shop"] as const) {
    const w = r.relicRarityWeights[kind];
    check(w.common >= 0 && w.uncommon >= 0 && w.rare >= 0 && w.common + w.uncommon + w.rare > 0, `run: pesos de relíquia inválidos (${kind})`);
  }
  const sh = r.shop;
  const range = (x: [number, number], what: string) =>
    check(isInt(x[0]) && isInt(x[1]) && x[0] >= 0 && x[0] <= x[1], `run: faixa de preço inválida (${what})`);
  for (const rar of ["common", "uncommon", "rare"] as const) {
    check(isInt(sh.cards[rar]) && sh.cards[rar] >= 0, `run: shop.cards.${rar} inválido`);
    range(sh.cardPrice[rar], `carta ${rar}`);
    range(sh.relicPrice[rar], `relíquia ${rar}`);
  }
  range(sh.potionPrice, "poção");
  check(isInt(sh.relics) && sh.relics >= 0 && isInt(sh.potions) && sh.potions >= 0, "run: shop.relics/potions inválidos");
  check(isInt(sh.removeBase) && sh.removeBase >= 0 && isInt(sh.removeStep) && sh.removeStep >= 0, "run: preço de remoção inválido");
  for (const c of Object.values(content.cards)) {
    check(!c.character || c.character in content.characters, `carta ${c.id}: personagem "${c.character}" não existe`);
  }
}

function validateAscension(content: Content): void {
  content.ascension.forEach((lv, i) => {
    const where = `ascensão ${i + 1}`;
    check(lv.level === i + 1, `${where}: níveis devem ser 1, 2, 3... em ordem (veio ${lv.level})`);
    check(lv.name && lv.description, `${where}: precisa de name e description`);
    check(lv.modifiers.length > 0, `${where}: sem modificadores`);
    for (const m of lv.modifiers) {
      switch (m.type) {
        case "extraElites": check(isInt(m.amount) && m.amount > 0, `${where}: extraElites inválido`); break;
        case "enemyHp":
          check(["normal", "elite", "boss"].includes(m.kind), `${where}: enemyHp.kind inválido`);
          check(m.mult > 0, `${where}: enemyHp.mult inválido`);
          break;
        case "enemyDamage":
          check(m.kind === undefined || ["normal", "elite", "boss"].includes(m.kind), `${where}: enemyDamage.kind inválido`);
          check(m.mult > 0, `${where}: enemyDamage.mult inválido`);
          break;
        case "goldMult": case "playerMaxHp": check(m.mult > 0, `${where}: ${m.type}.mult inválido`); break;
        case "startHp": check(m.mult > 0 && m.mult <= 1, `${where}: startHp.mult inválido (entre 0 e 1)`); break;
        case "potionSlots":
          check(isInt(m.delta) && m.delta !== 0, `${where}: potionSlots.delta inválido`);
          check(content.run.potionSlots + m.delta >= 1, `${where}: potionSlots deixaria o herói sem espaço de poção`);
          break;
        case "removalsPerShop": check(isInt(m.max) && m.max >= 0, `${where}: removalsPerShop.max inválido`); break;
        case "actHeal": check(m.delta > -1 && m.delta < 1, `${where}: actHeal.delta inválido`); break;
        case "startCard":
          check(m.card in content.cards, `${where}: carta "${m.card}" não existe`);
          check(content.cards[m.card]!.type === "curse", `${where}: startCard só aceita maldições`);
          break;
        case "campfireHeal": check(m.delta > -1 && m.delta < 1, `${where}: campfireHeal.delta inválido`); break;
        default: fail(`${where}: modificador "${(m as { type: string }).type}" desconhecido`);
      }
    }
  });
}

export const UNLOCK_HOOK_OF: Record<UnlockCondition["type"], UnlockDef["hook"]> = {
  bossDefeated: "combatEnd", elitesDefeated: "combatEnd", cardsInTurn: "combatEnd", reactionsInCombat: "combatEnd",
  runWon: "runEnd", runsCompleted: "runEnd", runWonByHeroes: "runEnd",
  eliteDefeated: "combatEnd", potionsInRun: "combatEnd", bossDefeatedByHeroes: "combatEnd", heroLevel: "runEnd",
};

function validateWorkshopUnlocks(content: Content): void {
  for (const w of content.progression.workshop) {
    check(Array.isArray(w.unlocks) && w.unlocks.length > 0, `melhoria ${w.id}: precisa de pelo menos 1 marco (1 por nível)`);
    for (const m of w.unlocks) {
      check(m.condition.type in UNLOCK_HOOK_OF, `melhoria ${w.id}: condição desconhecida ${m.condition.type}`);
      check(!m.character || !!content.characters[m.character], `melhoria ${w.id}: herói desconhecido ${m.character}`);
      check(m.condition.type !== "heroLevel" || !m.condition.hero || !!content.characters[m.condition.hero], `melhoria ${w.id}: herói desconhecido no nível`);
      check(typeof m.description === "string" && m.description.length > 0, `melhoria ${w.id}: marco sem descrição`);
    }
  }
}

function validateUnlocks(content: Content): void {
  const seen = new Set<string>();
  const claimed = new Set<string>();
  for (const u of content.unlocks) {
    const where = `desbloqueio ${u.id}`;
    check(!seen.has(u.id), `desbloqueio duplicado: ${u.id}`);
    seen.add(u.id);
    check(u.name && u.description, `${where}: precisa de name e description`);
    check(UNLOCK_HOOK_OF[u.condition.type] === u.hook, `${where}: a condição "${u.condition.type}" não é avaliada no gancho "${u.hook}"`);
    check(!u.character || u.character in content.characters, `${where}: personagem "${u.character}" não existe`);
    const c = u.condition;
    if ("min" in c) check(isInt(c.min) && c.min > 0, `${where}: min inválido`);
    if (c.type === "bossDefeated" || c.type === "eliteDefeated" || c.type === "bossDefeatedByHeroes") check(isInt(c.act) && c.act >= 1 && c.act <= content.acts.length, `${where}: ato inválido`);
    if (c.type === "runWon") {
      check(c.maxHpFraction === undefined || (c.maxHpFraction > 0 && c.maxHpFraction <= 1), `${where}: maxHpFraction inválido`);
      check(c.minGold === undefined || (isInt(c.minGold) && c.minGold >= 0), `${where}: minGold inválido`);
    }
    if (c.type === "runWon" || c.type === "runWonByHeroes") {
      const a = c.minAscension;
      check((a === undefined && c.type === "runWon") || (isInt(a) && a! >= 0 && a! <= content.ascension.length), `${where}: minAscension inválido`);
    }
    const r = u.reward;
    if (r.type === "ascension") {
      check(isInt(r.level) && r.level >= 1 && r.level <= content.ascension.length, `${where}: nível de Ascensão inválido`);
      continue;
    }
    check(r.ids.length > 0, `${where}: recompensa sem ids`);
    const table = { character: content.characters, card: content.cards, relic: content.relics, event: content.events }[r.type];
    check(table !== undefined, `${where}: tipo de recompensa "${(r as { type: string }).type}" desconhecido`);
    for (const id of r.ids) {
      check(id in table, `${where}: ${r.type} "${id}" não existe`);
      const key = `${r.type}:${id}`;
      check(!claimed.has(key), `${where}: ${r.type} "${id}" já é recompensa de outro marco`);
      claimed.add(key);
    }
    if (r.type === "card") {
      for (const id of r.ids) {
        check(!content.cards[id]!.upgradeOf, `${where}: carta "${id}" é uma versão melhorada`);
        check(content.cards[id]!.rarity !== "basic", `${where}: carta "${id}" básica não pode ser bloqueada`);
      }
    }
    if (r.type === "relic") for (const id of r.ids) check(content.relics[id]!.rarity !== "starter", `${where}: relíquia inicial "${id}" não pode ser bloqueada`);
  }
}

const MODIFIER_TYPES = [
  "maxHp", "gold", "potionSlots", "campfireHeal", "shopDiscount", "rareChance", "revive", "cardDamage", "cardBlock", "cardStatus",
  "relicAmount", "relicDraw", "firstAttackCombo", "firstPhaseDraw", "firstPotionPoison", "firstAllyGrowth", "firstSacrificeDraw", "combatBlock", "firstStatusBonus", "startCard", "heritage",
  "talent", "cardAppend", "relicSummon", "bloodDiscount", "cardCost", "conditionShift", "cardPerPoint", "combatStatus",
];

function validateModifier(content: Content, m: Modifier, where: string): void {
  check(MODIFIER_TYPES.includes(m.type), `${where}: modificador "${m.type}" desconhecido`);
  if ("amount" in m) check(typeof m.amount === "number" && m.amount > 0, `${where}: amount deve ser > 0`);
  switch (m.type) {
    case "maxHp": case "gold": case "potionSlots": case "combatBlock": check(isInt(m.amount), `${where}: amount deve ser inteiro`); break;
    case "campfireHeal": case "shopDiscount": case "rareChance": check(m.amount > 0 && m.amount < 1, `${where}: amount deve ficar entre 0 e 1`); break;
    case "revive": check(m.amount > 0 && m.amount <= 1, `${where}: revive deve ficar entre 0 e 1`); break;
    case "cardDamage": case "cardBlock": case "cardStatus":
      check(m.card in content.cards, `${where}: carta "${m.card}" não existe`);
      check(isInt(m.amount), `${where}: amount deve ser inteiro`);
      if (m.type === "cardStatus" && m.status !== undefined) check(m.status in STATUSES, `${where}: status "${m.status}" não existe`);
      break;
    case "relicAmount": case "relicDraw":
      check(m.relic in content.relics, `${where}: relíquia "${m.relic}" não existe`);
      check(isInt(m.amount), `${where}: amount deve ser inteiro`);
      if (m.type === "relicAmount" && m.effect !== undefined) check(typeof m.effect === "string", `${where}: effect inválido`);
      break;
    case "firstAttackCombo": case "firstPhaseDraw": case "firstPotionPoison": case "firstAllyGrowth": case "firstSacrificeDraw": check(isInt(m.amount), `${where}: amount deve ser inteiro`); break;
    case "firstStatusBonus":
      check(isInt(m.amount), `${where}: amount deve ser inteiro`);
      check((m.status === undefined) !== (m.element === undefined), `${where}: use status OU element`);
      if (m.status !== undefined) check(m.status in STATUSES, `${where}: status "${m.status}" não existe`);
      break;
    case "startCard":
      check(m.card in content.cards, `${where}: carta "${m.card}" não existe`);
      check(isInt(m.amount), `${where}: amount deve ser inteiro`);
      break;
    case "heritage":
      check(["common", "uncommon", "rare"].includes(m.rarity), `${where}: raridade inválida`);
      check(isInt(m.choices) && m.choices > 0, `${where}: choices deve ser inteiro > 0`);
      break;
    case "cardCost":
      check((m.card === undefined) !== (m.keyword === undefined), `${where}: cardCost usa card OU keyword`);
      if (m.card !== undefined) check(m.card in content.cards, `${where}: carta "${m.card}" não existe`);
      check(isInt(m.amount), `${where}: amount deve ser inteiro`);
      if (m.fase !== undefined) check(["crescente", "cheia", "minguante"].includes(m.fase), `${where}: fase inválida`);
      if (m.once !== undefined) check(m.once === "combat", `${where}: once inválido`);
      break;
    case "conditionShift":
      check(["combo", "instability", "hasStatus"].includes(m.condition), `${where}: condição inválida`);
      if (m.card !== undefined) check(m.card in content.cards, `${where}: carta "${m.card}" não existe`);
      if (m.condition === "hasStatus") check(m.status !== undefined && m.status in STATUSES, `${where}: conditionShift de status precisa de status válido`);
      check(isInt(m.amount), `${where}: amount deve ser inteiro`);
      break;
    case "cardPerPoint":
      check(m.card in content.cards, `${where}: carta "${m.card}" não existe`);
      check(isInt(m.amount), `${where}: amount deve ser inteiro`);
      break;
    case "combatStatus":
      check(m.status in STATUSES, `${where}: status "${m.status}" não existe`);
      check(isInt(m.amount), `${where}: amount deve ser inteiro`);
      break;
    case "talent":
      check(typeof m.id === "string" && m.id.length > 0, `${where}: talent precisa de id`);
      check(isInt(m.amount), `${where}: amount deve ser inteiro`);
      break;
    case "cardAppend":
      check(m.card in content.cards, `${where}: carta "${m.card}" não existe`);
      validateEffect(m.effect, `${where} (efeito anexado)`, "card");
      break;
    case "relicSummon":
      check(m.relic in content.relics, `${where}: relíquia "${m.relic}" não existe`);
      check(isInt(m.amount), `${where}: amount deve ser inteiro`);
      break;
    case "bloodDiscount": check(isInt(m.amount), `${where}: amount deve ser inteiro`); break;
  }
}

/** Árvores novas: cada talento com ramo cita um ramo que existe; o tronco tem talentos; cada ramo tem 1 talento no andar 1, 2 nos andares 2 a 6 e 1 no 7; os custos seguem o andar. */
function validateTrees(content: Content): void {
  const p = content.progression;
  for (const tree of p.trees ?? []) {
    const where = `árvore de ${tree.character}`;
    check(tree.character in content.characters, `${where}: personagem não existe`);
    check(tree.floorCosts.length === 7 && tree.floorCosts.every((c) => isInt(c) && c > 0), `${where}: floorCosts deve ter 7 custos inteiros > 0`);
    check(tree.branches.length === 3, `${where}: precisa de 3 ramos`);
    const mine = p.talents.filter((t) => t.character === tree.character);
    check(mine.every((t) => t.branch !== undefined && t.floor !== undefined && t.slot !== undefined), `${where}: todo talento precisa de branch, floor e slot`);
    check(mine.some((t) => t.branch === "tronco"), `${where}: o tronco não tem talentos`);
    for (const t of mine) {
      if (t.branch === "tronco") { check(t.floor === 0, `${where}: talento do tronco "${t.id}" deve ter floor 0`); continue; }
      check(tree.branches.some((b) => b.id === t.branch), `${where}: talento "${t.id}" cita o ramo "${t.branch}", que não existe`);
      check(isInt(t.floor) && t.floor! >= 1 && t.floor! <= 7, `${where}: talento "${t.id}" com andar inválido`);
      check(t.costs.length === 1 && t.costs[0] === tree.floorCosts[t.floor! - 1], `${where}: talento "${t.id}" deve custar ${tree.floorCosts[t.floor! - 1]} (o custo do andar ${t.floor})`);
    }
    for (const t of mine) {
      if (t.icon === undefined) continue;
      const esperado = t.floor === 7 ? `final_${t.branch}` : undefined;
      check(esperado !== undefined ? t.icon === esperado : /^simb_[a-z]+$/.test(t.icon), `${where}: ícone "${t.icon}" do talento "${t.id}" inválido${esperado ? ` (o andar 7 usa ${esperado})` : ""}`);
    }
    for (const b of tree.branches) {
      check(b.color === undefined || /^#[0-9a-f]{6}$/i.test(b.color), `${where}: a cor do ramo "${b.id}" deve ser hex (#rrggbb)`);
      for (let floor = 1; floor <= 7; floor++) {
        const nodes = mine.filter((t) => t.branch === b.id && t.floor === floor);
        const want = floor === 1 || floor === 7 ? 1 : 2;
        check(nodes.length === want, `${where}: o ramo "${b.id}" precisa de ${want} talento(s) no andar ${floor} (tem ${nodes.length})`);
        check(new Set(nodes.map((n) => n.slot)).size === nodes.length, `${where}: andar ${floor} do ramo "${b.id}" repete a posição`);
      }
    }
  }
  const comArvore = new Set((p.trees ?? []).map((t) => t.character));
  for (const t of p.talents) check(t.branch === undefined || comArvore.has(t.character), `talento ${t.id}: tem ramo, mas ${t.character} não tem árvore`);
}

function validateProgression(content: Content): void {
  const p = content.progression;
  for (const [k, v] of Object.entries(p.runXp)) check(typeof v === "number" && v >= 0, `progressão: runXp.${k} inválido`);
  check(Number.isInteger(p.runXp.round) && p.runXp.round >= 1, "progressão: runXp.round deve ser um inteiro >= 1");
  check(p.hpBonusCap >= 0 && p.hpBonusCap <= 1, "progressão: hpBonusCap deve ficar entre 0 e 1");
  check(p.levelXp.every((n, i) => isInt(n) && n > 0 && (i === 0 || n >= p.levelXp[i - 1]!)), "progressão: levelXp deve ser inteiros > 0 e não decrescentes");
  check(
    p.ascensionLevelCap === undefined || (p.ascensionLevelCap.length > 0 && p.ascensionLevelCap.every((n, i) => isInt(n) && n >= 0 && n <= p.levelXp.length && (i === 0 || n >= p.ascensionLevelCap![i - 1]!))),
    "progressão: ascensionLevelCap deve ser inteiros entre 0 e o nível máximo, não decrescentes por Ascensão",
  );
  check(p.talentPointCap === undefined || p.levelXp.length === p.talentPointCap, "progressão: levelXp deve ter uma entrada por nível até o teto de pontos (nível = pontos)");
  const ids = new Set<string>();
  const entry = (kind: string, def: { id: string; name: string; description: string; costs?: number[]; effects: Modifier[] }) => {
    const where = `${kind} ${def.id}`;
    check(!ids.has(`${kind}:${def.id}`), `${kind} duplicado: ${def.id}`);
    ids.add(`${kind}:${def.id}`);
    check(def.name && def.description, `${where}: precisa de name e description`);
    if (def.costs) check(def.costs.length > 0 && def.costs.every((c) => isInt(c) && c > 0), `${where}: costs deve ter inteiros > 0`);
    check(def.effects.length > 0, `${where}: sem efeitos`);
    for (const m of def.effects) validateModifier(content, m, where);
  };
  for (const t of p.talents) {
    check(t.character in content.characters, `talento ${t.id}: personagem "${t.character}" não existe`);
    entry("talento", t);
  }
  for (const w of p.workshop) entry("santuário", w);
  validateTrees(content);
}
