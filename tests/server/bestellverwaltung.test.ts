// Paket 05: Die Kontaktperson verwaltet Bestellungen im Dashboard (bis Bestellschluss) und erneuert ihren Verwaltungslink.
// Getestet über Repo und API-Routen gegen eine frische PGlite-Datenbank.
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE as verwaltenDelete, PATCH as verwaltenPatch, POST as verwaltenPost } from "@/app/api/aktionen/[code]/bestellungen/[id]/route";
import { GET as dashboardGet } from "@/app/api/aktionen/[code]/route";
import { POST as erneuernPost } from "@/app/api/aktionen/[code]/verwaltungslink/route";
import { POST as anfordernPost } from "@/app/api/verwaltungslink/route";
import type { DashboardDaten } from "@/data/api";
import type { Bestellung } from "@/data/types";
import { DAUER, HONIGTOPF } from "@/lib/botSchutz";
import { aktionKennzahlen } from "@/lib/berechnungen";
import { db } from "@/server/db";
import { sendeMailSicher } from "@/server/mail";
import {
  Ablehnung,
  aktionAnlegen,
  bestellungSpeichern,
  bestellungVerwaltenAendern,
  bestellungVerwaltenBestaetigen,
  bestellungVerwaltenStornieren,
  ladeAktion,
  ladeBestellungen,
  teilnehmerEintragen,
  type NeueAktionDaten,
} from "@/server/repo";
import { aktionen } from "@/server/schema";
import { TAG_MS } from "../hilfen/daten";

vi.mock("@/server/db", () => import("../hilfen/testDb"));
vi.mock("@/server/mail", async (original) => ({ ...(await original<typeof import("@/server/mail")>()), sendeMailSicher: vi.fn(async () => "versendet") }));
// Keine Admin-Sitzung: Zugriff nur über den Verwaltungslink
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

const mails = vi.mocked(sendeMailSicher);

beforeAll(() => {
  vi.stubEnv("DEMO_DATEN", "false");
});
beforeEach(() => {
  mails.mockClear();
});

let aktionNr = 0;
const neueAktion = (): NeueAktionDaten => ({
  gruppenname: `TSV Verwaltung ${++aktionNr}`,
  typ: "verein",
  plz: "70173",
  projekt: "Neue Tore",
  zielbetrag: 500,
  teilnehmerGeplant: 10,
  startDatum: new Date(Date.now() - TAG_MS),
  kontakt: { name: "Kim K.", email: "Kim@Example.org", telefon: "0711 123456" },
  volljaehrigBestaetigtAm: new Date(),
  schulleitungBestaetigtAm: null,
});

// Aktion mit zwei Teilnehmenden, einer Haustür- und einer unbestätigten Online-Bestellung (beide für Anna)
async function aufbau() {
  const { aktion, token } = await aktionAnlegen(neueAktion());
  const anna = await teilnehmerEintragen(aktion.code, "Anna B.");
  const ben = await teilnehmerEintragen(aktion.code, "Ben C.");
  const haustuer = await bestellungSpeichern({
    code: aktion.code,
    teilnehmerId: anna.id,
    besteller: { name: "Familie Weber", email: "" },
    positionen: [{ produktId: "honig-200-wildbluete", menge: 1 }],
    quelle: "haustuer",
  });
  const offen = await bestellungSpeichern({
    code: aktion.code,
    teilnehmerId: anna.id,
    besteller: { name: "Opa Kurt", email: "kurt@example.org" },
    positionen: [{ produktId: "honig-200-wildbluete", menge: 2 }],
    quelle: "sammellink",
  });
  mails.mockClear();
  return { code: aktion.code, token, anna, ben, haustuer: haustuer.bestellung, offen: offen.bestellung };
}

async function bestellschlussVorbei(code: string) {
  const d = await db();
  await d.update(aktionen).set({ endDatum: new Date(Date.now() - 1000) }).where(eq(aktionen.code, code));
}

async function ablehnung(p: Promise<unknown>, status: number) {
  const fehler = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(fehler).toBeInstanceOf(Ablehnung);
  expect((fehler as Ablehnung).status).toBe(status);
  return fehler as Ablehnung;
}

