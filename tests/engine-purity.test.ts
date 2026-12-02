import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("motor sem interface", () => {
  const dir = join(__dirname, "../src/engine");
  const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));

  it("nenhum arquivo do motor usa DOM, canvas ou importa a tela", () => {
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const code = readFileSync(join(dir, f), "utf8");
      expect(code, f).not.toMatch(/\b(document|window|HTMLCanvasElement|CanvasRenderingContext2D|requestAnimationFrame|localStorage)\b/);
      expect(code, f).not.toMatch(/from\s+["'](\.\.\/ui|\.\.\/\.\.\/ui|\.\/ui)/);
    }
  });
});
