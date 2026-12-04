// Interruptor temporário: com `liberacao.personagens` ligado, todos os heróis podem ser escolhidos, mesmo sem o marco de desbloqueio.
// Cartas, relíquias e eventos continuam seguindo os marcos. Para voltar às regras, ponha `personagens: false` (nada mais precisa mudar).
import { isCharacterUnlocked, type Content, type Profile } from "../engine";

/** `personagens: true` libera todos. Os testes das regras de bloqueio o desligam um instante. */
export const liberacao = { personagens: true };

/** O herói pode ser escolhido? (as regras de desbloqueio, a não ser que o interruptor acima esteja ligado) */
export function personagemLiberado(content: Content, profile: Profile, character: string): boolean {
  return liberacao.personagens || isCharacterUnlocked(content, profile, character);
}
