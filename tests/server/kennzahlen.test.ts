// Paket 15: Kennzahlen-API nur mit Admin-Sitzung; Einkaufspreise erscheinen nirgends außerhalb des internen Bereichs.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { GET as kennzahlenGet } from "@/app/api/admin/kennzahlen/route";
import { GET as dashboardGet } from "@/app/api/aktionen/[code]/route";
import { GET as bestellungGet } from "@/app/api/bestellung/[token]/route";
import { GET as startseiteGet } from "@/app/api/oeffentlich/route";
import { GET as sammelGet } from "@/app/api/s/[code]/route";
import { POST as sammelPost } from "@/app/api/s/[code]/bestellungen/route";
import { GET as uebergabeGet } from "@/app/api/s/[code]/uebergabe/route";
import type { KennzahlenDaten } from "@/lib/kennzahlen";
import { cent } from "@/lib/berechnungen";
import { DAUER, HONIGTOPF } from "@/lib/botSchutz";
import { EINKAUFSPREISE } from "@/server/kalkulation";
import { sendeMailSicher } from "@/server/mail";
import { aktionAnlegen, bestellungSpeichern, teilnehmerEintragen, type NeueAktionDaten } from "@/server/repo";
import { alsNutzer, sitzungSetzen } from "../hilfen/adminSitzung";
import { TAG_MS } from "../hilfen/daten";

vi.mock("@/server/db", () => import("../hilfen/testDb"));
vi.mock("next/headers", () => import("../hilfen/adminSitzung"));
vi.mock("@/server/mail", async (original) => ({ ...(await original<typeof import("@/server/mail")>()), sendeMailSicher: vi.fn(async () => "versendet") }));

const mails = vi.mocked(sendeMailSicher);

let nr = 0;
const neueAktion = (teil: Partial<NeueAktionDaten> = {}): NeueAktionDaten => ({
  gruppenname: `TSV Kennzahlen ${++nr}`,
  typ: "verein",
  plz: "70173",
  projekt: "Neue Bälle",
  zielbetrag: 500,
  teilnehmerGeplant: 10,
  startDatum: new Date(Date.now() - TAG_MS),
  kontakt: { name: "Kim K.", email: `kim${nr}@example.org`, telefon: "0711 123" },
  volljaehrigBestaetigtAm: new Date(),
  schulleitungBestaetigtAm: null,
  ...teil,
});

let ipNr = 0;
const anfrage = (url: string, body?: unknown) =>
  new Request(`http://test${url}`, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", "x-forwarded-for": `203.0.113.${++ipNr % 250}` },
    body: body ? JSON.stringify(body) : undefined,
  });
const params = <T,>(p: T) => ({ params: Promise.resolve(p) });
const kennzahlen = (query = "") => kennzahlenGet(anfrage(`/api/admin/kennzahlen${query}`));

// Alles, was nach Einkauf, Kalkulation oder Deckungsbeitrag aussieht. „eingekauft“ (Status) ist erlaubt.
const VERRAETERISCH = /einkauf|kalkulation|deckungsbeitrag|packenJe|betreuungJe/i;

let code = "";
let token = "";
let schluessel = "";
let bestellToken = "";

beforeAll(async () => {
  vi.stubEnv("DEMO_DATEN", "false");
  const angelegt = await aktionAnlegen(neueAktion());
  code = angelegt.aktion.code;
  token = angelegt.token;
  const t = await teilnehmerEintragen(code, "Lena M.");
  schluessel = t.schluessel;
  await bestellungSpeichern({ code, besteller: { name: "Oma Erna", email: "erna@example.org" }, positionen: [{ produktId: "honig-200-wildbluete", menge: 3 }], quelle: "haustuer", teilnehmerId: t.id });
  // Online-Bestellung über den persönlichen Link (öffentliche API), Link aus der Bestätigungsmail
  mails.mockClear();
  const res = await sammelPost(anfrage(`/api/s/${code}/bestellungen`, { teilnehmer: schluessel, name: "Opa Otto", email: "otto@example.org", positionen: [{ produktId: "saatgut-erdbeere", menge: 2 }], [HONIGTOPF]: "", [DAUER]: 20_000 }), params({ code }));
  expect(res.status).toBe(201);
  bestellToken = mails.mock.calls[0][0].text.match(/\/bestellung\/([\w-]+)/)![1];
});

