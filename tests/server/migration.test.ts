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

describe("Migration 0002_bestellbestaetigung", () => {
  it("setzt bestehende Bestellungen auf bestätigt und vergibt eindeutige Zugriffsschlüssel", async () => {
    const pg = new PGlite();
    for (const datei of ["0000_start.sql", "0001_regeln_und_rate_limits.sql"]) for (const s of await anweisungen(datei)) await pg.exec(s);
    await pg.exec(`
      insert into aktionen (code, verwaltungs_token, gruppenname, typ, plz, projekt, zielbetrag, status, start_datum, end_datum, kontakt)
        values ('ALT002', 'tok2', 'Alt', 'verein', '70173', 'P', 500, 'laufend', now(), now() + interval '21 days', '{}');
      insert into bestellungen (id, aktion_code, besteller, positionen, quelle, datum) values
        ('b_1', 'ALT002', '{}', '[]', 'sammellink', '2026-01-02T10:00:00Z'),
        ('b_2', 'ALT002', '{}', '[]', 'haustuer', '2026-01-03T10:00:00Z');
    `);

    for (const s of await anweisungen("0002_bestellbestaetigung.sql")) await pg.exec(s);

    const best = await pg.query<{ id: string; status: string; gleich: boolean; zugriffs_token: string }>(
      "select id, status, bestaetigt_am = datum as gleich, zugriffs_token from bestellungen order by id",
    );
    expect(best.rows.map((r) => [r.id, r.status, r.gleich])).toEqual([
      ["b_1", "bestaetigt", true],
      ["b_2", "bestaetigt", true],
    ]);
    expect(best.rows[0].zugriffs_token).toMatch(/^[0-9a-f]{64}$/);
    expect(best.rows[0].zugriffs_token).not.toBe(best.rows[1].zugriffs_token);
    // neue Zeilen brauchen Status und Schlüssel ausdrücklich
    await expect(pg.exec(`insert into bestellungen (id, aktion_code, besteller, positionen, quelle) values ('b_3', 'ALT002', '{}', '[]', 'haustuer')`)).rejects.toThrow();
    await pg.close();
  });
});

describe("Migration 0003_bestellaenderungen", () => {
  it("gibt bestehenden Bestellungen ein leeres Änderungsprotokoll", async () => {
    const pg = new PGlite();
    for (const datei of ["0000_start.sql", "0001_regeln_und_rate_limits.sql", "0002_bestellbestaetigung.sql"]) for (const s of await anweisungen(datei)) await pg.exec(s);
    await pg.exec(`
      insert into aktionen (code, verwaltungs_token, gruppenname, typ, plz, projekt, zielbetrag, status, start_datum, end_datum, kontakt)
        values ('ALT003', 'tok3', 'Alt', 'verein', '70173', 'P', 500, 'laufend', now(), now() + interval '21 days', '{}');
      insert into bestellungen (id, aktion_code, besteller, positionen, quelle, status, zugriffs_token) values
        ('b_1', 'ALT003', '{}', '[{"produktId":"honig","menge":2}]', 'sammellink', 'bestaetigt', 'tok_b1');
    `);

    for (const s of await anweisungen("0003_bestellaenderungen.sql")) await pg.exec(s);

    const best = await pg.query<{ id: string; aenderungen: unknown; positionen: unknown }>("select id, aenderungen, positionen from bestellungen");
    expect(best.rows).toEqual([{ id: "b_1", aenderungen: [], positionen: [{ produktId: "honig", menge: 2 }] }]);
    await pg.close();
  });
});

describe("Migration 0005_loeschkonzept", () => {
  it("startet die Löschfrist bereits abgeschlossener Aktionen mit der Migration, laufende bleiben ohne", async () => {
    const pg = new PGlite();
    for (const datei of ["0000_start.sql", "0001_regeln_und_rate_limits.sql", "0002_bestellbestaetigung.sql", "0003_bestellaenderungen.sql", "0004_datenschutz.sql"]) {
      for (const s of await anweisungen(datei)) await pg.exec(s);
    }
    await pg.exec(`
      insert into aktionen (code, verwaltungs_token, gruppenname, typ, plz, projekt, zielbetrag, status, start_datum, end_datum, kontakt) values
        ('FERTIG', 'tok_f', 'Alt', 'verein', '70173', 'P', 500, 'abgeschlossen', now() - interval '200 days', now() - interval '179 days', '{"name":"Kim","email":"kim@example.org","telefon":""}'),
        ('LAEUFT', 'tok_l', 'Neu', 'verein', '70173', 'P', 500, 'laufend', now(), now() + interval '21 days', '{"name":"Jo","email":"jo@example.org","telefon":""}');
    `);

    for (const s of await anweisungen("0005_loeschkonzept.sql")) await pg.exec(s);

    const rows = await pg.query<{ code: string; frisch: boolean | null; anonymisiert_am: Date | null; kontakt: { name: string } }>(
      "select code, abgeschlossen_am > now() - interval '1 minute' as frisch, anonymisiert_am, kontakt from aktionen order by code",
    );
    expect(rows.rows.map((r) => [r.code, r.frisch, r.anonymisiert_am])).toEqual([
      ["FERTIG", true, null],
      ["LAEUFT", null, null],
    ]);
    expect(rows.rows[0].kontakt.name).toBe("Kim"); // Daten bleiben erhalten, gelöscht wird erst nach Ablauf der Frist
    await pg.close();
  });
});

