// Hash estável do estado (para conferir que dois jogadores, ou duas execuções, chegaram ao mesmo ponto: base do co-op e dos testes de
// determinismo). Função pura: o estado é escrito em JSON com as chaves em ordem fixa (alfabética) e passa por um hash de 53 bits.

/** JSON canônico: objetos com as chaves em ordem alfabética, em qualquer profundidade. Valores `undefined` somem, como no JSON comum. */
export function jsonCanonico(valor: unknown): string {
  if (valor === null || typeof valor !== "object") return JSON.stringify(valor) ?? "null";
  if (Array.isArray(valor)) return `[${valor.map((v) => (v === undefined ? "null" : jsonCanonico(v))).join(",")}]`;
  const o = valor as Record<string, unknown>;
  const partes: string[] = [];
  for (const k of Object.keys(o).sort()) {
    if (o[k] === undefined) continue;
    partes.push(`${JSON.stringify(k)}:${jsonCanonico(o[k])}`);
  }
  return `{${partes.join(",")}}`;
}

/** cyrb53: hash de 53 bits, rápido e bem distribuído (não é criptográfico). */
function cyrb53(texto: string): number {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** Hash (14 dígitos hexadecimais) do estado: o mesmo estado dá sempre o mesmo texto, qualquer que seja a ordem das chaves. */
export function estadoHash(estado: unknown): string {
  return cyrb53(jsonCanonico(estado)).toString(16).padStart(14, "0");
}