describe("Kennzahlen-API", () => {
  it("verlangt eine Admin-Sitzung", async () => {
    sitzungSetzen(undefined);
    expect((await kennzahlen()).status).toBe(401);
  });

  it("liefert Kennzahlen mit Einkauf und Deckungsbeitrag – auch für „nur lesen“", async () => {
    await alsNutzer("nur_lesen");
    const res = await kennzahlen();
    expect(res.status).toBe(200);
    const d = (await res.json()) as KennzahlenDaten;
    const a = d.aktionen.find((x) => x.code === code)!;
    expect(a.artikel).toBe(3); // die unbestätigte Sammel-Link-Bestellung zählt nicht
    expect(a.db?.einkauf).toBe(cent(3 * EINKAUFSPREISE["honig-200-wildbluete"]));
    expect(d.produkte.find((p) => p.produktId === "honig-200-wildbluete")?.einkauf).not.toBeNull();
    // keine Verwaltungslinks, Schlüssel oder E-Mail-Adressen in der Antwort
    const text = JSON.stringify(d);
    expect(text).not.toContain(token);
    expect(text).not.toContain(schluessel);
    expect(text).not.toMatch(/@example\.org/);
  });

  it("filtert nach Typ und Zeitraum und lehnt ungültige Daten verständlich ab", async () => {
    await alsNutzer("team");
    const schule = (await (await kennzahlen("?typ=schulklasse")).json()) as KennzahlenDaten;
    expect(schule.aktionen.some((x) => x.code === code)).toBe(false);
    const morgen = new Date(Date.now() + TAG_MS).toISOString().slice(0, 10);
    const spaeter = (await (await kennzahlen(`?von=${morgen}`)).json()) as KennzahlenDaten;
    expect(spaeter.aktionen.some((x) => x.code === code)).toBe(false);

    const falsch = await kennzahlen("?von=gestern");
    expect(falsch.status).toBe(400);
    expect((await falsch.json()).fehler).toBe("Bitte ein gültiges Datum angeben.");
    expect((await kennzahlen("?von=2026-05-01&bis=2026-04-01")).status).toBe(400);
  });
});

describe("Einkaufspreise bleiben intern", () => {
  it("erscheinen in keiner öffentlichen API", async () => {
    sitzungSetzen(undefined);
    const antworten = await Promise.all([
      sammelGet(anfrage(`/api/s/${code}`), params({ code })),
      sammelGet(anfrage(`/api/s/${code}?t=${schluessel}`), params({ code })),
      uebergabeGet(anfrage(`/api/s/${code}/uebergabe?t=${schluessel}`), params({ code })),
      dashboardGet(anfrage(`/api/aktionen/${code}?k=${token}`), params({ code })),
      bestellungGet(anfrage(`/api/bestellung/${bestellToken}`), params({ token: bestellToken })),
      startseiteGet(),
    ]);
    for (const res of antworten) {
      expect(res.status).toBe(200);
      expect(await res.text()).not.toMatch(VERRAETERISCH);
    }
  });

  it("stehen nicht in Modulen, die auch im Browser landen", async () => {
    // Produkte, Konfiguration und die Kennzahl-Funktionen (die nur den Typ der Kalkulation kennen)
    for (const datei of ["src/data/produkte.ts", "src/lib/brand.ts", "src/lib/kennzahlen.ts", "src/lib/berechnungen.ts"]) {
      const inhalt = await readFile(path.join(process.cwd(), datei), "utf8");
      expect(inhalt, datei).not.toMatch(/EINKAUFSPREISE|(einkaufs?preis|packenJeArtikel|betreuungJeAktion)\s*:\s*\d/);
    }
  });

  it("werden nur von der internen Kennzahlen-API importiert", async () => {
    const dateien: string[] = [];
    const sammeln = async (dir: string) => {
      for (const e of await readdir(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) await sammeln(p);
        else if (/\.(ts|tsx)$/.test(e.name)) dateien.push(p);
      }
    };
    await sammeln(path.join(process.cwd(), "src"));
    const importieren: string[] = [];
    for (const p of dateien) if (/server\/kalkulation["']/.test(await readFile(p, "utf8"))) importieren.push(path.relative(process.cwd(), p).replaceAll("\\", "/"));
    expect(importieren).toEqual(["src/app/api/admin/kennzahlen/route.ts"]);
  });
});
