// Treliça da árvore de talentos: geometria dos sulcos, losangos e caminhos de luz.
import { describe, expect, it } from "vitest";
import { buyTalent, createProfile, talentsOf, treeOf } from "../src/engine";
import { content } from "../src/data";
import { talentLayout } from "../src/ui/layout";
import { chanfrar, comprimento, construirTrelica, pontoEm, pontosDoEixo, topoDoEixo } from "../src/ui/trelica";

const id = "mago";
const t = talentsOf(content, id);
const tree = treeOf(content, id)!;
const lay = talentLayout(t, tree.branches.map((b) => b.id));
const b0 = tree.branches[0]!.id;
const feitos = (ids: string[]) => {
  let p = { ...createProfile(), xp: { [id]: 1_000_000 } } as ReturnType<typeof createProfile>;
  for (const x of ids) p = buyTalent(content, p, id, x);
  return p;
};
const monta = (p: ReturnType<typeof createProfile>) => construirTrelica(content, p, id, lay.nodes, lay.columns);

describe("geometria", () => {
  it("o eixo tem 9 pontos subindo e o topo do eixo de cada andar", () => {
    const ys = pontosDoEixo();
    expect(ys.length).toBe(9);
    for (let i = 1; i < ys.length; i++) expect(ys[i]!).toBeLessThan(ys[i - 1]!);
    expect([topoDoEixo(1), topoDoEixo(2), topoDoEixo(6), topoDoEixo(7)]).toEqual([1, 2, 6, 8]);
  });
  it("chanfrar corta os cantos e mantém as pontas; pontoEm anda pela linha", () => {
    const l = chanfrar([{ x: 0, y: 0 }, { x: 0, y: 10 }, { x: 10, y: 10 }], 3);
    expect(l.length).toBe(4);
    expect(l[0]).toEqual({ x: 0, y: 0 });
    expect(l[3]).toEqual({ x: 10, y: 10 });
    expect(pontoEm([{ x: 0, y: 0 }, { x: 10, y: 0 }], 4)).toEqual({ x: 4, y: 0 });
    expect(comprimento([{ x: 0, y: 0 }, { x: 3, y: 4 }])).toBe(5);
  });
});

describe("estado da treliça", () => {
  const tronco = t.filter((x) => x.floor === 0).map((x) => x.id);
  const f1 = t.find((x) => x.branch === b0 && x.floor === 1)!;
  const [f2a, f2b] = t.filter((x) => x.branch === b0 && x.floor === 2);

  it("sem nada aprendido nada acende; os 6 cruzamentos de cada coluna existem", () => {
    const tr = monta(createProfile());
    expect(tr.pecas.some((p) => p.estado === "aprendido")).toBe(false);
    expect(tr.fluxos.length).toBe(0);
    expect(tr.losangos.length).toBe(18);
    expect(tr.pecas.filter((p) => p.estado === "disponivel").length).toBe(3); // só o trecho do eixo até cada andar 1 (disponível)
  });
  it("com o tronco e o andar 2 aprendido: o eixo acende até o cruzamento, a diagonal do escolhido acende e há fluxo", () => {
    const tr = monta(feitos([...tronco, f1.id, f2a!.id]));
    const ys = pontosDoEixo();
    const x = lay.columns[0]!;
    const eixoAceso = tr.pecas.filter((p) => p.estado === "aprendido" && p.pts.length === 2 && p.pts[0]!.x === x && p.pts[1]!.x === x);
    expect(Math.min(...eixoAceso.map((p) => p.pts[1]!.y))).toBe(ys[2]); // do andar 1 ao cruzamento sob o andar 2
    expect(tr.losangos.filter((l) => l.estado === "aprendido" && l.x === x).length).toBe(1);
    expect(tr.fluxos.length).toBeGreaterThanOrEqual(2); // o caminho do tronco e a diagonal
    expect(tr.faiscas.length).toBe(1);
  });
  it("o trecho até o próximo a aprender fica 'disponivel' (sem fluxo) e a alternativa descartada não acende", () => {
    const p = feitos([...tronco, f1.id, f2a!.id]);
    const tr = monta(p);
    expect(tr.pecas.some((q) => q.estado === "disponivel")).toBe(true);
    const nb = lay.nodes[t.findIndex((x) => x.id === f2b!.id)]!;
    const cb = { x: nb.x + nb.w / 2, y: nb.y + nb.h / 2 };
    expect(tr.pecas.filter((q) => q.estado !== "apagado" && q.pts[0]!.x === cb.x && q.pts[0]!.y === cb.y).length).toBe(0);
  });
  it("a assinatura muda quando algo novo é aprendido (chave do cache)", () => {
    const a = monta(feitos(tronco)).assinatura;
    const b = monta(feitos([...tronco, f1.id])).assinatura;
    expect(a).not.toBe(b);
    expect(monta(feitos(tronco)).assinatura).toBe(a);
  });

  it("só o andar 1 aprendido, sem ponto no tronco: junção do tronco até o andar 1 acesa na cor do ramo, com fluxo", () => {
    const tr = monta(feitos([f1.id]));
    const cor = tree.branches[0]!.color!;
    const x = lay.columns[0]!;
    const sobe = tr.pecas.filter((p) => p.estado === "aprendido" && p.cor === cor && p.pts[0]!.y === pontosDoEixo()[0] && Math.abs(p.pts[p.pts.length - 1]!.x - x) < 1e-9);
    expect(sobe.length).toBe(1);
    expect(sobe[0]!.pts[sobe[0]!.pts.length - 1]!.y).toBe(pontosDoEixo()[1]);
    expect(tr.fluxos.some((f) => f.cor === cor)).toBe(true);
    // o tronco sem ponto não acende
    expect(tr.pecas.some((p) => p.estado === "aprendido" && p.cor !== cor)).toBe(false);
  });
});
