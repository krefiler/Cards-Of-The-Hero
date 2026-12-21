// Área de clique dos inimigos: o corpo visível (com 8 px de folga), mais a barra de vida e o selo de intenção do mesmo inimigo.
import { describe, expect, it } from "vitest";
import { legacy } from "./fixtures/legacy";
import { Game } from "../src/ui/game";
import { SPRITES_INIMIGOS } from "../src/render/catalogo";
import { FOLGA_DO_CLIQUE, barraDoInimigoRect, enemyHit, enemyPlace, enemyRect, inside, intentRect } from "../src/ui/layout";

describe("área de clique do inimigo", () => {
  it("cobre o corpo visível medido na folha (espelhado), o topo e os pés, mesmo com o corpo fora do centro do quadro", () => {
    for (const [id, a] of Object.entries(SPRITES_INIMIGOS)) {
      const p = enemyPlace(0, 1), { corpo } = enemyHit(0, 1, id);
      const [esq, dir] = a.corpoPx!; // a folha olha para a direita; na tela é espelhada: a ponta da direita da folha fica à esquerda
      const k = (a.escalaDesenho ?? 2) * a.escala / 2;
      expect(corpo.x, id).toBeLessThanOrEqual(p.cx - dir * k);
      expect(corpo.x + corpo.w, id).toBeGreaterThanOrEqual(p.cx + esq * k);
      const r = enemyRect(0, 1, id);
      expect(corpo.y, id).toBeLessThanOrEqual(r.y - FOLGA_DO_CLIQUE + 0.001);
      expect(corpo.y + corpo.h, id).toBeGreaterThanOrEqual(r.y + r.h + FOLGA_DO_CLIQUE - 0.001);
    }
  });

  it("a caixa do corpo fica centrada no corpo visível, não no centro do quadro (aranha: corpo 30 px para um lado)", () => {
    const p = enemyPlace(0, 1), r = enemyRect(0, 1, "aranha");
    const [esq, dir] = SPRITES_INIMIGOS["aranha"]!.corpoPx!;
    expect(r.x + r.w / 2).toBeCloseTo(p.cx + (esq - dir) / 4 * 1, 0); // espelhado: o lado mais comprido (direita da folha) vai para a esquerda
    expect(r.x + r.w / 2).not.toBeCloseTo(p.cx, 0);
  });

  it("a barra de vida e o selo de intenção do inimigo também valem, acima da cabeça", () => {
    for (const n of [1, 2, 4]) for (let i = 0; i < n; i++) {
      const { extras } = enemyHit(i, n, "goblin");
      expect(extras).toEqual([barraDoInimigoRect(i, n), intentRect(i, n, "goblin")]);
      const c = enemyPlace(i, n).cx;
      for (const r of extras) expect(inside(r, c, r.y + r.h / 2), `${i}/${n}`).toBe(true);
    }
  });

  it("no jogo: o ponteiro acha o inimigo no corpo, na barra e no selo; fora disso, nada", () => {
    const g = new Game(legacy, { seed: 4, character: "guerreiro", encounter: "dupla-de-goblins" }, () => 1);
    g.update(100_000);
    const ids = g.idsDosInimigos();
    for (const i of [0, 1]) {
      const { corpo, extras } = enemyHit(i, 2, g.state.enemies[i]!.defId, ids);
      for (const [x, y] of [[corpo.x + 1, corpo.y + corpo.h / 2], [corpo.x + corpo.w - 1, corpo.y + corpo.h - 1], [extras[0]!.x + 1, extras[0]!.y + 1], [extras[1]!.x + extras[1]!.w - 1, extras[1]!.y + 1]] as const) {
        g.pointerMove(x, y);
        expect(g.hoverEnemy, `inimigo ${i} em ${x},${y}`).toBe(i);
      }
    }
    g.pointerMove(5, 5);
    expect(g.hoverEnemy).toBe(-1);
  });

  it("onde as áreas se sobrepõem, a da frente tem prioridade; o corpo vale mais que a barra de outro", () => {
    const g = new Game(legacy, { seed: 4, character: "guerreiro", encounter: "dupla-de-goblins" }, () => 1);
    g.update(100_000);
    // Dois inimigos de goblin lado a lado: o ponto no meio do corpo de um nunca vira o outro.
    const ids = g.idsDosInimigos();
    const a = enemyHit(0, 2, g.state.enemies[0]!.defId, ids).corpo, b = enemyHit(1, 2, g.state.enemies[1]!.defId, ids).corpo;
    g.pointerMove(a.x + a.w / 2, a.y + a.h / 2);
    expect(g.hoverEnemy).toBe(0);
    g.pointerMove(b.x + b.w / 2, b.y + b.h / 2);
    expect(g.hoverEnemy).toBe(1);
  });
});
