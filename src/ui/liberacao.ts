// Interruptor: com `liberacao.personagens` ligado, todos os heróis podem ser escolhidos, mesmo sem o marco de desbloqueio.
// Desligado (o jogo de verdade), cada herói segue a sua ordem de liberação em data/unlocks.json. Os testes o ligam.
import { isCharacterUnlocked, type Content, type Profile } from "../engine";

/** `personagens: true` libera todos (só os testes). */
export const liberacao = { personagens: false };

/** O herói pode ser escolhido? (as regras de desbloqueio, a não ser que o interruptor acima esteja ligado) */
export function personagemLiberado(content: Content, profile: Profile, character: string): boolean {
  return liberacao.personagens || isCharacterUnlocked(content, profile, character);
}
