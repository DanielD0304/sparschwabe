// Paket 11: Lieferadresse der Kontaktperson – anlegen, im Dashboard ändern, Pflicht vor dem Einkauf, Erinnerung per Cron,
// nie öffentlich, gelöscht mit der Aktion. Über die API-Routen gegen eine frische PGlite-Datenbank.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PATCH as adminPatch } from "@/app/api/admin/aktionen/[code]/route";
import { POST as adressePost } from "@/app/api/aktionen/[code]/lieferadresse/route";
import { POST as aktionPost } from "@/app/api/aktionen/route";
import { GET as cronGet } from "@/app/api/cron/erinnerungen/route";
import { GET as oeffentlichGet } from "@/app/api/s/[code]/route";
import { DAUER, HONIGTOPF } from "@/lib/botSchutz";
import { protokollLaden } from "@/server/adminKonten";
import { db } from "@/server/db";
import { auskunft, loeschfristAnwenden } from "@/server/loeschen";
import { sendeMailSicher } from "@/server/mail";
import { aktionAnlegen, faelligeAdressErinnerungen, ladeAktion, statusSetzen, type NeueAktionDaten } from "@/server/repo";
import { aktionen } from "@/server/schema";
import { alsNutzer, sitzungSetzen } from "../hilfen/adminSitzung";
import { TAG_MS } from "../hilfen/daten";
import { abschliessen, bestellschlussErreichen, TEST_ADRESSE } from "../hilfen/status";

vi.mock("@/server/db", () => import("../hilfen/testDb"));
vi.mock("next/headers", () => import("../hilfen/adminSitzung"));
vi.mock("@/server/mail", async (original) => ({ ...(await original<typeof import("@/server/mail")>()), sendeMailSicher: vi.fn(async () => "versendet") }));

const mails = vi.mocked(sendeMailSicher);

let nr = 0;
const neueAktion = (teil: Partial<NeueAktionDaten> = {}): NeueAktionDaten => ({
  gruppenname: `TSV Adresse ${++nr}`,
  typ: "verein",
  plz: "70173",
  projekt: "Neue Trikots",
  zielbetrag: 500,
  teilnehmerGeplant: 10,
  startDatum: new Date(Date.now() - TAG_MS),
  kontakt: { name: "Kim Kontakt", email: `kim${nr}@example.org`, telefon: "0711 123" },
  volljaehrigBestaetigtAm: new Date(),
  schulleitungBestaetigtAm: null,
  ...teil,
});

