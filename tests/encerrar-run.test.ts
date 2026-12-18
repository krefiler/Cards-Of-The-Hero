import { describe, expect, it } from "vitest";
import { content as C } from "../src/data";
import { fullProfile } from "../src/engine";
import { App } from "../src/ui/app";
import { BACK_BUTTON, OPCOES_ENCERRAR_RUN, OPCOES_COMBAT_BUTTON } from "../src/ui/layout";

function combate(): App {
  const app = new App(C, { seed: 4, character: "mago", profile: fullProfile(C) }, () => 1);
  app.run = { ...app.run, position: { floor: 1, index: 0 }, path: [{ floor: 1, index: 0 }], phase: "combat" };
  (app as unknown as { afterChange(p: string): void }).afterChange("map");
  app.update(100_000);
  return app;
}
const meio = (r: { x: number; y: number; w: number; h: number }) => [r.x + r.w / 2, r.y + r.h / 2] as const;

describe("Encerrar run (Opções abertas no combate)", () => {
  it("o botão só existe nas Opções abertas durante a run", () => {
    const app = combate();
    expect(app.podeEncerrarRun).toBe(false); // fora das Opções
    app.pointerDown(...meio(OPCOES_COMBAT_BUTTON), 0);
    expect(app.mode).toBe("opcoes");
    expect(app.podeEncerrarRun).toBe(true);
  });

  it("o primeiro clique pede confirmação; o segundo encerra a run como derrota e abre o resumo", () => {
    const app = combate();
    app.pointerDown(...meio(OPCOES_COMBAT_BUTTON), 0);
    const [x, y] = meio(OPCOES_ENCERRAR_RUN);
    app.pointerDown(x, y, 0);
    expect(app.confirmEncerrarRun).toBe(true);
    expect(app.active).toBe(true);
    expect(app.mode).toBe("opcoes");
    app.pointerDown(x, y, 0);
    expect(app.active).toBe(false);
    expect(app.mode).toBe("summary");
    expect(app.profile.runs).toBeGreaterThanOrEqual(1);
  });

  it("voltar das Opções desfaz a confirmação e a run continua", () => {
    const app = combate();
    app.pointerDown(...meio(OPCOES_COMBAT_BUTTON), 0);
    app.pointerDown(...meio(OPCOES_ENCERRAR_RUN), 0);
    app.pointerDown(...meio(BACK_BUTTON), 0);
    expect(app.confirmEncerrarRun).toBe(false);
    expect(app.active).toBe(true);
    expect(app.mode).toBeNull();
  });
});
