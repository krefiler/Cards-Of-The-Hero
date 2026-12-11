// Lore: textos da história (data/lore.json) e as regras de escolha deles. Só leitura de dados: nada aqui mexe no combate.
import type { Profile } from "./profile";

export type Falante = "chefe" | "heroi";
export type Fala = [Falante, string];

export interface LoreCapitulo { id: number; nome: string; ascensaoMin: number }
export interface LoreHeroi { nome: string; titulo: string; frase: string }
export interface LoreChefe {
  nome: string;
  /** capítulo → ("padrao" ou id do herói) → falas em sequência. */
  falas: Record<string, Record<string, Fala[]>>;
}
export interface Lore {
  versao: number;
  mundo: { reino: string; dragao: string; linhaFinalEpilogo: string };
  capitulos: LoreCapitulo[];
  herois: Record<string, LoreHeroi>;
  chefes: Record<string, LoreChefe>;
  /** capítulo → id do herói → texto. */
  epilogos: Record<string, Record<string, string>>;
}

/** Os chefes que falam antes da luta, e o chefe cuja derrota abre o epílogo. */
export const CHEFES_COM_FALA = ["rei-ogro", "senhor-da-cripta", "dragao-do-cume"] as const;
export const CHEFE_FINAL = "dragao-do-cume";

/** Capítulo da run: o maior com `ascensaoMin` <= Ascensão da run (o primeiro, se nenhum serve). */
export function capituloDaRun(lore: Lore, ascensao: number): LoreCapitulo {
  const ordenados = [...lore.capitulos].sort((a, b) => a.ascensaoMin - b.ascensaoMin || a.id - b.id);
  let escolhido = ordenados[0]!;
  for (const c of ordenados) if (c.ascensaoMin <= ascensao) escolhido = c;
  return escolhido;
}

/** "Nome, título" do herói (sem vírgula quando não há título); null se a lore não tem o herói. */
export function nomeDoHeroi(lore: Lore, heroi: string): string | null {
  const h = lore.herois[heroi];
  if (!h) return null;
  return h.titulo ? `${h.nome}, ${h.titulo}` : h.nome;
}

/**
 * As falas de um chefe antes da luta: a variante do herói no capítulo, senão o "padrao" do capítulo; se o capítulo não tem nada,
 * o capítulo anterior (até o 1). Vazio se o chefe não tem fala nenhuma.
 */
export function falasDoChefe(lore: Lore, chefe: string, capitulo: number, heroi: string): Fala[] {
  const falas = lore.chefes[chefe]?.falas;
  if (!falas) return [];
  for (let c = capitulo; c >= 1; c--) {
    const doCapitulo = falas[String(c)];
    const achou = doCapitulo?.[heroi] ?? doCapitulo?.["padrao"];
    if (achou && achou.length > 0) return achou;
  }
  return [];
}

/** O epílogo do herói no capítulo, ou o do capítulo anterior (até o 1); null se não existe. */
export function epilogoDoHeroi(lore: Lore, capitulo: number, heroi: string): { capitulo: number; texto: string } | null {
  for (let c = capitulo; c >= 1; c--) {
    const texto = lore.epilogos[String(c)]?.[heroi];
    if (texto) return { capitulo: c, texto };
  }
  return null;
}

// ---------- O que o perfil guarda ----------

/** O perfil com o epílogo (capítulo + herói) marcado como visto (não altera o original). */
export function comEpilogoVisto(profile: Profile, heroi: string, capitulo: number): Profile {
  const vistos = profile.epilogosVistos ?? {};
  if (vistos[heroi]?.includes(capitulo)) return profile;
  return { ...profile, epilogosVistos: { ...vistos, [heroi]: [...(vistos[heroi] ?? []), capitulo].sort((a, b) => a - b) } };
}

/** Capítulos de epílogo já vistos por um herói. */
export function epilogosVistos(profile: Profile, heroi: string): number[] {
  return profile.epilogosVistos?.[heroi] ?? [];
}

/** O perfil com o evento de prenúncio marcado como visto (não altera o original). */
export function comEventoVisto(profile: Profile, eventoId: string): Profile {
  if (profile.eventosVistos?.includes(eventoId)) return profile;
  return { ...profile, eventosVistos: [...(profile.eventosVistos ?? []), eventoId] };
}

/** O perfil com +1 vitória contra cada monstro de `defIds` (um id repetido conta uma vez por aparição). */
export function comMonstrosDerrotados(profile: Profile, defIds: string[]): Profile {
  if (defIds.length === 0) return profile;
  const bestiario = { ...(profile.bestiario ?? {}) };
  for (const id of defIds) bestiario[id] = (bestiario[id] ?? 0) + 1;
  return { ...profile, bestiario };
}
