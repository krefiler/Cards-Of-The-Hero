import { describe, expect, it } from "vitest";
import { content } from "../src/data";
import { App } from "../src/ui/app";
import { Renderer } from "../src/ui/render";
import { fullProfile } from "../src/engine/profile";

const ctx = new Proxy({}, { get: (_, p) => (p === "measureText" ? () => ({ width: 1 }) : () => undefined), set: () => true }) as unknown as CanvasRenderingContext2D;
const app = new App(content, { seed: 4, character: "guerreiro", profile: fullProfile(content) }, () => 1);

describe("escala dos sprites em janelas de escala fracionária", () => {
  it("1 pixel da arte (escalaDesenho 1) vale 1 pixel interno em qualquer escala, sem arredondar para baixo", () => {
    for (const s of [1, 1.25, 1.5, 1.8, 2, 2.5, 3]) {
      const r = new Renderer(ctx, app, s);
      expect(r.pxDeTelaPorPixelDaArte("frente", 1) / s).toBeCloseTo(1, 5);
      expect(r.pxDeTelaPorPixelDaArte("frente", 2) / s).toBeCloseTo(2, 5);
    }
  });
  it("a fileira de trás fica a ~90% da da frente", () => {
    const r = new Renderer(ctx, app, 1.8);
    expect(r.pxDeTelaPorPixelDaArte("tras", 1) / r.pxDeTelaPorPixelDaArte("frente", 1)).toBeCloseTo(0.9, 5);
  });
});
