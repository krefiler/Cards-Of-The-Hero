import { readFileSync } from "node:fs";
import { brotliDecompressSync } from "node:zlib";

/** Lê o cmap de um .woff2 (a tabela cmap vem sem transformação dentro do fluxo brotli) e devolve os pontos de código cobertos. */
export function cobertura(arquivo: string): Set<number> {
  const b = readFileSync(arquivo);
  const numTables = b.readUInt16BE(12), totalCompressed = b.readUInt32BE(20);
  let off = 48;
  const tabelas: { tag: string; origLength: number }[] = [];
  const TAGS = ["cmap", "head", "hhea", "hmtx", "maxp", "name", "OS/2", "post", "cvt ", "fpgm", "glyf", "loca", "prep", "CFF ", "VORG", "EBDT", "EBLC", "gasp", "hdmx", "kern", "LTSH", "PCLT", "VDMX", "vhea", "vmtx", "BASE", "GDEF", "GPOS", "GSUB", "EBSC", "JSTF", "MATH", "CBDT", "CBLC", "COLR", "CPAL", "SVG ", "sbix", "acnt", "avar", "bdat", "bloc", "bsln", "cvar", "fdsc", "feat", "fmtx", "fvar", "gvar", "hsty", "just", "lcar", "mort", "morx", "opbd", "prop", "trak", "Zapf", "Silf", "Glat", "Gloc", "Feat", "Sill"];
  const base128 = (): number => { let v = 0; for (let i = 0; i < 5; i++) { const x = b[off++]!; v = v * 128 + (x & 127); if (!(x & 128)) break; } return v; };
  for (let i = 0; i < numTables; i++) {
    const flags = b[off++]!;
    const idx = flags & 63;
    const tag = idx === 63 ? b.toString("latin1", off, (off += 4)) : TAGS[idx]!;
    const origLength = base128();
    const transformado = tag === "glyf" || tag === "loca" ? (flags >> 6) === 0 : (flags >> 6) !== 0;
    if (transformado) base128();
    tabelas.push({ tag, origLength });
  }
  const dados = brotliDecompressSync(b.subarray(off, off + totalCompressed));
  let pos = 0;
  let cmap: Buffer | null = null;
  for (const t of tabelas) { if (t.tag === "cmap") cmap = dados.subarray(pos, pos + t.origLength) as Buffer; pos += t.origLength; }
  if (!cmap) throw new Error("sem cmap");
  const out = new Set<number>();
  const n = cmap.readUInt16BE(2);
  for (let i = 0; i < n; i++) {
    const o = cmap.readUInt32BE(4 + i * 8 + 4);
    const fmt = cmap.readUInt16BE(o);
    if (fmt === 4) {
      const seg = cmap.readUInt16BE(o + 6) / 2;
      for (let s = 0; s < seg; s++) {
        const fim = cmap.readUInt16BE(o + 14 + s * 2), ini = cmap.readUInt16BE(o + 16 + seg * 2 + s * 2);
        for (let c = ini; c <= fim && c !== 0xffff; c++) out.add(c);
      }
    } else if (fmt === 12) {
      const g = cmap.readUInt32BE(o + 12);
      for (let k = 0; k < g; k++) { const ini = cmap.readUInt32BE(o + 16 + k * 12), fim = cmap.readUInt32BE(o + 20 + k * 12); for (let c = ini; c <= fim; c++) out.add(c); }
    }
  }
  return out;
}

