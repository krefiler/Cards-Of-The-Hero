import { describe, expect, it } from "vitest";
import { content as C } from "../src/data";
import { enterRoom, fullProfile } from "../src/engine";
import { App } from "../src/ui/app";
import { BACK_BUTTON, OPCOES_ENCERRAR_RUN, OPCOES_COMBAT_BUTTON, OPCOES_RUN_BUTTON } from "../src/ui/layout";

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

function naSala(tipo: "shop" | "rest"): App {
  const app = new App(C, { seed: 4, character: "mago", profile: fullProfile(C) }, () => 1);
  const base = app.run;
  const no = base.map.floors.flat().find((n) => n.type === tipo)!;
  const pai = base.map.floors[no.floor - 2]!.find((p) => p.next.includes(no.index))!;
  const pos = { floor: pai.floor, index: pai.index };
  app.run = enterRoom(C, { ...base, position: pos, path: [pos] }, no.index);
  (app as unknown as { afterChange(p: string): void }).afterChange("map");
  return app;
}

describe("Opções no mapa, na loja e na fogueira", () => {
  it("o botão da barra de cima abre as Opções no mapa e Voltar devolve ao mapa", () => {
    const app = new App(C, { seed: 4, character: "mago", profile: fullProfile(C) }, () => 1);
    expect(app.screen).toBe("map");
    app.pointerDown(...meio(OPCOES_RUN_BUTTON), 0);
    expect(app.mode).toBe("opcoes");
    expect(app.podeEncerrarRun).toBe(true);
    app.pointerDown(...meio(BACK_BUTTON), 0);
    expect(app.mode).toBeNull();
    expect(app.screen).toBe("map");
  });

  it("na loja e na fogueira: o botão e a tecla O abrem as Opções, e a música segue a da tela de trás", () => {
    for (const tipo of ["shop", "rest"] as const) {
      const app = naSala(tipo);
      const tela = app.screen;
      expect(["shop", "campfire"]).toContain(tela);
      app.pointerDown(...meio(OPCOES_RUN_BUTTON), 0);
      expect(app.mode).toBe("opcoes");
      expect(app.momentoDoJogo().tela).toBe(tela);
      app.keyDown("Escape");
      expect(app.mode).toBeNull();
      app.keyDown("o");
      expect(app.mode).toBe("opcoes");
    }
  });

  it("Encerrar run funciona dali, em dois cliques", () => {
    const app = naSala("shop");
    app.pointerDown(...meio(OPCOES_RUN_BUTTON), 0);
    app.pointerDown(...meio(OPCOES_ENCERRAR_RUN), 0);
    app.pointerDown(...meio(OPCOES_ENCERRAR_RUN), 0);
    expect(app.active).toBe(false);
    expect(app.mode).toBe("summary");
  });
});