let ipNr = 0;
const anfrage = (method: string, body?: unknown, url = "http://localhost/api") =>
  new Request(url, {
    method,
    headers: { "content-type": "application/json", "x-forwarded-for": `198.51.100.${++ipNr % 250}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const pb = (code: string, id: string) => ({ params: Promise.resolve({ code, id }) });
const pc = (code: string) => ({ params: Promise.resolve({ code }) });
const dashboard = (code: string, k: string) => dashboardGet(new Request(`http://localhost/api/aktionen/${code}?k=${encodeURIComponent(k)}`), pc(code));
const artikel = async (code: string) => aktionKennzahlen((await ladeAktion(code))!.aktion, await ladeBestellungen(code)).artikel;

describe("Dashboard zeigt alle Bestellungen mit Status", () => {
  it("unbestätigte erscheinen nur in weitereBestellungen und zählen nicht", async () => {
    const { code, token, offen, haustuer } = await aufbau();
    const res = await dashboard(code, token);
    expect(res.status).toBe(200);
    const daten = (await res.json()) as DashboardDaten;
    expect(daten.bestellungen.map((b) => b.id)).toEqual([haustuer.id]);
    expect(daten.weitereBestellungen.map((b) => [b.id, b.status])).toEqual([[offen.id, "unbestaetigt"]]);
    expect(JSON.stringify(daten)).not.toContain("zugriffsToken");
    expect(await artikel(code)).toBe(1);
  });
});

describe("Kontaktperson bestätigt, bearbeitet, storniert", () => {
  it("manuelle Bestätigung zählt sofort und wird als „von Kontaktperson bestätigt“ vermerkt", async () => {
    const { code, token, offen } = await aufbau();
    const res = await verwaltenPost(anfrage("POST", { k: token }), pb(code, offen.id));
    expect(res.status).toBe(200);
    const { bestellung } = (await res.json()) as { bestellung: Bestellung };
    expect(bestellung.status).toBe("bestaetigt");
    expect(bestellung.aenderungen.at(-1)).toMatchObject({ art: "bestaetigt", von: "kontaktperson" });
    expect(await artikel(code)).toBe(3);
    // Team erfährt jetzt von der Bestellung (wie bei Bestätigung per Mail-Link)
    expect(mails).toHaveBeenCalledTimes(1);
    // zweites Mal: abgelehnt
    await ablehnung(bestellungVerwaltenBestaetigen(code, offen.id), 409);
  });

  it("Bearbeiten ändert Positionen und Person, protokolliert und informiert Team und Bestellende", async () => {
    const { code, token, offen, anna, ben } = await aufbau();
    await bestellungVerwaltenBestaetigen(code, offen.id);
    mails.mockClear();
    const res = await verwaltenPatch(
      anfrage("PATCH", { k: token, positionen: [{ produktId: "honig-200-wildbluete", menge: 4 }], teilnehmerId: ben.id, besteller: { name: "Hacker", email: "x@example.org" } }),
      pb(code, offen.id),
    );
    expect(res.status).toBe(200);
    const { bestellung } = (await res.json()) as { bestellung: Bestellung };
    expect(bestellung.positionen).toMatchObject([{ produktId: "honig-200-wildbluete", menge: 4 }]);
    expect(bestellung.teilnehmerId).toBe(ben.id);
    // Sammel-Link: Name und E-Mail gehören der bestellenden Person und bleiben unverändert
    expect(bestellung.besteller).toEqual({ name: "Opa Kurt", email: "kurt@example.org" });
    expect(bestellung.aenderungen.at(-1)).toMatchObject({
      art: "geaendert",
      von: "kontaktperson",
      vorher: [{ produktId: "honig-200-wildbluete", menge: 2 }],
      nachher: [{ produktId: "honig-200-wildbluete", menge: 4 }],
      verkauftVon: { vorher: anna.id, nachher: ben.id },
    });
    expect(await artikel(code)).toBe(5);
    const an = mails.mock.calls.map((c) => c[0].an);
    expect(an).toContain("kurt@example.org");
    expect(mails.mock.calls.some((c) => c[0].text.includes("von der Kontaktperson") && c[0].text.includes("Ben C."))).toBe(true);
  });

  it("Haustür-Bestellung lässt sich nachträglich korrigieren (Name, E-Mail, Person, Artikel)", async () => {
    const { code, haustuer, ben } = await aufbau();
    const { bestellung, eintrag } = await bestellungVerwaltenAendern(code, haustuer.id, {
      positionen: [{ produktId: "honig-420-wildbluete", menge: 2 }],
      teilnehmerId: ben.id,
      besteller: { name: "Familie Wéber", email: "weber@example.org" },
    });
    expect(bestellung.besteller).toEqual({ name: "Familie Wéber", email: "weber@example.org" });
    expect(bestellung.teilnehmerId).toBe(ben.id);
    expect(eintrag).toMatchObject({ kundeGeaendert: true, verkauftVon: { vorher: expect.any(String), nachher: ben.id } });
    // Haustür braucht immer eine verkaufende Person; fremde Personen werden abgelehnt
    await ablehnung(bestellungVerwaltenAendern(code, haustuer.id, { positionen: [{ produktId: "honig-200-wildbluete", menge: 1 }], teilnehmerId: null }), 400);
    const fremd = await aufbau();
    await ablehnung(bestellungVerwaltenAendern(code, haustuer.id, { positionen: [{ produktId: "honig-200-wildbluete", menge: 1 }], teilnehmerId: fremd.anna.id }), 400);
  });

  it("unveränderte Bestellung erzeugt keinen Eintrag und keine Mails", async () => {
    const { code, token, haustuer, anna } = await aufbau();
    const res = await verwaltenPatch(
      anfrage("PATCH", { k: token, positionen: haustuer.positionen, teilnehmerId: anna.id, besteller: haustuer.besteller }),
      pb(code, haustuer.id),
    );
    expect(res.status).toBe(200);
    expect(((await res.json()) as { bestellung: Bestellung }).bestellung.aenderungen).toHaveLength(0);
    expect(mails).not.toHaveBeenCalled();
  });

  it("nur die Person geändert: Team bekommt einen Hinweis, Bestellende keine neue Aufstellung", async () => {
    const { code, token, offen, ben } = await aufbau();
    await bestellungVerwaltenBestaetigen(code, offen.id);
    mails.mockClear();
    const res = await verwaltenPatch(anfrage("PATCH", { k: token, positionen: [{ produktId: "honig-200-wildbluete", menge: 2 }], teilnehmerId: ben.id }), pb(code, offen.id));
    expect(res.status).toBe(200);
    const an = mails.mock.calls.map((c) => c[0].an);
    expect(an).not.toContain("kurt@example.org");
    expect(an.length).toBeGreaterThan(0);
  });

  it("Storno: zählt nicht mehr, bleibt sichtbar, kein zweites Storno, kein Bearbeiten", async () => {
    const { code, token, haustuer, offen } = await aufbau();
    const res = await verwaltenDelete(anfrage("DELETE", { k: token }), pb(code, haustuer.id));
    expect(res.status).toBe(200);
    expect(await artikel(code)).toBe(0);
    expect(mails).toHaveBeenCalledTimes(1);
    const daten = (await (await dashboard(code, token)).json()) as DashboardDaten;
    expect(daten.weitereBestellungen.find((b) => b.id === haustuer.id)?.status).toBe("storniert");
    await ablehnung(bestellungVerwaltenStornieren(code, haustuer.id), 409);
    await ablehnung(bestellungVerwaltenAendern(code, haustuer.id, { positionen: [{ produktId: "honig-200-wildbluete", menge: 1 }], teilnehmerId: null }), 409);

    // unbestätigte (z. B. Spaßbestellung) stornieren: das Team kannte sie nicht → keine Mail
    mails.mockClear();
    await bestellungVerwaltenStornieren(code, offen.id);
    expect(mails).not.toHaveBeenCalled();
    await ablehnung(bestellungVerwaltenBestaetigen(code, offen.id), 409);
  });
});

describe("Nach Bestellschluss", () => {
  it("Bearbeiten, Stornieren und Bestätigen werden abgelehnt (Repo und API)", async () => {
    const { code, token, haustuer, offen, anna } = await aufbau();
    await bestellschlussVorbei(code);
    const fehler = await ablehnung(bestellungVerwaltenAendern(code, haustuer.id, { positionen: [{ produktId: "honig-200-wildbluete", menge: 5 }], teilnehmerId: anna.id }), 409);
    expect(fehler.message).toContain("Bestellschluss");
    await ablehnung(bestellungVerwaltenStornieren(code, haustuer.id), 409);
    await ablehnung(bestellungVerwaltenBestaetigen(code, offen.id), 409);

    const res = await verwaltenPatch(anfrage("PATCH", { k: token, positionen: [{ produktId: "honig-200-wildbluete", menge: 5 }], teilnehmerId: anna.id }), pb(code, haustuer.id));
    expect(res.status).toBe(409);
    expect((await verwaltenDelete(anfrage("DELETE", { k: token }), pb(code, haustuer.id))).status).toBe(409);
    expect(await artikel(code)).toBe(1);
    expect(mails).not.toHaveBeenCalled();
  });
});

describe("Zugriff", () => {
  it("ohne gültigen Verwaltungslink überall dieselbe 404 – auch für unbekannte Codes", async () => {
    const { code, haustuer } = await aufbau();
    const andere = await aufbau();
    const antworten = [
      await verwaltenPatch(anfrage("PATCH", { k: "falsch", positionen: [{ produktId: "honig-200-wildbluete", menge: 3 }], teilnehmerId: null }), pb(code, haustuer.id)),
      await verwaltenDelete(anfrage("DELETE", { k: andere.token }), pb(code, haustuer.id)),
      await verwaltenPost(anfrage("POST", {}), pb(code, haustuer.id)),
      await verwaltenDelete(anfrage("DELETE", { k: "falsch" }), pb("ZZZZZZ", haustuer.id)),
      await erneuernPost(anfrage("POST", { k: "falsch" }), pc(code)),
      await erneuernPost(anfrage("POST", { k: "falsch" }), pc("ZZZZZZ")),
    ];
    for (const res of antworten) {
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ fehler: "Aktion nicht gefunden oder Verwaltungslink ungültig." });
    }
    // Bestellung einer anderen Aktion mit eigenem Link: nicht gefunden
    const res = await verwaltenDelete(anfrage("DELETE", { k: andere.token }), pb(andere.code, haustuer.id));
    expect(res.status).toBe(404);
    expect(await artikel(code)).toBe(1);
  });
});

describe("Verwaltungslink erneuern", () => {
  it("im Dashboard: alter Token liefert 404, neuer funktioniert, neuer Link kommt per Mail", async () => {
    const { code, token } = await aufbau();
    const res = await erneuernPost(anfrage("POST", { k: token }), pc(code));
    expect(res.status).toBe(200);
    const { token: neu } = (await res.json()) as { token: string };
    expect(neu).not.toBe(token);

    expect((await dashboard(code, token)).status).toBe(404);
    expect((await dashboard(code, neu)).status).toBe(200);
    expect(mails).toHaveBeenCalledTimes(1);
    expect(mails.mock.calls[0][0].an).toBe("Kim@Example.org");
    expect(mails.mock.calls[0][0].text).toContain(`?k=${neu}`);
  });

  it("„Link verloren?“: Antwort verrät nicht, ob der Code existiert; nur bei passenden Angaben neuer Link", async () => {
    const { code, token } = await aufbau();
    const bot = { [HONIGTOPF]: "", [DAUER]: 5000 };
    const anfordern = (body: Record<string, unknown>) => anfordernPost(anfrage("POST", { ...bot, ...body }));

    const unbekannt = await anfordern({ code: "ZZZZZZ", email: "kim@example.org" });
    const falscheMail = await anfordern({ code, email: "jemand@example.org" });
    expect(mails).not.toHaveBeenCalled();
    expect((await dashboard(code, token)).status).toBe(200);

    const richtig = await anfordern({ code: code.toLowerCase(), email: " kim@example.ORG " });
    const antworten = await Promise.all([unbekannt, falscheMail, richtig].map(async (r) => [r.status, await r.json()]));
    expect(antworten[0]).toEqual(antworten[1]);
    expect(antworten[1]).toEqual(antworten[2]);
    expect(antworten[0][0]).toBe(200);
    expect(antworten[0][1].meldung).toContain("Falls die Angaben stimmen");

    expect(mails).toHaveBeenCalledTimes(1);
    const neu = /\?k=([\w-]+)/.exec(mails.mock.calls[0][0].text)![1];
    expect((await dashboard(code, token)).status).toBe(404);
    expect((await dashboard(code, neu)).status).toBe(200);
  });

  it("Rate-Limit: je Aktion höchstens 3 neue Links pro Stunde (still), je Adresse 5 Anfragen", async () => {
    const { code } = await aufbau();
    const bot = { [HONIGTOPF]: "", [DAUER]: 5000 };
    for (let i = 0; i < 5; i++) {
      const res = await anfordernPost(anfrage("POST", { ...bot, code, email: "kim@example.org" }));
      expect(res.status).toBe(200);
    }
    expect(mails).toHaveBeenCalledTimes(3);

    const feste = () =>
      anfordernPost(new Request("http://localhost/api", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "192.0.2.77" }, body: JSON.stringify({ ...bot, code: "ZZZZZZ", email: "a@example.org" }) }));
    const status = [];
    for (let i = 0; i < 6; i++) status.push((await feste()).status);
    expect(status).toEqual([200, 200, 200, 200, 200, 429]);
  });
});
