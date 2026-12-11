import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { setupFiles: ["tests/setup-liberacao.ts"] },
});
