// Paket 08: Löschkonzept – Anonymisierung nach Ablauf der Löschfrist, Cron-Route, Auskunft und Löschung auf Anfrage.
import { asc, eq } from "drizzle-orm";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { GET as cronGet } from "@/app/api/cron/loeschen/route";
import { POST as auskunftPost } from "@/app/api/admin/auskunft/route";
import { POST as auskunftLoeschenPost } from "@/app/api/admin/auskunft/loeschen/route";
import { POST as adminLoeschenPost } from "@/app/api/admin/loeschen/route";
import type { Bestellung } from "@/data/types";
import { aktionKennzahlen } from "@/lib/berechnungen";
import { db } from "@/server/db";
import { auskunft, auskunftLoeschen, loeschfristAnwenden, loeschfristTage } from "@/server/loeschen";
import {
  aktionAnlegen,
  bestellungSpeichern,
  kontaktSpeichern,
  ladeAktion,
  ladeBestellungen,
  statusSetzen,
  teilnehmerEintragen,
  type NeueAktionDaten,
} from "@/server/repo";
import { aktionen, bestellungen, kontaktanfragen, teilnehmer } from "@/server/schema";
import { alsNutzer } from "../hilfen/adminSitzung";
import { TAG_MS } from "../hilfen/daten";
import { abschliessen } from "../hilfen/status";

vi.mock("@/server/db", () => import("../hilfen/testDb"));
vi.mock("next/headers", () => import("../hilfen/adminSitzung"));

beforeAll(async () => {
  vi.stubEnv("DEMO_DATEN", "false");
  await alsNutzer("admin");
});

afterEach(() => {
  vi.stubEnv("LOESCHFRIST_TAGE", "");
  vi.stubEnv("CRON_SECRET", "");
});

let nr = 0;
const neueAktion = (teil: Partial<NeueAktionDaten> = {}): NeueAktionDaten => ({
  gruppenname: `TSV Löschen ${++nr}`,
  typ: "verein",
  plz: "70173",
  projekt: "Neue Bälle",
  zielbetrag: 500,
  teilnehmerGeplant: 10,
  startDatum: new Date(Date.now() - TAG_MS),
  kontakt: { name: "Kim Kontakt", email: `kim${nr}@example.org`, telefon: "0711 123456" },
  volljaehrigBestaetigtAm: new Date(),
  schulleitungBestaetigtAm: null,
  ...teil,
});

// Aktion mit zwei Teilnehmenden, drei bestätigten Bestellungen (Haustür) und einer unbestätigten (Sammel-Link)
async function aktionMitBestellungen(besteller = "erna@example.org") {
  const { aktion } = await aktionAnlegen(neueAktion());
  const ben = await teilnehmerEintragen(aktion.code, "Ben M.");
  const lea = await teilnehmerEintragen(aktion.code, "Lea S.");
  const kunde = { name: "Oma Erna", email: besteller };
  await bestellungSpeichern({ code: aktion.code, teilnehmerId: ben.id, besteller: kunde, positionen: [{ produktId: "honig-200-wildbluete", menge: 2 }], quelle: "haustuer" });
  await bestellungSpeichern({ code: aktion.code, teilnehmerId: lea.id, besteller: { name: "Opa Jo", email: "jo@example.org" }, positionen: [{ produktId: "honig-420-wildbluete", menge: 3 }], quelle: "haustuer" });
  await bestellungSpeichern({ code: aktion.code, teilnehmerId: ben.id, besteller: { name: "Nachbar Tim", email: "" }, positionen: [{ produktId: "kaffee-enzkreis-250-gemahlen", menge: 1 }], quelle: "haustuer" });
  await bestellungSpeichern({ code: aktion.code, teilnehmerSchluessel: lea.schluessel, besteller: { name: "Unbestätigt", email: "offen@example.org" }, positionen: [{ produktId: "honig-200-wildbluete", menge: 1 }], quelle: "sammellink" });
  return aktion.code;
}

