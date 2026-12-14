// Conteúdo de teste: os dados reais do jogo mais dois inimigos "de treino" com ações previsíveis
// (os do protótipo inicial) e o Guerreiro com 80 de vida. Os testes de cartas usam estes inimigos
// porque dá para fixar a ação anunciada; os inimigos do Ato 1 têm testes próprios.
import { buildContent, type RawContent } from "../../src/engine";
import { rawContent } from "../../src/data";
import legacyEncounters from "./legacy-encounters.json";
import legacyEnemies from "./legacy-enemies.json";

// Sem a dificuldade base (run.enemyScale): os testes de cartas conferem o dano e a vida exatos dos inimigos de treino.
const { enemyScale: _base, ...runSemBase } = rawContent.run;

export const legacyRaw: RawContent = {
  ...rawContent,
  run: runSemBase,
  characters: rawContent.characters.map((c) => ({ ...c, maxHp: 80 })),
  enemies: [...rawContent.enemies, ...(legacyEnemies as unknown as RawContent["enemies"])],
  encounters: [...rawContent.encounters, ...legacyEncounters],
};

export const legacy = buildContent(legacyRaw);
