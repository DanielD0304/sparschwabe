// AD-09, WE-06 und Kontaktstelle für Hersteller & Partner: Anfragen speichern, Team-Mail, Bearbeitung im Admin
// (Status, Wiedervorlage, Notiz), Protokoll ohne Personendaten und Löschfrist ab der letzten Bearbeitung.
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PATCH as anfragePatch } from "@/app/api/admin/anfragen/[id]/route";
import { GET as anfragenGet } from "@/app/api/admin/anfragen/route";
import { POST as anfragePost } from "@/app/api/anfragen/route";
import type { Kontaktanfrage } from "@/data/types";
import { anfragePruefen } from "@/lib/anfragen";
import { DAUER, HONIGTOPF } from "@/lib/botSchutz";
import { protokollLaden } from "@/server/adminKonten";
import { db } from "@/server/db";
import { auskunft, loeschfristAnwenden } from "@/server/loeschen";
import { sendeMailSicher } from "@/server/mail";
import { kontaktanfragen } from "@/server/schema";
import { alsNutzer } from "../hilfen/adminSitzung";
import { TAG_MS } from "../hilfen/daten";

vi.mock("@/server/db", () => import("../hilfen/testDb"));
vi.mock("next/headers", () => import("../hilfen/adminSitzung"));
vi.mock("@/server/mail", async (original) => ({ ...(await original<typeof import("@/server/mail")>()), sendeMailSicher: vi.fn(async () => "versendet") }));

const mails = vi.mocked(sendeMailSicher);

