import { defineConfig } from "drizzle-kit";

// Erzeugt SQL-Migrationen aus src/server/schema.ts (npm run db:generate).
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/schema.ts",
  out: "./drizzle",
});
