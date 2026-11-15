// Paket 06: Datenschutz auf öffentlichen Seiten und beim Anlegen.
// Öffentliche API ohne IDs und volle Nachnamen, persönliche Links über zufällige Schlüssel, Pflichtbestätigungen beim Anlegen.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { POST as aktionPost } from "@/app/api/aktionen/route";
import { GET as sammelGet } from "@/app/api/s/[code]/route";
import { POST as sammelPost } from "@/app/api/s/[code]/bestellungen/route";
import { POST as mitmachenPost } from "@/app/api/s/[code]/teilnehmer/route";
import type { OeffentlicheAktion } from "@/data/api";
import { DAUER, HONIGTOPF } from "@/lib/botSchutz";
import { kurzName } from "@/lib/utils";
import { db } from "@/server/db";
import { Ablehnung, aktionAnlegen, ladeAktion, schluesselFuerAlteId, teilnehmerEintragen, type NeueAktionDaten } from "@/server/repo";
import { aktionen, bestellungen, teilnehmer } from "@/server/schema";
import { TAG_MS } from "../hilfen/daten";

vi.mock("@/server/db", () => import("../hilfen/testDb"));
vi.mock("@/server/mail", async (original) => ({ ...(await original<typeof import("@/server/mail")>()), sendeMailSicher: vi.fn(async () => "versendet") }));

beforeAll(() => {
  vi.stubEnv("DEMO_DATEN", "false");
});

let nr = 0;
const neueAktion = (teil: Partial<NeueAktionDaten> = {}): NeueAktionDaten => ({
  gruppenname: `TSV Datenschutz ${++nr}`,
  typ: "verein",
  plz: "70173",
  projekt: "Neue Netze",
  zielbetrag: 500,
  teilnehmerGeplant: 10,
  startDatum: new Date(Date.now() - TAG_MS),
  kontakt: { name: "Kim K.", email: "kim@example.org", telefon: "0711 123456" },
  volljaehrigBestaetigtAm: new Date(),
  schulleitungBestaetigtAm: null,
  ...teil,
});

let ipNr = 0;
const anfrage = (url: string, body?: unknown) =>
  new Request(url, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", "x-forwarded-for": `198.51.100.${++ipNr % 250}` },
    body: body ? JSON.stringify(body) : undefined,
  });
const params = (code: string) => ({ params: Promise.resolve({ code }) });
const mensch = { [HONIGTOPF]: "", [DAUER]: 20_000 };
const positionen = [{ produktId: "honig-200-wildbluete", menge: 1 }];

async function oeffentlich(code: string, t?: string) {
  const res = await sammelGet(anfrage(`http://test/api/s/${code}${t ? `?t=${encodeURIComponent(t)}` : ""}`), params(code));
  expect(res.status).toBe(200);
  return (await res.json()) as OeffentlicheAktion;
}

describe("kurzName", () => {
  it("kürzt auf Vorname und Initial", () => {
    expect(kurzName("Lena Müller")).toBe("Lena M.");
    expect(kurzName("  lena   müller ")).toBe("Lena M.");
    expect(kurzName("Lena M")).toBe("Lena M.");
    expect(kurzName("Lena M.")).toBe("Lena M.");
    expect(kurzName("Anna-Lena von Berg")).toBe("Anna-Lena B.");
    expect(kurzName("Ayşe Yılmaz")).toBe("Ayşe Y.");
    expect(kurzName("Lena")).toBe("Lena");
  });

  it("lehnt Eingaben ab, die kein Vorname sind", () => {
    expect(kurzName("")).toBeNull();
    expect(kurzName("   ")).toBeNull();
    expect(kurzName("123")).toBeNull();
    expect(kurzName("@lena")).toBeNull();
    expect(kurzName("x".repeat(31))).toBeNull();
  });
});

describe("Mitmachen-Link", () => {
  it("speichert nur Vorname und Initial und antwortet ohne ID", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const res = await mitmachenPost(anfrage("http://test", { name: "ben schmidt", ...mensch }), params(aktion.code));
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.teilnehmer.name).toBe("Ben S.");
    expect(json.teilnehmer.schluessel).toMatch(/^[\w-]{24}$/);
    expect(json.teilnehmer.id).toBeUndefined();
    const gespeichert = (await ladeAktion(aktion.code))!.aktion.teilnehmer;
    expect(gespeichert.map((t) => t.name)).toEqual(["Ben S."]);
    expect(gespeichert[0].schluessel).toBe(json.teilnehmer.schluessel);
  });

  it("lehnt Namen ohne gültigen Vornamen ab", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const res = await mitmachenPost(anfrage("http://test", { name: "1234", ...mensch }), params(aktion.code));
    expect(res.status).toBe(400);
  });
});

