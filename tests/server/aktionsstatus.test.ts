// Paket 10: Aktionsstatus mit erlaubten Übergängen, Verlängern, Pausieren, Stornieren, Liefertermin,
// Ansprechpartner und Notizen – über die API-Routen gegen eine frische PGlite-Datenbank.
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as notizPost } from "@/app/api/admin/aktionen/[code]/notizen/route";
import { GET as adminAktionGet, PATCH as adminPatch } from "@/app/api/admin/aktionen/[code]/route";
import { GET as dashboardGet } from "@/app/api/aktionen/[code]/route";
import { POST as sammelPost } from "@/app/api/s/[code]/bestellungen/route";
import type { AdminAktionDaten, DashboardDaten } from "@/data/api";
import { DAUER, HONIGTOPF } from "@/lib/botSchutz";
import { protokollLaden } from "@/server/adminKonten";
import { db } from "@/server/db";
import { auskunft, loeschfristAnwenden } from "@/server/loeschen";
import { sendeMailSicher } from "@/server/mail";
import { aktionAnlegen, bestellungSpeichern, ladeAktion, ladeNotizen, teilnehmerEintragen, type NeueAktionDaten } from "@/server/repo";
import { aktionen } from "@/server/schema";
import { alsNutzer } from "../hilfen/adminSitzung";
import { TAG_MS } from "../hilfen/daten";
import { bestellschlussErreichen, bisStatus, TEST_ADRESSE } from "../hilfen/status";
import { person } from "../hilfen/person";

vi.mock("@/server/db", () => import("../hilfen/testDb"));
vi.mock("next/headers", () => import("../hilfen/adminSitzung"));
vi.mock("@/server/mail", async (original) => ({ ...(await original<typeof import("@/server/mail")>()), sendeMailSicher: vi.fn(async () => "versendet") }));

const mails = vi.mocked(sendeMailSicher);

let nr = 0;
const neueAktion = (teil: Partial<NeueAktionDaten> = {}): NeueAktionDaten => ({
  gruppenname: `TSV Status ${++nr}`,
  typ: "verein",
  plz: "70173",
  projekt: "Neue Trikots",
  zielbetrag: 500,
  teilnehmerGeplant: 10,
  startDatum: new Date(Date.now() - TAG_MS),
  kontakt: { name: "Kim Kontakt", email: "kim@example.org", telefon: "0711 123" },
  volljaehrigBestaetigtAm: new Date(),
  schulleitungBestaetigtAm: null,
  ...teil,
});

const json = (url: string, method: string, body?: unknown) =>
  new Request(`http://test${url}`, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const params = <T,>(p: T) => ({ params: Promise.resolve(p) });
const patch = (code: string, body: unknown) => adminPatch(json(`/api/admin/aktionen/${code}`, "PATCH", body), params({ code }));
const statusVon = async (code: string) => (await ladeAktion(code))!.aktion;

let ipNr = 0;
// Online-Bestellung über den persönlichen Link der ersten Person der Aktion
const sammelBestellung = async (code: string) => {
  const teilnehmer = (await ladeAktion(code))!.aktion.teilnehmer[0]?.schluessel;
  return sammelPost(
    new Request("http://localhost/api", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": `203.0.113.${++ipNr}` },
      body: JSON.stringify({ teilnehmer, name: "Oma Erna", email: "erna@example.org", positionen: [{ produktId: "honig-200-wildbluete", menge: 1 }], [HONIGTOPF]: "", [DAUER]: 20_000 }),
    }),
    params({ code }),
  );
};

beforeEach(async () => {
  mails.mockClear();
  await alsNutzer("team", "Tina Team");
});

describe("Statusübergänge", () => {
  it("lehnt einen unzulässigen Übergang ab (vorbereitung → bezahlt)", async () => {
    const { aktion } = await aktionAnlegen(neueAktion({ startDatum: new Date(Date.now() + 3 * TAG_MS) }));
    expect(aktion.status).toBe("vorbereitung");
    const res = await patch(aktion.code, { status: "bezahlt" });
    expect(res.status).toBe(409);
    expect((await res.json()).fehler).toMatch(/Startet bald.*Bezahlt/);
    expect((await statusVon(aktion.code)).status).toBe("vorbereitung");
    expect(mails).not.toHaveBeenCalled();
  });

  it("lehnt Einkauf vor dem Bestellschluss und unbekannte Status ab", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    expect((await patch(aktion.code, { status: "eingekauft" })).status).toBe(409);
    expect((await patch(aktion.code, { status: "fertig" })).status).toBe(400);
  });

  it("der reguläre Weg bis „abgeschlossen“ wird protokolliert, Mails nur bei Einkauf und Lieferung", async () => {
    const { aktion } = await aktionAnlegen(neueAktion({ lieferadresse: TEST_ADRESSE }));
    await bestellschlussErreichen(aktion.code);
    for (const s of ["eingekauft", "geliefert", "bezahlt", "abgeschlossen"]) expect((await patch(aktion.code, { status: s })).status, s).toBe(200);

    const a = await statusVon(aktion.code);
    expect(a.status).toBe("abgeschlossen");
    expect(a.abgeschlossenAm).toBeTruthy();
    expect(mails.mock.calls.map(([m]) => m.betreff)).toEqual([expect.stringMatching(/eingekauft/), expect.stringMatching(/Lieferung ist da/)]);
    for (const [m] of mails.mock.calls) expect(m.an).toBe("kim@example.org");

    const { eintraege } = await protokollLaden({ aktionCode: aktion.code });
    expect(eintraege.map((e) => e.details)).toEqual([
      { von: "bezahlt", nach: "abgeschlossen" },
      { von: "geliefert", nach: "bezahlt" },
      { von: "eingekauft", nach: "geliefert" },
      { von: "bestellschluss", nach: "eingekauft" },
    ]);
    expect(eintraege.every((e) => e.nutzerName === "Tina Team")).toBe(true);
  });

  it("nur_lesen darf nichts ändern", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    await alsNutzer("nur_lesen");
    expect((await patch(aktion.code, { status: "pausiert" })).status).toBe(403);
    expect((await notizPost(json("/x", "POST", { typ: "anruf", text: "Hallo" }), params({ code: aktion.code }))).status).toBe(403);
    expect((await adminAktionGet(json("/x", "GET"), params({ code: aktion.code }))).status).toBe(200);
  });
});

