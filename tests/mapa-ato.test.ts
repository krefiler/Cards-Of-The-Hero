import { afterEach, describe, expect, it } from "vitest";
import { AFASTAMENTO_DO_PROP, MEIA_ESTRADA, TIPOS_DE_PROP, TAMANHO_DO_PROP, amostrarCurva, caixaDoProp, pedrasDaTrilha, pegadasDaTrilha, pontoDaCurva, propsDoMapa, variacoesDeCombate, type SalaDoMapa, type Caixa, type Ponto } from "../src/render/mapa-ato";
import { MARCO, definirMapaNovo, mapNodeAt, nodeCenter, nodeRect, nodeTrilha, tamanhoDoChefe } from "../src/ui/layout";

const a: Ponto = { x: 40, y: 100 }, b: Ponto = { x: 94, y: 160 };

describe("mapa novo: trilhas carimbadas", () => {
  it("o carimbo anda ao longo da curva com espaçamento de 5 a 6,5 unidades (10-13 px)", () => {
    const pts = amostrarCurva(a, b, (i) => 5 + (i % 2) * 1.5);
    expect(pts.length).toBeGreaterThan(8);
    const d = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i]!.x, p.y - pts[i]!.y));
    expect(Math.min(...d)).toBeGreaterThan(4); expect(Math.max(...d)).toBeLessThan(7.5);
  });

  it("as pedras vêm da semente (mesmo mapa, mesma estrada), usam as 8 peças, giram pouco e ficam perto da curva, mais no centro", () => {
    const p1 = pedrasDaTrilha(3, 42, a, b), p2 = pedrasDaTrilha(3, 42, a, b), p3 = pedrasDaTrilha(3, 43, a, b);
    expect(p1).toEqual(p2); expect(p1).not.toEqual(p3);
    expect(new Set(p1.map((p) => p.tipo)).size).toBe(8);
    expect(Math.max(...p1.map((p) => Math.abs(p.rot)))).toBeLessThanOrEqual(Math.PI / 6 + 1e-9);
    const curva = Array.from({ length: 200 }, (_, k) => pontoDaCurva(a, b, k / 199));
    const dist = (p: Ponto) => Math.min(...curva.map((c) => Math.hypot(c.x - p.x, c.y - p.y)));
    const ds = p1.map(dist);
    expect(Math.max(...ds)).toBeLessThan(MEIA_ESTRADA + 4);
    expect(ds.filter((d) => d < MEIA_ESTRADA / 2).length).toBeGreaterThan(ds.length / 2); // densidade maior no centro
  });

  it("as pegadas alternam pegada_1 e pegada_2 ao longo do caminho", () => {
    const g = pegadasDaTrilha(1, 7, a, b);
    expect(g.length).toBeGreaterThan(6);
    expect(g.slice(0, 6).map((p) => p.tipo)).toEqual([1, 2, 1, 2, 1, 2]);
  });
});

describe("mapa novo: props", () => {
  const area: Caixa = { x: 2, y: 62, w: 700, h: 165 };
  const proibidas: Caixa[] = [{ x: 30, y: 80, w: 40, h: 60 }, { x: 300, y: 120, w: 40, h: 60 }];
  const trilha: Ponto[] = Array.from({ length: 80 }, (_, k) => pontoDaCurva(a, { x: 300, y: 150 }, k / 79));

  it("15 a 25 props por mapa, só dentro da área, fora dos marcos e da estrada, sem se cruzar, ordenados por y", () => {
    for (const semente of [1, 2, 3, 99]) {
      const props = propsDoMapa(semente, 2, area, proibidas, trilha);
      expect(props.length).toBeGreaterThanOrEqual(15); expect(props.length).toBeLessThanOrEqual(25);
      props.forEach((p, i) => {
        const c = caixaDoProp(p, 2);
        expect(c.x).toBeGreaterThanOrEqual(area.x - 1e-6); expect(c.x + c.w).toBeLessThanOrEqual(area.x + area.w + 1e-6);
        expect(c.y).toBeGreaterThanOrEqual(area.y - 1e-6); expect(c.y + c.h).toBeLessThanOrEqual(area.y + area.h + 1e-6);
        for (const r of proibidas) expect(c.x < r.x + r.w && c.x + c.w > r.x && c.y < r.y + r.h && c.y + c.h > r.y).toBe(false);
        expect(trilha.some((t) => t.x > c.x && t.x < c.x + c.w && t.y > c.y && t.y < c.y + c.h)).toBe(false);
        if (i > 0) expect(p.y).toBeGreaterThanOrEqual(props[i - 1]!.y);
      });
    }
    expect(propsDoMapa(5, 2, area, proibidas, trilha)).toEqual(propsDoMapa(5, 2, area, proibidas, trilha));
  });
});

