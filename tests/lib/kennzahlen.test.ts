// Paket 15: Kennzahlen im internen Bereich – mit festen Beispieldaten und festem Stichtag.
import { describe, expect, it } from "vitest";
import { getProdukt } from "@/data/produkte";
import type { Aktion, Bestellung } from "@/data/types";
import { bestellWerte, cent, rechnungFuerAktion, zahlungsStand } from "@/lib/berechnungen";
import { kennzahlenAlsCsv } from "@/lib/csv";
import { deckungsbeitrag, kennzahlen, median, topProdukte, type Kalkulation, type KennzahlenEingabe } from "@/lib/kennzahlen";
import { aktion, bestellung, kampagne } from "../hilfen/daten";

const JETZT = Date.parse("2026-06-15T10:00:00Z");
const tag = (t: string) => `${t}T10:00:00.000Z`;
const vk = (id: string) => getProdukt(id)!.vk;

const KALK: Kalkulation = { einkaufspreise: { bambussocken: 2, duftkerze: 3, honig: 4 }, packenJeArtikel: 0.5, betreuungJeAktion: 20 };
const KAMPAGNE = kampagne({ start: tag("2026-01-01"), ende: tag("2026-12-31") });

const tn = (code: string, ...namen: string[]) => namen.map((n) => ({ id: `${code}_${n}`, name: `${n} X.`, schluessel: `s_${code}_${n}` }));

// A1: abgeschlossen, 7 Artikel (Anna 4, Ben 2, Sammel-Link ohne Zuordnung 1, Cem 0)
const A1 = aktion({
  code: "AAA001", typ: "verein", status: "abgeschlossen", teilnehmer: tn("AAA001", "Anna", "Ben", "Cem"),
  startDatum: tag("2026-03-02"), endDatum: tag("2026-03-23"), abgeschlossenAm: tag("2026-04-10"),
});
// A2: geliefert, 12 Kerzen (Xaver 8, Yara 4), Stufe 10 erreicht und „Kasse“ gewählt
const A2 = aktion({
  code: "BBB002", typ: "schulklasse", status: "geliefert", teilnehmer: tn("BBB002", "Xaver", "Yara"),
  startDatum: tag("2026-04-05"), endDatum: tag("2026-04-26"), wegWahl: { "10": "kasse" },
});
// A3: storniert – zählt bei Umsatz, Produkten und Kampagnenweg nicht mit
const A3 = aktion({
  code: "CCC003", typ: "verein", status: "storniert", teilnehmer: tn("CCC003", "Zoe"),
  startDatum: tag("2026-05-03"), endDatum: tag("2026-05-24"), abgeschlossenAm: tag("2026-05-10"),
});
// A4: läuft noch (Stichtag 15.06.) – nicht „ausgewertet“
const A4 = aktion({
  code: "DDD004", typ: "verein", status: "laufend", teilnehmer: tn("DDD004", "Uwe"),
  startDatum: tag("2026-06-10"), endDatum: tag("2026-07-01"),
});
const AKTIONEN = [A1, A2, A3, A4];

const BESTELLUNGEN: Bestellung[] = [
  bestellung([{ produktId: "bambussocken", menge: 4 }], { aktionCode: "AAA001", teilnehmerId: "AAA001_Anna", quelle: "haustuer" }),
  bestellung([{ produktId: "honig", menge: 2 }], { aktionCode: "AAA001", teilnehmerId: "AAA001_Ben", quelle: "sammellink" }),
  bestellung([{ produktId: "honig", menge: 1 }], { aktionCode: "AAA001", teilnehmerId: null, quelle: "sammellink" }),
  bestellung([{ produktId: "duftkerze", menge: 8 }], { aktionCode: "BBB002", teilnehmerId: "BBB002_Xaver", quelle: "haustuer" }),
  bestellung([{ produktId: "duftkerze", menge: 4 }], { aktionCode: "BBB002", teilnehmerId: "BBB002_Yara", quelle: "haustuer" }),
  bestellung([{ produktId: "honig", menge: 5 }], { aktionCode: "CCC003", teilnehmerId: "CCC003_Zoe", quelle: "haustuer" }),
  bestellung([{ produktId: "bambussocken", menge: 2 }], { aktionCode: "DDD004", teilnehmerId: "DDD004_Uwe", quelle: "haustuer" }),
  // unbestätigt: zählt nirgends
  bestellung([{ produktId: "honig", menge: 9 }], { aktionCode: "DDD004", status: "unbestaetigt", bestaetigtAm: null }),
];

