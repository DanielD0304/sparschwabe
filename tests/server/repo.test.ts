// Integrationstests gegen eine frische PGlite-Datenbank im Arbeitsspeicher (siehe tests/hilfen/testDb.ts).
import { beforeAll, describe, expect, it, vi } from "vitest";
import { AKTION_DAUER_TAGE } from "@/lib/brand";
import {
  Ablehnung,
  aktionAnlegen,
  bestellungBestaetigen,
  bestellungSpeichern,
  ladeAktion,
  ladeBestellungen,
  ladeKampagnen,
  teilnehmerEintragen,
  type NeueAktionDaten,
} from "@/server/repo";
import { TAG_MS } from "../hilfen/daten";
import { abschliessen } from "../hilfen/status";

vi.mock("@/server/db", () => import("../hilfen/testDb"));

beforeAll(() => {
  vi.stubEnv("DEMO_DATEN", "false");
});

const neueAktion = (teil: Partial<NeueAktionDaten> = {}): NeueAktionDaten => ({
  gruppenname: "Abi 2027 Gymnasium",
  typ: "abschlussjahrgang",
  plz: "70173",
  projekt: "Abiball",
  zielbetrag: 800,
  teilnehmerGeplant: 20,
  startDatum: new Date(Date.now() - TAG_MS),
  kontakt: { name: "Kim K.", email: "kim@example.org", telefon: "" },
  volljaehrigBestaetigtAm: new Date(),
  schulleitungBestaetigtAm: new Date(),
  ...teil,
});

// Prüft, dass eine Ablehnung mit dem erwarteten Status kommt (und keine andere Ausnahme).
async function ablehnung(p: Promise<unknown>, status: number) {
  const fehler = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(fehler).toBeInstanceOf(Ablehnung);
  expect((fehler as Ablehnung).status).toBe(status);
}

