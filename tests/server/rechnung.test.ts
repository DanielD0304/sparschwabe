// Paket 12: Rechnung, Abrechnung und Zahlungseingang – über die API-Routen gegen eine frische PGlite-Datenbank.
import { eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as adminGet, PATCH as adminPatch } from "@/app/api/admin/aktionen/[code]/route";
import { POST as entwurfPost } from "@/app/api/admin/aktionen/[code]/rechnungen/route";
import { DELETE as rechnungDelete, POST as rechnungPost } from "@/app/api/admin/aktionen/[code]/rechnungen/[id]/route";
import { POST as zahlungPost } from "@/app/api/admin/aktionen/[code]/zahlungen/route";
import { DELETE as zahlungDelete } from "@/app/api/admin/aktionen/[code]/zahlungen/[id]/route";
import { GET as dashboardGet } from "@/app/api/aktionen/[code]/route";
import { POST as aktionPost } from "@/app/api/aktionen/route";
import { GET as pdfGet } from "@/app/api/aktionen/[code]/rechnungen/[id]/route";
import { GET as datenGet } from "@/app/api/admin/daten/route";
import type { AdminAktionDaten, AdminDaten, DashboardDaten } from "@/data/api";
import type { RechnungKurz } from "@/data/rechnung";
import { getProdukt, PRODUKTE } from "@/data/produkte";
import { berlinTag, cent } from "@/lib/berechnungen";
import { DAUER, HONIGTOPF } from "@/lib/botSchutz";
import { protokollLaden } from "@/server/adminKonten";
import { db } from "@/server/db";
import { auskunft, loeschfristAnwenden } from "@/server/loeschen";
import { sendeMailSicher } from "@/server/mail";
import { ladeRechnung, rechnungEntwurf, rechnungStellen } from "@/server/rechnungen";
import { aktionAnlegen, bestellungSpeichern, lieferterminSetzen, statusSetzen, wegWaehlen, type NeueAktionDaten } from "@/server/repo";
import { aktionen } from "@/server/schema";
import { alsNutzer, sitzungSetzen } from "../hilfen/adminSitzung";
import { TAG_MS } from "../hilfen/daten";
import { pdfText } from "../hilfen/pdfText";
import { bisStatus } from "../hilfen/status";
import { person } from "../hilfen/person";

vi.mock("@/server/db", () => import("../hilfen/testDb"));
vi.mock("next/headers", () => import("../hilfen/adminSitzung"));
vi.mock("@/server/mail", async (original) => ({ ...(await original<typeof import("@/server/mail")>()), sendeMailSicher: vi.fn(async () => "versendet") }));

const mails = vi.mocked(sendeMailSicher);
const P19 = PRODUKTE.find((p) => p.mwstSatz === 19)!;
const P7 = PRODUKTE.find((p) => p.mwstSatz === 7)!;
const preis = (id: string) => cent(getProdukt(id)!.vk - getProdukt(id)!.gruppenanteil);

let nr = 0;
const neueAktion = (teil: Partial<NeueAktionDaten> = {}): NeueAktionDaten => ({
  gruppenname: `TSV Rechnung ${++nr}`,
  typ: "verein",
  plz: "70173",
  projekt: "Neue Trikots",
  zielbetrag: 500,
  teilnehmerGeplant: 10,
  startDatum: new Date(Date.now() - TAG_MS),
  kontakt: { name: "Kim Kontakt", email: `kim${nr}@example.org`, telefon: "0711 123" },
  volljaehrigBestaetigtAm: new Date(),
  schulleitungBestaetigtAm: null,
  lieferadresse: { strasse: "Hauptstraße 1", zusatz: "", plz: "70173", ort: "Stuttgart" },
  ...teil,
});

const besteller = { name: "Oma Erna", email: "erna@example.org" };