describe("mapa novo: marcos na tela", () => {
  afterEach(() => definirMapaNovo(false));

  it("o marco tem o pé abaixo da sala e a trilha encosta na base; o chefe é maior; o clique acerta o marco", () => {
    definirMapaNovo(true);
    const c = nodeCenter(3, 1, 3);
    const r = nodeRect(3, 1, 3);
    expect(r.w).toBe(MARCO.lado);
    expect(r.y + r.h).toBe(c.y + MARCO.peDy); // o pé do marco
    expect(nodeTrilha(c).y).toBeLessThan(r.y + r.h); expect(nodeTrilha(c).y).toBeGreaterThan(r.y);
    expect(tamanhoDoChefe()).toBe(MARCO.chefe);
    expect(mapNodeAt([4, 3, 3], c.x, c.y)).toEqual({ floor: 3, index: 1 }) ;
    definirMapaNovo(false);
    expect(nodeRect(3, 1, 3).w).toBe(24); // o mapa de antes continua para os atos sem as peças
    expect(tamanhoDoChefe()).toBe(48);
  });

  it("o marco é 1,5x (64 px da arte = 48 unidades) e nenhum prop é maior que um marco", () => {
    expect(MARCO.lado).toBe(48);
    expect(MARCO.chefe).toBe(96);
    for (const t of TIPOS_DE_PROP) { const [w, h] = TAMANHO_DO_PROP[t]; expect(w / 2).toBeLessThanOrEqual(MARCO.lado); expect(h / 2).toBeLessThanOrEqual(MARCO.lado); }
  });

  it("props respeitam o afastamento de uma sala (a caixa proibida já vem engordada)", () => {
    const sala: Caixa = { x: 100 - AFASTAMENTO_DO_PROP, y: 100 - AFASTAMENTO_DO_PROP, w: 48 + 2 * AFASTAMENTO_DO_PROP, h: 48 + 2 * AFASTAMENTO_DO_PROP };
    const area: Caixa = { x: 0, y: 60, w: 300, h: 160 };
    for (const p of propsDoMapa(11, 2, area, [sala], [])) {
      const c = caixaDoProp(p, 2);
      const dx = Math.max(100 - (c.x + c.w), c.x - 148, 0), dy = Math.max(100 - (c.y + c.h), c.y - 148, 0);
      expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(AFASTAMENTO_DO_PROP);
    }
  });

  it("variações de combate: determinísticas, 1 a 3, e sem repetir em vizinhas quando dá", () => {
    const salas: SalaDoMapa[][] = [
      [{ floor: 1, index: 0, type: "combat", next: [0] }, { floor: 1, index: 1, type: "combat", next: [1] }, { floor: 1, index: 2, type: "shop", next: [1] }],
      [{ floor: 2, index: 0, type: "combat", next: [0] }, { floor: 2, index: 1, type: "combat", next: [0] }],
      [{ floor: 3, index: 0, type: "combat", next: [] }],
    ];
    for (let semente = 1; semente <= 40; semente++) {
      const v = variacoesDeCombate(salas, semente);
      expect(variacoesDeCombate(salas, semente)).toEqual(v);
      expect(v.has("1:2")).toBe(false); // só combate varia
      for (const x of v.values()) expect([1, 2, 3]).toContain(x);
      expect(v.get("1:0")).not.toBe(v.get("1:1")); // mesmo andar
      expect(v.get("1:0")).not.toBe(v.get("2:0")); // ligadas
      expect(v.get("2:0")).not.toBe(v.get("2:1"));
      expect(v.get("2:0")).not.toBe(v.get("3:0"));
    }
    const usadas = new Set<number>();
    for (let semente = 1; semente <= 40; semente++) for (const x of variacoesDeCombate(salas, semente).values()) usadas.add(x);
    expect(usadas.size).toBe(3);
  });
});
