// Paket 09: persönliche Admin-Konten (Anmeldung per E-Mail-Link, Sitzungen in der Datenbank), Rollen und Änderungsprotokoll.
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PATCH as statusPatch } from "@/app/api/admin/aktionen/[code]/route";
import { POST as aufraeumenPost } from "@/app/api/admin/aufraeumen/route";
import { POST as auskunftPost } from "@/app/api/admin/auskunft/route";
import { POST as auskunftLoeschenPost } from "@/app/api/admin/auskunft/loeschen/route";
import { GET as datenGet } from "@/app/api/admin/daten/route";
import { POST as demoResetPost } from "@/app/api/admin/demo-reset/route";
import { DELETE as kampagneDelete, PATCH as kampagnePatch } from "@/app/api/admin/kampagnen/[id]/route";
import { POST as kampagnePost } from "@/app/api/admin/kampagnen/route";
import { POST as loeschenPost } from "@/app/api/admin/loeschen/route";
import { POST as bestaetigenPost } from "@/app/api/admin/login/bestaetigen/route";
import { POST as loginPost } from "@/app/api/admin/login/route";
import { POST as logoutPost } from "@/app/api/admin/logout/route";
import { GET as protokollGet } from "@/app/api/admin/protokoll/route";
import { DELETE as sitzungenDelete } from "@/app/api/admin/team/[id]/sitzungen/route";
import { PATCH as teamPatch } from "@/app/api/admin/team/[id]/route";
import { GET as teamGet, POST as teamPost } from "@/app/api/admin/team/route";
import { POST as wegPost } from "@/app/api/aktionen/[code]/weg/route";
import { ADMIN_COOKIE } from "@/lib/adminAuth";
import {
  anmeldelinkAnfordern,
  anmeldelinkEinloesen,
  nutzerAendern,
  nutzerAnlegen,
  nutzerZurSitzung,
  protokollLaden,
  sitzungErzeugen,
  sitzungPruefen,
} from "@/server/adminKonten";
import { db } from "@/server/db";
import { sendeMailSicher } from "@/server/mail";
import { aktionAnlegen } from "@/server/repo";
import { adminNutzer, adminSitzungen } from "@/server/schema";
import { seedFallsLeer } from "@/server/seed";
import * as schema from "@/server/schema";
import { alsNutzer, sitzungSetzen } from "../hilfen/adminSitzung";
import { TAG_MS } from "../hilfen/daten";

vi.mock("@/server/db", () => import("../hilfen/testDb"));
vi.mock("next/headers", () => import("../hilfen/adminSitzung"));
vi.mock("@/server/mail", async (original) => ({ ...(await original<typeof import("@/server/mail")>()), sendeMailSicher: vi.fn(async () => "versendet") }));

const mails = vi.mocked(sendeMailSicher);

