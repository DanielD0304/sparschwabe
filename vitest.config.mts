import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Tests liegen in tests/. Der Pfad-Alias @/ entspricht tsconfig.json.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // next/font funktioniert nur im Next-Compiler (src/app/schriften.ts) – in Tests ein Ersatz
      "next/font/local": fileURLToPath(new URL("./tests/hilfen/nextFont.ts", import.meta.url)),
    },
  },
  // tsconfig.json steht für Next auf jsx: "preserve" – für Tests, die Seiten rendern, JSX hier umwandeln
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // PGlite braucht beim ersten Start einen Moment (WASM laden, Migrationen).
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
