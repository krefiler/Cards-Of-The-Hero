import { describe, expect, it } from "vitest";
import { BARRA_INIMIGO_MIN, ENEMY_ZONA_MULTI, HERO, barraDoInimigoRect, enemyRect, heroiRect, hudDoInimigo, intentRect } from "../src/ui/layout";

const inter = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe("ajustes da tela de combate", () => {
  it("com 3 ou mais inimigos a zona começa em x 180 e a barra nunca fica abaixo do mínimo", () => {
    const ids = ["goblin", "ogro", "esqueleto", "aranha", "goblin", "ogro"];
    for (let n = 3; n <= 6; n++) {
      for (let i = 0; i < n; i++) {
        expect(enemyRect(i, n, ids[i], ids).x).toBeGreaterThanOrEqual(ENEMY_ZONA_MULTI.x0 - 6);
        expect(hudDoInimigo(i, n, ids[i]!, ids).barra.w).toBeGreaterThanOrEqual(BARRA_INIMIGO_MIN);
      }
    }
  });

  it("barras e selos de inimigos vizinhos não se cobrem", () => {
    const ids = ["goblin", "ogro", "esqueleto", "aranha"];
    for (const n of [3, 4]) {
      const huds = ids.slice(0, n).map((d, i) => hudDoInimigo(i, n, d, ids));
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        expect(inter(huds[i]!.barra, huds[j]!.barra)).toBe(false);
        expect(inter(huds[i]!.selo, huds[j]!.selo)).toBe(false);
        expect(inter(huds[i]!.barra, huds[j]!.selo)).toBe(false);
        expect(inter(huds[j]!.barra, huds[i]!.selo)).toBe(false);
      }
    }
  });

  it("chefe: barra e selo ao lado do corpo (à esquerda, na altura do peito), não acima da cabeça", () => {
    for (const id of ["rei-ogro", "senhor-da-cripta", "dragao-do-cume"]) {
      const r = enemyRect(0, 1, id, [id]);
      const hud = hudDoInimigo(0, 1, id, [id]);
      expect(hud.barra.x + hud.barra.w).toBeLessThanOrEqual(r.x + r.w / 2);
      expect(hud.barra.y).toBeGreaterThanOrEqual(r.y + 0.25 * r.h - 1);
      expect(inter(hud.barra, hud.selo)).toBe(false);
      expect(barraDoInimigoRect(0, 1, [id], id)).toEqual(hud.barra);
      expect(intentRect(0, 1, id, [id])).toEqual(hud.selo);
    }
  });

  it("caixa do herói segue o corpo visível do sprite (medido), não o retângulo fixo", () => {
    const r = heroiRect("elfa");
    expect(r.w).toBeGreaterThan(0);
    expect(r).not.toEqual(heroiRect(undefined));
    expect(heroiRect(undefined).x).toBe(HERO.x);
  });
});