const ZAHLUNG_A2 = 50;

function abrechnungen(aktionen: Aktion[]): KennzahlenEingabe["abrechnungen"] {
  return Object.fromEntries(
    aktionen.map((a) => {
      const berechnung = rechnungFuerAktion(a, BESTELLUNGEN, [KAMPAGNE]);
      const zahlungen = a.code === "BBB002" ? [{ betrag: ZAHLUNG_A2 }] : [];
      return [a.code, { vorlaeufig: true, berechnung, stand: zahlungsStand(a, berechnung.rechnungsbetrag, zahlungen, null, JETZT) }];
    }),
  );
}

const auswerten = (filter: KennzahlenEingabe["filter"] = {}, kalkulation = KALK) =>
  kennzahlen({ aktionen: AKTIONEN, bestellungen: BESTELLUNGEN, kampagnen: [KAMPAGNE], abrechnungen: abrechnungen(AKTIONEN), kalkulation, filter, jetzt: JETZT });

describe("median", () => {
  it("liefert den mittleren Wert bzw. den Schnitt der beiden mittleren", () => {
    expect(median([])).toBe(0);
    expect(median([5])).toBe(5);
    expect(median([4, 2, 0, 8, 4])).toBe(4);
    expect(median([7, 12])).toBe(9.5);
    expect(median([3, 1, 2, 10])).toBe(2.5);
  });
});

