// Cada ramo da árvore é liberado de baixo para cima: o progresso num ramo não libera andares de outro ramo; sem limite de ramos, só os pontos limitam.
import { describe, expect, it } from "vitest";
import { content as C } from "../src/data";
import {
  buyTalent, createProfile, restoreProfile, serializeProfile, talentPoints, talentState, talentsOf, treeBlock, treeOf, treeViolation, type Profile,
} from "../src/engine";

const HEROIS = C.progression.trees!.map((t) => t.character);
const xpMax = C.progression.levelXp.reduce((a, b) => a + b, 0);
const noMaximo = (heroi: string): Profile => { const p = createProfile(); p.xp[heroi] = xpMax; return p; };
const doRamo = (heroi: string, ramo: string, andar: number, slot = 0) =>
  talentsOf(C, heroi).find((t) => t.branch === ramo && t.floor === andar && (t.slot ?? 0) === slot)!;
const ramos = (heroi: string) => treeOf(C, heroi)!.branches.map((b) => b.id);
const comprar = (p: Profile, heroi: string, ramo: string, andar: number) => buyTalent(C, p, heroi, doRamo(heroi, ramo, andar).id);
/** Pode ser comprado pelas regras da árvore e a tela mostra como disponível. */
const livre = (p: Profile, heroi: string, id: string) => {
  const t = talentsOf(C, heroi).find((x) => x.id === id)!;
  return treeBlock(C, p, heroi, t) === null && talentState(C, p, heroi, t) === "available";
};

