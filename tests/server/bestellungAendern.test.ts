// Paket 04: Bestellende ändern oder stornieren ihre Bestellung über ihren Link – bis Bestellschluss.
// Getestet über Repo und API-Routen gegen eine frische PGlite-Datenbank.
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE as bestellungDelete, GET as bestellungGet, PATCH as bestellungPatch } from "@/app/api/bestellung/[token]/route";
import { GET as sammelGet } from "@/app/api/s/[code]/route";
import type { EigeneBestellung, OeffentlicheAktion } from "@/data/api";
import { aktionKennzahlen } from "@/lib/berechnungen";
import { db } from "@/server/db";
import { sendeMailSicher } from "@/server/mail";
import {
  Ablehnung,
  aktionAnlegen,
  bestellungAendern,
  bestellungBestaetigen,
  bestellungSpeichern,
  bestellungStornieren,
  ladeAktion,
  ladeAlles,
  ladeBestellungen,
  type NeueAktionDaten,
} from "@/server/repo";
import { aktionen } from "@/server/schema";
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

const besteller = { name: "Opa Kurt", email: "kurt@example.org" };

const neueAktion = (): NeueAktionDaten => ({
  gruppenname: "TSV Ändern",
  typ: "verein",
  plz: "70173",
  projekt: "Neue Bälle",
  zielbetrag: 500,
  teilnehmerGeplant: 10,
  startDatum: new Date(Date.now() - TAG_MS),
  kontakt: { name: "Kim K.", email: "kim@example.org", telefon: "" },
  volljaehrigBestaetigtAm: new Date(),
  schulleitungBestaetigtAm: null,
});

// Bestätigte Online-Bestellung mit 2× Honig
async function bestaetigteBestellung() {
  const { aktion } = await aktionAnlegen(neueAktion());
  const { zugriffsToken } = await bestellungSpeichern({ code: aktion.code, teilnehmerId: (await person(aktion.code)).id, besteller, positionen: [{ produktId: "honig-200-wildbluete", menge: 2 }], quelle: "sammellink" });
  await bestellungBestaetigen(zugriffsToken);
  mails.mockClear();
  return { code: aktion.code, token: zugriffsToken };
}

async function bestellschlussVorbei(code: string) {
  const d = await db();
  await d.update(aktionen).set({ endDatum: new Date(Date.now() - 1000) }).where(eq(aktionen.code, code));
}

