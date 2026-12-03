// Integridade dos saves e do perfil. O jogo roda no navegador do jogador, então nada aqui impede alguém decidido
// (quem lê o código e recalcula a assinatura): serve para barrar a edição casual dos dados guardados no navegador ou de um arquivo
// exportado (mudar a vida, o ouro, a Essência...) e para recusar estados impossíveis de alcançar jogando.
// Proteção de verdade contra trapaça exigiria um servidor validando as runs.

/** Segredo misturado à assinatura (só dificulta; está no código do jogo). */
const SALT = "cards-of-the-hero/2f9a1c7e";

/** Hash de 53 bits (cyrb53), rápido e síncrono. */
function hash53(text: string, seed: number): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** Assinatura do texto: muda se qualquer caractere mudar. */
export function sign(payload: string): string {
  return `${hash53(SALT + payload, 1).toString(36)}${hash53(payload + SALT, 7).toString(36)}`;
}

export function verify(payload: string, signature: unknown): boolean {
  return typeof signature === "string" && signature === sign(payload);
}