async function kennzahlen(code: string) {
  const geladen = (await ladeAktion(code))!;
  const k = aktionKennzahlen(geladen.aktion, await ladeBestellungen(code));
  return { artikel: k.artikel, umsatz: k.umsatz, gruppenanteil: k.gruppenanteil, plattform: k.plattform, bestellungen: k.bestellungen };
}

const nachTagen = (tage: number) => new Date(Date.now() + tage * TAG_MS);

async function zeile(code: string) {
  const d = await db();
  const [a] = await d.select().from(aktionen).where(eq(aktionen.code, code));
  const tn = await d.select().from(teilnehmer).where(eq(teilnehmer.aktionCode, code)).orderBy(asc(teilnehmer.erstellt), asc(teilnehmer.id));
  const best = await d.select().from(bestellungen).where(eq(bestellungen.aktionCode, code)).orderBy(asc(bestellungen.datum));
  return { a, tn, best };
}

describe("loeschfristTage", () => {
  it("nimmt LOESCHFRIST_TAGE, sonst 90", () => {
    expect(loeschfristTage()).toBe(90);
    vi.stubEnv("LOESCHFRIST_TAGE", "30");
    expect(loeschfristTage()).toBe(30);
    for (const falsch of ["0", "-5", "abc", "1.5"]) {
      vi.stubEnv("LOESCHFRIST_TAGE", falsch);
      expect(loeschfristTage()).toBe(90);
    }
  });
});

describe("Abschließen startet die Frist", () => {
  it("setzt den Zeitpunkt beim Abschließen und entfernt ihn beim Wiederöffnen", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    await abschliessen(aktion.code);
    expect((await ladeAktion(aktion.code))!.aktion.abgeschlossenAm).toBeTruthy();
    await statusSetzen(aktion.code, "bezahlt");
    expect((await ladeAktion(aktion.code))!.aktion.abgeschlossenAm).toBeNull();
  });
});

