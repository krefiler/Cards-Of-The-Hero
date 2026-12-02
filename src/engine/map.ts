// Geração do mapa ramificado de um ato. Só depende da semente e dos dados do ato (`content.acts`).
import { createRng, nextInt, type RngState } from "./rng";
import type { ActConfig, Content } from "./types";

export type RoomType = "combat" | "elite" | "rest" | "shop" | "event" | "treasure" | "boss";

export interface MapNode {
  /** Andar de 1 a `floors` (o chefe fica no último). */
  floor: number;
  /** Posição da sala dentro do andar, da esquerda para a direita. */
  index: number;
  type: RoomType;
  /** Índices das salas do andar seguinte que esta sala alcança. */
  next: number[];
  /** Encontro de combate, elite ou chefe (null nas demais salas). */
  encounter: string | null;
}

export interface ActMap {
  /** `floors[0]` é o andar 1. */
  floors: MapNode[][];
}

export interface Position {
  floor: number;
  index: number;
}

export function nodeAt(map: ActMap, pos: Position): MapNode {
  return map.floors[pos.floor - 1]![pos.index]!;
}

/** Salas que o jogador pode escolher agora: o andar 1 (se ainda não começou) ou as ligações da sala atual. */
export function nextRooms(map: ActMap, position: Position | null): MapNode[] {
  if (position === null) return map.floors[0]!;
  const floor = map.floors[position.floor];
  if (!floor) return [];
  return nodeAt(map, position).next.map((i) => floor[i]!);
}

function pickDistinct<T>(rng: RngState, items: T[], count: number): T[] {
  const pool = items.slice();
  const out: T[] = [];
  while (out.length < count && pool.length > 0) out.push(...pool.splice(nextInt(rng, pool.length), 1));
  return out;
}

/** Máximo de ligações de entrada e de saída de uma sala (o chefe recebe de todas as fogueiras). */
export const MAX_LINKS = 3;

function monotonePath(rng: RngState, a: number, b: number, balanced: boolean): [number, number][] {
  const edges: [number, number][] = [[0, 0]];
  let i = 0, j = 0;
  while (i < a - 1 || j < b - 1) {
    const canI = i < a - 1, canJ = j < b - 1;
    // `balanced` avança sempre os dois lados que puder: é a rota de segurança, sem sorteio.
    const step = balanced ? (canI && canJ ? 2 : canI ? 0 : 1) : canI && canJ ? nextInt(rng, 3) : canI ? 0 : 1;
    if (step === 0 || step === 2) i++;
    if (step === 1 || step === 2) j++;
    edges.push([i, j]);
  }
  return edges;
}

function degreesOk(edges: [number, number][], a: number, b: number): boolean {
  const out = new Array<number>(a).fill(0);
  const into = new Array<number>(b).fill(0);
  for (const [i, j] of edges) { out[i]!++; into[j]!++; }
  return out.every((d) => d <= MAX_LINKS) && (b === 1 || into.every((d) => d <= MAX_LINKS));
}

/**
 * Liga dois andares de `a` e `b` salas com um caminho monotônico: começa em (0,0), termina em
 * (a-1,b-1) e a cada passo avança em um ou nos dois lados. Assim as ligações nunca se cruzam, só
 * avançam, e toda sala tem pelo menos uma ligação de entrada e uma de saída. Sorteia de novo
 * se alguma sala passar de `MAX_LINKS` ligações.
 */
function linkFloors(rng: RngState, a: number, b: number): [number, number][] {
  for (let attempt = 0; attempt < 50; attempt++) {
    const edges = monotonePath(rng, a, b, false);
    if (degreesOk(edges, a, b)) return edges;
  }
  return monotonePath(rng, a, b, true);
}

