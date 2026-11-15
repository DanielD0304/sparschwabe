// Empfehlungsprogramm (Werbeprämie): Anmeldung, Code beim Anlegen, Prämie beim Abschluss, Auszahlung im Admin,
// Statusseite, Löschkonzept – über API-Routen und Repo gegen eine frische PGlite-Datenbank.
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PATCH as auszahlungPatch } from "@/app/api/admin/empfehlungen/[id]/route";
import { GET as empfehlungenGet } from "@/app/api/admin/empfehlungen/route";
import { PATCH as adminPatch } from "@/app/api/admin/aktionen/[code]/route";
import { POST as empfehlenPost } from "@/app/api/empfehlen/route";
import { DAUER, HONIGTOPF } from "@/lib/botSchutz";
import { EMPFEHLUNG_MIN_ARTIKEL, EMPFEHLUNG_PRAEMIE } from "@/lib/brand";
import { codeNormalisieren, EMPFEHLUNG_CODE, praemieHindernis } from "@/lib/empfehlung";
import { protokollLaden } from "@/server/adminKonten";
import { db } from "@/server/db";
import { type EmpfehlungenDaten, ladeWerbendeStatus, werbendeAnmelden } from "@/server/empfehlungen";
import { auskunft, auskunftLoeschen, loeschfristAnwenden } from "@/server/loeschen";
import { sendeMailSicher } from "@/server/mail";
import { aktionAnlegen, bestellungSpeichern, statusSetzen, type NeueAktionDaten } from "@/server/repo";
import { aktionen, praemien, werbende } from "@/server/schema";
import { alsNutzer } from "../hilfen/adminSitzung";
import { aktion as testAktion, TAG_MS } from "../hilfen/daten";
import { bisStatus } from "../hilfen/status";
import { person } from "../hilfen/person";

vi.mock("@/server/db", () => import("../hilfen/testDb"));
vi.mock("next/headers", () => import("../hilfen/adminSitzung"));
vi.mock("@/server/mail", async (original) => ({ ...(await original<typeof import("@/server/mail")>()), sendeMailSicher: vi.fn(async () => "versendet") }));

const mails = vi.mocked(sendeMailSicher);
const mailArten = () => mails.mock.calls.map(([m]) => m.art);

let nr = 0;
const neueAktion = (teil: Partial<NeueAktionDaten> = {}): NeueAktionDaten => ({
  gruppenname: `Abi Test ${++nr}`,
  typ: "abschlussjahrgang",
  plz: "70173",
  projekt: "Abiball",
  zielbetrag: 1000,
  teilnehmerGeplant: 60,
  startDatum: new Date(Date.now() - TAG_MS),
  kontakt: { name: "Kim Kontakt", email: `kontakt${nr}@example.org`, telefon: "0711 123" },
  volljaehrigBestaetigtAm: new Date(),
  schulleitungBestaetigtAm: new Date(),
  ...teil,
});