const MIN = 60_000;
let nr = 0;
const json = (url: string, method: string, body?: unknown) =>
  new Request(`http://test${url}`, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const params = <T,>(p: T) => ({ params: Promise.resolve(p) });

async function neueAktion() {
  const { aktion, token } = await aktionAnlegen({
    gruppenname: `TSV Konten ${++nr}`,
    typ: "verein",
    plz: "70173",
    projekt: "Neue Bälle",
    zielbetrag: 500,
    teilnehmerGeplant: 10,
    startDatum: new Date(Date.now() - TAG_MS),
    kontakt: { name: "Kim Kontakt", email: `kim${nr}@example.org`, telefon: "" },
    volljaehrigBestaetigtAm: new Date(),
    schulleitungBestaetigtAm: null,
  });
  return { aktion, token };
}

beforeAll(() => {
  vi.stubEnv("DEMO_DATEN", "false");
});

beforeEach(() => {
  sitzungSetzen(undefined);
  mails.mockClear();
});

describe("Anmeldung per E-Mail-Link", () => {
  it("Link gilt einmal und nur 15 Minuten", async () => {
    const n = await nutzerAnlegen({ name: "Lea Link", email: "lea@team.example.org", rolle: "team" });
    const jetzt = new Date();

    const a = await anmeldelinkAnfordern("LEA@team.example.org ", jetzt);
    expect(a?.nutzer.id).toBe(n.id);
    const { nutzer, sitzung } = await anmeldelinkEinloesen(a!.schluessel, jetzt);
    expect(nutzer.name).toBe("Lea Link");
    expect((await nutzerZurSitzung(sitzung.wert))?.id).toBe(n.id);
    await expect(anmeldelinkEinloesen(a!.schluessel, jetzt)).rejects.toMatchObject({ status: 401 });

    const b = await anmeldelinkAnfordern("lea@team.example.org", jetzt);
    await expect(anmeldelinkEinloesen(b!.schluessel, new Date(jetzt.getTime() + 16 * MIN))).rejects.toMatchObject({ status: 401 });
    const c = await anmeldelinkAnfordern("lea@team.example.org", jetzt);
    await expect(anmeldelinkEinloesen(c!.schluessel, new Date(jetzt.getTime() + 14 * MIN))).resolves.toBeTruthy();
  });

  it("Sitzung läuft nach 8 Stunden ab; Schlüssel und Links nur als Hash gespeichert", async () => {
    const n = await nutzerAnlegen({ name: "Sam Sitzung", email: "sam@team.example.org", rolle: "team" });
    const jetzt = new Date();
    const { wert } = await sitzungErzeugen(n.id, jetzt);
    expect(await nutzerZurSitzung(wert, new Date(jetzt.getTime() + 7.9 * 60 * MIN))).not.toBeNull();
    expect(await nutzerZurSitzung(wert, new Date(jetzt.getTime() + 8 * 60 * MIN + 1))).toBeNull();
    const d = await db();
    const zeilen = await d.select().from(adminSitzungen).where(eq(adminSitzungen.nutzerId, n.id));
    expect(zeilen.map((z) => z.hash)).not.toContain(wert);
    expect(zeilen[0].hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("Login-API antwortet immer gleich und schickt nur aktiven Konten eine Mail; Einlösen setzt das Cookie", async () => {
    await nutzerAnlegen({ name: "Mia Mail", email: "mia@team.example.org", rolle: "nur_lesen" });
    const unbekannt = await loginPost(json("/api/admin/login", "POST", { email: "niemand@example.org" }));
    expect(unbekannt.status).toBe(200);
    expect(mails).not.toHaveBeenCalled();

    const bekannt = await loginPost(json("/api/admin/login", "POST", { email: "mia@team.example.org" }));
    expect(bekannt.status).toBe(200);
    expect(await bekannt.json()).toEqual(await unbekannt.json());
    expect(mails).toHaveBeenCalledTimes(1);
    const mail = mails.mock.calls[0][0];
    expect(mail.an).toBe("mia@team.example.org");
    const schluessel = new URL(mail.text.match(/https?:\/\/\S+/)![0]).searchParams.get("t")!;

    const res = await bestaetigenPost(json("/api/admin/login/bestaetigen", "POST", { t: schluessel }));
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`${ADMIN_COOKIE}=`);
    expect(cookie.toLowerCase()).toContain("httponly");
    expect((await bestaetigenPost(json("/api/admin/login/bestaetigen", "POST", { t: schluessel }))).status).toBe(401);
  });

  it("„Gerät merken“: Sitzung gilt 30 Tage und verlängert sich bei Nutzung, ohne Häkchen bleibt es bei 8 Stunden", async () => {
    const n = await nutzerAnlegen({ name: "Gerd Gerät", email: "gerd@team.example.org", rolle: "team" });
    const jetzt = new Date();
    const tag = 24 * 60 * MIN;

    const ohne = await anmeldelinkAnfordern("gerd@team.example.org", jetzt);
    const kurz = (await anmeldelinkEinloesen(ohne!.schluessel, jetzt)).sitzung;
    expect(kurz.ablauf.getTime() - jetzt.getTime()).toBe(8 * 60 * MIN);
    expect((await sitzungPruefen(kurz.wert, jetzt))?.verlaengertBis).toBeNull();

    const mit = await anmeldelinkAnfordern("gerd@team.example.org", jetzt);
    const lang = (await anmeldelinkEinloesen(mit!.schluessel, jetzt, true)).sitzung;
    expect(lang.ablauf.getTime() - jetzt.getTime()).toBe(30 * tag);
    // Am selben Tag keine Verlängerung (kein Schreiben bei jedem Klick)
    expect((await sitzungPruefen(lang.wert, new Date(jetzt.getTime() + 60 * MIN)))?.verlaengertBis).toBeNull();
    // Nach 20 Tagen Nutzung wieder volle 30 Tage …
    const spaeter = new Date(jetzt.getTime() + 20 * tag);
    const p = await sitzungPruefen(lang.wert, spaeter);
    expect(p?.nutzer.id).toBe(n.id);
    expect(p?.verlaengertBis?.getTime()).toBe(spaeter.getTime() + 30 * tag);
    expect(await nutzerZurSitzung(lang.wert, new Date(spaeter.getTime() + 29 * tag))).not.toBeNull();
    // … ohne Nutzung läuft sie ab
    expect(await sitzungPruefen(lang.wert, new Date(spaeter.getTime() + 30 * tag + 1))).toBeNull();
  });

  it("Einlösen mit merken: true setzt ein Cookie für 30 Tage", async () => {
    await nutzerAnlegen({ name: "Mo Merken", email: "mo@team.example.org", rolle: "team" });
    await loginPost(json("/api/admin/login", "POST", { email: "mo@team.example.org" }));
    const schluessel = new URL(mails.mock.calls[0][0].text.match(/https?:\/\/\S+/)![0]).searchParams.get("t")!;
    const res = await bestaetigenPost(json("/api/admin/login/bestaetigen", "POST", { t: schluessel, merken: true }));
    expect(res.status).toBe(200);
    const ablauf = new Date(/expires=([^;]+)/i.exec(res.headers.get("set-cookie") ?? "")![1]);
    expect(ablauf.getTime() - Date.now()).toBeGreaterThan(29 * 24 * 60 * MIN);
  });

  it("Abmelden löscht die Sitzung", async () => {
    const { sitzung } = await alsNutzer("team");
    expect(await nutzerZurSitzung(sitzung)).not.toBeNull();
    expect((await logoutPost()).status).toBe(200);
    expect(await nutzerZurSitzung(sitzung)).toBeNull();
    expect((await datenGet()).status).toBe(401);
  });
});

describe("Deaktivierte Konten", () => {
  it("können sich nicht anmelden, und die laufende Sitzung endet", async () => {
    const { nutzer: admin, sitzung: adminSitzung } = await alsNutzer("admin");
    const { nutzer: ex, sitzung: exSitzung } = await alsNutzer("team", "Ex Kollege");
    const alterLink = await anmeldelinkAnfordern(ex.email);
    expect(alterLink).not.toBeNull();

    sitzungSetzen(exSitzung);
    expect((await datenGet()).status).toBe(200);

    sitzungSetzen(adminSitzung);
    const res = await teamPatch(json(`/api/admin/team/${ex.id}`, "PATCH", { aktiv: false }), params({ id: ex.id }));
    expect(res.status).toBe(200);

    // Laufende Sitzung beendet
    sitzungSetzen(exSitzung);
    expect((await datenGet()).status).toBe(401);
    expect(await nutzerZurSitzung(exSitzung)).toBeNull();
    // Neuer Link wird nicht ausgestellt, ein vorher angeforderter nicht eingelöst
    expect(await anmeldelinkAnfordern(ex.email)).toBeNull();
    await expect(anmeldelinkEinloesen(alterLink!.schluessel)).rejects.toMatchObject({ status: 401 });
    mails.mockClear();
    await loginPost(json("/api/admin/login", "POST", { email: ex.email }));
    expect(mails).not.toHaveBeenCalled();

    // Protokolliert mit Namen
    const { eintraege } = await protokollLaden({ aktion: "nutzer_geaendert" });
    expect(eintraege[0]).toMatchObject({ nutzerName: admin.name, datensatz: ex.id, details: { aktiv: { von: true, nach: false } } });
  });

  it("ein Admin kann alle Sitzungen einer Person beenden", async () => {
    const { sitzung: adminSitzung } = await alsNutzer("admin");
    const { nutzer, sitzung: s1 } = await alsNutzer("team");
    const { wert: s2 } = await sitzungErzeugen(nutzer.id);
    sitzungSetzen(adminSitzung);
    const res = await sitzungenDelete(json(`/api/admin/team/${nutzer.id}/sitzungen`, "DELETE"), params({ id: nutzer.id }));
    expect(await res.json()).toEqual({ beendet: 2 });
    expect(await nutzerZurSitzung(s1)).toBeNull();
    expect(await nutzerZurSitzung(s2)).toBeNull();
    expect(await anmeldelinkAnfordern(nutzer.email)).not.toBeNull(); // Konto bleibt aktiv
  });

  it("der letzte aktive Admin lässt sich weder deaktivieren noch herabstufen", async () => {
    const d = await db();
    await d.update(adminNutzer).set({ aktiv: false }).where(eq(adminNutzer.rolle, "admin"));
    const letzter = await nutzerAnlegen({ name: "Letzte Admin", email: "letzte@team.example.org", rolle: "admin" });
    await expect(nutzerAendern(letzter.id, { aktiv: false })).rejects.toMatchObject({ status: 409 });
    await expect(nutzerAendern(letzter.id, { rolle: "team" })).rejects.toMatchObject({ status: 409 });
    const zweite = await nutzerAnlegen({ name: "Zweite Admin", email: "zweite@team.example.org", rolle: "admin" });
    await expect(nutzerAendern(letzter.id, { rolle: "team" })).resolves.toBeTruthy();
    await expect(nutzerAendern(zweite.id, { aktiv: false })).rejects.toMatchObject({ status: 409 });
  });
});

describe("Rollen", () => {
  it("nur_lesen sieht alles, bekommt bei schreibenden APIs aber 403", async () => {
    const { aktion, token } = await neueAktion();
    await alsNutzer("nur_lesen");

    const daten = await datenGet();
    expect(daten.status).toBe(200);
    const a = (await daten.json()).aktionen.find((x: { code: string }) => x.code === aktion.code);
    expect(a.verwaltungsToken).toBe(""); // sonst ließe sich über das Dashboard ändern
    expect((await teamGet()).status).toBe(200);
    expect((await protokollGet(json("/api/admin/protokoll", "GET"))).status).toBe(200);
    expect((await auskunftPost(json("/api/admin/auskunft", "POST", { email: "x@example.org" }))).status).toBe(200);

    const schreibend: [string, () => Promise<Response>][] = [
      ["Status", () => statusPatch(json(`/api/admin/aktionen/${aktion.code}`, "PATCH", { status: "pausiert" }), params({ code: aktion.code }))],
      ["Aufräumen", () => aufraeumenPost()],
      ["Löschfrist", () => loeschenPost()],
      ["Löschung auf Anfrage", () => auskunftLoeschenPost(json("/api/admin/auskunft/loeschen", "POST", { email: "x@example.org" }))],
      ["Demo-Reset", () => demoResetPost()],
      ["Kampagne speichern", () => kampagnePost(json("/api/admin/kampagnen", "POST", {}))],
      ["Kampagne umschalten", () => kampagnePatch(json("/api/admin/kampagnen/k", "PATCH"), params({ id: "k" }))],
      ["Kampagne löschen", () => kampagneDelete(json("/api/admin/kampagnen/k", "DELETE"), params({ id: "k" }))],
      ["Nutzer anlegen", () => teamPost(json("/api/admin/team", "POST", { name: "Neu", email: "neu@example.org", rolle: "admin" }))],
      ["Nutzer ändern", () => teamPatch(json("/api/admin/team/x", "PATCH", { rolle: "admin" }), params({ id: "x" }))],
      ["Sitzungen beenden", () => sitzungenDelete(json("/api/admin/team/x/sitzungen", "DELETE"), params({ id: "x" }))],
      ["Dashboard ohne Verwaltungslink", () => wegPost(json(`/api/aktionen/${aktion.code}/weg`, "POST", { abArtikeln: 10, spur: "kasse" }), params({ code: aktion.code }))],
    ];
    for (const [name, aufruf] of schreibend) {
      const res = await aufruf();
      expect(res.status, name).toBe(403);
      expect((await res.json()).fehler, name).toBe("Dafür fehlt dir die Berechtigung.");
    }
    // Mit Verwaltungslink ist es die Kontaktperson – das hängt nicht an der Admin-Rolle
    const mitLink = await wegPost(json(`/api/aktionen/${aktion.code}/weg`, "POST", { k: token, abArtikeln: 1, spur: "kasse" }), params({ code: aktion.code }));
    expect(mitLink.status).not.toBe(403);
  });

  it("team darf Aktionen bearbeiten, aber keine Nutzer, Kampagnen oder Löschfunktionen", async () => {
    const { aktion } = await neueAktion();
    await alsNutzer("team");
    expect((await statusPatch(json(`/api/admin/aktionen/${aktion.code}`, "PATCH", { status: "pausiert" }), params({ code: aktion.code }))).status).toBe(200);
    expect((await teamPost(json("/api/admin/team", "POST", { name: "Neu", email: "neu2@example.org", rolle: "team" }))).status).toBe(403);
    expect((await kampagneDelete(json("/api/admin/kampagnen/k", "DELETE"), params({ id: "k" }))).status).toBe(403);
    expect((await loeschenPost()).status).toBe(403);
    expect((await aufraeumenPost()).status).toBe(403);
  });

  it("ohne Sitzung 401, mit alter Cookie-Form aus der Passwort-Zeit ebenfalls", async () => {
    expect((await datenGet()).status).toBe(401);
    sitzungSetzen(`${Date.now() + 3_600_000}.abcdef0123456789`);
    expect((await datenGet()).status).toBe(401);
  });

  it("admin legt Konten an; doppelte Adressen werden abgelehnt", async () => {
    await alsNutzer("admin");
    const res = await teamPost(json("/api/admin/team", "POST", { name: "Nora Neu", email: "Nora@Team.example.org", rolle: "nur_lesen" }));
    expect(res.status).toBe(201);
    expect((await res.json()).nutzer).toMatchObject({ name: "Nora Neu", email: "nora@team.example.org", rolle: "nur_lesen", aktiv: true });
    expect((await teamPost(json("/api/admin/team", "POST", { name: "Nora", email: "nora@team.example.org", rolle: "team" }))).status).toBe(409);
    expect((await teamPost(json("/api/admin/team", "POST", { name: "Ohne Rolle", email: "or@team.example.org", rolle: "chef" }))).status).toBe(400);
  });
});

describe("Protokoll", () => {
  it("jede Statusänderung erscheint mit Namen, filterbar nach Aktion und Nutzer", async () => {
    const { aktion } = await neueAktion();
    const { nutzer } = await alsNutzer("team", "Tina Team");
    await statusPatch(json(`/api/admin/aktionen/${aktion.code}`, "PATCH", { status: "pausiert" }), params({ code: aktion.code }));
    await statusPatch(json(`/api/admin/aktionen/${aktion.code}`, "PATCH", { status: "pausiert" }), params({ code: aktion.code })); // unverändert
    await statusPatch(json(`/api/admin/aktionen/${aktion.code}`, "PATCH", { status: "laufend" }), params({ code: aktion.code }));

    const res = await protokollGet(json(`/api/admin/protokoll?aktion=status_geaendert&nutzer=${nutzer.id}`, "GET"));
    const { eintraege } = await res.json();
    expect(eintraege).toHaveLength(2);
    expect(eintraege[0]).toMatchObject({ nutzerName: "Tina Team", nutzerId: nutzer.id, aktion: "status_geaendert", aktionCode: aktion.code, details: { von: "pausiert", nach: "laufend" } });
    expect(eintraege[1]).toMatchObject({ nutzerName: "Tina Team", details: { von: "laufend", nach: "pausiert" } });

    const andere = await protokollGet(json(`/api/admin/protokoll?aktion=kampagne_geloescht&nutzer=${nutzer.id}`, "GET"));
    expect((await andere.json()).eintraege).toEqual([]);
  });

  it("schreibende Admin-APIs protokollieren; Auskunft und Löschung ohne E-Mail-Adresse", async () => {
    const { nutzer } = await alsNutzer("admin", "Ada Admin");
    await loeschenPost();
    await aufraeumenPost();
    await auskunftPost(json("/api/admin/auskunft", "POST", { email: "geheim@example.org" }));
    await auskunftLoeschenPost(json("/api/admin/auskunft/loeschen", "POST", { email: "geheim@example.org" }));
    const { eintraege } = await protokollLaden({ nutzerId: nutzer.id });
    expect(eintraege.map((e) => e.aktion).sort()).toEqual(["auskunft_abgefragt", "auskunft_geloescht", "bestellungen_aufgeraeumt", "loeschfrist_angewendet"]);
    expect(JSON.stringify(eintraege)).not.toContain("geheim@example.org");
  });

  it("Anmelden wird protokolliert", async () => {
    const n = await nutzerAnlegen({ name: "Paul Protokoll", email: "paul@team.example.org", rolle: "team" });
    const link = await anmeldelinkAnfordern(n.email);
    await anmeldelinkEinloesen(link!.schluessel);
    const { eintraege } = await protokollLaden({ nutzerId: n.id, aktion: "angemeldet" });
    expect(eintraege).toHaveLength(1);
    expect(eintraege[0].nutzerName).toBe("Paul Protokoll");
  });
});

describe("Ersteinrichtung", () => {
  const frischeDb = async () => {
    const d = drizzle(new PGlite(), { schema });
    await migrate(d, { migrationsFolder: path.join(process.cwd(), "drizzle") });
    return d as unknown as Parameters<typeof seedFallsLeer>[0];
  };

  it("ADMIN_ERSTE_EMAIL legt beim ersten Start einen Admin an, aber nur solange es kein Konto gibt", async () => {
    vi.stubEnv("ADMIN_ERSTE_EMAIL", " Chefin@Example.org ");
    const d = await frischeDb();
    await seedFallsLeer(d);
    await seedFallsLeer(d); // zweiter Start: nichts Neues
    const konten = await d.select().from(adminNutzer);
    expect(konten).toHaveLength(1);
    expect(konten[0]).toMatchObject({ email: "chefin@example.org", name: "chefin", rolle: "admin", aktiv: true });

    vi.stubEnv("ADMIN_ERSTE_EMAIL", "andere@example.org");
    await seedFallsLeer(d);
    expect(await d.select().from(adminNutzer)).toHaveLength(1);
    vi.stubEnv("ADMIN_ERSTE_EMAIL", "");
  });

  it("ohne ADMIN_ERSTE_EMAIL wird kein Konto angelegt", async () => {
    vi.stubEnv("ADMIN_ERSTE_EMAIL", "");
    const d = await frischeDb();
    await seedFallsLeer(d);
    expect(await d.select().from(adminNutzer)).toEqual([]);
  });
});