// Aktion mit zwei Haustür-Bestellungen (sofort bestätigt), bis „geliefert“ mit Liefertermin.
async function gelieferteAktion() {
  const { aktion, token } = await aktionAnlegen(neueAktion());
  const teilnehmerId = (await person(aktion.code)).id;
  await bestellungSpeichern({ code: aktion.code, teilnehmerId, besteller, positionen: [{ produktId: P19.id, menge: 3 }, { produktId: P7.id, menge: 2 }], quelle: "haustuer" });
  await bestellungSpeichern({ code: aktion.code, teilnehmerId, besteller, positionen: [{ produktId: P19.id, menge: 1 }], quelle: "haustuer" });
  await lieferterminSetzen(aktion.code, berlinTag(Date.now() - TAG_MS));
  await bisStatus(aktion.code, "geliefert");
  return { code: aktion.code, token, erwartet: cent(4 * preis(P19.id) + 2 * preis(P7.id)) };
}

let ipNr = 0;
const json = (url: string, method: string, body?: unknown) =>
  new Request(`http://test${url}`, {
    method,
    headers: { "Content-Type": "application/json", "x-forwarded-for": `198.51.100.${++ipNr % 250}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const params = <T,>(p: T) => ({ params: Promise.resolve(p) });

const dashboard = async (code: string, k: string) => (await (await dashboardGet(json(`/api/aktionen/${code}?k=${k}`, "GET"), params({ code }))).json()) as DashboardDaten;
const admin = async (code: string) => (await (await adminGet(json(`/api/admin/aktionen/${code}`, "GET"), params({ code }))).json()) as AdminAktionDaten;
const uebersicht = async () => (await (await datenGet()).json()) as AdminDaten;
const entwurf = (code: string) => entwurfPost(json(`/api/admin/aktionen/${code}/rechnungen`, "POST"), params({ code }));
const rechnung = (code: string, id: string, aktion: string) => rechnungPost(json(`/api/admin/aktionen/${code}/rechnungen/${id}`, "POST", { aktion }), params({ code, id }));
const zahlung = (code: string, body: Record<string, unknown>) => zahlungPost(json(`/api/admin/aktionen/${code}/zahlungen`, "POST", body), params({ code }));
const pdf = (code: string, id: string, k = "") => pdfGet(json(`/api/aktionen/${code}/rechnungen/${id}${k ? `?k=${k}` : ""}`, "GET"), params({ code, id }));

async function gestellteRechnung(code: string): Promise<RechnungKurz> {
  const e = (await (await entwurf(code)).json()).rechnung as RechnungKurz;
  const res = await rechnung(code, e.id, "stellen");
  expect(res.status).toBe(200);
  return (await res.json()).rechnung;
}

beforeEach(async () => {
  mails.mockClear();
  await alsNutzer("team", "Tina Team");
});

afterEach(() => vi.unstubAllEnvs());

describe("Ein Betrag überall", () => {
  it("Dashboard = Rechnung = offener Betrag im internen Bereich (vor jeder Zahlung)", async () => {
    const { code, token, erwartet } = await gelieferteAktion();

    // Vor der Rechnung: vorläufig, überall derselbe Betrag
    const vorher = await dashboard(code, token);
    expect(vorher.abrechnung).toMatchObject({ vorlaeufig: true, rechnung: null, stand: { betrag: erwartet, offen: erwartet } });
    expect((await admin(code)).abrechnung.stand.offen).toBe(erwartet);
    expect((await uebersicht()).abrechnungen[code].stand.offen).toBe(erwartet);

    const r = await gestellteRechnung(code);
    expect(r).toMatchObject({ status: "gestellt", betrag: erwartet });
    expect(r.nummer).toMatch(/^SW-\d{4}-\d{4}$/);

    const d = await dashboard(code, token);
    const a = await admin(code);
    const u = await uebersicht();
    expect(d.abrechnung).toMatchObject({ vorlaeufig: false, verwendungszweck: r.nummer, stand: { betrag: erwartet, offen: erwartet } });
    expect(d.abrechnung.rechnung?.nummer).toBe(r.nummer);
    expect(a.abrechnung.stand.offen).toBe(erwartet);
    expect(u.abrechnungen[code]).toMatchObject({ nummer: r.nummer, vorlaeufig: false, stand: { offen: erwartet } });
    // Dieselbe Berechnung im Detail
    expect(d.abrechnung.berechnung).toEqual(a.abrechnung.berechnung);
  });
});

describe("Rechnung erstellen und stellen", () => {
  it("erst ab Status „geliefert“ und nur mit Liefertermin", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    expect((await entwurf(aktion.code)).status).toBe(409);
    await lieferterminSetzen(aktion.code, berlinTag());
    await bisStatus(aktion.code, "eingekauft");
    expect((await entwurf(aktion.code)).status).toBe(409);
    await lieferterminSetzen(aktion.code, null);
    await statusSetzen(aktion.code, "geliefert");
    const ohneTermin = await entwurf(aktion.code);
    expect(ohneTermin.status).toBe(409);
    expect((await ohneTermin.json()).fehler).toMatch(/Liefertermin/);
    await lieferterminSetzen(aktion.code, berlinTag());
    expect((await entwurf(aktion.code)).status).toBe(201);
  });

  it("Entwurf ohne Nummer; nur_lesen darf nichts erstellen", async () => {
    const { code, token } = await gelieferteAktion();
    await alsNutzer("nur_lesen");
    expect((await entwurf(code)).status).toBe(403);
    await alsNutzer("team");
    const e = (await (await entwurf(code)).json()).rechnung as RechnungKurz;
    expect(e).toMatchObject({ status: "entwurf", nummer: null, datum: null });
    // Entwürfe sieht die Kontaktperson nicht
    expect((await dashboard(code, token)).rechnungen).toEqual([]);
    expect((await dashboard(code, token)).abrechnung.vorlaeufig).toBe(true);
  });

  it("stellt nur, was im Entwurf stand – nach einer Änderung muss neu berechnet werden", async () => {
    const { code } = await gelieferteAktion();
    const e = (await (await entwurf(code)).json()).rechnung as RechnungKurz;
    await adminPatch(json(`/api/admin/aktionen/${code}`, "PATCH", { rechnungsempfaenger: { name: "TSV e. V.", ansprechperson: "", adresse: { strasse: "Vereinsweg 3", zusatz: "", plz: "70173", ort: "Stuttgart" } } }), params({ code }));
    const res = await rechnung(code, e.id, "stellen");
    expect(res.status).toBe(409);
    expect((await res.json()).fehler).toMatch(/neu berechnen/);
    // Neu berechnen aktualisiert denselben Entwurf, danach klappt es
    const neu = await entwurf(code);
    expect(neu.status).toBe(200);
    expect((await neu.json()).rechnung.id).toBe(e.id);
    expect((await rechnung(code, e.id, "stellen")).status).toBe(200);
    expect((await ladeRechnung(code, e.id))!.inhalt.empfaenger.name).toBe("TSV e. V.");
  });

  it("eine gestellte Rechnung bleibt unverändert; Korrektur nur per Storno und neuer Rechnung", async () => {
    const { code, token, erwartet } = await gelieferteAktion();
    const r = await gestellteRechnung(code);
    const eingefroren = await ladeRechnung(code, r.id);

    // Kein zweiter Entwurf, Empfänger-Änderung wirkt nicht auf die gestellte Rechnung
    expect((await entwurf(code)).status).toBe(409);
    await adminPatch(json(`/api/admin/aktionen/${code}`, "PATCH", { rechnungsempfaenger: { name: "Anderer Verein", ansprechperson: "", adresse: { strasse: "Weg 1", zusatz: "", plz: "70173", ort: "Stuttgart" } } }), params({ code }));
    expect(await ladeRechnung(code, r.id)).toEqual(eingefroren);
    // Kampagnenweg ist ab jetzt fest
    await expect(wegWaehlen(code, 10, "kasse")).rejects.toThrow(/Rechnung ist schon gestellt/);

    const s = await rechnung(code, r.id, "stornieren");
    expect(s.status).toBe(200);
    const { rechnung: original, storno } = (await s.json()) as { rechnung: RechnungKurz; storno: RechnungKurz };
    expect(original).toMatchObject({ id: r.id, status: "storniert", nummer: r.nummer, betrag: erwartet });
    expect(storno).toMatchObject({ art: "storno", status: "gestellt", betrag: -erwartet, stornoVonNummer: r.nummer });
    const stornoVoll = (await ladeRechnung(code, storno.id))!;
    expect(stornoVoll.inhalt.berechnung.positionen.every((p) => p.menge < 0 && p.betrag < 0)).toBe(true);
    expect(stornoVoll.inhalt.berechnung.rechnungsbetrag).toBe(-erwartet);
    expect(await ladeRechnung(code, r.id)).toEqual({ ...eingefroren, status: "storniert" });
    // Zweimal stornieren geht nicht
    expect((await rechnung(code, r.id, "stornieren")).status).toBe(409);

    // Danach: wieder vorläufig, neue Rechnung mit neuem Empfänger
    expect((await dashboard(code, token)).abrechnung.vorlaeufig).toBe(true);
    const neu = await gestellteRechnung(code);
    expect(neu.nummer).not.toBe(r.nummer);
    expect((await ladeRechnung(code, neu.id))!.inhalt.empfaenger.name).toBe("Anderer Verein");
    // Die Kontaktperson sieht alle drei Belege, aber keine Entwürfe
    expect((await dashboard(code, token)).rechnungen.map((x) => x.nummer).sort()).toEqual([r.nummer, storno.nummer, neu.nummer].sort());

    const eintraege = (await protokollLaden({ aktionCode: code })).eintraege.map((e) => e.aktion);
    expect(eintraege).toEqual(expect.arrayContaining(["rechnung_erstellt", "rechnung_gestellt", "rechnung_storniert", "rechnungsempfaenger_gesetzt"]));
  });

  it("Entwurf verwerfen geht, gestellte Rechnungen nicht", async () => {
    const { code } = await gelieferteAktion();
    const e = (await (await entwurf(code)).json()).rechnung as RechnungKurz;
    expect((await rechnungDelete(json("/x", "DELETE"), params({ code, id: e.id }))).status).toBe(200);
    const r = await gestellteRechnung(code);
    expect((await rechnungDelete(json("/x", "DELETE"), params({ code, id: r.id }))).status).toBe(409);
  });
});

describe("Rechnungsnummern", () => {
  const nummerZahl = (n: string | null) => Number(n!.split("-").pop());

  it("sind lückenlos und eindeutig, auch bei gleichzeitiger Erstellung und wenn eine Rechnung scheitert", async () => {
    const faelle = await Promise.all(Array.from({ length: 6 }, () => gelieferteAktion()));
    const entwuerfe: { id: string }[] = [];
    for (const f of faelle) entwuerfe.push((await rechnungEntwurf(f.code)).rechnung);
    // Bei einer Aktion ändert sich nach dem Entwurf der Liefertermin – ihr Stellen scheitert und darf keine Nummer verbrauchen
    await lieferterminSetzen(faelle[2].code, berlinTag(Date.now() - 3 * TAG_MS));

    const ergebnisse = await Promise.allSettled(faelle.map((f, i) => rechnungStellen(f.code, entwuerfe[i].id)));
    expect(ergebnisse.filter((e) => e.status === "rejected")).toHaveLength(1);
    const nummern = ergebnisse.flatMap((e) => (e.status === "fulfilled" ? [e.value.nummer] : []));
    expect(new Set(nummern).size).toBe(5);
    const zahlen = nummern.map(nummerZahl).sort((a, b) => a - b);
    expect(zahlen).toEqual(Array.from({ length: 5 }, (_, i) => zahlen[0] + i));

    // Die nächste Rechnung schließt direkt an
    const d = await db();
    const alle = (await d.query.rechnungen.findMany()).filter((r) => r.nummer).map((r) => nummerZahl(r.nummer)).sort((a, b) => a - b);
    expect(alle).toEqual(Array.from({ length: alle.length }, (_, i) => i + 1));
  });
});

describe("Zahlungseingang", () => {
  it("Teilzahlungen, offener Betrag, Vorschlag „bezahlt“ und Protokoll", async () => {
    const { code, token, erwartet } = await gelieferteAktion();
    await gestellteRechnung(code);

    const erste = await zahlung(code, { betrag: "10,50", datum: berlinTag(), art: "bar", notiz: "bei Lieferung" });
    expect(erste.status).toBe(201);
    expect(await erste.json()).toMatchObject({ zahlung: { betrag: 10.5, art: "bar" }, stand: { bezahlt: 10.5, offen: cent(erwartet - 10.5) }, vorschlagBezahlt: false });
    expect((await dashboard(code, token)).abrechnung.stand).toMatchObject({ bezahlt: 10.5, offen: cent(erwartet - 10.5) });

    const zweite = await zahlung(code, { betrag: cent(erwartet - 10.5), datum: berlinTag(), art: "ueberweisung", notiz: "" });
    expect(await zweite.json()).toMatchObject({ stand: { offen: 0, gedeckt: true }, vorschlagBezahlt: true });
    // Nur ein Vorschlag: der Status ändert sich erst, wenn das Team bestätigt
    expect((await admin(code)).aktion.status).toBe("geliefert");
    await statusSetzen(code, "bezahlt");
    expect((await dashboard(code, token)).aktion.status).toBe("bezahlt");

    const a = await admin(code);
    expect(a.zahlungen.map((z) => z.betrag)).toEqual([10.5, cent(erwartet - 10.5)]);
    expect(a.zahlungen[0].erfasstVon).toBe("Tina Team");
    const protokoll = (await protokollLaden({ aktionCode: code })).eintraege.filter((e) => e.aktion === "zahlung_vermerkt");
    expect(protokoll).toHaveLength(2);
    expect(JSON.stringify(protokoll)).not.toContain("bei Lieferung"); // Notizen nicht im Protokoll

    // Löschen (z. B. Tippfehler) steht ebenfalls im Protokoll
    expect((await zahlungDelete(json("/x", "DELETE"), params({ code, id: a.zahlungen[0].id }))).status).toBe(200);
    expect((await admin(code)).zahlungen).toHaveLength(1);
    expect((await protokollLaden({ aktionCode: code })).eintraege.some((e) => e.aktion === "zahlung_geloescht")).toBe(true);
  });

  it("prüft Betrag, Datum und Art; nur_lesen darf nicht", async () => {
    const { code } = await gelieferteAktion();
    const gut = { betrag: 5, datum: berlinTag(), art: "bar", notiz: "" };
    expect((await zahlung(code, { ...gut, betrag: 0 })).status).toBe(400);
    expect((await zahlung(code, { ...gut, betrag: "abc" })).status).toBe(400);
    expect((await zahlung(code, { ...gut, datum: berlinTag(Date.now() + 3 * TAG_MS) })).status).toBe(400);
    expect((await zahlung(code, { ...gut, art: "paypal" })).status).toBe(400);
    await alsNutzer("nur_lesen");
    expect((await zahlung(code, gut)).status).toBe(403);
  });

  it("überfällige Rechnungen erscheinen in der Übersicht", async () => {
    const { code } = await gelieferteAktion();
    const r = await gestellteRechnung(code);
    const d = await db();
    await d.execute(sql`update rechnungen set faellig_am = '2020-01-01' where id = ${r.id}`);
    expect((await uebersicht()).abrechnungen[code]).toMatchObject({ faelligAm: "2020-01-01", stand: { ueberfaellig: true } });
  });
});

describe("PDF und Versand", () => {
  it("das PDF enthält alle Pflichtangaben", async () => {
    vi.stubEnv("RECHNUNG_ABSENDER_NAME", "Sparschwabe GmbH");
    vi.stubEnv("RECHNUNG_ABSENDER_ANSCHRIFT", "Königstraße 1, 70173 Stuttgart");
    vi.stubEnv("RECHNUNG_STEUERNUMMER", "99/123/45678");
    vi.stubEnv("RECHNUNG_UST_ID", "DE123456789");
    vi.stubEnv("RECHNUNG_IBAN", "DE02120300000000202051");
    vi.stubEnv("RECHNUNG_BIC", "BYLADEM1001");
    vi.stubEnv("RECHNUNG_BANK", "Testbank");
    const { code, token, erwartet } = await gelieferteAktion();
    const geladen = (await admin(code)).aktion;
    const r = await gestellteRechnung(code);
    const voll = (await ladeRechnung(code, r.id))!;

    const res = await pdf(code, r.id, token);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/pdf");
    const text = pdfText(new Uint8Array(await res.arrayBuffer()));
    const euro = (n: number) => new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(n).replace(/ /g, " ");
    const tag = (t: string) => t.split("-").reverse().join(".");

    // 1. Nummer, Aktion, Datum, Leistungsdatum, Empfänger, Positionen und Summen
    for (const teil of [r.nummer!, code, tag(r.datum!), tag(r.leistungsdatum), geladen.gruppenname, "z. Hd. Kim Kontakt", "Hauptstraße 1", "70173 Stuttgart"]) expect(text).toContain(teil);
    for (const p of voll.inhalt.berechnung.positionen) expect(text).toContain(p.name);
    for (const s of voll.inhalt.berechnung.steuern) {
      expect(text).toContain(`Nettobetrag ${s.satz} %`);
      expect(text).toContain(euro(s.netto));
      expect(text).toContain(euro(s.steuer));
    }
    expect(text).toContain(euro(erwartet));
    // 4. Absender, Steuernummer, USt-IdNr., Bankverbindung, Zahlungsziel
    for (const teil of ["Sparschwabe GmbH", "Königstraße 1", "Steuernummer: 99/123/45678", "USt-IdNr.: DE123456789", "DE02 1203 0000 0000 2020 51", "BYLADEM1001", "Zahlbar bis", tag(r.faelligAm!)]) {
      expect(text).toContain(teil);
    }
    expect(text).not.toContain("§ 19 UStG");
  });

  it("Kleinunternehmerregelung: Pflichthinweis, keine Steuer", async () => {
    vi.stubEnv("RECHNUNG_KLEINUNTERNEHMER", "true");
    const { code } = await gelieferteAktion();
    const r = await gestellteRechnung(code);
    const text = pdfText(new Uint8Array(await (await pdf(code, r.id)).arrayBuffer()));
    expect(text).toContain("Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.");
    expect(text).not.toContain("USt-IdNr");
    expect(text).not.toContain("Nettobetrag");
  });

  it("Kontaktperson lädt nur gestellte Rechnungen ihrer Aktion; Entwürfe nur intern", async () => {
    const { code, token } = await gelieferteAktion();
    const e = (await (await entwurf(code)).json()).rechnung as RechnungKurz;
    sitzungSetzen(undefined);
    expect((await pdf(code, e.id, token)).status).toBe(404);
    expect((await pdf(code, e.id, "falsch")).status).toBe(404);
    await alsNutzer("nur_lesen");
    expect((await pdf(code, e.id)).status).toBe(200); // Vorschau im internen Bereich
    await alsNutzer("team");
    await rechnung(code, e.id, "stellen");
    sitzungSetzen(undefined);
    expect((await pdf(code, e.id, token)).status).toBe(200);
    const fremd = await gelieferteAktion();
    expect((await pdf(fremd.code, e.id, fremd.token)).status).toBe(404);
  });

  it("Versand per Mail mit PDF-Anhang, vermerkt und protokolliert", async () => {
    const { code } = await gelieferteAktion();
    const e = (await (await entwurf(code)).json()).rechnung as RechnungKurz;
    expect((await rechnung(code, e.id, "senden")).status).toBe(409); // Entwürfe nicht
    await rechnung(code, e.id, "stellen");
    expect((await rechnung(code, e.id, "senden")).status).toBe(200);
    const mail = mails.mock.calls.at(-1)![0];
    expect(mail.an).toMatch(/^kim\d+@example\.org$/);
    expect(mail.anhaenge?.[0]).toMatchObject({ typ: "application/pdf", dateiname: expect.stringMatching(/^Rechnung-SW-\d{4}-\d{4}\.pdf$/) });
    expect(pdfText(mail.anhaenge![0].inhalt)).toContain("Zu zahlen");
    expect((await admin(code)).rechnungen[0].versendetAm).not.toBeNull();
    expect((await protokollLaden({ aktionCode: code })).eintraege.some((x) => x.aktion === "rechnung_versendet")).toBe(true);
  });
});

describe("Rechnungsempfänger beim Anlegen", () => {
  const body = (teil: Record<string, unknown> = {}) => ({
    gruppenname: `Gruppe Rechnung ${++nr}`,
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
  const empfaenger = { name: "TSV e. V.", ansprechperson: "Kassenwart", adresse: { strasse: "Vereinsweg 3", zusatz: "", plz: "70173", ort: "Stuttgart" } };

  it("ist freiwillig, wird gespeichert und geprüft", async () => {
    const mit = await aktionPost(json("/api/aktionen", "POST", body({ rechnungsempfaenger: empfaenger })));
    expect(mit.status).toBe(201);
    const { code } = await mit.json();
    expect((await admin(code)).aktion.rechnungsempfaenger).toEqual(empfaenger);
    const ohne = await aktionPost(json("/api/aktionen", "POST", body()));
    expect((await admin((await ohne.json()).code)).aktion.rechnungsempfaenger).toBeNull();
    const halb = await aktionPost(json("/api/aktionen", "POST", body({ rechnungsempfaenger: { name: "TSV e. V." } })));
    expect(halb.status).toBe(400);
  });
});

describe("Löschkonzept", () => {
  it("die Auskunft nennt Rechnungsempfänger und Rechnungsnummern", async () => {
    const { code } = await gelieferteAktion();
    const r = await gestellteRechnung(code);
    const a = await auskunft((await admin(code)).aktion.kontakt.email);
    expect(a.aktionenAlsKontaktperson.find((x) => x.code === code)).toMatchObject({ rechnungsempfaenger: null, rechnungen: [r.nummer] });
  });

  it("anonymisiert den Rechnungsempfänger an der Aktion, die gestellte Rechnung bleibt (Aufbewahrungspflicht)", async () => {
    const { code } = await gelieferteAktion();
    await adminPatch(json(`/api/admin/aktionen/${code}`, "PATCH", { rechnungsempfaenger: { name: "TSV e. V.", ansprechperson: "Kassenwart Kurt", adresse: { strasse: "Vereinsweg 3", zusatz: "", plz: "70173", ort: "Stuttgart" } } }), params({ code }));
    const r = await gestellteRechnung(code);
    const vorher = await ladeRechnung(code, r.id);
    await bisStatus(code, "abgeschlossen");
    const d = await db();
    await d.update(aktionen).set({ abgeschlossenAm: new Date(Date.now() - 400 * TAG_MS) }).where(eq(aktionen.code, code));
    await loeschfristAnwenden();
    const [row] = await d.select().from(aktionen).where(eq(aktionen.code, code));
    expect(row.rechnungsempfaenger).toBeNull();
    expect(row.anonymisiertAm).not.toBeNull();
    expect(await ladeRechnung(code, r.id)).toEqual(vorher);
    // Nach der Anonymisierung lässt sich nichts mehr ändern
    expect((await zahlung(code, { betrag: 5, datum: berlinTag(), art: "bar" })).status).toBe(409);
  });
});
