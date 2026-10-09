// Paket 11: Sammel-Einkaufsliste, Packliste je Aktion, Etiketten- und Einkaufs-CSV, Prüfung der Lieferadresse.
import { describe, expect, it } from "vitest";
import { KATALOG } from "@/data/produkte";
import type { Bestellung } from "@/data/types";
import { einkaufsliste, fuerEinkauf, OHNE_ZUORDNUNG, packliste, type Packliste } from "@/lib/berechnungen";
import { einkaufslisteAlsCsv, etikettenAlsCsv } from "@/lib/csv";
import { lieferadressePruefen } from "@/lib/lieferadresse";
import { aktion, bestellung, TAG_MS } from "../hilfen/daten";

const [p1, p2, p3] = KATALOG;

// Summe je Produkt über alle Tüten einer Packliste (Teilnehmende + ohne Zuordnung)
function packSumme(liste: Packliste): Map<string, number> {
  const m = new Map<string, number>();
  for (const b of [...liste.teilnehmer, ...(liste.ohneZuordnung ? [liste.ohneZuordnung] : [])]) {
    for (const z of b.positionen) m.set(z.produkt.id, (m.get(z.produkt.id) ?? 0) + z.menge);
  }
  return m;
}

describe("packliste", () => {
  const a = aktion();
  const bestellungen: Bestellung[] = [
    bestellung([{ produktId: p1.id, menge: 2 }, { produktId: p2.id, menge: 1 }], { teilnehmerId: "t_ben", besteller: { name: "Opa Ben", email: "" }, quelle: "haustuer" }),
    bestellung([{ produktId: p1.id, menge: 1 }], { teilnehmerId: "t_anna", besteller: { name: "Tante Ute", email: "ute@example.org" } }),
    bestellung([{ produktId: p3.id, menge: 4 }], { teilnehmerId: "t_ben", besteller: { name: "Nachbar Jo", email: "" } }),
    bestellung([{ produktId: p2.id, menge: 2 }], { teilnehmerId: null, besteller: { name: "Frau Sommer", email: "s@example.org" } }),
    // zählen nicht: unbestätigt, storniert, andere Aktion
    bestellung([{ produktId: p1.id, menge: 9 }], { teilnehmerId: "t_anna", status: "unbestaetigt", bestaetigtAm: null }),
    bestellung([{ produktId: p1.id, menge: 9 }], { teilnehmerId: "t_cem", status: "storniert" }),
    bestellung([{ produktId: p1.id, menge: 9 }], { teilnehmerId: "t_anna", aktionCode: "ANDERE" }),
  ];
  const liste = packliste(a, bestellungen);

  it("bildet je Teilnehmer eine Tüte, nach Namen sortiert, ohne Teilnehmende ohne Bestellung", () => {
    expect(liste.teilnehmer.map((t) => t.name)).toEqual(["Anna B.", "Ben C."]);
    const ben = liste.teilnehmer[1];
    expect(ben.artikel).toBe(7);
    expect(ben.positionen.map((z) => [z.produkt.id, z.menge])).toEqual([[p1.id, 2], [p2.id, 1], [p3.id, 4]]);
    expect(ben.bestellungen.map((b) => b.besteller)).toEqual(["Opa Ben", "Nachbar Jo"]);
  });

  it("führt Sammel-Link-Bestellungen ohne Zuordnung getrennt, mit Bestellenden", () => {
    expect(liste.ohneZuordnung?.name).toBe(OHNE_ZUORDNUNG);
    expect(liste.ohneZuordnung?.artikel).toBe(2);
    expect(liste.ohneZuordnung?.bestellungen.map((b) => b.besteller)).toEqual(["Frau Sommer"]);
  });

  it("zählt nur bestätigte Bestellungen dieser Aktion", () => {
    expect(liste.artikel).toBe(10);
    expect(liste.summe.map((z) => [z.produkt.id, z.menge])).toEqual([[p1.id, 3], [p2.id, 3], [p3.id, 4]]);
  });

  it("rechnet den zu kassierenden Betrag je Bestellung aus den Verkaufspreisen", () => {
    expect(liste.teilnehmer[1].bestellungen[0].betrag).toBeCloseTo(2 * p1.vk + p2.vk, 2);
  });

  it("ordnet Bestellungen unbekannter Teilnehmender der Kontaktperson zu (nichts geht verloren)", () => {
    const l = packliste(a, [bestellung([{ produktId: p1.id, menge: 1 }], { teilnehmerId: "t_geloescht" })]);
    expect(l.teilnehmer).toEqual([]);
    expect(l.ohneZuordnung?.artikel).toBe(1);
  });

  it("ist leer ohne Bestellungen", () => {
    const l = packliste(a, []);
    expect(l).toMatchObject({ teilnehmer: [], ohneZuordnung: null, summe: [], artikel: 0 });
  });
});