describe("Löschfrist anwenden", () => {
  it("anonymisiert eine Aktion älter als die Löschfrist, Mengen und Beträge bleiben gleich", async () => {
    const code = await aktionMitBestellungen();
    await abschliessen(code);
    const vorher = await kennzahlen(code);
    const { a: aVorher } = await zeile(code);

    const ergebnis = await loeschfristAnwenden(nachTagen(91));
    expect(ergebnis.aktionen).toBeGreaterThanOrEqual(1);

    expect(await kennzahlen(code)).toEqual(vorher);
    const { a, tn, best } = await zeile(code);
    expect(a.kontakt).toEqual({ name: "Anonymisiert", email: "", telefon: "" });
    expect(a.anonymisiertAm).toBeTruthy();
    expect(a.verwaltungsToken).not.toBe(aVorher.verwaltungsToken); // alter Verwaltungslink gilt nicht mehr
    expect(a.gruppenname).toBe(aVorher.gruppenname);
    expect(tn.map((t) => t.name)).toEqual(["Teilnehmer 1", "Teilnehmer 2"]);
    expect(best).toHaveLength(3); // die unbestätigte ist gelöscht
    for (const b of best) expect(b.besteller).toEqual({ name: "Anonymisiert", email: "" });
    // Zuordnung zu den (umbenannten) Teilnehmenden bleibt – die Packliste stimmt weiter
    expect(best.map((b) => b.teilnehmerId)).toEqual([tn[0].id, tn[1].id, tn[0].id]);
  });

  it("lässt Aktionen innerhalb der Frist und laufende Aktionen unverändert", async () => {
    const jung = await aktionMitBestellungen();
    await abschliessen(jung);
    const laufend = await aktionMitBestellungen();

    await loeschfristAnwenden(nachTagen(89));

    for (const code of [jung, laufend]) {
      const { a, tn, best } = await zeile(code);
      expect(a.anonymisiertAm).toBeNull();
      expect(a.kontakt.name).toBe("Kim Kontakt");
      expect(tn.map((t) => t.name)).toEqual(["Ben M.", "Lea S."]);
      expect(best.some((b) => b.besteller.name === "Oma Erna")).toBe(true);
    }
    // laufende Aktionen auch nach langer Zeit nicht
    await loeschfristAnwenden(nachTagen(400));
    expect((await zeile(laufend)).a.anonymisiertAm).toBeNull();
  });

  it("richtet sich nach LOESCHFRIST_TAGE", async () => {
    vi.stubEnv("LOESCHFRIST_TAGE", "10");
    const code = await aktionMitBestellungen();
    await abschliessen(code);
    await loeschfristAnwenden(nachTagen(9));
    expect((await zeile(code)).a.anonymisiertAm).toBeNull();
    await loeschfristAnwenden(nachTagen(11));
    expect((await zeile(code)).a.anonymisiertAm).toBeTruthy();
  });

  it("ist wiederholbar und anonymisierte Aktionen lassen sich nicht wieder öffnen", async () => {
    const code = await aktionMitBestellungen();
    await abschliessen(code);
    await loeschfristAnwenden(nachTagen(91));
    const erst = await zeile(code);
    await loeschfristAnwenden(nachTagen(200));
    const dann = await zeile(code);
    expect(dann.a.anonymisiertAm).toEqual(erst.a.anonymisiertAm);
    expect(dann.tn.map((t) => t.name)).toEqual(erst.tn.map((t) => t.name));
    await expect(statusSetzen(code, "bezahlt")).rejects.toThrow(/anonymisiert/);
  });

  it("vergibt „Teilnehmer n“ auch, wenn jemand schon so heißt", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    await teilnehmerEintragen(aktion.code, "Teilnehmer 2");
    await teilnehmerEintragen(aktion.code, "Mia K.");
    await abschliessen(aktion.code);
    await loeschfristAnwenden(nachTagen(91));
    expect((await zeile(aktion.code)).tn.map((t) => t.name)).toEqual(["Teilnehmer 1", "Teilnehmer 2"]);
  });

  it("löscht Kontaktanfragen nach derselben Frist", async () => {
    await kontaktSpeichern({ name: "Alt", email: "alt@example.org", gruppe: "", nachricht: "Alte Anfrage" });
    const d = await db();
    await d.update(kontaktanfragen).set({ datum: new Date(Date.now() - 100 * TAG_MS) }).where(eq(kontaktanfragen.email, "alt@example.org"));
    await kontaktSpeichern({ name: "Neu", email: "neu@example.org", gruppe: "", nachricht: "Neue Anfrage" });

    const ergebnis = await loeschfristAnwenden();
    expect(ergebnis.kontaktanfragen).toBe(1);
    const rest = await d.select({ email: kontaktanfragen.email }).from(kontaktanfragen);
    expect(rest.map((r) => r.email)).toContain("neu@example.org");
    expect(rest.map((r) => r.email)).not.toContain("alt@example.org");
  });
});

describe("Cron-Route /api/cron/loeschen", () => {
  const anfrage = (auth?: string) => new Request("http://test/api/cron/loeschen", { headers: auth ? { authorization: auth } : {} });

  it("lehnt ab ohne eingerichtetes oder mit falschem CRON_SECRET", async () => {
    expect((await cronGet(anfrage("Bearer irgendwas"))).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "kurz");
    expect((await cronGet(anfrage("Bearer kurz"))).status).toBe(401); // zu kurz gilt als nicht eingerichtet
    vi.stubEnv("CRON_SECRET", "ein-langes-geheimnis-123");
    expect((await cronGet(anfrage())).status).toBe(401);
    expect((await cronGet(anfrage("Bearer ein-langes-geheimnis-124"))).status).toBe(401);
  });

  it("wendet die Löschfrist mit richtigem Geheimnis an", async () => {
    vi.stubEnv("CRON_SECRET", "ein-langes-geheimnis-123");
    const res = await cronGet(anfrage("Bearer ein-langes-geheimnis-123"));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ aktionen: expect.any(Number), kontaktanfragen: expect.any(Number) });
  });

  it("gibt es auch als Button im internen Bereich", async () => {
    const res = await adminLoeschenPost();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ fristTage: 90 });
  });
});