describe("Öffentliche API /api/s/[code]", () => {
  it("enthält keine IDs, Schlüssel oder vollen Nachnamen", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const ben = await teilnehmerEintragen(aktion.code, "Ben S.");
    // Bestand von vor Paket 06: voller Nachname
    const d = await db();
    await d.insert(teilnehmer).values({ id: "t_alt_lena", aktionCode: aktion.code, name: "Lena Müller", schluessel: "schluessel-lena-0000000000" });

    for (const t of [undefined, ben.schluessel, "schluessel-lena-0000000000"]) {
      const json = await oeffentlich(aktion.code, t);
      const roh = JSON.stringify(json);
      expect(roh).not.toContain(ben.id);
      expect(roh).not.toContain("t_alt_lena");
      expect(roh).not.toContain(ben.schluessel);
      expect(roh).not.toContain("schluessel-lena");
      expect(roh).not.toContain("Müller");
      expect(roh).not.toMatch(/"(id|teilnehmerId|schluessel)"/);
      expect(json.aktion.teilnehmerAnzahl).toBe(2);
    }
    expect((await oeffentlich(aktion.code)).persoenlich).toBeNull();
    expect((await oeffentlich(aktion.code, ben.schluessel)).persoenlich).toEqual({ name: "Ben S." });
    expect((await oeffentlich(aktion.code, "schluessel-lena-0000000000")).persoenlich).toEqual({ name: "Lena M." });
    // Teilnehmer-ID statt Schlüssel verrät nichts
    expect((await oeffentlich(aktion.code, ben.id)).persoenlich).toBeNull();
  });
});

describe("Bestellung über den persönlichen Link", () => {
  async function bestellen(code: string, schluessel: string | null) {
    const res = await sammelPost(anfrage("http://test", { name: "Oma Erna", email: "erna@example.org", teilnehmer: schluessel, positionen, ...mensch }), params(code));
    expect(res.status).toBe(201);
    return res.json();
  }
  const zuordnungen = async (code: string) => (await (await db()).select().from(bestellungen).where(eq(bestellungen.aktionCode, code))).map((r) => r.teilnehmerId);

  it("ordnet über den Schlüssel zu und antwortet ohne IDs", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const anna = await teilnehmerEintragen(aktion.code, "Anna B.");
    const json = await bestellen(aktion.code, anna.schluessel);
    expect(await zuordnungen(aktion.code)).toEqual([anna.id]);
    expect(json.bestellung.verkauftVon).toBe("Anna B.");
    expect(JSON.stringify(json)).not.toMatch(/"(id|teilnehmerId|aktionCode|zugriffsToken)"/);
    expect(JSON.stringify(json)).not.toContain(anna.id);
  });

  it("ohne, mit falschem oder fremdem Schlüssel: abgelehnt, nichts gespeichert", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const anna = await teilnehmerEintragen(aktion.code, "Anna B.");
    const { aktion: andere } = await aktionAnlegen(neueAktion());
    const fremd = await teilnehmerEintragen(andere.code, "Fritz F.");

    for (const schluessel of [null, "gibt-es-nicht-000000000000", fremd.schluessel, anna.id]) {
      const res = await sammelPost(anfrage("http://test", { name: "Oma Erna", email: "erna@example.org", teilnehmer: schluessel, positionen, ...mensch }), params(aktion.code));
      expect(res.status).toBe(400);
      // dieselbe Antwort für alle Fälle: verrät nicht, ob es einen Schlüssel gibt
      expect((await res.json()).fehler).toMatch(/persönlichen Bestell-Link/);
    }
    expect(await zuordnungen(aktion.code)).toEqual([]);
  });

  it("die alte Teilnehmer-ID im Feld teilnehmerId wird ignoriert", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const anna = await teilnehmerEintragen(aktion.code, "Anna B.");
    const res = await sammelPost(
      anfrage("http://test", { name: "Oma Erna", email: "erna@example.org", teilnehmerId: anna.id, positionen, ...mensch }),
      params(aktion.code),
    );
    expect(res.status).toBe(400);
    expect(await zuordnungen(aktion.code)).toEqual([]);
  });
});

describe("Alte persönliche Links (?t=<ID>)", () => {
  it("liefern den Schlüssel zur Weiterleitung, solange die Aktion läuft", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const anna = await teilnehmerEintragen(aktion.code, "Anna B.");
    expect(await schluesselFuerAlteId(aktion.code, anna.id)).toBe(anna.schluessel);
    expect(await schluesselFuerAlteId(aktion.code.toLowerCase(), anna.id)).toBe(anna.schluessel);
    // neuer Link (Schlüssel) und Unbekanntes: keine Weiterleitung
    expect(await schluesselFuerAlteId(aktion.code, anna.schluessel)).toBeNull();
    expect(await schluesselFuerAlteId(aktion.code, "t_gibtsnicht")).toBeNull();
    expect(await schluesselFuerAlteId("XXXXXX", anna.id)).toBeNull();

    // nach Bestellschluss nicht mehr
    const d = await db();
    await d.update(aktionen).set({ endDatum: new Date(Date.now() - 60_000) }).where(eq(aktionen.code, aktion.code));
    expect(await schluesselFuerAlteId(aktion.code, anna.id)).toBeNull();
  });

  it("ID aus einer anderen Aktion wird nicht weitergeleitet", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const { aktion: andere } = await aktionAnlegen(neueAktion());
    const fremd = await teilnehmerEintragen(andere.code, "Fritz F.");
    expect(await schluesselFuerAlteId(aktion.code, fremd.id)).toBeNull();
  });
});

