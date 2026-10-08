// Eine „Server-Instanz“ als eigener Node-Prozess für tests/server/rateLimit.test.ts:
// verbindet sich per Postgres-Protokoll mit der gemeinsamen Test-Datenbank und zählt Anfragen über src/server/zaehler.ts.
// Aufruf: node rateLimitInstanz.mjs <verbindung> <schluessel> <max> <anzahl>  → gibt JSON mit den Ergebnissen aus.
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { zaehlen } from "../../src/server/zaehler.ts";

const [verbindung, schluessel, max, anzahl] = process.argv.slice(2);
const pool = new pg.Pool({ connectionString: verbindung, max: 1 });
const d = drizzle(pool);
const erlaubt = [];
try {
  for (let i = 0; i < Number(anzahl); i++) erlaubt.push(await zaehlen(d, schluessel, Number(max), 60_000));
} finally {
  await pool.end();
}
process.stdout.write(JSON.stringify({ pid: process.pid, erlaubt }));
