// Paket 03: Sammel-Link-Bestellungen zählen erst nach Bestätigung per Mail-Link; unbestätigte verfallen.
// Getestet über Repo und API-Routen gegen eine frische PGlite-Datenbank.
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as bestellungGet, POST as bestellungPost } from "@/app/api/bestellung/[token]/route";
import { GET as sammelGet } from "@/app/api/s/[code]/route";
import { POST as sammelPost } from "@/app/api/s/[code]/bestellungen/route";
import type { EigeneBestellung, OeffentlicheAktion } from "@/data/api";
import { DAUER, HONIGTOPF } from "@/lib/botSchutz";
import { aktionKennzahlen } from "@/lib/berechnungen";
import { db } from "@/server/db";
import { sendeMailSicher } from "@/server/mail";
import {
  Ablehnung,
  aktionAnlegen,
  bestellungBestaetigen,
  bestellungSpeichern,
  ladeAktion,
  ladeAlles,
  ladeBestellungen,
  ladeBestellungPerToken,
  verfalleneBestellungenLoeschen,
  type NeueAktionDaten,
} from "@/server/repo";
import { aktionen, bestellungen } from "@/server/schema";
import { TAG_MS } from "../hilfen/daten";
import { person } from "../hilfen/person";

vi.mock("@/server/db", () => import("../hilfen/testDb"));
vi.mock("@/server/mail", async (original) => ({ ...(await original<typeof import("@/server/mail")>()), sendeMailSicher: vi.fn(async () => "versendet") }));

const mails = vi.mocked(sendeMailSicher);

beforeAll(() => {
  vi.stubEnv("DEMO_DATEN", "false");
});
beforeEach(() => {
  mails.mockClear();
});

const STUNDE = 3_600_000;
const besteller = { name: "Oma Erna", email: "erna@example.org" };
const positionen = [{ produktId: "honig-200-wildbluete", menge: 2 }];

const neueAktion = (): NeueAktionDaten => ({
  gruppenname: "TSV Bestätigt",
  typ: "verein",
  plz: "70173",
  projekt: "Neue Trikots",
  zielbetrag: 500,
  teilnehmerGeplant: 10,
  startDatum: new Date(Date.now() - TAG_MS),
  kontakt: { name: "Kim K.", email: "kim@example.org", telefon: "" },
  volljaehrigBestaetigtAm: new Date(),
  schulleitungBestaetigtAm: null,
});

const sammelBestellung = async (code: string) => bestellungSpeichern({ code, teilnehmerId: (await person(code)).id, besteller, positionen, quelle: "sammellink" });

// Alle Stellen, an denen Bestellungen in Zahlen einfließen: Dashboard/Admin (ladeBestellungen, ladeAlles) und öffentlich.
async function kennzahlen(code: string) {
  const { aktion } = (await ladeAktion(code))!;
  const oeffentlich = (await (await sammelGet(new Request("http://localhost"), { params: Promise.resolve({ code }) })).json()) as OeffentlicheAktion;
  const admin = (await ladeAlles()).bestellungen.filter((b) => b.aktionCode === code);
  return {
    dashboard: aktionKennzahlen(aktion, await ladeBestellungen(code)).artikel,
    admin: aktionKennzahlen(aktion, admin).artikel,
    oeffentlich: oeffentlich.kennzahlen.artikel,
  };
}

async function ablehnung(p: Promise<unknown>, status: number) {
  const fehler = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(fehler).toBeInstanceOf(Ablehnung);
  expect((fehler as Ablehnung).status).toBe(status);
}