describe("Pausieren und Stornieren", () => {
  it("pausiert: keine Bestellungen, keine neuen Teilnehmenden; fortsetzen öffnet wieder – jeweils mit Mail", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    await person(aktion.code); // vor Pause/Storno/Bestellschluss eintragen – danach geht es nicht mehr
    expect((await patch(aktion.code, { status: "pausiert" })).status).toBe(200);
    expect(mails.mock.calls[0][0].betreff).toMatch(/pausiert/);

    const res = await sammelBestellung(aktion.code);
    expect(res.status).toBe(409);
    expect((await res.json()).fehler).toMatch(/pausiert/);
    await expect(teilnehmerEintragen(aktion.code, "Lea M.")).rejects.toThrow(/pausiert/);

    expect((await patch(aktion.code, { status: "laufend" })).status).toBe(200);
    expect(mails.mock.calls[1][0].betreff).toMatch(/geht weiter/);
    expect((await sammelBestellung(aktion.code)).status).toBe(201);
  });

  it("storniert: endgültig, startet die Löschfrist und informiert die Kontaktperson", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    await person(aktion.code); // vor Pause/Storno/Bestellschluss eintragen – danach geht es nicht mehr
    expect((await patch(aktion.code, { status: "storniert" })).status).toBe(200);
    expect(mails.mock.calls[0][0].betreff).toMatch(/storniert/);
    expect((await sammelBestellung(aktion.code)).status).toBe(409);
    expect((await patch(aktion.code, { status: "laufend" })).status).toBe(409);
    expect((await statusVon(aktion.code)).abgeschlossenAm).toBeTruthy();
  });
});

describe("Bestellschluss verlängern", () => {
  it("nach Verlängerung nimmt der Sammel-Link wieder Bestellungen an", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    await person(aktion.code); // vor Pause/Storno/Bestellschluss eintragen – danach geht es nicht mehr
    await bestellschlussErreichen(aktion.code);
    expect((await sammelBestellung(aktion.code)).status).toBe(409);

    const vorher = (await statusVon(aktion.code)).endDatum;
    expect((await patch(aktion.code, { verlaengernTage: 3 })).status).toBe(200);
    const a = await statusVon(aktion.code);
    expect(new Date(a.endDatum).getTime() - new Date(vorher).getTime()).toBe(3 * TAG_MS);
    expect(a.verlaengertAm).toBeTruthy();

    expect((await sammelBestellung(aktion.code)).status).toBe(201);
    expect(mails.mock.calls[0][0].betreff).toMatch(/verlängert/);
    const { eintraege } = await protokollLaden({ aktionCode: aktion.code, aktion: "bestellschluss_verlaengert" });
    expect(eintraege).toHaveLength(1);
  });

  it("nur einmal, höchstens 7 Tage und nicht mehr nach dem Einkauf", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    expect((await patch(aktion.code, { verlaengernTage: 8 })).status).toBe(400);
    expect((await patch(aktion.code, { verlaengernTage: 0 })).status).toBe(400);
    expect((await patch(aktion.code, { verlaengernTage: 7 })).status).toBe(200);
    const zweitesMal = await patch(aktion.code, { verlaengernTage: 1 });
    expect(zweitesMal.status).toBe(409);
    expect((await zweitesMal.json()).fehler).toMatch(/schon einmal/);

    const { aktion: andere } = await aktionAnlegen(neueAktion());
    await bisStatus(andere.code, "eingekauft");
    expect((await patch(andere.code, { verlaengernTage: 2 })).status).toBe(409);
  });

  it("lehnt eine Verlängerung ab, die schon vorbei wäre", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const d = await db();
    await d.update(aktionen).set({ endDatum: new Date(Date.now() - 5 * TAG_MS) }).where(eq(aktionen.code, aktion.code));
    expect((await patch(aktion.code, { verlaengernTage: 2 })).status).toBe(409);
    expect((await statusVon(aktion.code)).verlaengertAm).toBeNull();
  });
});

