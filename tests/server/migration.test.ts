// Migration 0001: vorhandene Namens-Dubletten werden vor dem eindeutigen Index zusammengeführt, Bestellungen bleiben erhalten.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";

const ordner = path.join(process.cwd(), "drizzle");
const anweisungen = async (datei: string) => (await readFile(path.join(ordner, datei), "utf8")).split("--> statement-breakpoint");

describe("Migration 0001_regeln_und_rate_limits", () => {
  it("führt Dubletten zusammen und hängt deren Bestellungen um", async () => {
    const pg = new PGlite();
    for (const s of await anweisungen("0000_start.sql")) await pg.exec(s);
    await pg.exec(`
      insert into aktionen (code, verwaltungs_token, gruppenname, typ, plz, projekt, zielbetrag, status, start_datum, end_datum, kontakt)
        values ('ALT001', 'tok', 'Alt', 'verein', '70173', 'P', 500, 'laufend', now(), now() + interval '21 days', '{}');
      insert into teilnehmer (id, aktion_code, name, erstellt) values
        ('t_1', 'ALT001', 'Ben M.', now() - interval '2 hours'),
        ('t_2', 'ALT001', 'ben m.', now() - interval '1 hour'),
        ('t_3', 'ALT001', 'Lena H.', now());
      insert into bestellungen (id, aktion_code, teilnehmer_id, besteller, positionen, quelle) values
        ('b_1', 'ALT001', 't_1', '{}', '[]', 'sammellink'),
        ('b_2', 'ALT001', 't_2', '{}', '[]', 'sammellink');
    `);

    for (const s of await anweisungen("0001_regeln_und_rate_limits.sql")) await pg.exec(s);

    const tn = await pg.query<{ id: string }>("select id from teilnehmer order by id");
    expect(tn.rows.map((r) => r.id)).toEqual(["t_1", "t_3"]);
    const best = await pg.query<{ id: string; teilnehmer_id: string }>("select id, teilnehmer_id from bestellungen order by id");
    expect(best.rows).toEqual([
      { id: "b_1", teilnehmer_id: "t_1" },
      { id: "b_2", teilnehmer_id: "t_1" },
    ]);
    await pg.close();
  });
});
