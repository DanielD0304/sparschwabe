// Bot-Schutz der öffentlichen Formulare: Honigtopf-Treffer werden still abgelehnt (Antwort wirkt erfolgreich,
// nichts wird gespeichert), zu schnelles Absenden wird sichtbar abgelehnt. Getestet direkt über die API-Routen.
import { beforeAll, describe, expect, it, vi } from "vitest";
import { POST as aktionPost } from "@/app/api/aktionen/route";
import { POST as kontaktPost } from "@/app/api/kontakt/route";
import { POST as sammelPost } from "@/app/api/s/[code]/bestellungen/route";
import { POST as mitmachenPost } from "@/app/api/s/[code]/teilnehmer/route";
import { PRODUKTE } from "@/data/produkte";
import { DAUER, HONIGTOPF } from "@/lib/botSchutz";
import { aktionAnlegen, ladeAktion, ladeAlles, ladeBestellungen } from "@/server/repo";
import { TAG_MS } from "../hilfen/daten";

vi.mock("@/server/db", () => import("../hilfen/testDb"));
vi.mock("@/server/mail", async (original) => ({ ...(await original<typeof import("@/server/mail")>()), sendeMailSicher: vi.fn(async () => "versendet") }));

beforeAll(() => {
  vi.stubEnv("DEMO_DATEN", "false");
});

// Jede Anfrage mit eigener IP, damit die Rate-Limits die Tests nicht beeinflussen.
let ipNr = 0;
const anfrage = (body: unknown) =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `192.0.2.${++ipNr}` },
    body: JSON.stringify(body),
  });
const params = (code: string) => ({ params: Promise.resolve({ code }) });
const mensch = { [HONIGTOPF]: "", [DAUER]: 20_000 };
const bot = { [HONIGTOPF]: "https://spam.example", [DAUER]: 20_000 };

async function laufendeAktion() {
  const { aktion } = await aktionAnlegen({
    gruppenname: "Klasse 7b",
    typ: "schulklasse",
    plz: "70173",
    projekt: "Klassenfahrt",
    zielbetrag: 600,
    teilnehmerGeplant: 20,
    startDatum: new Date(Date.now() - TAG_MS),
    kontakt: { name: "Kim K.", email: "kim@example.org", telefon: "0711 123456" },
    volljaehrigBestaetigtAm: new Date(),
    schulleitungBestaetigtAm: new Date(),
  });
  return aktion;
}

describe("Honigtopf: still ablehnen", () => {
  it("Kontakt", async () => {
    const vorher = (await ladeAlles()).kontaktanfragen.length;
    const res = await kontaktPost(anfrage({ name: "Bot", email: "bot@example.org", nachricht: "Billige Uhren hier kaufen!", ...bot }));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true });
    expect((await ladeAlles()).kontaktanfragen.length).toBe(vorher);
  });

  it("Mitmachen", async () => {
    const aktion = await laufendeAktion();
    const res = await mitmachenPost(anfrage({ name: "Spam Bot", ...bot }), params(aktion.code));
    expect(res.status).toBe(201);
    expect((await res.json()).teilnehmer.name).toBe("Spam B.");
    expect((await ladeAktion(aktion.code))!.aktion.teilnehmer).toHaveLength(0);
  });

  it("Sammel-Link-Bestellung", async () => {
    const aktion = await laufendeAktion();
    const res = await sammelPost(
      anfrage({ name: "Spam Bot", email: "bot@example.org", positionen: [{ produktId: PRODUKTE[0].id, menge: 2 }], ...bot }),
      params(aktion.code),
    );
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.bestellung.positionen).toHaveLength(1);
    expect(json.werte).toBeDefined();
    expect(await ladeBestellungen(aktion.code)).toHaveLength(0);
  });

  it("Aktion anlegen", async () => {
    const res = await aktionPost(
      anfrage({
        gruppenname: "Spam United",
        typ: "verein",
        plz: "12345",
        projekt: "Spam",
        zielbetrag: 500,
        teilnehmerGeplant: 10,
        startDatum: new Date().toISOString(),
        kontakt: { name: "Bot", email: "bot@example.org", telefon: "0123 456789" },
        volljaehrig: true,
        ...bot,
      }),
    );
    expect(res.status).toBe(201);
    const { code, token } = await res.json();
    expect(code).toBeTruthy();
    expect(token).toBeTruthy();
    expect(await ladeAktion(code)).toBeNull();
  });
});

describe("Mindest-Ausfüllzeit", () => {
  it("lehnt zu schnelles Absenden sichtbar ab und speichert nichts", async () => {
    const aktion = await laufendeAktion();
    const res = await mitmachenPost(anfrage({ name: "Lena H.", [HONIGTOPF]: "", [DAUER]: 200 }), params(aktion.code));
    expect(res.status).toBe(400);
    expect((await res.json()).fehler).toMatch(/sehr schnell/);
    expect((await ladeAktion(aktion.code))!.aktion.teilnehmer).toHaveLength(0);
  });

  it("lehnt Anfragen ohne Zeitangabe ab", async () => {
    const res = await kontaktPost(anfrage({ name: "Kim", email: "kim@example.org", nachricht: "Ohne Zeitangabe gesendet." }));
    expect(res.status).toBe(400);
  });

  it("lässt Menschen durch", async () => {
    const aktion = await laufendeAktion();
    const res = await mitmachenPost(anfrage({ name: "Lena H.", ...mensch }), params(aktion.code));
    expect(res.status).toBe(201);
    expect((await ladeAktion(aktion.code))!.aktion.teilnehmer).toHaveLength(1);

    const kontakt = await kontaktPost(anfrage({ name: "Kim", email: "kim@example.org", nachricht: "Echte Frage zum Ablauf.", ...mensch }));
    expect(kontakt.status).toBe(201);
    expect((await ladeAlles()).kontaktanfragen.some((k) => k.nachricht === "Echte Frage zum Ablauf.")).toBe(true);
  });
});
