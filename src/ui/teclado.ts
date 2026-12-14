// Regras das teclas que chegam do navegador.
/** A tecla veio com Ctrl, Cmd ou Alt (menos AltGr), então não é texto digitado nem atalho do jogo. */
export function atalhoComModificador(e: Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "altKey"> & { getModifierState?(k: string): boolean }): boolean {
  if (e.getModifierState?.("AltGraph")) return false;
  if (e.ctrlKey && e.altKey) return false; // AltGr em navegadores que não informam AltGraph
  return e.ctrlKey || e.metaKey || e.altKey;
}
