// #37: Preise je Bestellposition einfrieren. Eine Preisänderung in src/data/produkte.ts wirkt nur auf neue Bestellungen
// und neu hinzugefügte Produkte – Summen bestehender Bestellungen, Rechnungsentwurf, Übergabe und Dashboard bleiben gleich.
import { eq } from "drizzle-orm";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getProdukt } from "@/data/produkte";
import type { Bestellposition } from "@/data/types";
import { aktionKennzahlen, bestellWerte, gleichePositionen, mitPreisen, positionsPreis, rechnungFuerAktion, uebergabeliste } from "@/lib/berechnungen";
import { db } from "@/server/db";
import { aktionAnlegen, bestellungSpeichern, bestellungVerwaltenAendern, ladeAktion, ladeBestellungen, type NeueAktionDaten } from "@/server/repo";
import { bestellungen } from "@/server/schema";
import { preiseEinfrieren } from "@/server/seed";
import { TAG_MS } from "../hilfen/daten";
import { person } from "../hilfen/person";

vi.mock("@/server/db", () => import("../hilfen/testDb"));
vi.mock("@/server/mail", async (original) => ({ ...(await original<typeof import("@/server/mail")>()), sendeMailSicher: vi.fn(async () => "versendet") }));

const HONIG = "honig-200-wildbluete";
const SEIFE = "aleppo-seife-12";

// Katalogpreis „ändern“ wie eine Änderung in produkte.ts – nach jedem Test zurück.
const original = new Map<string, { vk: number; gruppenanteil: number }>();
function preisAendern(id: string, vk: number, gruppenanteil: number) {
  const p = getProdukt(id)!;
  if (!original.has(id)) original.set(id, { vk: p.vk, gruppenanteil: p.gruppenanteil });
  p.vk = vk;
  p.gruppenanteil = gruppenanteil;
}
afterEach(() => {
  for (const [id, w] of original) Object.assign(getProdukt(id)!, w);
  original.clear();
});

beforeAll(() => {
  vi.stubEnv("DEMO_DATEN", "false");
});

