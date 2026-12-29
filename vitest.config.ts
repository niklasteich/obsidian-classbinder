import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";

// The plugin bundles the Typst template as text (esbuild loader); tests load it the same way.
const typstAsText = {
  name: "typst-as-text",
  load(id: string) {
    return id.endsWith(".typ") ? `export default ${JSON.stringify(readFileSync(id, "utf8"))};` : null;
  },
};

// Some tests calculate hundreds of whole courses in a row (random inputs, the cross-check, every interruption of a conversion).
// The limit is there to end a test that hangs; the usual 5 seconds were reached by them on a busy computer without any fault.
const HANGING_MS = 30_000;

export default defineConfig({
  plugins: [typstAsText],
  test: { include: ["tests/**/*.test.ts"], globalSetup: ["tests/support/global-setup.ts"], testTimeout: HANGING_MS },
});