describe("Kennzahlen über alle Aktionen", () => {
  const d = auswerten();

  it("zählt Aktionen gesamt, storniert und ausgewertet (nach Bestellschluss)", () => {
    expect(d.anzahl).toEqual({ gesamt: 4, storniert: 1, ausgewertet: 2 });
    expect(d.aktionen.filter((a) => a.ausgewertet).map((a) => a.code).sort()).toEqual(["AAA001", "BBB002"]);
  });

  it("berechnet Artikel je Aktion und je teilnehmender Person (Durchschnitt und Median)", () => {
    expect(d.artikelJeAktion).toEqual({ durchschnitt: 9.5, median: 9.5 });
    // Personen: Anna 4, Ben 2, Cem 0, Xaver 8, Yara 4 – die Sammel-Link-Bestellung ohne Zuordnung zählt bei niemandem
    expect(d.artikelJePerson).toEqual({ durchschnitt: 3.6, median: 4, personen: 5 });
    expect(d.aktionen.find((a) => a.code === "AAA001")!.artikelJePerson).toBe(2);
  });

  it("berechnet die Umwandlung: eingetragene Teilnehmende mit mindestens einer Bestellung", () => {
    expect(d.umwandlung).toEqual({ teilnehmer: 5, mitBestellung: 4, anteil: 0.8 });
  });

  it("berechnet den Anteil des Sammel-Links an Bestellungen und Umsatz (ohne Storno, nur bestätigte)", () => {
    const umsatz = cent(4 * vk("bambussocken") + 3 * vk("honig") + 12 * vk("duftkerze") + 2 * vk("bambussocken"));
    expect(d.sammellink.bestellungen).toBe(2);
    expect(d.sammellink.bestellungenGesamt).toBe(6);
    expect(d.sammellink.anteilBestellungen).toBeCloseTo(2 / 6);
    expect(d.sammellink.umsatz).toBe(cent(3 * vk("honig")));
    expect(d.sammellink.anteilUmsatz).toBeCloseTo(cent(3 * vk("honig")) / umsatz);
    expect(d.geld.umsatz).toBe(umsatz);
  });

  it("summiert Gruppenanteil, Rechnungsbeträge und offene Beträge aus der Abrechnung", () => {
    const ab = abrechnungen(AKTIONEN);
    const gruppenanteil = cent([A1, A2, A4].reduce((s, a) => s + BESTELLUNGEN.filter((b) => b.aktionCode === a.code && b.status === "bestaetigt").reduce((x, b) => x + bestellWerte(b).gruppenanteil, 0), 0));
    expect(d.geld.gruppenanteil).toBe(gruppenanteil);
    expect(d.geld.rechnungsbetraege).toBe(cent(ab.AAA001.stand.betrag + ab.BBB002.stand.betrag + ab.DDD004.stand.betrag));
    // A1 abgeschlossen: nichts offen; A2: Betrag minus Zahlung; A4: läuft, vorläufiger Betrag offen
    expect(d.geld.bezahlt).toBe(ZAHLUNG_A2);
    expect(d.geld.offen).toBe(cent(ab.BBB002.stand.betrag - ZAHLUNG_A2 + ab.DDD004.stand.betrag));
  });

  it("zählt gestartete, abgeschlossene und stornierte Aktionen je Monat", () => {
    expect(d.monate).toEqual([
      { monat: "2026-03", gestartet: 1, abgeschlossen: 0, storniert: 0 },
      { monat: "2026-04", gestartet: 1, abgeschlossen: 1, storniert: 0 },
      { monat: "2026-05", gestartet: 1, abgeschlossen: 0, storniert: 1 },
      { monat: "2026-06", gestartet: 1, abgeschlossen: 0, storniert: 0 },
    ]);
  });

  it("berechnet den Deckungsbeitrag je Aktion, nicht für stornierte", () => {
    const a2 = d.aktionen.find((a) => a.code === "BBB002")!;
    // 12 Kerzen à (13,90 − 5,00) = 106,80 brutto → 89,75 netto; Kampagnenweg: Kasse Stufe 1 (10) + Platz 1 (20)
    expect(a2.db).toEqual({ nettoerloes: 89.75, einkauf: 36, kampagnenweg: 30, packen: 6, betreuung: 20, deckungsbeitrag: -2.25, ohneEinkaufspreis: [] });
    expect(d.aktionen.find((a) => a.code === "CCC003")!.db).toBeNull();
    const mitDb = d.aktionen.filter((a) => a.db);
    expect(d.deckungsbeitrag.summe).toBe(cent(mitDb.reduce((s, a) => s + a.db!.deckungsbeitrag, 0)));
    expect(d.deckungsbeitrag.jeAktion).toBe(cent((d.aktionen.find((a) => a.code === "AAA001")!.db!.deckungsbeitrag + a2.db!.deckungsbeitrag) / 2));
  });

  it("wertet den Kampagnenweg aus: gewählte Spuren je Stufe und Kosten gegen das Budget", () => {
    expect(d.kampagnen).toHaveLength(1);
    const k = d.kampagnen[0];
    expect(k.aktionen).toBe(3); // ohne Storno
    expect(k.stufen.map((s) => s.abArtikeln)).toEqual([10, 30, 60]);
    expect(k.stufen[0]).toEqual({ abArtikeln: 10, erreicht: 1, gewaehlt: { kasse: 1, service: 0, erlebnis: 0 }, offen: 0 });
    expect(k.stufen[1].erreicht).toBe(0);
    // Kosten: A1 Platz 1 (20), A2 Kasse 10 + Platz 1 (20), A4 Platz 1 (20); Budget 100 Artikel × 4 € × 25 % = 100 je Aktion
    expect(k).toMatchObject({ kosten: 70, kostenJeAktion: 23.33, kostenMax: 30, budgetJeAktion: 100, budgetGesamt: 300, imBudget: true, ueberBudget: 0, zielErreicht: 0 });
  });

  it("listet die beliebtesten Produkte ohne stornierte Aktionen, mit Einkauf aus der Kalkulation", () => {
    expect(d.produkte.map((p) => [p.produktId, p.menge, p.aktionen])).toEqual([
      ["duftkerze", 12, 1],
      ["bambussocken", 6, 2],
      ["honig", 3, 1],
    ]);
    const kerze = d.produkte[0];
    expect(kerze.anteilArtikel).toBeCloseTo(12 / 21);
    expect(kerze.umsatz).toBe(cent(12 * vk("duftkerze")));
    expect(kerze.einkauf).toBe(36);
  });

  it("weist auf Produkte ohne Einkaufspreis hin und rechnet sie mit 0 €", () => {
    const ohneHonig = auswerten({}, { ...KALK, einkaufspreise: { bambussocken: 2, duftkerze: 3 } });
    const a1 = ohneHonig.aktionen.find((a) => a.code === "AAA001")!;
    expect(a1.db!.ohneEinkaufspreis).toEqual(["honig"]);
    expect(a1.db!.einkauf).toBe(8);
    expect(ohneHonig.annahmen.ohneEinkaufspreis).toContain("honig");
  });
});

