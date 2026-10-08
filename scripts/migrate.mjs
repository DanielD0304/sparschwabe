// Wendet die SQL-Migrationen aus ./drizzle auf die Datenbank in DATABASE_URL an.
// Läuft automatisch vor `next build`. Ohne DATABASE_URL (lokal) passiert nichts – PGlite migriert beim Start selbst.
import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

if (!process.env.DATABASE_URL) {
  console.log("[migrate] Keine DATABASE_URL gesetzt – übersprungen (lokal wird PGlite verwendet).");
  process.exit(0);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
try {
  await migrate(drizzle(pool), { migrationsFolder: path.join(process.cwd(), "drizzle") });
  console.log("[migrate] Datenbank ist auf dem neuesten Stand.");
} catch (e) {
  console.error("[migrate] Fehlgeschlagen:", e);
  process.exitCode = 1;
} finally {
  await pool.end();
}
