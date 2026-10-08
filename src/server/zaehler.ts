// Rate-Limit-Zähler in der Tabelle rate_limits: ein atomares Upsert je Anfrage, damit alle Server-Instanzen
// dieselben Grenzen sehen. Bewusst ohne Pfad-Aliase und nur mit Typ-Importen aus dem Projekt,
// damit der Mehr-Prozess-Test (tests/hilfen/rateLimitInstanz.mjs) diese Datei direkt mit Node laden kann.
import { sql } from "drizzle-orm";
import type { DB } from "@/server/db";

type Ausfuehrbar = Pick<DB, "execute">;

// Zählt eine Anfrage für den Schlüssel und sagt, ob sie noch im Rahmen liegt.
// Fenster beginnt mit der ersten Anfrage und läuft fensterMs; danach fängt der Zähler wieder bei 1 an.
export async function zaehlen(d: Ausfuehrbar, schluessel: string, max: number, fensterMs: number): Promise<boolean> {
  const ergebnis = await d.execute(sql`
    insert into rate_limits (schluessel, anzahl, bis)
    values (${schluessel}, 1, now() + ${fensterMs} * interval '1 millisecond')
    on conflict (schluessel) do update set
      anzahl = case when rate_limits.bis <= now() then 1 else rate_limits.anzahl + 1 end,
      bis = case when rate_limits.bis <= now() then excluded.bis else rate_limits.bis end
    returning anzahl`);
  const anzahl = Number((ergebnis.rows[0] as { anzahl: number | string }).anzahl);
  // Gelegentlich aufräumen, damit die Tabelle nicht mit alten Schlüsseln wächst
  if (Math.random() < 0.01) await d.execute(sql`delete from rate_limits where bis < now() - interval '1 hour'`);
  return anzahl <= max;
}
