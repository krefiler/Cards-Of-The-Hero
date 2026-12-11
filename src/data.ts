// Único lugar que lê os JSON. O motor recebe o conteúdo por parâmetro.
import act1 from "../data/act1.json";
import act2 from "../data/act2.json";
import act3 from "../data/act3.json";
import allies from "../data/allies.json";
import ascension from "../data/ascension.json";
import cards from "../data/cards.json";
import characters from "../data/characters.json";
import encounters from "../data/encounters.json";
import enemies from "../data/enemies.json";
import events from "../data/events.json";
import lore from "../data/lore.json";
import potions from "../data/potions.json";
import progression from "../data/progression.json";
import reactions from "../data/reactions.json";
import relics from "../data/relics.json";
import run from "../data/run.json";
import unlocks from "../data/unlocks.json";
import { buildContent, type RawContent } from "./engine/content";
import type { Lore } from "./engine/lore";

/** Dados crus, antes de indexar e validar (útil para montar variações em testes e ferramentas). */
export const rawContent = {
  cards, enemies, characters, encounters, potions, relics, events, reactions, allies, acts: [act1, act2, act3], run, ascension, unlocks, progression,
} as unknown as RawContent;

export const content = buildContent(rawContent);

/** Textos da história (data/lore.json). */
export const loreData = lore as unknown as Lore;