describe("árvore liberada de baixo para cima", () => {
  it("Assassino: depois de Corte Firme e Lâmina Suja (Sangria), nenhum talento acima do andar 1 de Sombra ou Lâminas fica liberado", () => {
    const H = "assassino";
    let p = noMaximo(H);
    p = buyTalent(C, p, H, "as-corte-firme");
    p = buyTalent(C, p, H, "as-lamina-suja");
    const liberados = talentsOf(C, H).filter((t) => t.branch !== "sangria" && t.branch !== "tronco" && (t.floor ?? 0) > 1 && livre(p, H, t.id));
    expect(liberados.map((t) => t.name)).toEqual([]);
    // a Sangria continua subindo só pelo andar seguinte
    expect(livre(p, H, doRamo(H, "sangria", 3).id)).toBe(true);
    expect(livre(p, H, doRamo(H, "sangria", 4).id)).toBe(false);
    // o andar 1 dos outros ramos continua liberado
    expect(livre(p, H, doRamo(H, "sombra", 1).id)).toBe(true);
    expect(() => buyTalent(C, p, H, doRamo(H, "sombra", 5).id)).toThrow(/andar 4/);
  });

  it.each(HEROIS)("%s: do zero, só o tronco e o andar 1 de cada ramo ficam liberados", (H) => {
    const p = noMaximo(H);
    for (const t of talentsOf(C, H)) {
      const base = t.branch === "tronco" || t.floor === 1;
      expect(livre(p, H, t.id), `${H} ${t.id}`).toBe(base);
    }
  });

  it.each(HEROIS)("%s: comprar num ramo nunca libera andar acima do 1 em outro ramo, e cada ramo só sobe um andar por vez", (H) => {
    for (const principal of ramos(H)) {
      let p = noMaximo(H);
      for (let f = 1; f <= 7; f++) {
        p = comprar(p, H, principal, f);
        for (const outro of ramos(H).filter((b) => b !== principal)) {
          for (const t of talentsOf(C, H).filter((x) => x.branch === outro && (x.floor ?? 0) > 1)) {
            expect(livre(p, H, t.id), `${H}: ${principal} até ${f} liberou ${t.id}`).toBe(false);
          }
        }
        for (const t of talentsOf(C, H).filter((x) => x.branch === principal && (x.floor ?? 0) > f + 1)) {
          expect(livre(p, H, t.id), `${H}: ${principal} até ${f} liberou ${t.id}`).toBe(false);
        }
      }
      // com o ramo completo, os outros ramos começam pelo andar 1
      for (const outro of ramos(H).filter((b) => b !== principal)) {
        expect(livre(p, H, doRamo(H, outro, 1).id), `${H}: ${outro} 1`).toBe(true);
      }
    }
  });

  it.each(HEROIS)("%s: dá para subir os 3 ramos, cada um de baixo para cima, até acabarem os pontos", (H) => {
    const rs = ramos(H);
    let p = noMaximo(H);
    for (let f = 1; f <= 3; f++) for (const r of rs) {
      expect(livre(p, H, doRamo(H, r, f).id), `${H} ${r} ${f}`).toBe(true);
      for (const t of talentsOf(C, H).filter((x) => x.branch === r && (x.floor ?? 0) > f)) expect(livre(p, H, t.id), `${H} ${t.id}`).toBe(false);
      p = comprar(p, H, r, f);
    }
    expect(treeViolation(C, p, H)).toBeNull();
    // andares 1 a 3 dos 3 ramos custam 3 × 5 = 15, mais o tronco
    expect(talentPoints(C, p, H).spent).toBe(15);
  });

  it.each(HEROIS)("%s: os dados põem cada talento num ramo da árvore, com andares 1 a 7 completos", (H) => {
    const ids = new Set(["tronco", ...ramos(H)]);
    for (const t of talentsOf(C, H)) {
      expect(ids.has(t.branch ?? ""), `${t.id} ramo ${t.branch}`).toBe(true);
      expect(t.branch === "tronco" ? t.floor === 0 : (t.floor ?? 0) >= 1 && (t.floor ?? 0) <= 7, `${t.id} andar ${t.floor}`).toBe(true);
    }
    for (const b of ramos(H)) for (let f = 1; f <= 7; f++) {
      expect(talentsOf(C, H).filter((t) => t.branch === b && t.floor === f).length, `${H} ${b} ${f}`).toBe(f === 1 || f === 7 ? 1 : 2);
    }
  });

  it("perfil salvo com um suporte de andar alto (regra antiga) continua carregando", () => {
    const H = "guerreiro";
    const [a, b] = ramos(H);
    const p = noMaximo(H);
    p.talents[H] = { [doRamo(H, a!, 1).id]: 1, [doRamo(H, a!, 2).id]: 1, [doRamo(H, b!, 5).id]: 1 };
    expect(treeViolation(C, p, H)).toBeNull();
    const r = restoreProfile(serializeProfile(p), C);
    expect(r.ok).toBe(true);
  });

  it.each(HEROIS)("%s: saves antigos (ramo completo + suporte, suporte de andar alto) e um espalhamento por 3 ramos carregam com os talentos", (H) => {
    const [a, b, c] = ramos(H);
    const casos: Record<string, number>[] = [
      // a671638: ramo completo + até 2 suportes de baixo para cima num só outro ramo
      Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((f) => [doRamo(H, a!, f).id, 1]).concat([[doRamo(H, b!, 1).id, 1], [doRamo(H, b!, 2).id, 1]])),
      // regra antiga: 1 suporte de andar alto sem o andar anterior
      { [doRamo(H, a!, 1).id]: 1, [doRamo(H, a!, 2).id]: 1, [doRamo(H, a!, 3).id]: 1, [doRamo(H, b!, 5).id]: 1 },
      // regra nova: andares 1 a 3 dos 3 ramos
      Object.fromEntries([a!, b!, c!].flatMap((r) => [1, 2, 3].map((f) => [doRamo(H, r, f).id, 1]))),
    ];
    for (const caso of casos) {
      const p = noMaximo(H);
      p.arvores = [H];
      p.talents[H] = caso;
      expect(treeViolation(C, p, H), H).toBeNull();
      const r = restoreProfile(serializeProfile(p), C);
      expect(r.ok, H).toBe(true);
      if (r.ok) expect(r.profile.talents[H], H).toEqual(caso);
    }
  });
});