let ipNr = 0;
const anfrage = (url: string, method: string, body?: unknown) =>
  new Request(`http://test${url}`, {
    method,
    headers: { "Content-Type": "application/json", "x-forwarded-for": `192.0.2.${++ipNr}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const senden = (body: Record<string, unknown>) => anfragePost(anfrage("/api/anfragen", "POST", { [HONIGTOPF]: "", [DAUER]: 20_000, ...body }));
const patch = (id: string, body: unknown) => anfragePatch(anfrage(`/api/admin/anfragen/${id}`, "PATCH", body), { params: Promise.resolve({ id }) });
const liste = async () => ((await (await anfragenGet()).json()) as { anfragen: Kontaktanfrage[] }).anfragen;

const ADRESSE = { strasse: "Schulweg 3", zusatz: "", plz: "70173", ort: "Stuttgart" };
const PARTNER = { art: "partner", firma: "Imkerei Summ", name: "Hanna Honig", email: "hanna@imkerei.example", angebot: "produkt", kategorie: "Küche", pflichtangaben: "ja", website: "www.imkerei.example", nachricht: "Wir machen Blütenhonig aus der Region, 250-g-Gläser, ab 200 Stück." };

beforeEach(async () => {
  mails.mockClear();
  await alsNutzer("team", "Tina Team");
});

describe("Prüfung der Angaben (ohne Datenbank)", () => {
  it("verlangt je Art die passenden Pflichtangaben", () => {
    expect(anfragePruefen({ art: "kontakt", name: "Kim", email: "kim@example.org", nachricht: "kurz" }).fehler).toMatch(/Nachricht/);
    expect(anfragePruefen({ art: "rueckruf", name: "Kim", telefon: "123" }).fehler).toMatch(/Telefonnummer/);
    expect(anfragePruefen({ art: "rueckruf", name: "Kim", telefon: "0711 123456" }).anfrage).toMatchObject({ art: "rueckruf", email: "", daten: { telefon: "0711 123456", zeit: "egal" } });
    expect(anfragePruefen({ art: "musterpaket", name: "Kim", email: "kim@example.org", gruppe: "Abi 27" }).fehler).toMatch(/wohin/);
    expect(anfragePruefen({ art: "musterpaket", name: "Kim", email: "kim@example.org", gruppe: "Abi 27", adresse: ADRESSE, teilnehmer: 90 }).anfrage?.daten).toEqual({ adresse: ADRESSE, teilnehmer: 90 });
    expect(anfragePruefen({ ...PARTNER, firma: "" }).fehler).toMatch(/Unternehmens/);
    expect(anfragePruefen({ ...PARTNER, angebot: "werbung" }).fehler).toMatch(/anbieten/);
    expect(anfragePruefen({ ...PARTNER, website: "kein link" }).fehler).toMatch(/Website/);
    // Kategorie und Pflichtangaben nur bei Produkten, unbekannte Kategorie → „Sonstiges“
    expect(anfragePruefen({ ...PARTNER, angebot: "belohnung" }).anfrage?.daten).not.toHaveProperty("kategorie");
    expect(anfragePruefen({ ...PARTNER, kategorie: "Waffen" }).anfrage?.daten.kategorie).toBe("Sonstiges");
  });

  it("macht aus unbekannten Arten eine normale Nachricht", () => {
    expect(anfragePruefen({ art: "hack", name: "Kim", email: "kim@example.org", nachricht: "Eine echte Frage zum Ablauf." }).anfrage?.art).toBe("kontakt");
  });
});

describe("Anfragen über die Website", () => {
  it("speichert alle Arten mit Status „neu“ und schickt die passende Mail ans Team", async () => {
    expect((await senden({ art: "kontakt", name: "Kim Kontakt", email: "kim@example.org", nachricht: "Wie lange dauert die Lieferung?" })).status).toBe(201);
    expect((await senden({ art: "rueckruf", name: "Rita Ruf", telefon: "0711 555", zeit: "abends" })).status).toBe(201);
    expect((await senden({ art: "musterpaket", name: "Mo Muster", email: "mo@example.org", gruppe: "Abi 2027 Gymnasium", adresse: ADRESSE })).status).toBe(201);
    expect((await senden(PARTNER)).status).toBe(201);
    expect(mails.mock.calls.map(([m]) => m.art)).toEqual(["kontaktanfrage", "anfrage_rueckruf", "anfrage_musterpaket", "anfrage_partner"]);
    const partnerMail = mails.mock.calls[3][0];
    expect(partnerMail.text).toContain("Imkerei Summ");
    expect(partnerMail.betreffLog).toBe("Anfrage Hersteller & Partner"); // kein Firmen- oder Personenname im Mail-Protokoll
    expect(mails.mock.calls[1][0].antwortAn).toBeUndefined(); // Rückruf ohne E-Mail

    const alle = await liste();
    const partner = alle.find((a) => a.art === "partner")!;
    expect(partner).toMatchObject({ status: "neu", wiedervorlage: null, notiz: "", daten: { firma: "Imkerei Summ", kategorie: "Küche", pflichtangaben: "ja" } });
    expect(alle.find((a) => a.art === "rueckruf")?.daten).toEqual({ telefon: "0711 555", zeit: "abends" });
  });

  it("lehnt fehlende Angaben ab und speichert Bots still nicht", async () => {
    const vorher = (await liste()).length;
    expect((await senden({ art: "rueckruf", name: "Rita" })).status).toBe(400);
    expect((await senden({ ...PARTNER, [HONIGTOPF]: "https://spam.example" })).status).toBe(201);
    expect((await senden({ ...PARTNER, [DAUER]: 100 })).status).toBe(400); // zu schnell
    expect((await liste()).length).toBe(vorher);
    expect(mails).not.toHaveBeenCalled();
  });
});

describe("Bearbeitung im internen Bereich", () => {
  async function neuePartnerAnfrage() {
    await senden(PARTNER);
    return (await liste()).find((a) => a.art === "partner" && a.status === "neu")!;
  }

  it("setzt Status, Wiedervorlage und Notiz und protokolliert ohne Namen", async () => {
    const a = await neuePartnerAnfrage();
    const res = await patch(a.id, { status: "in_bearbeitung", wiedervorlage: "2026-12-01", notiz: "Muster bestellt" });
    expect(res.status).toBe(200);
    expect((await res.json()).anfrage).toMatchObject({ status: "in_bearbeitung", wiedervorlage: "2026-12-01", notiz: "Muster bestellt", bearbeitetVonName: "Tina Team" });
    const eintrag = (await protokollLaden({ aktion: "anfrage_bearbeitet" })).eintraege.find((e) => e.datensatz === a.id)!;
    expect(eintrag.details).toEqual({ art: "partner", status: { von: "neu", nach: "in_bearbeitung" }, wiedervorlage: "2026-12-01", notiz: true });
    expect(JSON.stringify(eintrag)).not.toMatch(/Imkerei|Hanna|Muster bestellt/);

    expect((await patch(a.id, { wiedervorlage: null })).status).toBe(200);
    expect((await liste()).find((x) => x.id === a.id)?.wiedervorlage).toBeNull();
  });

  it("lehnt ungültige Werte, unbekannte Anfragen und fehlende Berechtigung ab", async () => {
    const a = await neuePartnerAnfrage();
    expect((await patch(a.id, { status: "vergessen" })).status).toBe(400);
    expect((await patch(a.id, { wiedervorlage: "morgen" })).status).toBe(400);
    expect((await patch(a.id, { notiz: "x".repeat(2001) })).status).toBe(400);
    expect((await patch(a.id, {})).status).toBe(400);
    expect((await patch("k_gibtsnicht", { status: "erledigt" })).status).toBe(404);
    await alsNutzer("nur_lesen");
    expect((await patch(a.id, { status: "erledigt" })).status).toBe(403);
    expect((await anfragenGet()).status).toBe(200);
  });
});

describe("Löschfrist und Auskunft", () => {
  it("löscht ab der letzten Bearbeitung und hält Anfragen mit späterer Wiedervorlage", async () => {
    const d = await db();
    await senden({ art: "rueckruf", name: "Alt Unbearbeitet", telefon: "0711 100001" });
    await senden({ art: "rueckruf", name: "Alt Neu Bearbeitet", telefon: "0711 100002" });
    await senden({ art: "rueckruf", name: "Alt Mit Wiedervorlage", telefon: "0711 100003" });
    const alt = new Date(Date.now() - 400 * TAG_MS);
    const id = async (name: string) => (await d.select().from(kontaktanfragen).where(eq(kontaktanfragen.name, name)))[0].id;
    await d.update(kontaktanfragen).set({ datum: alt }).where(eq(kontaktanfragen.name, "Alt Unbearbeitet"));
    await d.update(kontaktanfragen).set({ datum: alt, bearbeitetAm: new Date() }).where(eq(kontaktanfragen.name, "Alt Neu Bearbeitet"));
    await d.update(kontaktanfragen).set({ datum: alt, wiedervorlage: "2999-01-01" }).where(eq(kontaktanfragen.name, "Alt Mit Wiedervorlage"));
    const ids = { weg: await id("Alt Unbearbeitet"), bleibt1: await id("Alt Neu Bearbeitet"), bleibt2: await id("Alt Mit Wiedervorlage") };

    await loeschfristAnwenden();
    const uebrig = (await d.select({ id: kontaktanfragen.id }).from(kontaktanfragen)).map((r) => r.id);
    expect(uebrig).not.toContain(ids.weg);
    expect(uebrig).toContain(ids.bleibt1);
    expect(uebrig).toContain(ids.bleibt2);
  });

  it("zeigt Art und Angaben in der Auskunft", async () => {
    await senden({ art: "musterpaket", name: "Mia Auskunft", email: "mia@example.org", gruppe: "Abi 2028", adresse: ADRESSE });
    const a = await auskunft("MIA@example.org");
    expect(a.kontaktanfragen).toEqual([expect.objectContaining({ art: "musterpaket", name: "Mia Auskunft", daten: { adresse: ADRESSE } })]);
  });
});
