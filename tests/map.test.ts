import { describe, expect, it } from "vitest";
import { MAX_LINKS, buildContent, generateMap, nextRooms, nodeAt, type ActMap, type MapNode, type RawContent } from "../src/engine";
import { content } from "../src/data";
import { testRaw } from "./helpers";

const act = content.acts[0]!;
const SEEDS = Array.from({ length: 400 }, (_, i) => i + 1);
const maps = SEEDS.map((s) => generateMap(content, 1, s));
const nodes = (m: ActMap) => m.floors.flat();

/** Todos os caminhos do andar 1 ao último, como listas de nós. */
function allPaths(m: ActMap): MapNode[][] {
  const out: MapNode[][] = [];
  const walk = (node: MapNode, acc: MapNode[]) => {
    const path = [...acc, node];
    if (node.next.length === 0) out.push(path);
    for (const j of node.next) walk(m.floors[node.floor]![j]!, path);
  };
  for (const n of m.floors[0]!) walk(n, []);
  return out;
}

describe("mapa: determinismo", () => {
  it("a mesma semente gera exatamente o mesmo mapa", () => {
    for (const seed of [1, 7, 42, 99999, 4294967295]) {
      expect(generateMap(content, 1, seed)).toEqual(generateMap(content, 1, seed));
    }
  });

  it("sementes diferentes geram mapas diferentes", () => {
    const distinct = new Set(maps.map((m) => JSON.stringify(m)));
    expect(distinct.size).toBeGreaterThan(390);
  });

  it("o mapa é JSON puro", () => {
    const m = maps[0]!;
    expect(JSON.parse(JSON.stringify(m))).toEqual(m);
  });
});

describe("mapa: estrutura", () => {
  it("tem 12 andares; os andares 1 a 11 têm de 2 a 4 salas e o 12 só o chefe", () => {
    for (const m of maps) {
      expect(m.floors).toHaveLength(12);
      m.floors.slice(0, 11).forEach((f) => {
        expect(f.length).toBeGreaterThanOrEqual(2);
        expect(f.length).toBeLessThanOrEqual(4);
      });
      expect(m.floors[11]).toHaveLength(1);
    }
  });

  it("os tamanhos variam entre as sementes (não é sempre o mesmo formato)", () => {
    const shapes = new Set(maps.map((m) => m.floors.map((f) => f.length).join("")));
    expect(shapes.size).toBeGreaterThan(50);
    const sizes = new Set(maps.flatMap((m) => m.floors.slice(0, 11).map((f) => f.length)));
    expect([...sizes].sort()).toEqual([2, 3, 4]);
  });

  it("cada nó sabe seu andar e posição", () => {
    for (const m of maps.slice(0, 50)) {
      m.floors.forEach((f, fi) => f.forEach((n, i) => expect([n.floor, n.index]).toEqual([fi + 1, i])));
    }
  });

  it("as ligações só avançam: sempre para o andar seguinte e para salas que existem", () => {
    for (const m of maps) {
      for (const n of nodes(m)) {
        if (n.floor === 12) {
          expect(n.next).toEqual([]);
          continue;
        }
        expect(n.next.length).toBeGreaterThan(0);
        const size = m.floors[n.floor]!.length;
        for (const j of n.next) {
          expect(Number.isInteger(j)).toBe(true);
          expect(j).toBeGreaterThanOrEqual(0);
          expect(j).toBeLessThan(size);
        }
        expect(new Set(n.next).size).toBe(n.next.length);
      }
    }
  });

  it("nenhuma sala tem mais de 3 ligações de entrada ou de saída (o chefe recebe de todas)", () => {
    for (const m of maps) {
      for (const f of m.floors.slice(0, 11)) for (const n of f) expect(n.next.length).toBeLessThanOrEqual(MAX_LINKS);
      for (let f = 1; f < 11; f++) {
        const into = new Array<number>(m.floors[f]!.length).fill(0);
        for (const n of m.floors[f - 1]!) n.next.forEach((j) => into[j]!++);
        for (const d of into) expect(d).toBeLessThanOrEqual(MAX_LINKS);
      }
    }
  });

  it("as ligações não se cruzam", () => {
    for (const m of maps) {
      for (let f = 0; f < 11; f++) {
        const edges = m.floors[f]!.flatMap((n) => n.next.map((j) => [n.index, j] as const));
        for (const [a, b] of edges) for (const [c, d] of edges) {
          if (a < c) expect(b).toBeLessThanOrEqual(d);
        }
      }
    }
  });
});

