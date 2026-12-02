// Único lugar que lê os JSON. O motor recebe o conteúdo por parâmetro.
import cards from "../data/cards.json";
import enemies from "../data/enemies.json";
import characters from "../data/characters.json";
import encounters from "../data/encounters.json";
import potions from "../data/potions.json";
import run from "../data/run.json";
import { buildContent, type RawContent } from "./engine/content";

export const content = buildContent({
  cards, enemies, characters, encounters, potions, run,
} as unknown as RawContent);
