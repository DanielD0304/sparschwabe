// Paket 13: Übergabeliste – Haken nur mit gültigem Verwaltungslink, Summen im Dashboard, eigene Liste für Teilnehmende.
// Getestet über Repo und API-Routen gegen eine frische PGlite-Datenbank.
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as dashboardGet } from "@/app/api/aktionen/[code]/route";
import { POST as uebergabePost } from "@/app/api/aktionen/[code]/uebergabe/route";
import { GET as teilnehmerGet } from "@/app/api/s/[code]/uebergabe/route";
import type { DashboardDaten, TeilnehmerUebergabe } from "@/data/api";
import { aktionKennzahlen } from "@/lib/berechnungen";
import { db } from "@/server/db";
import { aktionAnlegen, bestellungBestaetigen, bestellungSpeichern, ladeBestellungen, teilnehmerEintragen, uebergabeSetzen, type NeueAktionDaten } from "@/server/repo";
import { bestellungen } from "@/server/schema";
import { alsNutzer, sitzungSetzen } from "../hilfen/adminSitzung";
import { TAG_MS } from "../hilfen/daten";
import { bisStatus } from "../hilfen/status";

vi.mock("@/server/db", () => import("../hilfen/testDb"));
vi.mock("@/server/mail", async (original) => ({ ...(await original<typeof import("@/server/mail")>()), sendeMailSicher: vi.fn(async () => "versendet") }));
vi.mock("next/headers", () => import("../hilfen/adminSitzung"));

beforeAll(() => {
  vi.stubEnv("DEMO_DATEN", "false");
});
beforeEach(() => sitzungSetzen(undefined));

let nr = 0;
const neueAktion = (): NeueAktionDaten => ({
  gruppenname: `TSV Übergabe ${++nr}`,
  typ: "verein",
  plz: "70173",
  projekt: "Neue Tore",
  zielbetrag: 500,
  teilnehmerGeplant: 10,
  startDatum: new Date(Date.now() - TAG_MS),
  kontakt: { name: "Kim K.", email: "kim@example.org", telefon: "" },
  volljaehrigBestaetigtAm: new Date(),
  schulleitungBestaetigtAm: null,
});

// Zwei Teilnehmende mit Haustür-Bestellungen, eine bestätigte und eine unbestätigte Online-Bestellung ohne Zuordnung
// (Altbestand aus der Zeit des allgemeinen Sammel-Links: neu geht das nicht mehr, deshalb Zuordnung danach entfernt)
async function aufbau(status: "geliefert" | "eingekauft" = "geliefert") {
  const { aktion, token } = await aktionAnlegen(neueAktion());
  const anna = await teilnehmerEintragen(aktion.code, "Anna B.");
  const ben = await teilnehmerEintragen(aktion.code, "Ben C.");
  const haustuer = async (teilnehmerId: string, name: string, menge: number) =>
    (await bestellungSpeichern({ code: aktion.code, teilnehmerId, besteller: { name, email: "" }, positionen: [{ produktId: "honig-200-wildbluete", menge }], quelle: "haustuer" })).bestellung;
  const a1 = await haustuer(anna.id, "Familie Weber", 1);
  const a2 = await haustuer(anna.id, "Herr Ott", 2);
  const b1 = await haustuer(ben.id, "Frau Lang", 3);
  const link = (
    await bestellungSpeichern({ code: aktion.code, teilnehmerId: ben.id, besteller: { name: "Opa Kurt", email: "kurt@example.org" }, positionen: [{ produktId: "saatgut-erdbeere", menge: 1 }], quelle: "sammellink" })
  ).bestellung;
  const d = await db();
  await d.update(bestellungen).set({ teilnehmerId: null }).where(eq(bestellungen.id, link.id));
  const [{ zugriffsToken }] = await d.select({ zugriffsToken: bestellungen.zugriffsToken }).from(bestellungen).where(eq(bestellungen.id, link.id));
  await bestellungBestaetigen(zugriffsToken);
  const offen = (
    await bestellungSpeichern({ code: aktion.code, teilnehmerId: ben.id, besteller: { name: "Unbekannt", email: "u@example.org" }, positionen: [{ produktId: "honig-200-wildbluete", menge: 1 }], quelle: "sammellink" })
  ).bestellung;
  await d.update(bestellungen).set({ teilnehmerId: null }).where(eq(bestellungen.id, offen.id));
  await bisStatus(aktion.code, status);
  return { code: aktion.code, token, anna, ben, a1, a2, b1, link, offen };
}

