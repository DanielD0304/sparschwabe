import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Tests liegen in tests/. Der Pfad-Alias @/ entspricht tsconfig.json.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // PGlite braucht beim ersten Start einen Moment (WASM laden, Migrationen).
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