describe("Migration 0007_aktionsstatus", () => {
  it("behält bestehende Status und lässt danach nur bekannte Status zu", async () => {
    const pg = new PGlite();
    const vorher = ["0000_start", "0001_regeln_und_rate_limits", "0002_bestellbestaetigung", "0003_bestellaenderungen", "0004_datenschutz", "0005_loeschkonzept", "0006_admin_konten"];
    for (const datei of vorher) for (const s of await anweisungen(`${datei}.sql`)) await pg.exec(s);
    await pg.exec(`
      insert into aktionen (code, verwaltungs_token, gruppenname, typ, plz, projekt, zielbetrag, status, start_datum, end_datum, kontakt) values
        ('VORBER', 'tok_v', 'A', 'verein', '70173', 'P', 500, 'vorbereitung', now() + interval '2 days', now() + interval '23 days', '{}'),
        ('LAEUFT', 'tok_l', 'B', 'verein', '70173', 'P', 500, 'laufend', now() - interval '30 days', now() - interval '9 days', '{}'),
        ('FERTIG', 'tok_f', 'C', 'verein', '70173', 'P', 500, 'abgeschlossen', now() - interval '60 days', now() - interval '39 days', '{}');
    `);

    for (const s of await anweisungen("0007_aktionsstatus.sql")) await pg.exec(s);

    const rows = await pg.query<{ code: string; status: string; liefertermin: string | null; ansprechpartner_id: string | null }>(
      "select code, status, liefertermin, ansprechpartner_id from aktionen order by code",
    );
    expect(rows.rows).toEqual([
      { code: "FERTIG", status: "abgeschlossen", liefertermin: null, ansprechpartner_id: null },
      { code: "LAEUFT", status: "laufend", liefertermin: null, ansprechpartner_id: null }, // Bestellschluss ergibt sich aus dem Datum
      { code: "VORBER", status: "vorbereitung", liefertermin: null, ansprechpartner_id: null },
    ]);
    await expect(pg.exec("update aktionen set status = 'geliefert' where code = 'LAEUFT'")).resolves.toBeDefined();
    await expect(pg.exec("update aktionen set status = 'fertig' where code = 'LAEUFT'")).rejects.toThrow(/aktionen_status_check/);
    await pg.close();
  });
});

describe("Migration 0008_lieferadresse", () => {
  it("ergänzt die Lieferadresse leer, bestehende Aktionen bleiben unverändert", async () => {
    const pg = new PGlite();
    const vorher = ["0000_start", "0001_regeln_und_rate_limits", "0002_bestellbestaetigung", "0003_bestellaenderungen", "0004_datenschutz", "0005_loeschkonzept", "0006_admin_konten", "0007_aktionsstatus"];
    for (const datei of vorher) for (const s of await anweisungen(`${datei}.sql`)) await pg.exec(s);
    await pg.exec(`
      insert into aktionen (code, verwaltungs_token, gruppenname, typ, plz, projekt, zielbetrag, status, start_datum, end_datum, kontakt) values
        ('ALT008', 'tok_a', 'A', 'verein', '70173', 'P', 500, 'laufend', now() - interval '3 days', now() + interval '18 days', '{"name":"Kim"}');
    `);

    for (const s of await anweisungen("0008_lieferadresse.sql")) await pg.exec(s);

    const rows = await pg.query<{ code: string; kontakt: { name: string }; lieferadresse: unknown; lieferadresse_erinnert_am: unknown }>(
      "select code, kontakt, lieferadresse, lieferadresse_erinnert_am from aktionen",
    );
    expect(rows.rows).toEqual([{ code: "ALT008", kontakt: { name: "Kim" }, lieferadresse: null, lieferadresse_erinnert_am: null }]);
    await pg.close();
  });
});