describe("Filter", () => {
  it("filtert nach Aktionstyp", () => {
    const d = auswerten({ typ: "schulklasse" });
    expect(d.aktionen.map((a) => a.code)).toEqual(["BBB002"]);
    expect(d.artikelJePerson).toEqual({ durchschnitt: 6, median: 6, personen: 2 });
    expect(d.monate).toEqual([{ monat: "2026-04", gestartet: 1, abgeschlossen: 0, storniert: 0 }]);
  });

  it("filtert nach Zeitraum (Startdatum) und zählt Abschlüsse im Zeitraum", () => {
    const d = auswerten({ von: "2026-04-01", bis: "2026-05-31" });
    expect(d.aktionen.map((a) => a.code).sort()).toEqual(["BBB002", "CCC003"]);
    // A1 startete im März, wurde aber im April abgeschlossen
    expect(d.monate).toEqual([
      { monat: "2026-04", gestartet: 1, abgeschlossen: 1, storniert: 0 },
      { monat: "2026-05", gestartet: 1, abgeschlossen: 0, storniert: 1 },
    ]);
  });

  it("liefert Nullen, wenn nichts im Zeitraum liegt", () => {
    const d = auswerten({ von: "2025-01-01", bis: "2025-01-31" });
    expect(d.anzahl).toEqual({ gesamt: 0, storniert: 0, ausgewertet: 0 });
    expect(d.artikelJePerson).toEqual({ durchschnitt: 0, median: 0, personen: 0 });
    expect(d.geld.umsatz).toBe(0);
    expect(d.monate).toEqual([{ monat: "2025-01", gestartet: 0, abgeschlossen: 0, storniert: 0 }]);
  });
});

describe("topProdukte und deckungsbeitrag einzeln", () => {
  it("topProdukte ohne Kalkulation enthält keinen Einkauf (Übersicht im Admin)", () => {
    const liste = topProdukte([A1], BESTELLUNGEN);
    expect(liste.map((p) => p.produktId)).toEqual(["bambussocken", "honig"]);
    expect(liste.every((p) => p.einkauf === null)).toBe(true);
  });

  it("deckungsbeitrag: Netto minus Einkauf, Kampagnenweg und Pauschalen", () => {
    const db = deckungsbeitrag({ positionen: [{ produktId: "honig", menge: 10 } as never], summeNetto: 100, artikel: 10 }, 15, KALK);
    expect(db).toEqual({ nettoerloes: 100, einkauf: 40, kampagnenweg: 15, packen: 5, betreuung: 20, deckungsbeitrag: 20, ohneEinkaufspreis: [] });
  });
});

describe("CSV-Export", () => {
  it("enthält alle Abschnitte im deutschen Excel-Format", () => {
    const csv = kennzahlenAlsCsv(auswerten());
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    for (const titel of ["Überblick", "Aktionen je Monat", "Aktionen", "Kampagnenweg", "Beliebteste Produkte", "Annahmen (keine echten Werte)"]) {
      expect(csv.split(String.fromCharCode(13, 10))).toContain(titel);
    }
    expect(csv).toContain("Artikel je teilnehmender Person (Durchschnitt);3,6");
    expect(csv).toContain("Artikel je teilnehmender Person (Median);4,0");
    expect(csv).toContain("Umwandlung in %;80,0");
    expect(csv).toContain("2026-04;1;1;0");
    expect(csv).toMatch(/BBB002;.*;89,75;36,00;30,00;6,00;20,00;-2,25/);
    expect(csv).toContain("Sojawachs-Duftkerze;duftkerze;12;");
  });
});
