// Ersatz für src/server/db.ts in Tests: frische PGlite-Datenbank im Arbeitsspeicher, je Testdatei eine.
// Einbinden mit: vi.mock("@/server/db", () => import("../hilfen/testDb"));
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { DB } from "@/server/db";
import * as schema from "@/server/schema";
import { seedFallsLeer } from "@/server/seed";

let verbindung: Promise<DB> | undefined;

export type { DB };

export function db(): Promise<DB> {
  verbindung ??= (async () => {
    const d = drizzle(new PGlite(), { schema });
    await migrate(d, { migrationsFolder: path.join(process.cwd(), "drizzle") });
    const typisiert = d as unknown as DB; // gleiche Abfrage-API wie node-postgres, wie in src/server/db.ts
    await seedFallsLeer(typisiert); // wie im Betrieb: Kampagnen ja, Demo-Daten nur mit DEMO_DATEN=true
    return typisiert;
  })();
  return verbindung;
}