describe("Aktion anlegen: Pflichtbestätigungen", () => {
  const body = (teil: Record<string, unknown> = {}) => ({
    gruppenname: `Gruppe ${++nr}`,
    typ: "verein",
    plz: "70173",
    projekt: "Projekt",
    zielbetrag: 500,
    teilnehmerGeplant: 10,
    startDatum: new Date().toISOString(),
    kontakt: { name: "Kim K.", email: "kim@example.org", telefon: "0711 123456" },
    ...mensch,
    ...teil,
  });
  const anlegen = (teil: Record<string, unknown>) => aktionPost(anfrage("http://test/api/aktionen", body(teil)));

  it("lehnt ohne Volljährigkeits-Bestätigung ab", async () => {
    for (const volljaehrig of [undefined, false, "true"]) {
      const res = await anlegen({ volljaehrig });
      expect(res.status).toBe(400);
      expect((await res.json()).fehler).toMatch(/volljährig/);
    }
  });

  it("lehnt Schulklasse und Abschlussjahrgang ohne Schulleitungs-Bestätigung ab", async () => {
    for (const typ of ["schulklasse", "abschlussjahrgang"]) {
      const res = await anlegen({ typ, volljaehrig: true });
      expect(res.status).toBe(400);
      expect((await res.json()).fehler).toMatch(/Schulleitung/);
    }
  });

  it("speichert beide Bestätigungen mit Zeitstempel", async () => {
    const vorher = Date.now();
    const res = await anlegen({ typ: "schulklasse", volljaehrig: true, schulleitung: true });
    expect(res.status).toBe(201);
    const { aktion } = (await ladeAktion((await res.json()).code))!;
    expect(new Date(aktion.volljaehrigBestaetigtAm!).getTime()).toBeGreaterThanOrEqual(vorher - 1000);
    expect(new Date(aktion.schulleitungBestaetigtAm!).getTime()).toBeGreaterThanOrEqual(vorher - 1000);
  });

  it("Verein braucht keine Schulleitung (wird auch nicht gespeichert)", async () => {
    const res = await anlegen({ volljaehrig: true, schulleitung: true });
    expect(res.status).toBe(201);
    const { aktion } = (await ladeAktion((await res.json()).code))!;
    expect(aktion.volljaehrigBestaetigtAm).toBeTruthy();
    expect(aktion.schulleitungBestaetigtAm).toBeNull();
  });

  it("auch das Repo lehnt ohne Bestätigungen ab", async () => {
    await expect(aktionAnlegen(neueAktion({ volljaehrigBestaetigtAm: null }))).rejects.toBeInstanceOf(Ablehnung);
    await expect(aktionAnlegen(neueAktion({ typ: "abschlussjahrgang", schulleitungBestaetigtAm: null }))).rejects.toBeInstanceOf(Ablehnung);
  });
});

describe("Migration 0004_datenschutz", () => {
  it("vergibt bestehenden Teilnehmenden eindeutige Schlüssel, Aktionen bleiben ohne Bestätigung", async () => {
    const ordner = path.join(process.cwd(), "drizzle");
    const pg = new PGlite();
    for (const datei of ["0000_start.sql", "0001_regeln_und_rate_limits.sql", "0002_bestellbestaetigung.sql", "0003_bestellaenderungen.sql"]) {
      for (const s of (await readFile(path.join(ordner, datei), "utf8")).split("--> statement-breakpoint")) await pg.exec(s);
    }
    await pg.exec(`
      insert into aktionen (code, verwaltungs_token, gruppenname, typ, plz, projekt, zielbetrag, status, start_datum, end_datum, kontakt)
        values ('ALT004', 'tok4', 'Alt', 'verein', '70173', 'P', 500, 'laufend', now(), now() + interval '21 days', '{}');
      insert into teilnehmer (id, aktion_code, name) values ('t_1', 'ALT004', 'Ben M.'), ('t_2', 'ALT004', 'Lena H.');
    `);
    for (const s of (await readFile(path.join(ordner, "0004_datenschutz.sql"), "utf8")).split("--> statement-breakpoint")) await pg.exec(s);

    const tn = await pg.query<{ id: string; schluessel: string }>("select id, schluessel from teilnehmer order by id");
    expect(tn.rows.map((r) => r.id)).toEqual(["t_1", "t_2"]);
    for (const r of tn.rows) expect(r.schluessel).toMatch(/^[0-9a-f]{32}$/);
    expect(tn.rows[0].schluessel).not.toBe(tn.rows[1].schluessel);
    const a = await pg.query<{ v: string | null; s: string | null }>("select volljaehrig_bestaetigt_am as v, schulleitung_bestaetigt_am as s from aktionen");
    expect(a.rows).toEqual([{ v: null, s: null }]);
    await pg.close();
  });
});
