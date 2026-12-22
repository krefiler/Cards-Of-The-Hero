// Carrega imagens citadas no campo `sprite` dos dados. Se o arquivo não existir,
// `get` devolve null e a tela desenha o retângulo com o nome.

export class SpriteStore {
  private cache = new Map<string, HTMLImageElement | "failed">();

  /** O arquivo já tentou carregar e não existe (ou falhou). */
  falhou(path: string): boolean {
    return this.cache.get(path) === "failed";
  }

  get(path: string | undefined): HTMLImageElement | null {
    if (!path || typeof Image === "undefined") return null; // (sem DOM, como nos testes, não há imagem)
    const hit = this.cache.get(path);
    if (hit === "failed") return null;
    if (hit) return hit.complete && hit.naturalWidth > 0 ? hit : null;
    const img = new Image();
    img.onerror = () => this.cache.set(path, "failed");
    img.src = path;
    this.cache.set(path, img);
    return null;
  }
}