describe("einkaufsliste", () => {
  const a1 = aktion({ code: "AKT001", gruppenname: "Verein Eins" });
  const a2 = aktion({ code: "AKT002", gruppenname: "Klasse Zwei" });
  const bestellungen = [
    bestellung([{ produktId: p1.id, menge: 2 }], { aktionCode: "AKT001", teilnehmerId: "t_anna" }),
    bestellung([{ produktId: p1.id, menge: 3 }, { produktId: p2.id, menge: 1 }], { aktionCode: "AKT002", teilnehmerId: null }),
    bestellung([{ produktId: p3.id, menge: 5 }], { aktionCode: "AKT002", status: "storniert" }),
  ];
  const liste = einkaufsliste([
    { aktion: a1, bestellungen: bestellungen.filter((b) => b.aktionCode === "AKT001") },
    { aktion: a2, bestellungen: bestellungen.filter((b) => b.aktionCode === "AKT002") },
  ]);

  it("summiert je Produkt über die Aktionen, aufgeteilt nach Aktion", () => {
    expect(liste.zeilen.map((z) => [z.produkt.id, z.menge, z.jeAktion])).toEqual([
      [p1.id, 5, { AKT001: 2, AKT002: 3 }],
      [p2.id, 1, { AKT001: 0, AKT002: 1 }],
    ]);
    expect(liste.aktionen).toEqual([
      { code: "AKT001", gruppenname: "Verein Eins", artikel: 2 },
      { code: "AKT002", gruppenname: "Klasse Zwei", artikel: 4 },
    ]);
    expect(liste.artikel).toBe(6);
  });

  it("CSV: Kopf mit Aktionen, eine Zeile je Produkt, Summenzeile; Semikolon, BOM, CRLF", () => {
    const csv = einkaufslisteAlsCsv(liste);
    expect(csv.startsWith("﻿")).toBe(true);
    const zeilen = csv.slice(1).split("\r\n");
    expect(zeilen[0]).toBe("Produkt;Artikelnummer;Verein Eins (AKT001);Klasse Zwei (AKT002);Summe");
    expect(zeilen[1]).toBe(`${p1.name.includes(";") ? `"${p1.name}"` : p1.name};${p1.id};2;3;5`);
    expect(zeilen.at(-1)).toBe("Summe;;2;4;6");
    expect(zeilen).toHaveLength(4);
  });
});

describe("Abnahme: Einkaufsliste = Summe aller Packlisten", () => {
  it("stimmt für mehrere Aktionen mit gemischten Bestellungen überein", () => {
    // Pseudozufällige, aber feste Daten: 3 Aktionen, je 40 Bestellungen über Teilnehmende, Sammel-Link, Storno, unbestätigt
    let seed = 7;
    const zufall = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const aktionen = ["EINS01", "ZWEI02", "DREI03"].map((code, i) => aktion({ code, gruppenname: `Gruppe ${i + 1}` }));
    const teilnehmerIds = [null, "t_anna", "t_ben", "t_cem", "t_unbekannt"];
    const status: Bestellung["status"][] = ["bestaetigt", "bestaetigt", "bestaetigt", "storniert", "unbestaetigt"];
    const bestellungen = aktionen.flatMap((a) =>
      Array.from({ length: 40 }, () =>
        bestellung(
          Array.from({ length: 1 + zufall(3) }, () => ({ produktId: KATALOG[zufall(KATALOG.length)].id, menge: 1 + zufall(5) })),
          { aktionCode: a.code, teilnehmerId: teilnehmerIds[zufall(teilnehmerIds.length)], status: status[zufall(status.length)] },
        ),
      ),
    );

    const einkauf = einkaufsliste(aktionen.map((a) => ({ aktion: a, bestellungen: bestellungen.filter((b) => b.aktionCode === a.code) })));
    const packSummen = new Map<string, number>();
    let packArtikel = 0;
    for (const a of aktionen) {
      const p = packliste(a, bestellungen);
      packArtikel += p.artikel;
      for (const [id, m] of packSumme(p)) packSummen.set(id, (packSummen.get(id) ?? 0) + m);
      // je Aktion: Spalte der Einkaufsliste = Packliste dieser Aktion
      for (const z of einkauf.zeilen) expect(z.jeAktion[a.code]).toBe(packSumme(p).get(z.produkt.id) ?? 0);
    }

    expect(einkauf.artikel).toBeGreaterThan(0);
    expect(einkauf.artikel).toBe(packArtikel);
    expect(new Map(einkauf.zeilen.map((z) => [z.produkt.id, z.menge]))).toEqual(packSummen);
  });
});