describe("Auskunft und Löschung auf Anfrage", () => {
  it("findet alle Daten zu einer E-Mail-Adresse, ohne Groß-/Kleinschreibung", async () => {
    const code = await aktionMitBestellungen("frieda@example.org");
    const d = await db();
    await d.update(aktionen).set({ kontakt: { name: "Frieda F.", email: "Frieda@Example.org", telefon: "0711 1" } }).where(eq(aktionen.code, code));
    await kontaktSpeichern({ name: "Frieda", email: "FRIEDA@example.org", gruppe: "TSV", nachricht: "Eine Frage zur Aktion" });

    const a = await auskunft(" frieda@EXAMPLE.org ");
    expect(a.aktionenAlsKontaktperson.map((x) => x.code)).toEqual([code]);
    expect(a.laufendeAktionen).toEqual([code]);
    expect(a.bestellungen).toHaveLength(1);
    expect(a.bestellungen[0]).toMatchObject({ aktionCode: code, besteller: { name: "Oma Erna" }, positionen: [{ produktId: "honig-200-wildbluete", menge: 2 }] });
    expect(a.kontaktanfragen).toHaveLength(1);
    // keine geheimen Schlüssel im Export
    expect(JSON.stringify(a)).not.toMatch(/verwaltungs|zugriffs|schluessel/i);
  });

  it("anonymisiert nur die Daten dieser Adresse, Beträge bleiben", async () => {
    const code = await aktionMitBestellungen("greta@example.org");
    await kontaktSpeichern({ name: "Greta", email: "greta@example.org", gruppe: "", nachricht: "Bitte Daten löschen" });
    const vorher = await kennzahlen(code);

    const ergebnis = await auskunftLoeschen("Greta@example.org");
    expect(ergebnis).toEqual({ aktionen: 0, bestellungen: 1, kontaktanfragen: 1, werbende: 0 });

    expect(await kennzahlen(code)).toEqual(vorher);
    const { best, tn } = await zeile(code);
    expect(best.map((b: { besteller: Bestellung["besteller"] }) => b.besteller.name).sort()).toEqual(["Anonymisiert", "Nachbar Tim", "Opa Jo", "Unbestätigt"]);
    expect(tn.map((t) => t.name)).toEqual(["Ben M.", "Lea S."]);
    const danach = await auskunft("greta@example.org");
    expect(danach.bestellungen.length + danach.kontaktanfragen.length + danach.aktionenAlsKontaktperson.length).toBe(0);
  });

  it("löscht die Kontaktdaten einer Kontaktperson und über die Admin-Routen", async () => {
    const { aktion } = await aktionAnlegen(neueAktion({ kontakt: { name: "Hanna H.", email: "hanna@example.org", telefon: "0711 2" } }));
    const post = (url: string, body: unknown) => new Request(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

    const such = await auskunftPost(post("http://test/api/admin/auskunft", { email: "hanna@example.org" }));
    expect(such.status).toBe(200);
    expect((await such.json()).aktionenAlsKontaktperson).toHaveLength(1);
    expect((await auskunftPost(post("http://test/api/admin/auskunft", { email: "keine-adresse" }))).status).toBe(400);

    const loesch = await auskunftLoeschenPost(post("http://test/api/admin/auskunft/loeschen", { email: "hanna@example.org" }));
    expect(loesch.status).toBe(200);
    expect((await ladeAktion(aktion.code))!.aktion.kontakt).toEqual({ name: "Anonymisiert", email: "", telefon: "" });
  });
});