const ctx = (code: string) => ({ params: Promise.resolve({ code }) });
const haken = (code: string, body: Record<string, unknown>) =>
  uebergabePost(new Request(`http://x/api/aktionen/${code}/uebergabe`, { method: "POST", headers: { "x-forwarded-for": "10.0.0.13" }, body: JSON.stringify(body) }), ctx(code));
const dashboard = async (code: string, k?: string) =>
  (await (await dashboardGet(new Request(`http://x/api/aktionen/${code}${k ? `?k=${encodeURIComponent(k)}` : ""}`), ctx(code))).json()) as DashboardDaten;

describe("Übergabe-Haken", () => {
  it("lassen sich nur mit gültigem Verwaltungslink setzen", async () => {
    const z = await aufbau();
    const body = { bestellungId: z.a1.id, feld: "uebergeben", erledigt: true };
    expect((await haken(z.code, body)).status).toBe(404); // ohne Link
    expect((await haken(z.code, { ...body, k: "falsch" })).status).toBe(404);
    expect((await haken(z.code, { ...body, k: `${z.token.slice(0, -1)}${z.token.endsWith("x") ? "y" : "x"}` })).status).toBe(404);
    // Auch eine Admin-Sitzung ersetzt den Verwaltungslink hier nicht
    await alsNutzer("admin");
    expect((await haken(z.code, body)).status).toBe(404);
    sitzungSetzen(undefined);
    // Verwaltungslink einer anderen Aktion gilt nicht
    const fremd = await aktionAnlegen(neueAktion());
    expect((await haken(z.code, { ...body, k: fremd.token })).status).toBe(404);
    expect((await ladeBestellungen(z.code)).find((b) => b.id === z.a1.id)?.uebergebenAm).toBeNull();

    expect((await haken(z.code, { ...body, k: z.token })).status).toBe(200);
    const gespeichert = (await ladeBestellungen(z.code)).find((b) => b.id === z.a1.id)!;
    expect(gespeichert.uebergebenAm).not.toBeNull();
    expect(gespeichert.kassiertAm).toBeNull();
  });

  it("speichert den Zeitpunkt, behält ihn beim erneuten Setzen und entfernt ihn wieder", async () => {
    const z = await aufbau();
    const erst = await uebergabeSetzen(z.code, z.b1.id, "kassiert", true);
    expect(erst.kassiertAm).not.toBeNull();
    await new Promise((r) => setTimeout(r, 5));
    expect((await uebergabeSetzen(z.code, z.b1.id, "kassiert", true)).kassiertAm).toBe(erst.kassiertAm);
    expect((await uebergabeSetzen(z.code, z.b1.id, "kassiert", false)).kassiertAm).toBeNull();
  });

  it("lehnt ab vor der Lieferung, bei unbestätigten oder fremden Bestellungen und ungültigen Angaben", async () => {
    const frueh = await aufbau("eingekauft");
    expect((await haken(frueh.code, { k: frueh.token, bestellungId: frueh.a1.id, feld: "kassiert", erledigt: true })).status).toBe(409);
    const z = await aufbau();
    expect((await haken(z.code, { k: z.token, bestellungId: z.offen.id, feld: "kassiert", erledigt: true })).status).toBe(404);
    expect((await haken(z.code, { k: z.token, bestellungId: frueh.a1.id, feld: "kassiert", erledigt: true })).status).toBe(404);
    expect((await haken(z.code, { k: z.token, bestellungId: z.a1.id, feld: "bezahlt", erledigt: true })).status).toBe(400);
    expect((await haken(z.code, { k: z.token, bestellungId: z.a1.id, feld: "kassiert", erledigt: "ja" })).status).toBe(400);
  });
});

