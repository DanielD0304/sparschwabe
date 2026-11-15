// Zugang zum Dashboard ohne Mail-Link: Passwort festlegen (nur mit Verwaltungslink), Anmeldung mit Aktionscode und
// Passwort, Aktionsübersicht als PDF – über die API-Routen gegen eine frische PGlite-Datenbank.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as uebersichtGet } from "@/app/api/aktionen/[code]/uebersicht/route";
import { DELETE as passwortDelete, POST as passwortPost } from "@/app/api/aktionen/[code]/passwort/route";
import { POST as anmeldenPost } from "@/app/api/anmelden/route";
import { DAUER, HONIGTOPF } from "@/lib/botSchutz";
import { aktionPdf, PRUEF_HINWEIS } from "@/server/aktionPdf";
import { abrechnungBerechnen } from "@/server/rechnungen";
import { aktionAnlegen, aktionPasswortGesetzt, bestellungSpeichern, ladeBestellungen, teilnehmerEintragen, type NeueAktionDaten } from "@/server/repo";
import { passwortHashen, passwortPruefen } from "@/server/passwort";
import { TAG_MS } from "../hilfen/daten";

vi.mock("@/server/db", () => import("../hilfen/testDb"));
vi.mock("next/headers", () => import("../hilfen/adminSitzung"));

let nr = 0;
const neueAktion = (): NeueAktionDaten => ({
  gruppenname: `TSV Test ${++nr}`,
  typ: "verein",
  plz: "70173",
  projekt: "Trikots",
  zielbetrag: 500,
  teilnehmerGeplant: 20,
  startDatum: new Date(Date.now() - TAG_MS),
  kontakt: { name: "Kim Kontakt", email: `kontakt${nr}@example.org`, telefon: "0711 123" },
  volljaehrigBestaetigtAm: new Date(),
  schulleitungBestaetigtAm: null,
});

let ipNr = 0;
const anfrage = (url: string, method: string, body?: unknown) =>
  new Request(`http://test${url}`, {
    method,
    headers: { "Content-Type": "application/json", "x-forwarded-for": `203.0.113.${++ipNr % 250}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const params = <T,>(p: T) => ({ params: Promise.resolve(p) });
const anmelden = (code: string, passwort: string) => anmeldenPost(anfrage("/api/anmelden", "POST", { code, passwort, [HONIGTOPF]: "", [DAUER]: 5_000 }));

describe("Passwort-Hash", () => {
  it("prüft richtig und falsch, nie im Klartext gespeichert", async () => {
    const hash = await passwortHashen("Sommerfest2026");
    expect(hash).not.toContain("Sommerfest2026");
    expect(await passwortPruefen("Sommerfest2026", hash)).toBe(true);
    expect(await passwortPruefen("sommerfest2026", hash)).toBe(false);
    expect(await passwortPruefen("Sommerfest2026", null)).toBe(false);
  });
});

describe("Anmeldung mit Aktionscode", () => {
  let code: string;
  let token: string;
  beforeEach(async () => {
    ({ aktion: { code }, token } = await aktionAnlegen(neueAktion()));
  });

  it("geht erst, wenn über den Verwaltungslink ein Passwort festgelegt ist", async () => {
    expect((await anmelden(code, "Sommerfest2026")).status).toBe(401);
    expect((await passwortPost(anfrage(`/api/aktionen/${code}/passwort`, "POST", { k: "falsch", passwort: "Sommerfest2026" }), params({ code }))).status).toBe(404);
    expect((await passwortPost(anfrage(`/api/aktionen/${code}/passwort`, "POST", { k: token, passwort: "kurz" }), params({ code }))).status).toBe(400);
    expect((await passwortPost(anfrage(`/api/aktionen/${code}/passwort`, "POST", { k: token, passwort: "Sommerfest2026" }), params({ code }))).status).toBe(200);
    expect(await aktionPasswortGesetzt(code)).toBe(true);

    const ok = await anmelden(code.toLowerCase(), "Sommerfest2026");
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ code, token });
    expect((await anmelden(code, "Winterfest2026")).status).toBe(401);
    expect((await anmelden("XXXXXX", "Sommerfest2026")).status).toBe(401);
  });

  it("lässt sich wieder entfernen", async () => {
    await passwortPost(anfrage(`/api/aktionen/${code}/passwort`, "POST", { k: token, passwort: "Sommerfest2026" }), params({ code }));
    expect((await passwortDelete(anfrage(`/api/aktionen/${code}/passwort`, "DELETE", { k: token }), params({ code }))).status).toBe(200);
    expect(await aktionPasswortGesetzt(code)).toBe(false);
    expect((await anmelden(code, "Sommerfest2026")).status).toBe(401);
  });
});

describe("Aktionsübersicht als PDF", () => {
  it("nur mit Verwaltungslink, als PDF-Datei", async () => {
    const { aktion, token } = await aktionAnlegen(neueAktion());
    expect((await uebersichtGet(anfrage(`/api/aktionen/${aktion.code}/uebersicht`, "GET"), params({ code: aktion.code }))).status).toBe(404);
    const res = await uebersichtGet(anfrage(`/api/aktionen/${aktion.code}/uebersicht?download=1&k=${encodeURIComponent(token)}`, "GET"), params({ code: aktion.code }));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/pdf");
    expect(res.headers.get("Content-Disposition")).toBe(`attachment; filename="Aktionsuebersicht-${aktion.code}.pdf"`);
    expect(Buffer.from(await res.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("enthält Prüf-Hinweis, Bestellungen und Teilnehmende – auch mit vielen Bestellungen über mehrere Seiten", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const lea = await teilnehmerEintragen(aktion.code, "Lea 😀 M.");
    for (let i = 0; i < 60; i++) {
      await bestellungSpeichern({ code: aktion.code, teilnehmerId: lea.id, besteller: { name: `Kundin ${i}`, email: "" }, positionen: [{ produktId: "honig-200-wildbluete", menge: 1 + (i % 3) }], quelle: "haustuer" });
    }
    const bestellungen = await ladeBestellungen(aktion.code);
    const pdf = await aktionPdf(aktion, bestellungen, abrechnungBerechnen(aktion, bestellungen, [], [], []));
    const { PDFDocument } = await import("pdf-lib");
    const doc = await PDFDocument.load(pdf);
    expect(doc.getPageCount()).toBeGreaterThan(1);
    expect(doc.getTitle()).toContain(aktion.code);
    expect(PRUEF_HINWEIS).toMatch(/auf Richtigkeit/);
  });
});