const neueAktion = (): NeueAktionDaten => ({
  gruppenname: "TSV Preise",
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

async function aktionMitBestellung(positionen: Bestellposition[]) {
  const { aktion } = await aktionAnlegen(neueAktion());
  const teilnehmerId = (await person(aktion.code)).id;
  const { bestellung } = await bestellungSpeichern({ code: aktion.code, teilnehmerId, besteller: { name: "Opa Kurt", email: "" }, positionen, quelle: "haustuer" });
  return { code: aktion.code, teilnehmerId, id: bestellung.id };
}

async function zahlen(code: string) {
  const { aktion } = (await ladeAktion(code))!;
  const liste = await ladeBestellungen(code);
  const k = aktionKennzahlen(aktion, liste);
  const r = rechnungFuerAktion(aktion, liste, []);
  const u = uebergabeliste(aktion, liste);
  return {
    bestellung: bestellWerte(liste[0]),
    dashboard: { umsatz: k.umsatz, gruppenanteil: k.gruppenanteil, proProdukt: k.proProdukt.filter((p) => p.menge > 0).map((p) => [p.produkt.id, p.umsatz, p.gruppenanteil]) },
    rechnung: { positionen: r.positionen, summeBrutto: r.summeBrutto, rechnungsbetrag: r.rechnungsbetrag },
    uebergabe: u,
  };
}

describe("Preis-Snapshot (Berechnung)", () => {
  it("positionsPreis: Snapshot hat Vorrang, ohne Snapshot gilt der Katalog, unbekannt = null", () => {
    const honig = getProdukt(HONIG)!;
    expect(positionsPreis({ produktId: HONIG, menge: 1, vk: 1, gruppenanteil: 0.5, mwstSatz: 19 })).toEqual({ vk: 1, gruppenanteil: 0.5, mwstSatz: 19 });
    expect(positionsPreis({ produktId: HONIG, menge: 1 })).toEqual({ vk: honig.vk, gruppenanteil: honig.gruppenanteil, mwstSatz: honig.mwstSatz });
    expect(positionsPreis({ produktId: HONIG, menge: 1, vk: 1 })?.vk).toBe(honig.vk); // unvollständig → Katalog
    expect(positionsPreis({ produktId: "gibt-es-nicht", menge: 1 })).toBeNull();
  });

  it("mitPreisen: vorhandene Produkte behalten ihren Preis, neue bekommen den Katalogpreis, Client-Preise zählen nicht", () => {
    const alt: Bestellposition[] = [{ produktId: HONIG, menge: 1, vk: 1, gruppenanteil: 0.5, mwstSatz: 7 }];
    const seife = getProdukt(SEIFE)!;
    const neu = mitPreisen([{ produktId: HONIG, menge: 3, vk: 0.01 }, { produktId: SEIFE, menge: 1, vk: 0.01, gruppenanteil: 0.01, mwstSatz: 7 }], alt);
    expect(neu).toEqual([
      { produktId: HONIG, menge: 3, vk: 1, gruppenanteil: 0.5, mwstSatz: 7 },
      { produktId: SEIFE, menge: 1, vk: seife.vk, gruppenanteil: seife.gruppenanteil, mwstSatz: seife.mwstSatz },
    ]);
  });

  it("gleichePositionen: nur Produkte und Mengen zählen, nicht Preise oder Reihenfolge", () => {
    const a: Bestellposition[] = [{ produktId: HONIG, menge: 2 }, { produktId: SEIFE, menge: 1 }];
    expect(gleichePositionen(a, [{ menge: 1, produktId: SEIFE, vk: 9, gruppenanteil: 2, mwstSatz: 19 }, { produktId: HONIG, menge: 2 }])).toBe(true);
    expect(gleichePositionen(a, [{ produktId: HONIG, menge: 3 }, { produktId: SEIFE, menge: 1 }])).toBe(false);
  });
});

describe("Preis-Snapshot (Server)", () => {
  it("Katalogpreis ändern: bestehende Bestellung, Rechnungsentwurf, Übergabe und Dashboard bleiben gleich", async () => {
    const { code } = await aktionMitBestellung([{ produktId: HONIG, menge: 2 }]);
    const vorher = await zahlen(code);
    expect(vorher.bestellung.umsatz).toBeGreaterThan(0);

    preisAendern(HONIG, 99, 9);
    expect(await zahlen(code)).toEqual(vorher);
  });

  it("neue Bestellung rechnet mit dem neuen Preis; die Rechnung zeigt alten und neuen Preis getrennt", async () => {
    const honig = { ...getProdukt(HONIG)! };
    const { code, teilnehmerId } = await aktionMitBestellung([{ produktId: HONIG, menge: 2 }]);
    preisAendern(HONIG, 20, 6);
    await bestellungSpeichern({ code, teilnehmerId, besteller: { name: "Oma Gisela", email: "" }, positionen: [{ produktId: HONIG, menge: 1 }], quelle: "haustuer" });

    const { aktion } = (await ladeAktion(code))!;
    const liste = await ladeBestellungen(code);
    const k = aktionKennzahlen(aktion, liste);
    expect(k.umsatz).toBeCloseTo(2 * honig.vk + 20);
    expect(k.gruppenanteil).toBeCloseTo(2 * honig.gruppenanteil + 6);
    expect(k.proProdukt.find((p) => p.produkt.id === HONIG)).toMatchObject({ menge: 3 });

    const r = rechnungFuerAktion(aktion, liste, []);
    expect(r.positionen.filter((p) => p.produktId === HONIG).map((p) => [p.menge, p.vk, p.gruppenanteil])).toEqual([
      [1, 20, 6],
      [2, honig.vk, honig.gruppenanteil],
    ].sort((a, b) => a[1] - b[1]));
    // Rechnung und Dashboard rechnen gleich: Rechnung brutto = Umsatz − Gruppenanteil
    expect(r.summeBrutto).toBeCloseTo(k.umsatz - k.gruppenanteil);
  });

  it("Menge ändern: alter Preis bleibt; Produkt neu hinzufügen: Preis von jetzt", async () => {
    const honig = { ...getProdukt(HONIG)! };
    const { code, teilnehmerId, id } = await aktionMitBestellung([{ produktId: HONIG, menge: 1 }]);
    preisAendern(HONIG, 50, 5);
    preisAendern(SEIFE, 30, 4);
    const { bestellung } = await bestellungVerwaltenAendern(code, id, { positionen: [{ produktId: HONIG, menge: 3 }, { produktId: SEIFE, menge: 1 }], teilnehmerId });
    expect(bestellung.positionen).toEqual([
      { produktId: HONIG, menge: 3, vk: honig.vk, gruppenanteil: honig.gruppenanteil, mwstSatz: honig.mwstSatz },
      { produktId: SEIFE, menge: 1, vk: 30, gruppenanteil: 4, mwstSatz: getProdukt(SEIFE)!.mwstSatz },
    ]);
    expect(bestellWerte(bestellung).umsatz).toBeCloseTo(3 * honig.vk + 30);
  });

  it("Backfill: Altbestellungen ohne Snapshot bekommen die Katalogwerte, ein zweiter Lauf ändert nichts", async () => {
    const { id } = await aktionMitBestellung([{ produktId: HONIG, menge: 2 }]);
    const d = await db();
    await d.update(bestellungen).set({ positionen: [{ produktId: HONIG, menge: 2 }] }).where(eq(bestellungen.id, id)); // wie vor #37
    expect(await preiseEinfrieren(d)).toBe(1);
    expect(await preiseEinfrieren(d)).toBe(0);
    const [row] = await d.select({ positionen: bestellungen.positionen }).from(bestellungen).where(eq(bestellungen.id, id));
    const honig = getProdukt(HONIG)!;
    expect(row.positionen).toEqual([{ produktId: HONIG, menge: 2, vk: honig.vk, gruppenanteil: honig.gruppenanteil, mwstSatz: honig.mwstSatz }]);
  });
});