let ipNr = 0;
const anfrage = (url: string, method: string, body?: unknown) =>
  new Request(`http://test${url}`, {
    method,
    headers: { "Content-Type": "application/json", "x-forwarded-for": `198.51.100.${++ipNr}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const params = <T,>(p: T) => ({ params: Promise.resolve(p) });
const anmelden = (body: Record<string, unknown>) =>
  empfehlenPost(anfrage("/api/empfehlen", "POST", { volljaehrig: true, bedingungen: true, [HONIGTOPF]: "", [DAUER]: 10_000, ...body }));

let werbNr = 0;
async function neueWerbende() {
  return werbendeAnmelden({ name: "Wera Werbend", email: `wera${++werbNr}@example.org` });
}

// Haustür-Bestellung: sofort bestätigt
async function artikelBestellen(code: string, menge: number) {
  await bestellungSpeichern({ code, teilnehmerId: (await person(code)).id, besteller: { name: "Oma Erna", email: "" }, positionen: [{ produktId: "honig-200-wildbluete", menge }], quelle: "haustuer" });
}

async function praemieZu(code: string) {
  const d = await db();
  return (await d.select().from(praemien).where(eq(praemien.aktionCode, code)))[0] ?? null;
}

beforeEach(async () => {
  mails.mockClear();
  await alsNutzer("team", "Tina Team");
});

describe("Regeln (ohne Datenbank)", () => {
  it("normalisiert Codes und prüft das Format", () => {
    expect(codeNormalisieren(" e-k7m2qx ")).toBe("E-K7M2QX");
    expect(codeNormalisieren("EK7M2QX")).toBe("E-K7M2QX");
    expect(EMPFEHLUNG_CODE.test("E-K7M2QX")).toBe(true);
    expect(EMPFEHLUNG_CODE.test("E-K7M2Q0")).toBe(false); // 0 ist ausgeschlossen (verwechselbar)
    expect(codeNormalisieren(42)).toBe("");
  });

  it("nennt den Grund, warum es keine Prämie gibt", () => {
    const w = { email: "wera@example.org", anonymisiertAm: null };
    const a = testAktion({ typ: "abschlussjahrgang", werbendeId: "w_1" });
    expect(praemieHindernis(a, w, EMPFEHLUNG_MIN_ARTIKEL)).toBeNull();
    expect(praemieHindernis(a, w, EMPFEHLUNG_MIN_ARTIKEL - 1)).toMatch(/weniger als/);
    expect(praemieHindernis({ ...a, typ: "verein" }, w, 999)).toBeNull();
    expect(praemieHindernis({ ...a, typ: "schulklasse" }, w, 999)).toBeNull();
    expect(praemieHindernis({ ...a, werbendeId: null }, w, 999)).toMatch(/ohne Empfehlung/);
    expect(praemieHindernis(a, { ...w, email: "KIM@example.org" }, 999)).toMatch(/Selbstempfehlung/);
    expect(praemieHindernis(a, { email: "", anonymisiertAm: new Date().toISOString() }, 999)).toMatch(/gelöscht/);
  });
});

describe("Anmeldung als werbende Person", () => {
  it("legt an, schickt den Code per Mail und antwortet beim zweiten Mal gleich", async () => {
    const res = await anmelden({ name: "Paula Prämie", email: "paula@example.org" });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true }); // kein Code in der Antwort
    const zweite = await anmelden({ name: "Paula P.", email: "PAULA@example.org" });
    expect(await zweite.json()).toEqual({ ok: true });
    expect(mailArten()).toEqual(["empfehlung_anmeldung", "empfehlung_anmeldung"]);
    const [erste, wieder] = mails.mock.calls.map(([m]) => m);
    expect(erste.text).toBe(wieder.text); // gleicher Code und Statuslink
    expect(erste.text).toMatch(/Empfehlungscode: E-[A-Z2-9]{6}/);
    const d = await db();
    expect(await d.select().from(werbende).where(eq(werbende.email, "paula@example.org"))).toHaveLength(1);
  });

  it("verlangt Volljährigkeit und Teilnahmebedingungen", async () => {
    expect((await anmelden({ name: "Max", email: "max@example.org", volljaehrig: false })).status).toBe(400);
    expect((await anmelden({ name: "Max", email: "max@example.org", bedingungen: false })).status).toBe(400);
    expect((await anmelden({ name: "M", email: "keine-adresse" })).status).toBe(400);
    expect(mails).not.toHaveBeenCalled();
  });
});

describe("Empfehlungscode beim Anlegen", () => {
  it("ordnet alle Gruppentypen zu, Selbstempfehlung und unbekannte Codes nicht", async () => {
    const { werbende: w } = await neueWerbende();
    const abi = await aktionAnlegen(neueAktion({ empfehlungscode: w.code.toLowerCase() }));
    expect(abi.aktion.werbendeId).toBe(w.id);
    const verein = await aktionAnlegen(neueAktion({ typ: "verein", schulleitungBestaetigtAm: null, empfehlungscode: w.code }));
    expect(verein.aktion.werbendeId).toBe(w.id);
    const klasse = await aktionAnlegen(neueAktion({ typ: "schulklasse", empfehlungscode: w.code }));
    expect(klasse.aktion.werbendeId).toBe(w.id);
    const selbst = await aktionAnlegen(neueAktion({ kontakt: { name: "Wera", email: w.email.toUpperCase(), telefon: "0711 1" }, empfehlungscode: w.code }));
    expect(selbst.aktion.werbendeId).toBeNull();
    const unbekannt = await aktionAnlegen(neueAktion({ empfehlungscode: "E-ZZZZZZ" }));
    expect(unbekannt.aktion.werbendeId).toBeNull();
  });
});

describe("Prämie beim Abschluss", () => {
  it("entsteht beim Abschluss über das Admin und informiert werbende Person und Team", async () => {
    const { werbende: w, statusToken } = await neueWerbende();
    const { aktion } = await aktionAnlegen(neueAktion({ empfehlungscode: w.code }));
    await artikelBestellen(aktion.code, EMPFEHLUNG_MIN_ARTIKEL);
    await bisStatus(aktion.code, "bezahlt");
    mails.mockClear();
    const res = await adminPatch(anfrage(`/api/admin/aktionen/${aktion.code}`, "PATCH", { status: "abgeschlossen" }), params({ code: aktion.code }));
    expect(res.status).toBe(200);
    const p = await praemieZu(aktion.code);
    expect(p).toMatchObject({ werbendeId: w.id, betrag: EMPFEHLUNG_PRAEMIE, ausgezahltAm: null });
    expect(mailArten()).toEqual(expect.arrayContaining(["praemie_verdient", "praemie_team"]));
    const anWerbende = mails.mock.calls.map(([m]) => m).find((m) => m.art === "praemie_verdient")!;
    expect(anWerbende.an).toBe(w.email);
    expect(anWerbende.text).toContain(`/empfehlen/status/${statusToken}`);

    const status = await ladeWerbendeStatus(statusToken);
    expect(status?.aktionen).toEqual([{ gruppenname: aktion.gruppenname, stand: "abgeschlossen", praemie: { betrag: EMPFEHLUNG_PRAEMIE, status: "offen", ausgezahltAm: null } }]);
    expect(JSON.stringify(status)).not.toContain(aktion.kontakt.email); // keine Kontaktdaten der Gruppe
  });

  it("entsteht nicht unter der Mindestmenge", async () => {
    const { werbende: w } = await neueWerbende();
    const { aktion } = await aktionAnlegen(neueAktion({ empfehlungscode: w.code }));
    await artikelBestellen(aktion.code, EMPFEHLUNG_MIN_ARTIKEL - 1);
    await bisStatus(aktion.code, "abgeschlossen");
    expect(await praemieZu(aktion.code)).toBeNull();
  });

  it("entfällt, wenn der Abschluss zurückgenommen wird – außer sie ist schon ausgezahlt", async () => {
    const { werbende: w } = await neueWerbende();
    const { aktion } = await aktionAnlegen(neueAktion({ empfehlungscode: w.code }));
    await artikelBestellen(aktion.code, EMPFEHLUNG_MIN_ARTIKEL);
    await bisStatus(aktion.code, "abgeschlossen");
    expect(await praemieZu(aktion.code)).not.toBeNull();
    await statusSetzen(aktion.code, "bezahlt");
    expect(await praemieZu(aktion.code)).toBeNull();
    const erneut = await statusSetzen(aktion.code, "abgeschlossen");
    expect(erneut.praemie?.betrag).toBe(EMPFEHLUNG_PRAEMIE);

    const p = (await praemieZu(aktion.code))!;
    const d = await db();
    await d.update(praemien).set({ ausgezahltAm: "2026-01-02", auszahlungArt: "bar" }).where(eq(praemien.id, p.id));
    await statusSetzen(aktion.code, "bezahlt");
    expect(await praemieZu(aktion.code)).not.toBeNull();
    expect((await statusSetzen(aktion.code, "abgeschlossen")).praemie).toBeNull(); // keine zweite Prämie
  });
});

describe("Auszahlung im internen Bereich", () => {
  async function offenePraemie() {
    const { werbende: w } = await neueWerbende();
    const { aktion } = await aktionAnlegen(neueAktion({ empfehlungscode: w.code }));
    await artikelBestellen(aktion.code, EMPFEHLUNG_MIN_ARTIKEL);
    await bisStatus(aktion.code, "abgeschlossen");
    return (await praemieZu(aktion.code))!;
  }
  const auszahlen = (id: string, ausgezahlt: unknown) => auszahlungPatch(anfrage(`/api/admin/empfehlungen/${id}`, "PATCH", { ausgezahlt }), params({ id }));

  it("vermerkt die Auszahlung, protokolliert und kann sie zurücknehmen", async () => {
    const p = await offenePraemie();
    const res = await auszahlen(p.id, { datum: "2026-01-15", art: "ueberweisung" });
    expect(res.status).toBe(200);
    expect((await res.json()).praemie).toMatchObject({ status: "ausgezahlt", ausgezahltAm: "2026-01-15", auszahlungArt: "ueberweisung", ausgezahltVon: "Tina Team" });
    const liste = (await (await empfehlungenGet()).json()) as EmpfehlungenDaten;
    expect(liste.summen.ausgezahlt).toBeGreaterThanOrEqual(EMPFEHLUNG_PRAEMIE);
    expect((await protokollLaden({ aktion: "praemie_ausgezahlt" })).eintraege[0]).toMatchObject({ datensatz: p.id, details: { betrag: EMPFEHLUNG_PRAEMIE, art: "ueberweisung" } });

    expect((await auszahlen(p.id, null)).status).toBe(200);
    expect((await praemieZu(p.aktionCode))!.ausgezahltAm).toBeNull();
    expect((await protokollLaden({ aktion: "praemie_auszahlung_zurueckgenommen" })).eintraege).toHaveLength(1);
  });

  it("lehnt Zukunftsdatum, falsche Art und fehlende Berechtigung ab", async () => {
    const p = await offenePraemie();
    expect((await auszahlen(p.id, { datum: "2999-01-01", art: "bar" })).status).toBe(400);
    expect((await auszahlen(p.id, { datum: "2026-01-01", art: "paypal" })).status).toBe(400);
    expect((await auszahlen("pr_gibtsnicht", { datum: "2026-01-01", art: "bar" })).status).toBe(404);
    await alsNutzer("nur_lesen");
    expect((await auszahlen(p.id, { datum: "2026-01-01", art: "bar" })).status).toBe(403);
    expect((await empfehlungenGet()).status).toBe(200);
  });
});

describe("Statusseite, Auskunft und Löschkonzept", () => {
  it("kennt unbekannte Links nicht", async () => {
    expect(await ladeWerbendeStatus("gibt-es-nicht-aber-lang-genug")).toBeNull();
    expect(await ladeWerbendeStatus("kurz")).toBeNull();
  });

  it("findet werbende Personen in der Auskunft und anonymisiert sie auf Anfrage", async () => {
    const { werbende: w, statusToken } = await neueWerbende();
    const a = await auskunft(w.email);
    expect(a.werbende).toEqual([expect.objectContaining({ code: w.code, name: w.name, email: w.email })]);
    const ergebnis = await auskunftLoeschen(w.email);
    expect(ergebnis.werbende).toBe(1);
    expect((await auskunft(w.email)).werbende).toEqual([]);
    expect(await ladeWerbendeStatus(statusToken)).toBeNull(); // alter Link gilt nicht mehr
  });

  it("anonymisiert nach der Löschfrist nur ohne offene Prämie und ohne laufende Aktion", async () => {
    const ohneAktion = await neueWerbende();
    const mitLaufender = await neueWerbende();
    await aktionAnlegen(neueAktion({ empfehlungscode: mitLaufender.werbende.code }));
    const mitOffenerPraemie = await neueWerbende();
    const { aktion } = await aktionAnlegen(neueAktion({ empfehlungscode: mitOffenerPraemie.werbende.code }));
    await artikelBestellen(aktion.code, EMPFEHLUNG_MIN_ARTIKEL);
    await bisStatus(aktion.code, "abgeschlossen");
    const d = await db();
    // Alles „vor langer Zeit“: Anmeldungen und Abschluss
    const alt = new Date(Date.now() - 400 * TAG_MS);
    await d.update(werbende).set({ erstellt: alt });
    await d.update(aktionen).set({ abgeschlossenAm: alt }).where(eq(aktionen.code, aktion.code));

    const ergebnis = await loeschfristAnwenden();
    expect(ergebnis.werbende).toBeGreaterThanOrEqual(1);
    const zeile = async (id: string) => (await d.select().from(werbende).where(eq(werbende.id, id)))[0];
    expect((await zeile(ohneAktion.werbende.id)).anonymisiertAm).not.toBeNull();
    expect((await zeile(ohneAktion.werbende.id)).email).toBe("");
    expect((await zeile(mitLaufender.werbende.id)).anonymisiertAm).toBeNull();
    expect((await zeile(mitOffenerPraemie.werbende.id)).anonymisiertAm).toBeNull();
    expect(await praemieZu(aktion.code)).not.toBeNull(); // Betrag bleibt
  });
});