// Alle Stellen, an denen Bestellungen in Zahlen einfließen: Dashboard (ladeBestellungen), Admin (ladeAlles) und öffentlich.
async function kennzahlen(code: string) {
  const { aktion } = (await ladeAktion(code))!;
  const oeffentlich = (await (await sammelGet(new Request("http://localhost"), { params: Promise.resolve({ code }) })).json()) as OeffentlicheAktion;
  const admin = (await ladeAlles()).bestellungen.filter((b) => b.aktionCode === code);
  const dashboard = aktionKennzahlen(aktion, await ladeBestellungen(code));
  return {
    dashboard: { artikel: dashboard.artikel, bestellungen: dashboard.bestellungen, umsatz: dashboard.umsatz },
    admin: aktionKennzahlen(aktion, admin).artikel,
    oeffentlich: { artikel: oeffentlich.kennzahlen.artikel, bestellungen: oeffentlich.kennzahlen.bestellungen },
  };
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
const anfrage = (method: string, body?: unknown) =>
  new Request("http://localhost/api", {
    method,
    headers: { "content-type": "application/json", "x-forwarded-for": `203.0.113.${++ipNr % 250}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const p = (token: string) => ({ params: Promise.resolve({ token }) });

describe("Bestellung ändern", () => {
  it("Änderung vor Bestellschluss wirkt sich auf alle Kennzahlen aus und wird protokolliert", async () => {
    const { code, token } = await bestaetigteBestellung();
    const vorher = await kennzahlen(code);
    expect(vorher.dashboard.artikel).toBe(2);

    const neu = [{ produktId: "honig-200-wildbluete", menge: 1 }, { produktId: "honig-420-wildbluete", menge: 4 }];
    const { bestellung, vorher: alt } = await bestellungAendern(token, neu);
    expect(alt).toMatchObject([{ produktId: "honig-200-wildbluete", menge: 2 }]);
    expect(bestellung.positionen).toMatchObject(neu);
    expect(bestellung.aenderungen).toHaveLength(1);
    expect(bestellung.aenderungen[0]).toMatchObject({ art: "geaendert", vorher: [{ produktId: "honig-200-wildbluete", menge: 2 }], nachher: neu });

    const nachher = await kennzahlen(code);
    expect(nachher.dashboard.artikel).toBe(5);
    expect(nachher.dashboard.bestellungen).toBe(1);
    expect(nachher.dashboard.umsatz).not.toBe(vorher.dashboard.umsatz);
    expect(nachher.admin).toBe(5);
    expect(nachher.oeffentlich).toEqual({ artikel: 5, bestellungen: 1 });

    // Protokoll für den Admin sichtbar
    const protokoll = (await ladeAlles()).geaenderteBestellungen.find((b) => b.aktionCode === code);
    expect(protokoll?.aenderungen).toHaveLength(1);
  });

  it("nach Bestellschluss abgelehnt – Ändern und Stornieren, mit Hinweis auf die Gruppe", async () => {
    const { code, token } = await bestaetigteBestellung();
    await bestellschlussVorbei(code);

    const fehler = await ablehnung(bestellungAendern(token, [{ produktId: "honig-200-wildbluete", menge: 5 }]), 409);
    expect(fehler.message).toContain("Änderungen bitte direkt mit TSV Ändern klären");
    await ablehnung(bestellungStornieren(token), 409);

    const ansicht = (await (await bestellungGet(new Request("http://localhost"), p(token))).json()) as EigeneBestellung;
    expect(ansicht.zustand).toBe("bestaetigt");
    expect(ansicht.aenderbar).toBe(false);
    expect(ansicht.bestellung.positionen).toMatchObject([{ produktId: "honig-200-wildbluete", menge: 2 }]);
    expect((await kennzahlen(code)).dashboard.artikel).toBe(2);
  });

  it("unbestätigte Bestellungen lassen sich nicht ändern", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const { zugriffsToken } = await bestellungSpeichern({ code: aktion.code, teilnehmerId: (await person(aktion.code)).id, besteller, positionen: [{ produktId: "honig-200-wildbluete", menge: 1 }], quelle: "sammellink" });
    await ablehnung(bestellungAendern(zugriffsToken, [{ produktId: "honig-200-wildbluete", menge: 3 }]), 409);
    await ablehnung(bestellungStornieren(zugriffsToken), 409);
  });

  it("unveränderte Auswahl erzeugt keinen Protokolleintrag und keine Mails", async () => {
    const { code, token } = await bestaetigteBestellung();
    const res = await bestellungPatch(anfrage("PATCH", { positionen: [{ produktId: "honig-200-wildbluete", menge: 2 }] }), p(token));
    expect(res.status).toBe(200);
    expect(mails).not.toHaveBeenCalled();
    const ansicht = (await (await bestellungGet(new Request("http://localhost"), p(token))).json()) as EigeneBestellung;
    expect(ansicht.aenderbar).toBe(true);
    expect((await ladeAlles()).geaenderteBestellungen.some((b) => b.aktionCode === code)).toBe(false);
  });
});

describe("Bestellung stornieren", () => {
  it("stornierte Bestellung zählt nirgends, bleibt aber gespeichert und im Protokoll", async () => {
    const { code, token } = await bestaetigteBestellung();
    expect((await kennzahlen(code)).dashboard.artikel).toBe(2);

    const { bestellung } = await bestellungStornieren(token);
    expect(bestellung.status).toBe("storniert");
    expect(bestellung.aenderungen.at(-1)).toMatchObject({ art: "storniert", nachher: null });

    expect(await kennzahlen(code)).toEqual({
      dashboard: { artikel: 0, bestellungen: 0, umsatz: 0 },
      admin: 0,
      oeffentlich: { artikel: 0, bestellungen: 0 },
    });
    expect(await ladeBestellungen(code)).toHaveLength(0);
    expect((await ladeAlles()).bestellungen.some((b) => b.aktionCode === code)).toBe(false);
    // nicht gelöscht: im Änderungsprotokoll des Admins weiter sichtbar
    const protokoll = (await ladeAlles()).geaenderteBestellungen.find((b) => b.aktionCode === code);
    expect(protokoll?.status).toBe("storniert");

    // nach Storno weder erneut stornieren noch ändern
    await ablehnung(bestellungStornieren(token), 409);
    await ablehnung(bestellungAendern(token, [{ produktId: "honig-200-wildbluete", menge: 1 }]), 409);
  });
});

describe("Ablauf über die API-Routen", () => {
  it("PATCH ersetzt die Positionen, schickt aktualisierte Bestätigung und Hinweis ans Team", async () => {
    const { token } = await bestaetigteBestellung();
    const res = await bestellungPatch(anfrage("PATCH", { positionen: [{ produktId: "honig-200-wildbluete", menge: 3 }] }), p(token));
    expect(res.status).toBe(200);
    const antwort = (await res.json()) as EigeneBestellung;
    expect(antwort.bestellung.positionen).toMatchObject([{ produktId: "honig-200-wildbluete", menge: 3 }]);
    expect(antwort.werte.artikel).toBe(3);
    expect(JSON.stringify(antwort)).not.toContain(besteller.email);

    expect(mails).toHaveBeenCalledTimes(2);
    const [anPerson, anTeam] = mails.mock.calls.map((c) => c[0]);
    expect(anPerson.an).toBe(besteller.email);
    expect(anPerson.text).toContain("3× ");
    expect(anPerson.text).toContain(`/bestellung/${token}`);
    expect(anTeam.an).not.toBe(besteller.email);
    expect(anTeam.betreff).toContain("Bestellung geändert");
    expect(anTeam.text).toContain("Vorher");
  });

  it("PATCH prüft die Positionen wie der Sammel-Link (Mengen 1–20, bekannte Produkte)", async () => {
    const { token } = await bestaetigteBestellung();
    for (const positionen of [[], [{ produktId: "honig-200-wildbluete", menge: 21 }], [{ produktId: "gibtsnicht", menge: 1 }], "quatsch"]) {
      const res = await bestellungPatch(anfrage("PATCH", { positionen }), p(token));
      expect(res.status).toBe(400);
    }
    expect(mails).not.toHaveBeenCalled();
  });

  it("DELETE storniert und schickt dem Team den Hinweis „storniert“", async () => {
    const { token } = await bestaetigteBestellung();
    const res = await bestellungDelete(anfrage("DELETE"), p(token));
    expect(res.status).toBe(200);
    const antwort = (await res.json()) as EigeneBestellung;
    expect(antwort.zustand).toBe("storniert");
    expect(antwort.aenderbar).toBe(false);
    expect(mails).toHaveBeenCalledTimes(1);
    expect(mails.mock.calls[0][0].betreff).toContain("storniert");
    expect(mails.mock.calls[0][0].text).toContain("storniert");
  });

  it("ungültiger oder fremder Schlüssel führt überall zu derselben neutralen 404", async () => {
    for (const token of ["z".repeat(24), "kurz", "../../admin"]) {
      for (const res of [
        await bestellungGet(new Request("http://localhost"), p(token)),
        await bestellungPatch(anfrage("PATCH", { positionen: [{ produktId: "honig-200-wildbluete", menge: 1 }] }), p(token)),
        await bestellungDelete(anfrage("DELETE"), p(token)),
      ]) {
        expect(res.status).toBe(404);
        expect(await res.json()).toEqual({ fehler: "Diese Bestellung haben wir nicht gefunden." });
      }
    }
    expect(mails).not.toHaveBeenCalled();
  });
});