/** Gera o mapa do ato `actNumber` (1 a `content.acts.length`) com a semente dada. `extraElites` vem da Ascensão. */
export function generateMap(content: Content, actNumber: number, seed: number, extraElites = 0): ActMap {
  const act: ActConfig | undefined = content.acts[actNumber - 1];
  if (!act) throw new Error(`Ato ${actNumber} não existe`);
  const rng = createRng(seed);

  // 1. Tamanho de cada andar: 2 a 4 salas; o último andar é só o chefe.
  const sizes = Array.from({ length: act.floors }, (_, f) =>
    f === act.floors - 1 ? 1 : act.minRooms + nextInt(rng, act.maxRooms - act.minRooms + 1),
  );
  const floors: MapNode[][] = sizes.map((n, f) =>
    Array.from({ length: n }, (_, index) => ({
      floor: f + 1, index, type: "combat" as RoomType, next: [], encounter: null,
    })),
  );

  // 2. Ligações (só para o andar seguinte).
  const parents: number[][][] = floors.map((fl) => fl.map(() => []));
  for (let f = 0; f < act.floors - 1; f++) {
    for (const [i, j] of linkFloors(rng, sizes[f]!, sizes[f + 1]!)) {
      floors[f]![i]!.next.push(j);
      parents[f + 1]![j]!.push(i);
    }
  }

  // 3. Tipos de sala. Andar 1: combate; andar anterior ao chefe: fogueira; último: chefe.
  const all = floors.flat();
  const at = (floor: number) => floors[floor - 1]!;
  const lastFloor = act.floors;
  for (const n of at(act.restFloor)) n.type = "rest";
  at(lastFloor)[0]!.type = "boss";

  const eliteCandidates = all.filter((n) => n.floor >= act.eliteFromFloor && n.floor < act.restFloor);
  const eliteCount = act.maxElites === 0 ? 0 : 1 + nextInt(rng, act.maxElites) + extraElites;
  for (const n of pickDistinct(rng, eliteCandidates, eliteCount)) n.type = "elite";

  const restCandidates = all.filter(
    (n) => n.floor >= act.restFloors[0] && n.floor <= act.restFloors[1] && n.type === "combat",
  );
  const restCount = act.minRests + nextInt(rng, 2);
  for (const n of pickDistinct(rng, restCandidates, restCount)) n.type = "rest";

  // Lojas: a partir do andar `shops.fromFloor`, em salas que ainda são combate.
  const shopCandidates = all.filter(
    (n) => n.floor >= act.shops.fromFloor && n.floor < act.restFloor && n.type === "combat",
  );
  const shopCount = act.shops.min + nextInt(rng, act.shops.max - act.shops.min + 1);
  for (const n of pickDistinct(rng, shopCandidates, shopCount)) n.type = "shop";

  // Eventos (?) e tesouro: também em salas que ainda são combate, depois das lojas.
  const place = (rule: ActConfig["shops"], type: RoomType) => {
    const candidates = all.filter((n) => n.floor >= rule.fromFloor && n.floor < act.restFloor && n.type === "combat");
    const count = rule.min + nextInt(rng, rule.max - rule.min + 1);
    for (const n of pickDistinct(rng, candidates, count)) n.type = type;
  };
  place(act.eventRooms, "event");
  place(act.treasure, "treasure");

  // 4. Encontros: o grupo fácil/difícil depende do andar, e um combate nunca repete o grupo do combate anterior no caminho.
  const unusedElites = act.elites.slice();
  for (const floor of floors) {
    for (const node of floor) {
      if (node.type === "boss") node.encounter = act.boss;
      else if (node.type === "elite") {
        const pool = unusedElites.length > 0 ? unusedElites : act.elites;
        const pick = pool[nextInt(rng, pool.length)]!;
        node.encounter = pick;
        const k = unusedElites.indexOf(pick);
        if (k >= 0) unusedElites.splice(k, 1);
      } else if (node.type === "combat") {
        const pool = node.floor <= act.easyFloors[1] ? act.easy : act.hard;
        const before = parents[node.floor - 1]![node.index]!
          .map((p) => floors[node.floor - 2]![p]!)
          .filter((p) => p.type === "combat")
          .map((p) => p.encounter);
        const options = pool.filter((id) => !before.includes(id));
        // `validateAct` garante opções suficientes; o fallback só existiria com dados inválidos.
        const list = options.length > 0 ? options : pool;
        node.encounter = list[nextInt(rng, list.length)]!;
      }
    }
  }
  return { floors };
}