describe("etikettenAlsCsv", () => {
  it("eine Zeile je Tüte: Name, Aktionscode, Anzahl Artikel – inkl. ohne Zuordnung", () => {
    const a = aktion();
    const liste = packliste(a, [
      bestellung([{ produktId: p1.id, menge: 2 }], { teilnehmerId: "t_cem" }),
      bestellung([{ produktId: p2.id, menge: 3 }], { teilnehmerId: null }),
    ]);
    const zeilen = etikettenAlsCsv(a, liste).slice(1).split("\r\n");
    expect(zeilen).toEqual(["Name;Aktionscode;Artikel", "Cem D.;TEST01;2", `${OHNE_ZUORDNUNG};TEST01;3`]);
  });
});

describe("fuerEinkauf", () => {
  const jetzt = Date.now();
  const mitSchluss = (tageHer: number, status: "laufend" | "eingekauft" = "laufend") =>
    aktion({ status, startDatum: new Date(jetzt - 30 * TAG_MS).toISOString(), endDatum: new Date(jetzt - tageHer * TAG_MS).toISOString() });

  it("nimmt nur Aktionen im Bestellschluss, optional auch eingekaufte", () => {
    expect(fuerEinkauf(mitSchluss(1), {}, jetzt)).toBe(true);
    expect(fuerEinkauf(mitSchluss(-1), {}, jetzt)).toBe(false); // läuft noch
    expect(fuerEinkauf(mitSchluss(1, "eingekauft"), {}, jetzt)).toBe(false);
    expect(fuerEinkauf(mitSchluss(1, "eingekauft"), { mitEingekauft: true }, jetzt)).toBe(true);
  });

  it("filtert nach dem Datum des Bestellschlusses (einschließlich)", () => {
    const a = aktion({ status: "laufend", startDatum: "2026-01-01T08:00:00.000Z", endDatum: "2026-01-22T08:00:00.000Z" });
    const spaeter = Date.parse("2026-02-01T00:00:00Z");
    expect(fuerEinkauf(a, { von: "2026-01-22", bis: "2026-01-22" }, spaeter)).toBe(true);
    expect(fuerEinkauf(a, { von: "2026-01-23" }, spaeter)).toBe(false);
    expect(fuerEinkauf(a, { bis: "2026-01-21" }, spaeter)).toBe(false);
  });
});

describe("lieferadressePruefen", () => {
  it("leer = keine Adresse, ohne Fehler", () => {
    expect(lieferadressePruefen({ strasse: " ", zusatz: "", plz: "", ort: "" })).toEqual({ adresse: null, fehler: null });
    expect(lieferadressePruefen(undefined)).toEqual({ adresse: null, fehler: null });
  });

  it("verlangt Straße mit Hausnummer, fünfstellige PLZ und Ort", () => {
    expect(lieferadressePruefen({ strasse: "Hauptstraße", plz: "70173", ort: "Stuttgart" }).fehler).toMatch(/Hausnummer/);
    expect(lieferadressePruefen({ strasse: "Hauptstraße 1", plz: "7017", ort: "Stuttgart" }).fehler).toMatch(/Postleitzahl/);
    expect(lieferadressePruefen({ strasse: "Hauptstraße 1", plz: "70173", ort: "" }).fehler).toMatch(/Ort/);
  });

  it("normalisiert Leerzeichen und ignoriert fremde Felder", () => {
    const { adresse } = lieferadressePruefen({ strasse: "  Hauptstraße   1 ", plz: "70173", ort: "Stuttgart", extra: "x" });
    expect(adresse).toEqual({ strasse: "Hauptstraße 1", zusatz: "", plz: "70173", ort: "Stuttgart" });
  });
});
