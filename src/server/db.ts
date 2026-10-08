// Datenbankzugang. Mit DATABASE_URL → PostgreSQL (Hosting). Ohne → PGlite, ein eingebettetes Postgres,
// das lokal im Ordner .daten/ speichert – damit läuft `npm run dev` ohne Datenbank-Installation.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "./schema";
import { seedFallsLeer } from "./seed";

export type DB = NodePgDatabase<typeof schema>;
// Datenbank oder laufende Transaktion – für Funktionen, die in beidem arbeiten können.
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
export type DbOderTx = DB | Tx;

const MIGRATIONEN = path.join(process.cwd(), "drizzle");

// Eine Verbindung pro Server-Prozess (auch über Hot-Reloads im Dev-Modus hinweg).
const global = globalThis as unknown as { __sparschwabeDb?: Promise<DB> };

export function db(): Promise<DB> {
  if (!global.__sparschwabeDb) {
    global.__sparschwabeDb = verbinden().catch((e) => {
      global.__sparschwabeDb = undefined; // nächster Aufruf versucht es erneut
      throw e;
    });
  }
  return global.__sparschwabeDb;
}

async function verbinden(): Promise<DB> {
  let d: DB;
  if (process.env.DATABASE_URL) {
    const { Pool } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: Number(process.env.DB_POOL_MAX || 5) });
    d = drizzle(pool, { schema });
    // Migrationen laufen beim Deploy (npm run build → scripts/migrate.mjs), nicht pro Anfrage.
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const ordner = path.join(process.cwd(), ".daten", "pglite");
    await mkdir(ordner, { recursive: true }); // PGlite legt übergeordnete Ordner nicht selbst an
    const client = new PGlite(ordner);
    const lokal = drizzle(client, { schema });
    await migrate(lokal, { migrationsFolder: MIGRATIONEN });
    d = lokal as unknown as DB; // gleiche Abfrage-API wie node-postgres
  }
  await seedFallsLeer(d);
  return d;
}