describe("Liefertermin und Ansprechpartner", () => {
  it("Kontaktperson sieht Liefertermin und Ansprechpartner im Dashboard", async () => {
    const { aktion, token } = await aktionAnlegen(neueAktion());
    const { nutzer: tom } = await alsNutzer("team", "Tom Team");
    const d = await db();
    const { adminNutzer } = await import("@/server/schema");
    await d.update(adminNutzer).set({ telefon: "0711 999" }).where(eq(adminNutzer.id, tom.id));

    expect((await patch(aktion.code, { ansprechpartnerId: tom.id })).status).toBe(200);
    expect((await patch(aktion.code, { liefertermin: "2026-11-20" })).status).toBe(200);
    expect(mails.mock.calls.at(-1)![0]).toMatchObject({ an: "kim@example.org", antwortAn: tom.email });
    expect(mails.mock.calls.at(-1)![0].text).toContain("20.11.2026");
    expect(mails.mock.calls.at(-1)![0].text).toContain("Tom Team, Tel. 0711 999");

    const res = await dashboardGet(new Request(`http://test/api/aktionen/${aktion.code}?k=${token}`), params({ code: aktion.code }));
    const daten: DashboardDaten = await res.json();
    expect(daten.aktion.liefertermin).toBe("2026-11-20");
    expect(daten.ansprechpartner).toEqual({ name: "Tom Team", telefon: "0711 999", email: tom.email });

    // gleicher Termin: keine zweite Mail; ungültig: 400
    const anzahl = mails.mock.calls.length;
    expect((await patch(aktion.code, { liefertermin: "2026-11-20" })).status).toBe(200);
    expect(mails.mock.calls.length).toBe(anzahl);
    expect((await patch(aktion.code, { liefertermin: "20.11.2026" })).status).toBe(400);

    const { eintraege } = await protokollLaden({ aktionCode: aktion.code });
    expect(eintraege.map((e) => e.aktion)).toEqual(["liefertermin_gesetzt", "ansprechpartner_gesetzt"]);
  });

  it("deaktivierte oder nur-lesen-Konten sind keine Ansprechpartner", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const { nutzer: leser } = await alsNutzer("nur_lesen");
    await alsNutzer("team");
    expect((await patch(aktion.code, { ansprechpartnerId: leser.id })).status).toBe(400);
    expect((await patch(aktion.code, { ansprechpartnerId: "an_gibtsnicht" })).status).toBe(400);
  });
});

describe("Notizen", () => {
  it("speichert Typ, Zeitpunkt und Autor; nur intern sichtbar; im Protokoll ohne Text", async () => {
    const { aktion, token } = await aktionAnlegen(neueAktion());
    const res = await notizPost(json("/x", "POST", { typ: "anruf", text: "  Lieferung lieber nachmittags  " }), params({ code: aktion.code }));
    expect(res.status).toBe(201);
    expect((await notizPost(json("/x", "POST", { typ: "brief", text: "x" }), params({ code: aktion.code }))).status).toBe(400);
    expect((await notizPost(json("/x", "POST", { typ: "mail", text: "   " }), params({ code: aktion.code }))).status).toBe(400);

    const detail: AdminAktionDaten = await (await adminAktionGet(json("/x", "GET"), params({ code: aktion.code }))).json();
    expect(detail.notizen).toEqual([expect.objectContaining({ typ: "anruf", text: "Lieferung lieber nachmittags", autorName: "Tina Team" })]);
    expect(detail.protokoll[0]).toMatchObject({ aktion: "notiz_angelegt", details: { typ: "anruf" } });
    expect(JSON.stringify(detail.protokoll)).not.toContain("nachmittags");

    const dashboard = await dashboardGet(new Request(`http://test/api/aktionen/${aktion.code}?k=${token}`), params({ code: aktion.code }));
    expect(JSON.stringify(await dashboard.json())).not.toContain("nachmittags");
    expect((await auskunft("kim@example.org")).notizen.map((n) => n.text)).toContain("Lieferung lieber nachmittags");
  });

  it("werden mit der Aktion nach der Löschfrist gelöscht", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    await bestellungSpeichern({ code: aktion.code, besteller: { name: "Oma", email: "o@example.org" }, positionen: [{ produktId: "honig-200-wildbluete", menge: 1 }], quelle: "haustuer", teilnehmerId: (await person(aktion.code)).id });
    await notizPost(json("/x", "POST", { typ: "absprache", text: "Kim holt selbst ab" }), params({ code: aktion.code }));
    await patch(aktion.code, { status: "storniert" });
    await loeschfristAnwenden(new Date(Date.now() + 100 * TAG_MS));
    expect(await ladeNotizen(aktion.code)).toEqual([]);
    expect((await statusVon(aktion.code)).anonymisiertAm).toBeTruthy();
  });
});