describe("Migration 0009_rechnung_zahlung", () => {
  it("legt Rechnungen und Zahlungen an, bestehende Aktionen bleiben unverändert", async () => {
    const pg = new PGlite();
    const vorher = ["0000_start", "0001_regeln_und_rate_limits", "0002_bestellbestaetigung", "0003_bestellaenderungen", "0004_datenschutz", "0005_loeschkonzept", "0006_admin_konten", "0007_aktionsstatus", "0008_lieferadresse"];
    for (const datei of vorher) for (const s of await anweisungen(`${datei}.sql`)) await pg.exec(s);
    await pg.exec(`
      insert into aktionen (code, verwaltungs_token, gruppenname, typ, plz, projekt, zielbetrag, status, start_datum, end_datum, kontakt, lieferadresse) values
        ('ALT009', 'tok_a', 'A', 'verein', '70173', 'P', 500, 'geliefert', now() - interval '30 days', now() - interval '9 days', '{"name":"Kim"}', '{"ort":"Stuttgart"}');
    `);

    for (const s of await anweisungen("0009_rechnung_zahlung.sql")) await pg.exec(s);

    const rows = await pg.query("select code, status, kontakt, lieferadresse, rechnungsempfaenger from aktionen");
    expect(rows.rows).toEqual([{ code: "ALT009", status: "geliefert", kontakt: { name: "Kim" }, lieferadresse: { ort: "Stuttgart" }, rechnungsempfaenger: null }]);
    // Höchstens eine offene Rechnung je Aktion, gestellte brauchen Nummer und Datum, Zahlungen sind positiv
    const rechnung = (id: string, status: string, nummer: string | null) =>
      pg.exec(`insert into rechnungen (id, aktion_code, art, status, nummer, datum, leistungsdatum, betrag, inhalt) values ('${id}', 'ALT009', 'rechnung', '${status}', ${nummer ? `'${nummer}', current_date` : "null, null"}, current_date, 10, '{}')`);
    await expect(rechnung("r1", "entwurf", null)).resolves.toBeDefined();
    await expect(rechnung("r2", "entwurf", null)).rejects.toThrow(/rechnungen_offen_uidx/);
    await expect(pg.exec("update rechnungen set status = 'gestellt' where id = 'r1'")).rejects.toThrow(/rechnungen_nummer_check/);
    await expect(pg.exec("insert into zahlungen (id, aktion_code, betrag, datum, art, erfasst_von_name) values ('z1', 'ALT009', 0, current_date, 'bar', 'T')")).rejects.toThrow(/zahlungen_betrag_check/);
    await pg.close();
  });
});

describe("Migration 0010_uebergabe", () => {
  it("ergänzt leere Übergabe-Spalten, bestehende Bestellungen bleiben unverändert", async () => {
    const pg = new PGlite();
    const vorher = ["0000_start", "0001_regeln_und_rate_limits", "0002_bestellbestaetigung", "0003_bestellaenderungen", "0004_datenschutz", "0005_loeschkonzept", "0006_admin_konten", "0007_aktionsstatus", "0008_lieferadresse", "0009_rechnung_zahlung"];
    for (const datei of vorher) for (const s of await anweisungen(`${datei}.sql`)) await pg.exec(s);
    await pg.exec(`
      insert into aktionen (code, verwaltungs_token, gruppenname, typ, plz, projekt, zielbetrag, status, start_datum, end_datum, kontakt) values
        ('ALT010', 'tok_a', 'A', 'verein', '70173', 'P', 500, 'geliefert', now() - interval '30 days', now() - interval '9 days', '{"name":"Kim"}');
      insert into bestellungen (id, aktion_code, besteller, positionen, quelle, status, zugriffs_token) values
        ('b_1', 'ALT010', '{"name":"Erna"}', '[{"produktId":"honig","menge":2}]', 'haustuer', 'bestaetigt', 'z_1');
    `);

    for (const s of await anweisungen("0010_uebergabe.sql")) await pg.exec(s);

    const rows = await pg.query("select id, status, besteller, positionen, uebergeben_am, kassiert_am from bestellungen");
    expect(rows.rows).toEqual([{ id: "b_1", status: "bestaetigt", besteller: { name: "Erna" }, positionen: [{ produktId: "honig", menge: 2 }], uebergeben_am: null, kassiert_am: null }]);
    await pg.close();
  });
});

describe("Migration 0011_start_assistent", () => {
  it("ergänzt leere Start-Haken, bestehende Aktionen bleiben unverändert", async () => {
    const pg = new PGlite();
    const vorher = ["0000_start", "0001_regeln_und_rate_limits", "0002_bestellbestaetigung", "0003_bestellaenderungen", "0004_datenschutz", "0005_loeschkonzept", "0006_admin_konten", "0007_aktionsstatus", "0008_lieferadresse", "0009_rechnung_zahlung", "0010_uebergabe"];
    for (const datei of vorher) for (const s of await anweisungen(`${datei}.sql`)) await pg.exec(s);
    await pg.exec(`
      insert into aktionen (code, verwaltungs_token, gruppenname, typ, plz, projekt, zielbetrag, status, start_datum, end_datum, kontakt) values
        ('ALT011', 'tok_a', 'A', 'verein', '70173', 'P', 500, 'laufend', now() - interval '2 days', now() + interval '19 days', '{"name":"Kim"}');
    `);

    for (const s of await anweisungen("0011_start_assistent.sql")) await pg.exec(s);

    const rows = await pg.query("select code, gruppenname, status, kontakt, start_haken from aktionen");
    expect(rows.rows).toEqual([{ code: "ALT011", gruppenname: "A", status: "laufend", kontakt: { name: "Kim" }, start_haken: {} }]);
    await pg.close();
  });
});