describe("repo (PGlite)", () => {
  it("legt beim Start die Kampagne aus dem Finanzplan an, aber keine Demo-Aktionen", async () => {
    expect((await ladeKampagnen()).length).toBeGreaterThan(0);
    expect(await ladeAktion("TSV7K2")).toBeNull();
  });

  it("legt eine Aktion an und lädt sie wieder", async () => {
    const daten = neueAktion();
    const { aktion, token } = await aktionAnlegen(daten);

    expect(aktion.code).toMatch(/^ABI[A-Z0-9]{3}$/);
    expect(token.length).toBeGreaterThanOrEqual(20);
    expect(aktion.status).toBe("laufend");
    expect(new Date(aktion.endDatum).getTime() - new Date(aktion.startDatum).getTime()).toBe(AKTION_DAUER_TAGE * TAG_MS);

    const geladen = await ladeAktion(aktion.code.toLowerCase());
    expect(geladen?.token).toBe(token);
    expect(geladen?.aktion).toMatchObject({ gruppenname: daten.gruppenname, zielbetrag: 800, teilnehmer: [], wegWahl: {} });
  });

  it("setzt den Status auf vorbereitung, wenn die Aktion in der Zukunft startet", async () => {
    const { aktion } = await aktionAnlegen(neueAktion({ startDatum: new Date(Date.now() + 3 * TAG_MS) }));
    expect(aktion.status).toBe("vorbereitung");
  });

  it("trägt Teilnehmende ein und legt bei gleichem Namen keine Dublette an", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const lea = await teilnehmerEintragen(aktion.code, "Lea M.");
    const ole = await teilnehmerEintragen(aktion.code, "Ole P.");
    const nochmal = await teilnehmerEintragen(aktion.code, "lea m.");

    expect(nochmal).toEqual(lea);
    expect(ole.id).not.toBe(lea.id);
    expect((await ladeAktion(aktion.code))?.aktion.teilnehmer).toEqual([lea, ole]);
  });

  it("lehnt Teilnehmende für unbekannte Aktionen ab", async () => {
    await ablehnung(teilnehmerEintragen("XXXXXX", "Lea M."), 404);
  });

  it("speichert Bestellungen über persönlichen Link und Haustür – ohne Person nicht", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const lea = await teilnehmerEintragen(aktion.code, "Lea M.");
    const besteller = { name: "Oma Erna", email: "erna@example.org" };

    const persoenlich = await bestellungSpeichern({ code: aktion.code, teilnehmerId: lea.id, besteller, positionen: [{ produktId: "honig-200-wildbluete", menge: 2 }], quelle: "sammellink" });
    await ablehnung(bestellungSpeichern({ code: aktion.code, teilnehmerId: null, besteller, positionen: [{ produktId: "saatbomben", menge: 1 }], quelle: "sammellink" }), 400);
    await ablehnung(bestellungSpeichern({ code: aktion.code, teilnehmerSchluessel: "gibt-es-nicht", besteller, positionen: [{ produktId: "saatbomben", menge: 1 }], quelle: "sammellink" }), 400);
    await ablehnung(bestellungSpeichern({ code: aktion.code, teilnehmerId: null, besteller, positionen: [{ produktId: "saatbomben", menge: 1 }], quelle: "haustuer" }), 400);
    await bestellungSpeichern({ code: aktion.code, teilnehmerId: lea.id, besteller, positionen: [{ produktId: "aleppo-seife-20", menge: 1 }], quelle: "haustuer" });

    expect(persoenlich.bestellung).toMatchObject({ aktionCode: aktion.code, teilnehmerId: lea.id, besteller, positionen: [{ produktId: "honig-200-wildbluete", menge: 2 }] });
    // Online-Bestellungen zählen erst nach der Bestätigung per Mail (Paket 03)
    expect(await ladeBestellungen(aktion.code)).toHaveLength(1);
    await bestellungBestaetigen(persoenlich.zugriffsToken);
    const alle = await ladeBestellungen(aktion.code);
    expect(alle).toHaveLength(2);
    expect(alle.map((b) => b.quelle)).toEqual(["sammellink", "haustuer"]);
  });

  it("Badeschlappen nur über die Kontaktperson (Dashboard), nicht über den Bestell-Link", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const lea = await teilnehmerEintragen(aktion.code, "Lea M.");
    const besteller = { name: "Oma Erna", email: "erna@example.org" };
    const schlappen = [{ produktId: "badeschlappen-riemen", menge: 1 }];
    await ablehnung(bestellungSpeichern({ code: aktion.code, teilnehmerSchluessel: lea.schluessel, besteller, positionen: schlappen, quelle: "sammellink" }), 400);
    const dashboard = await bestellungSpeichern({ code: aktion.code, teilnehmerId: lea.id, besteller, positionen: schlappen, quelle: "haustuer" });
    expect(dashboard.bestellung.positionen).toMatchObject(schlappen);
  });

  it("lehnt Bestellungen mit fremden Teilnehmenden oder unbekannten Produkten ab", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const besteller = { name: "Oma Erna", email: "erna@example.org" };
    await ablehnung(bestellungSpeichern({ code: aktion.code, teilnehmerId: "t_fremd", besteller, positionen: [{ produktId: "honig-200-wildbluete", menge: 1 }], quelle: "sammellink" }), 400);
    await ablehnung(bestellungSpeichern({ code: aktion.code, teilnehmerId: null, besteller, positionen: [{ produktId: "gibt-es-nicht", menge: 1 }], quelle: "sammellink" }), 400);
    await ablehnung(bestellungSpeichern({ code: "XXXXXX", teilnehmerId: null, besteller, positionen: [{ produktId: "honig-200-wildbluete", menge: 1 }], quelle: "sammellink" }), 404);
    expect(await ladeBestellungen(aktion.code)).toEqual([]);
  });

  it("lehnt Bestellungen und neue Teilnehmende nach Bestellschluss ab", async () => {
    // Start vor 30 Tagen → Bestellschluss nach 21 Tagen ist vorbei
    const { aktion } = await aktionAnlegen(neueAktion({ startDatum: new Date(Date.now() - 30 * TAG_MS) }));
    const besteller = { name: "Oma Erna", email: "erna@example.org" };
    await ablehnung(bestellungSpeichern({ code: aktion.code, teilnehmerId: null, besteller, positionen: [{ produktId: "honig-200-wildbluete", menge: 1 }], quelle: "sammellink" }), 409);
    await ablehnung(teilnehmerEintragen(aktion.code, "Lea M."), 409);
    expect(await ladeBestellungen(aktion.code)).toEqual([]);
  });

  it("lehnt Bestellungen vor dem Start und nach dem Abschließen ab", async () => {
    const besteller = { name: "Oma Erna", email: "erna@example.org" };
    const positionen = [{ produktId: "honig-200-wildbluete", menge: 1 }];

    const { aktion: spaeter } = await aktionAnlegen(neueAktion({ startDatum: new Date(Date.now() + 3 * TAG_MS) }));
    await ablehnung(bestellungSpeichern({ code: spaeter.code, teilnehmerId: null, besteller, positionen, quelle: "sammellink" }), 409);
    // Eintragen ist in der Vorbereitung schon möglich
    await expect(teilnehmerEintragen(spaeter.code, "Lea M.")).resolves.toMatchObject({ name: "Lea M." });

    const { aktion: fertig } = await aktionAnlegen(neueAktion());
    await abschliessen(fertig.code);
    await ablehnung(bestellungSpeichern({ code: fertig.code, teilnehmerId: null, besteller, positionen, quelle: "haustuer" }), 409);
  });
});