describe("Übergabeliste im Dashboard", () => {
  it("erscheint erst ab Lieferung", async () => {
    const z = await aufbau("eingekauft");
    const d = await dashboard(z.code, z.token);
    expect(d.uebergabe).toBeNull();
    expect(d.abhaken).toBe(false);
  });

  it("Summen stimmen mit der Bestelltabelle überein", async () => {
    const z = await aufbau();
    await uebergabeSetzen(z.code, z.a2.id, "kassiert", true);
    await uebergabeSetzen(z.code, z.a2.id, "uebergeben", true);
    await uebergabeSetzen(z.code, z.link.id, "uebergeben", true);
    const d = await dashboard(z.code, z.token);
    const u = d.uebergabe!;
    expect(d.abhaken).toBe(true);
    const k = aktionKennzahlen(d.aktion, d.bestellungen);
    expect(u.summen.zuKassieren).toBe(k.umsatz);
    expect(u.summen.anzahl).toBe(d.bestellungen.length);
    expect(u.summen.anzahl).toBe(4); // die unbestätigte zählt nicht
    const a2 = u.bloecke.flatMap((b) => b.bestellungen).find((b) => b.id === z.a2.id)!;
    expect(u.summen.kassiert).toBe(a2.betrag);
    expect(u.summen.offen).toBeCloseTo(k.umsatz - a2.betrag, 2);
    expect(u.summen.offeneUebergaben).toBe(2);
    expect(u.bloecke.map((b) => b.name)).toEqual(["Anna B.", "Ben C.", "Ohne Zuordnung (Sammel-Link)"]);
    expect(u.bloecke[0].bestellungen.map((b) => b.besteller)).toEqual(["Familie Weber", "Herr Ott"]);
  });

  it("ist über eine Admin-Sitzung ohne Verwaltungslink nur lesbar", async () => {
    const z = await aufbau();
    await alsNutzer("team");
    const d = await dashboard(z.code);
    expect(d.uebergabe).not.toBeNull();
    expect(d.abhaken).toBe(false);
  });
});

describe("Übergabeliste für Teilnehmende", () => {
  const abrufen = (code: string, t?: string) => teilnehmerGet(new Request(`http://x/api/s/${code}/uebergabe${t ? `?t=${encodeURIComponent(t)}` : ""}`), ctx(code));

  it("zeigt nur die eigenen Bestellungen, ohne E-Mail-Adressen und IDs", async () => {
    const z = await aufbau();
    await uebergabeSetzen(z.code, z.a1.id, "uebergeben", true);
    const res = await abrufen(z.code, z.anna.schluessel);
    expect(res.status).toBe(200);
    const d = (await res.json()) as TeilnehmerUebergabe;
    expect(d.name).toBe("Anna B.");
    expect(d.bereit).toBe(true);
    expect(d.bestellungen.map((b) => b.besteller)).toEqual(["Familie Weber", "Herr Ott"]);
    expect(d.bestellungen[0].uebergebenAm).not.toBeNull();
    expect(d.summen?.anzahl).toBe(2);
    const json = JSON.stringify(d);
    expect(json).not.toContain("Frau Lang");
    expect(json).not.toContain("@");
    expect(json).not.toContain(z.a1.id);
  });

  it("braucht einen gültigen persönlichen Schlüssel und zeigt vor der Lieferung nichts", async () => {
    const z = await aufbau("eingekauft");
    expect((await abrufen(z.code)).status).toBe(404);
    expect((await abrufen(z.code, "falsch")).status).toBe(404);
    const d = (await (await abrufen(z.code, z.ben.schluessel)).json()) as TeilnehmerUebergabe;
    expect(d.bereit).toBe(false);
    expect(d.bestellungen).toEqual([]);
    expect(d.summen).toBeNull();
  });
});