let ipNr = 0;
const json = (url: string, method: string, body?: unknown) =>
  new Request(`http://test${url}`, {
    method,
    headers: { "Content-Type": "application/json", "x-forwarded-for": `198.51.100.${++ipNr % 250}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const params = <T,>(p: T) => ({ params: Promise.resolve(p) });
const adresseSenden = (code: string, k: string, lieferadresse: unknown) => adressePost(json(`/api/aktionen/${code}/lieferadresse`, "POST", { k, lieferadresse }), params({ code }));
const patch = (code: string, body: unknown) => adminPatch(json(`/api/admin/aktionen/${code}`, "PATCH", body), params({ code }));
const adresse = async (code: string) => (await ladeAktion(code))!.aktion.lieferadresse;

beforeEach(async () => {
  mails.mockClear();
  await alsNutzer("team", "Tina Team");
});

afterEach(() => vi.unstubAllEnvs());

describe("Anlegen", () => {
  const body = (teil: Record<string, unknown> = {}) => ({
    gruppenname: `Gruppe Adresse ${++nr}`,
    typ: "verein",
    plz: "70173",
    projekt: "Projekt",
    zielbetrag: 500,
    teilnehmerGeplant: 10,
    startDatum: new Date().toISOString(),
    kontakt: { name: "Kim K.", email: "kim@example.org", telefon: "0711 123456" },
    volljaehrig: true,
    [HONIGTOPF]: "",
    [DAUER]: 20_000,
    ...teil,
  });

  it("speichert eine angegebene Lieferadresse, ohne Adresse bleibt sie leer", async () => {
    const mit = await aktionPost(json("/api/aktionen", "POST", body({ lieferadresse: { ...TEST_ADRESSE, zusatz: "c/o Vereinsheim" } })));
    expect(mit.status).toBe(201);
    expect(await adresse((await mit.json()).code)).toEqual({ ...TEST_ADRESSE, zusatz: "c/o Vereinsheim" });

    const ohne = await aktionPost(json("/api/aktionen", "POST", body()));
    expect(ohne.status).toBe(201);
    expect(await adresse((await ohne.json()).code)).toBeNull();
  });

  it("lehnt eine halb ausgefüllte Adresse verständlich ab", async () => {
    const res = await aktionPost(json("/api/aktionen", "POST", body({ lieferadresse: { strasse: "Hauptstraße 1", plz: "", ort: "" } })));
    expect(res.status).toBe(400);
    expect((await res.json()).fehler).toMatch(/Postleitzahl/);
  });
});

describe("Dashboard der Kontaktperson", () => {
  it("trägt die Adresse mit Verwaltungslink ein, ohne gültigen Link nicht", async () => {
    const { aktion, token } = await aktionAnlegen(neueAktion());
    sitzungSetzen(undefined); // ohne Admin-Sitzung zählt nur der Verwaltungslink
    expect((await adresseSenden(aktion.code, "falsch", TEST_ADRESSE)).status).toBe(404);
    const res = await adresseSenden(aktion.code, token, TEST_ADRESSE);
    expect(res.status).toBe(200);
    expect(await adresse(aktion.code)).toEqual(TEST_ADRESSE);
  });

  it("nach Bestellschluss ändern ja, löschen nein; nach dem Einkauf nur noch das Team", async () => {
    const { aktion, token } = await aktionAnlegen(neueAktion({ lieferadresse: TEST_ADRESSE }));
    await bestellschlussErreichen(aktion.code);
    expect((await adresseSenden(aktion.code, token, { strasse: "", plz: "", ort: "" })).status).toBe(400);
    expect((await adresseSenden(aktion.code, token, { ...TEST_ADRESSE, strasse: "Neue Straße 2" })).status).toBe(200);

    await statusSetzen(aktion.code, "eingekauft");
    const spaet = await adresseSenden(aktion.code, token, { ...TEST_ADRESSE, strasse: "Andere Straße 3" });
    expect(spaet.status).toBe(409);
    expect((await spaet.json()).fehler).toMatch(/melde dich/);

    expect((await patch(aktion.code, { lieferadresse: { ...TEST_ADRESSE, strasse: "Andere Straße 3" } })).status).toBe(200);
    expect((await adresse(aktion.code))?.strasse).toBe("Andere Straße 3");
  });
});

describe("Pflicht vor dem Einkauf", () => {
  it("ohne Lieferadresse lässt sich die Aktion nicht als eingekauft markieren", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    await bestellschlussErreichen(aktion.code);
    const res = await patch(aktion.code, { status: "eingekauft" });
    expect(res.status).toBe(409);
    expect((await res.json()).fehler).toMatch(/Lieferadresse/);

    expect((await patch(aktion.code, { lieferadresse: TEST_ADRESSE })).status).toBe(200);
    expect((await patch(aktion.code, { status: "eingekauft" })).status).toBe(200);
  });

  it("protokolliert die Änderung durch das Team, aber nie die Adresse selbst", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    await patch(aktion.code, { lieferadresse: TEST_ADRESSE });
    await patch(aktion.code, { lieferadresse: TEST_ADRESSE }); // unverändert: kein zweiter Eintrag
    const { eintraege } = await protokollLaden({ aktionCode: aktion.code });
    const adressEintraege = eintraege.filter((e) => e.aktion === "lieferadresse_gesetzt");
    expect(adressEintraege).toHaveLength(1);
    expect(JSON.stringify(adressEintraege)).not.toContain("Hauptstraße");
  });

  it("nur_lesen darf die Adresse nicht ändern", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    await alsNutzer("nur_lesen", "Leo Lesen");
    expect((await patch(aktion.code, { lieferadresse: TEST_ADRESSE })).status).toBe(403);
  });
});

describe("Erinnerung per Cron", () => {
  const anfrage = (auth?: string) => new Request("http://test/api/cron/erinnerungen", { headers: auth ? { authorization: auth } : {} });

  it("erinnert kurz vor Bestellschluss einmal, wenn die Adresse fehlt", async () => {
    const jetzt = Date.now();
    const bald = await aktionAnlegen(neueAktion()); // Bestellschluss in 20 Tagen → zu früh
    const d = await db();
    await d.update(aktionen).set({ endDatum: new Date(jetzt + 2 * TAG_MS) }).where(eq(aktionen.code, bald.aktion.code));
    const mitAdresse = await aktionAnlegen(neueAktion({ lieferadresse: TEST_ADRESSE }));
    await d.update(aktionen).set({ endDatum: new Date(jetzt + 2 * TAG_MS) }).where(eq(aktionen.code, mitAdresse.aktion.code));
    const frueh = await aktionAnlegen(neueAktion());

    const erste = (await faelligeAdressErinnerungen(jetzt)).map((e) => e.aktion.code);
    expect(erste).toContain(bald.aktion.code);
    expect(erste).not.toContain(mitAdresse.aktion.code);
    expect(erste).not.toContain(frueh.aktion.code);
    expect((await faelligeAdressErinnerungen(jetzt)).map((e) => e.aktion.code)).not.toContain(bald.aktion.code);
  });

  it("erinnert auch nach dem Bestellschluss, aber nicht bei pausierten oder stornierten Aktionen", async () => {
    const vorbei = await aktionAnlegen(neueAktion());
    await bestellschlussErreichen(vorbei.aktion.code);
    const pausiert = await aktionAnlegen(neueAktion());
    await bestellschlussErreichen(pausiert.aktion.code);
    await statusSetzen(pausiert.aktion.code, "pausiert");

    const codes = (await faelligeAdressErinnerungen()).map((e) => e.aktion.code);
    expect(codes).toContain(vorbei.aktion.code);
    expect(codes).not.toContain(pausiert.aktion.code);
  });

  it("Route: nur mit CRON_SECRET, verschickt die Erinnerungsmail an die Kontaktperson", async () => {
    expect((await cronGet(anfrage("Bearer irgendwas"))).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "ein-langes-geheimnis-123");
    const { aktion } = await aktionAnlegen(neueAktion());
    await bestellschlussErreichen(aktion.code);

    const res = await cronGet(anfrage("Bearer ein-langes-geheimnis-123"));
    expect(res.status).toBe(200);
    expect((await res.json()).lieferadresse).toBeGreaterThanOrEqual(1);
    const mail = mails.mock.calls.map(([m]) => m).find((m) => m.an === aktion.kontakt.email);
    expect(mail?.betreff).toMatch(/Lieferadresse/);
    expect(mail?.text).toContain(`/aktion/${aktion.code}?k=`);
  });
});

describe("Datenschutz", () => {
  it("die Adresse erscheint nie auf öffentlichen Seiten", async () => {
    const { aktion } = await aktionAnlegen(neueAktion({ lieferadresse: TEST_ADRESSE }));
    const res = await oeffentlichGet(json(`/api/s/${aktion.code}`, "GET"), params({ code: aktion.code }));
    expect(res.status).toBe(200);
    expect(JSON.stringify(await res.json())).not.toContain("Hauptstraße");
  });

  it("steht in der Auskunft und wird mit der Aktion nach der Löschfrist gelöscht", async () => {
    const neu = neueAktion({ lieferadresse: TEST_ADRESSE });
    const { aktion } = await aktionAnlegen(neu);
    expect((await auskunft(neu.kontakt.email)).aktionenAlsKontaktperson[0].lieferadresse).toEqual(TEST_ADRESSE);

    await abschliessen(aktion.code);
    await loeschfristAnwenden(new Date(Date.now() + 400 * TAG_MS));
    const a = (await ladeAktion(aktion.code))!.aktion;
    expect(a.anonymisiertAm).not.toBeNull();
    expect(a.lieferadresse).toBeNull();
  });
});