describe("mapa: todos os caminhos chegam ao chefe", () => {
  it("todo caminho a partir do andar 1 termina no chefe, passando por todos os andares", () => {
    for (const m of maps) {
      const paths = allPaths(m);
      expect(paths.length).toBeGreaterThan(0);
      for (const p of paths) {
        expect(p).toHaveLength(12);
        expect(p.map((n) => n.floor)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
        expect(p[11]!.type).toBe("boss");
      }
    }
  });

  it("toda sala é alcançável do andar 1 e leva ao chefe (nada de sala órfã ou beco sem saída)", () => {
    for (const m of maps) {
      const reached = new Set<string>();
      for (const p of allPaths(m)) p.forEach((n) => reached.add(`${n.floor}:${n.index}`));
      expect(reached.size).toBe(nodes(m).length);
    }
  });

  it("a navegação parte do andar 1 e segue as ligações até o chefe", () => {
    for (const m of maps.slice(0, 100)) {
      let pos = null as { floor: number; index: number } | null;
      let options = nextRooms(m, pos);
      expect(options).toBe(m.floors[0]);
      for (let step = 0; step < 12; step++) {
        expect(options.length).toBeGreaterThan(0);
        const pick = options[options.length - 1]!;
        pos = { floor: pick.floor, index: pick.index };
        options = nextRooms(m, pos);
      }
      expect(nodeAt(m, pos!).type).toBe("boss");
      expect(options).toEqual([]);
    }
  });
});

describe("mapa: regras de distribuição das salas", () => {
  it("andar 1 é sempre combate, o 11 é sempre fogueira e o 12 é o chefe", () => {
    for (const m of maps) {
      expect(m.floors[0]!.every((n) => n.type === "combat")).toBe(true);
      expect(m.floors[10]!.every((n) => n.type === "rest")).toBe(true);
      expect(m.floors[11]![0]!.type).toBe("boss");
    }
  });

  it("elites só do andar 5 em diante, e no máximo 2 por mapa", () => {
    const counts = new Set<number>();
    for (const m of maps) {
      const elites = nodes(m).filter((n) => n.type === "elite");
      expect(elites.length).toBeLessThanOrEqual(2);
      expect(elites.length).toBeGreaterThanOrEqual(1);
      for (const e of elites) {
        expect(e.floor).toBeGreaterThanOrEqual(5);
        expect(e.floor).toBeLessThanOrEqual(10);
      }
      counts.add(elites.length);
    }
    expect([...counts].sort()).toEqual([1, 2]); // as duas quantidades acontecem
  });

  it("pelo menos 2 fogueiras além da anterior ao chefe, entre os andares 3 e 9", () => {
    for (const m of maps) {
      const rests = nodes(m).filter((n) => n.type === "rest" && n.floor !== 11);
      expect(rests.length).toBeGreaterThanOrEqual(2);
      for (const r of rests) {
        expect(r.floor).toBeGreaterThanOrEqual(3);
        expect(r.floor).toBeLessThanOrEqual(9);
      }
    }
  });

  it("só existem os sete tipos de sala, e o chefe é único", () => {
    for (const m of maps) {
      for (const n of nodes(m)) expect(["combat", "elite", "rest", "shop", "event", "treasure", "boss"]).toContain(n.type);
      expect(nodes(m).filter((n) => n.type === "boss")).toHaveLength(1);
    }
  });

  it("há variedade: combates, elites e fogueiras aparecem em andares diferentes ao longo das sementes", () => {
    const floorsWith = (type: string) => new Set(maps.flatMap((m) => nodes(m).filter((n) => n.type === type).map((n) => n.floor)));
    expect([...floorsWith("elite")].sort((a, b) => a - b)).toEqual([5, 6, 7, 8, 9, 10]);
    expect([...floorsWith("rest")].sort((a, b) => a - b)).toEqual([3, 4, 5, 6, 7, 8, 9, 11]);
  });
});

describe("mapa: encontros", () => {
  it("combates dos andares 1 a 3 usam o grupo fácil; dos andares 4 a 10, o difícil", () => {
    for (const m of maps) {
      for (const n of nodes(m).filter((x) => x.type === "combat")) {
        expect(act.easy.includes(n.encounter!) || act.hard.includes(n.encounter!)).toBe(true);
        if (n.floor <= 3) expect(act.easy).toContain(n.encounter);
        else expect(act.hard).toContain(n.encounter);
      }
    }
  });

  it("elites vêm da lista de elites, o chefe é o Rei Ogro e a fogueira não tem encontro", () => {
    for (const m of maps) {
      for (const n of nodes(m)) {
        if (n.type === "elite") expect(act.elites).toContain(n.encounter);
        if (n.type === "boss") expect(n.encounter).toBe("rei-ogro");
        if (n.type === "rest") expect(n.encounter).toBeNull();
      }
    }
  });

  it("nunca repete o mesmo grupo em dois combates seguidos no mesmo caminho", () => {
    for (const m of maps) {
      for (const n of nodes(m)) {
        if (n.type !== "combat") continue;
        for (const j of n.next) {
          const next = m.floors[n.floor]![j]!;
          if (next.type === "combat") expect(next.encounter).not.toBe(n.encounter);
        }
      }
    }
  });

  it("os dois elites do mesmo mapa são diferentes", () => {
    for (const m of maps) {
      const ids = nodes(m).filter((n) => n.type === "elite").map((n) => n.encounter);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("todo encontro do mapa existe nos dados", () => {
    for (const m of maps.slice(0, 50)) {
      for (const n of nodes(m)) if (n.encounter) expect(content.encounters[n.encounter]).toBeDefined();
    }
  });
});

describe("mapa: validação dos dados do ato", () => {
  const bad = (fn: (r: RawContent) => void) => () => {
    const raw = JSON.parse(JSON.stringify(testRaw)) as RawContent;
    fn(raw);
    buildContent(raw);
  };

  it("aceita a configuração de teste", () => {
    expect(bad(() => undefined)).not.toThrow();
  });

  it("recusa encontros que não existem", () => {
    expect(bad((r) => { r.acts[0]!.boss = "nada"; })).toThrow(/nada/);
    expect(bad((r) => { r.acts[0]!.elites = ["nada"]; })).toThrow(/nada/);
    expect(bad((r) => { r.acts[0]!.easy = ["one", "two", "rand", "nada"]; })).toThrow(/nada/);
  });

  it("recusa grupos pequenos demais para nunca repetir o grupo", () => {
    expect(bad((r) => { r.acts[0]!.easy = ["one", "two", "rand"]; })).toThrow(/pelo menos 4/);
    expect(bad((r) => { r.acts[0]!.hard = ["one"]; })).toThrow(/pelo menos 4/);
  });

  it("recusa andares e faixas incoerentes", () => {
    expect(bad((r) => { r.acts[0]!.restFloor = 5; })).toThrow(/restFloor/);
    expect(bad((r) => { r.acts[0]!.restFloors = [3, 11]; })).toThrow(/restFloors/);
    expect(bad((r) => { r.acts[0]!.minRooms = 5; })).toThrow(/minRooms/);
    expect(bad((r) => { r.acts[0]!.hardFloors = [2, 10]; })).toThrow(/easy\/hard/);
    expect(bad((r) => { r.acts[0]!.campfireHeal = 0; })).toThrow(/campfireHeal/);
  });
});