describe("Bestellbestätigung", () => {
  it("unbestätigte Bestellung erscheint in keiner Kennzahl, nach Bestätigung überall", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const { bestellung, zugriffsToken } = await sammelBestellung(aktion.code);

    expect(bestellung.status).toBe("unbestaetigt");
    expect(zugriffsToken).toMatch(/^[\w-]{24}$/); // 18 Byte, base64url
    expect(bestellung).not.toHaveProperty("zugriffsToken");
    expect(await kennzahlen(aktion.code)).toEqual({ dashboard: 0, admin: 0, oeffentlich: 0 });

    const erst = await bestellungBestaetigen(zugriffsToken);
    expect(erst.neu).toBe(true);
    expect(erst.bestellung.status).toBe("bestaetigt");
    expect(erst.bestellung.bestaetigtAm).not.toBeNull();
    expect(await kennzahlen(aktion.code)).toEqual({ dashboard: 2, admin: 2, oeffentlich: 2 });

    // erneuter Klick ändert nichts
    expect((await bestellungBestaetigen(zugriffsToken)).neu).toBe(false);
    expect(await kennzahlen(aktion.code)).toEqual({ dashboard: 2, admin: 2, oeffentlich: 2 });
  });

  it("aktionKennzahlen ignoriert unbestätigte und stornierte Bestellungen auch dann, wenn sie übergeben werden", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const { bestellung } = await sammelBestellung(aktion.code);
    const k = aktionKennzahlen(aktion, [bestellung, { ...bestellung, id: "b_storno", status: "storniert" }, { ...bestellung, id: "b_ok", status: "bestaetigt" }]);
    expect(k.bestellungen).toBe(1);
    expect(k.artikel).toBe(2);
  });

  it("Haustür-Bestellungen sind sofort bestätigt", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const { bestellung } = await bestellungSpeichern({ code: aktion.code, teilnehmerId: (await person(aktion.code)).id, besteller: { name: "Nachbar", email: "" }, positionen, quelle: "haustuer" });
    expect(bestellung.status).toBe("bestaetigt");
    expect((await kennzahlen(aktion.code)).dashboard).toBe(2);
  });

  it("abgelaufene unbestätigte Bestellung (älter als 48 Stunden) bleibt unberücksichtigt", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const { bestellung, zugriffsToken } = await sammelBestellung(aktion.code);
    const d = await db();
    await d.update(bestellungen).set({ datum: new Date(Date.now() - 49 * STUNDE) }).where(eq(bestellungen.id, bestellung.id));

    expect((await ladeBestellungPerToken(zugriffsToken))!.zustand).toBe("verfallen");
    await ablehnung(bestellungBestaetigen(zugriffsToken), 410);
    expect(await kennzahlen(aktion.code)).toEqual({ dashboard: 0, admin: 0, oeffentlich: 0 });
  });

  it("unbestätigte Bestellung verfällt spätestens mit Bestellschluss", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const { zugriffsToken } = await sammelBestellung(aktion.code);
    const d = await db();
    await d.update(aktionen).set({ endDatum: new Date(Date.now() - 1000) }).where(eq(aktionen.code, aktion.code));

    expect((await ladeBestellungPerToken(zugriffsToken))!.zustand).toBe("verfallen");
    await ablehnung(bestellungBestaetigen(zugriffsToken), 410);
    expect(await kennzahlen(aktion.code)).toEqual({ dashboard: 0, admin: 0, oeffentlich: 0 });
  });

  it("Aufräumen löscht nur verfallene unbestätigte Bestellungen", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const alt = await sammelBestellung(aktion.code);
    const frisch = await sammelBestellung(aktion.code);
    const bestaetigtAlt = await sammelBestellung(aktion.code);
    await bestellungBestaetigen(bestaetigtAlt.zugriffsToken);
    const d = await db();
    const vorher = new Date(Date.now() - 49 * STUNDE);
    await d.update(bestellungen).set({ datum: vorher }).where(eq(bestellungen.id, alt.bestellung.id));
    await d.update(bestellungen).set({ datum: vorher }).where(eq(bestellungen.id, bestaetigtAlt.bestellung.id));

    // weitere Aktion, deren Bestellschluss vorbei ist: dort verfällt auch die frische unbestätigte Bestellung
    const { aktion: vorbei } = await aktionAnlegen(neueAktion());
    const vorbeiBestellung = await sammelBestellung(vorbei.code);
    await d.update(aktionen).set({ endDatum: new Date(Date.now() - 1000) }).where(eq(aktionen.code, vorbei.code));

    expect(await verfalleneBestellungenLoeschen()).toBeGreaterThanOrEqual(2);
    expect(await ladeBestellungPerToken(alt.zugriffsToken)).toBeNull();
    expect(await ladeBestellungPerToken(vorbeiBestellung.zugriffsToken)).toBeNull();
    expect((await ladeBestellungPerToken(frisch.zugriffsToken))!.zustand).toBe("unbestaetigt");
    expect((await ladeBestellungPerToken(bestaetigtAlt.zugriffsToken))!.zustand).toBe("bestaetigt");
  });

  it("unbekannter oder ungültiger Schlüssel führt zu 404", async () => {
    await ablehnung(bestellungBestaetigen("x".repeat(24)), 404);
    expect(await ladeBestellungPerToken("kurz")).toBeNull();
    const res = await bestellungGet(new Request("http://localhost"), { params: Promise.resolve({ token: "y".repeat(24) }) });
    expect(res.status).toBe(404);
  });
});

describe("Ablauf über die API-Routen", () => {
  let ipNr = 0;
  const anfrage = (body?: unknown) =>
    new Request("http://localhost/api", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": `198.51.100.${++ipNr}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  it("Online-Bestellung schickt nur die Bestätigungsmail; erst der Klick schickt die Bestellmail ans Team", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const { schluessel } = await person(aktion.code);
    const res = await sammelPost(anfrage({ teilnehmer: schluessel, name: besteller.name, email: besteller.email, positionen, [HONIGTOPF]: "", [DAUER]: 20_000 }), {
      params: Promise.resolve({ code: aktion.code }),
    });
    expect(res.status).toBe(201);
    expect(JSON.stringify(await res.json())).not.toMatch(/zugriffs/i);

    expect(mails).toHaveBeenCalledTimes(1);
    const mail = mails.mock.calls[0][0];
    expect(mail.an).toBe(besteller.email);
    expect(mail.text).toContain("2× ");
    expect(mail.text).toMatch(/Summe: \d/);
    expect(mail.text).toContain("Bezahlt wird bei Übergabe an die Gruppe");
    const token = mail.text.match(/\/bestellung\/([\w-]+)/)?.[1];
    expect(token).toBeTruthy();
    expect(mail.html).toContain(`/bestellung/${token}`);
    expect(await kennzahlen(aktion.code)).toEqual({ dashboard: 0, admin: 0, oeffentlich: 0 });

    // Seite lädt die Bestellung – ohne E-Mail-Adresse
    const ansicht = (await (await bestellungGet(new Request("http://localhost"), { params: Promise.resolve({ token: token! }) })).json()) as EigeneBestellung;
    expect(ansicht.zustand).toBe("unbestaetigt");
    expect(ansicht.werte.artikel).toBe(2);
    expect(JSON.stringify(ansicht)).not.toContain(besteller.email);

    mails.mockClear();
    const bestaetigt = await bestellungPost(anfrage(), { params: Promise.resolve({ token: token! }) });
    expect(bestaetigt.status).toBe(200);
    expect(((await bestaetigt.json()) as EigeneBestellung).zustand).toBe("bestaetigt");
    expect(mails).toHaveBeenCalledTimes(1);
    expect(mails.mock.calls[0][0].betreff).toContain("Neue Bestellung");
    expect(await kennzahlen(aktion.code)).toEqual({ dashboard: 2, admin: 2, oeffentlich: 2 });

    // zweiter Klick: keine zweite Mail ans Team
    mails.mockClear();
    expect((await bestellungPost(anfrage(), { params: Promise.resolve({ token: token! }) })).status).toBe(200);
    expect(mails).not.toHaveBeenCalled();
  });
});
