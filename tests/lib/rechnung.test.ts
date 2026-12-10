// Paket 12: rechnungFuerAktion – eine Berechnung für Rechnung, Dashboard und offene Beträge.
import { afterEach, describe, expect, it } from "vitest";
import { getProdukt, PRODUKTE } from "@/data/produkte";
import { aktionKennzahlen, cent, faelligkeit, rechnungFuerAktion, wegStand, zahlungsStand } from "@/lib/berechnungen";
import { rechnungsKonfig, rechnungsKonfigFehler } from "@/lib/brand";
import { rechnungsempfaengerFuer, rechnungsempfaengerPruefen } from "@/lib/rechnungsempfaenger";
import { nummernkreis, rechnungsnummer } from "@/server/rechnungen";
import { aktion, bestellung, kampagne } from "../hilfen/daten";

// Preise sind Platzhalter – erwartete Werte werden aus dem Sortiment abgeleitet statt fest eingetragen.
const mitSatz = (satz: 7 | 19) => PRODUKTE.filter((p) => p.mwstSatz === satz && p.imKatalog !== false);
const P19 = mitSatz(19)[0];
const P7 = mitSatz(7)[0];
const preis = (id: string) => cent(getProdukt(id)!.vk - getProdukt(id)!.gruppenanteil);

describe("rechnungFuerAktion", () => {
  it("rechnet je Artikel Verkaufspreis minus Gruppenanteil und trennt nach Steuersatz", () => {
    const a = aktion();
    const r = rechnungFuerAktion(a, [bestellung([{ produktId: P19.id, menge: 3 }, { produktId: P7.id, menge: 2 }]), bestellung([{ produktId: P19.id, menge: 1 }])], []);

    expect(r.positionen.map((p) => [p.produktId, p.menge, p.einzelpreis, p.mwstSatz])).toEqual(
      expect.arrayContaining([
        [P19.id, 4, preis(P19.id), 19],
        [P7.id, 2, preis(P7.id), 7],
      ]),
    );
    expect(r.positionen).toHaveLength(2);
    const brutto19 = cent(4 * preis(P19.id));
    const brutto7 = cent(2 * preis(P7.id));
    expect(r.steuern).toEqual([
      { satz: 7, brutto: brutto7, netto: cent(brutto7 / 1.07), steuer: cent(brutto7 - cent(brutto7 / 1.07)) },
      { satz: 19, brutto: brutto19, netto: cent(brutto19 / 1.19), steuer: cent(brutto19 - cent(brutto19 / 1.19)) },
    ]);
    expect(r.summeBrutto).toBe(cent(brutto7 + brutto19));
    expect(r.summeNetto).toBe(cent(r.summeBrutto - r.summeSteuer));
    expect(r.rechnungsbetrag).toBe(r.summeBrutto);

    // Zur Information: dieselben Zahlen wie die Kennzahlen; Rechnung = Umsatz minus Gruppenanteil
    const k = aktionKennzahlen(a, [bestellung([{ produktId: P19.id, menge: 4 }, { produktId: P7.id, menge: 2 }])]);
    expect([r.artikel, r.umsatzGruppe, r.gruppenanteil]).toEqual([k.artikel, k.umsatz, k.gruppenanteil]);
    expect(r.summeBrutto).toBe(cent(k.umsatz - k.gruppenanteil));
  });

  it("rundet je Steuersatz auf Cent, nicht je Position", () => {
    // Suche eine Kombination zweier 19-%-Produkte, bei der Rundung je Position ein anderes Netto ergäbe
    const [x, y] = mitSatz(19);
    let fall: { mx: number; my: number } | null = null;
    for (let mx = 1; mx <= 30 && !fall; mx++) {
      for (let my = 1; my <= 30 && !fall; my++) {
        const je = cent(cent(mx * preis(x.id)) / 1.19) + cent(cent(my * preis(y.id)) / 1.19);
        if (cent(je) !== cent(cent(mx * preis(x.id) + my * preis(y.id)) / 1.19)) fall = { mx, my };
      }
    }
    expect(fall).not.toBeNull();
    const r = rechnungFuerAktion(aktion(), [bestellung([{ produktId: x.id, menge: fall!.mx }, { produktId: y.id, menge: fall!.my }])], []);
    const brutto = cent(fall!.mx * preis(x.id) + fall!.my * preis(y.id));
    expect(r.steuern).toEqual([{ satz: 19, brutto, netto: cent(brutto / 1.19), steuer: cent(brutto - cent(brutto / 1.19)) }]);
  });

  it("zieht Geld-Boni vom Kampagnenweg als Gutschrift ab – die Steuer bleibt unverändert", () => {
    // 10 Artikel: Stufe „ab 10“ erreicht, Kasse gewählt (10 €), Platz 1 bekommt 20 €
    const a = aktion({ wegWahl: { "10": "kasse" } });
    const best = [bestellung([{ produktId: P19.id, menge: 10 }], { teilnehmerId: "t_anna" })];
    const k = kampagne();
    const weg = wegStand(a, aktionKennzahlen(a, best), [k])!;
    expect([weg.bonusKasse, weg.bonusTop]).toEqual([10, 20]);

    const ohne = rechnungFuerAktion(a, best, []);
    const mit = rechnungFuerAktion(a, best, [k]);
    expect(mit.gutschriften).toEqual([
      { titel: expect.stringContaining("Kasse"), betrag: 10 },
      { titel: expect.stringContaining("Platz 1"), betrag: 20 },
    ]);
    expect(mit.steuern).toEqual(ohne.steuern);
    expect(mit.summeBrutto).toBe(ohne.summeBrutto);
    expect(mit.rechnungsbetrag).toBe(cent(ohne.summeBrutto - 30));
  });

  it("Sachleistungen erscheinen nicht auf der Rechnung, und der Betrag wird nie negativ", () => {
    const a = aktion({ wegWahl: { "10": "service" } }); // Service = Sachleistung, kein Geld
    const best = [bestellung([{ produktId: P19.id, menge: 10 }])]; // ohne Teilnehmer: kein Platz 1
    expect(rechnungFuerAktion(a, best, [kampagne()]).gutschriften).toEqual([]);

    const gross = kampagne({ stufen: [{ abArtikeln: 1, optionen: { kasse: { titel: "Riesig", kosten: 9999, bonusKasse: 9999 }, service: { titel: "S", kosten: 0, bonusKasse: 0 }, erlebnis: { titel: "E", kosten: 0, bonusKasse: 0 } } }] });
    expect(rechnungFuerAktion(aktion({ wegWahl: { "1": "kasse" } }), best, [gross]).rechnungsbetrag).toBe(0);
  });

  it("Aktion ohne Bestellungen: keine Positionen, alles 0", () => {
    const r = rechnungFuerAktion(aktion(), [], [kampagne()]);
    expect(r).toMatchObject({ positionen: [], steuern: [], summeBrutto: 0, summeNetto: 0, summeSteuer: 0, gutschriften: [], rechnungsbetrag: 0, artikel: 0 });
  });

  it("zählt nur bestätigte Bestellungen dieser Aktion", () => {
    const r = rechnungFuerAktion(aktion(), [
      bestellung([{ produktId: P19.id, menge: 1 }]),
      bestellung([{ produktId: P19.id, menge: 5 }], { status: "unbestaetigt" }),
      bestellung([{ produktId: P19.id, menge: 7 }], { status: "storniert" }),
      bestellung([{ produktId: P19.id, menge: 9 }], { aktionCode: "ANDERE" }),
    ], []);
    expect(r.positionen.map((p) => p.menge)).toEqual([1]);
  });

  describe("Produkt außerhalb des Katalogs", () => {
    const AUSGELAUFEN = P7.id;
    afterEach(() => {
      getProdukt(AUSGELAUFEN)!.imKatalog = undefined;
    });

    it("wird weiter berechnet (alte Bestellungen bleiben gültig)", () => {
      getProdukt(AUSGELAUFEN)!.imKatalog = false;
      const r = rechnungFuerAktion(aktion(), [bestellung([{ produktId: AUSGELAUFEN, menge: 2 }])], []);
      expect(r.positionen).toEqual([expect.objectContaining({ produktId: AUSGELAUFEN, menge: 2, mwstSatz: 7, betrag: cent(2 * preis(AUSGELAUFEN)) })]);
      expect(r.rechnungsbetrag).toBe(cent(2 * preis(AUSGELAUFEN)));
    });
  });

  it("Kleinunternehmerregelung: keine Steuer ausgewiesen, gleicher Betrag", () => {
    const best = [bestellung([{ produktId: P19.id, menge: 3 }, { produktId: P7.id, menge: 1 }])];
    const normal = rechnungFuerAktion(aktion(), best, []);
    const klein = rechnungFuerAktion(aktion(), best, [], { kleinunternehmer: true });
    expect(klein).toMatchObject({ kleinunternehmer: true, steuern: [], summeSteuer: 0, summeNetto: normal.summeBrutto, rechnungsbetrag: normal.rechnungsbetrag });
  });
});

describe("cent", () => {
  it("rundet kaufmännisch, auch bei Gleitkomma-Grenzfällen und negativen Beträgen", () => {
    expect(cent(1.005)).toBe(1.01);
    expect(cent(-1.005)).toBe(-1.01);
    expect(cent(0.1 + 0.2)).toBe(0.3);
    expect(Object.is(cent(-0.001), 0)).toBe(true);
  });
});

describe("Zahlungsstand", () => {
  const a = aktion({ status: "geliefert" });
  const jetzt = Date.parse("2026-10-20T10:00:00Z");

  it("Teilzahlungen mindern den offenen Betrag; gedeckt, sobald alles bezahlt ist", () => {
    expect(zahlungsStand(a, 100, [{ betrag: 40 }], "2026-10-23", jetzt)).toEqual({ betrag: 100, bezahlt: 40, offen: 60, gedeckt: false, ueberfaellig: false });
    expect(zahlungsStand(a, 100, [{ betrag: 40 }, { betrag: 60 }], "2026-10-23", jetzt)).toMatchObject({ offen: 0, gedeckt: true });
    expect(zahlungsStand(a, 100, [{ betrag: 150 }], null, jetzt)).toMatchObject({ offen: 0, gedeckt: true });
  });

  it("überfällig erst nach dem Fälligkeitstag (deutsche Zeit) und nur mit offenem Betrag", () => {
    expect(zahlungsStand(a, 100, [], "2026-10-20", jetzt).ueberfaellig).toBe(false);
    expect(zahlungsStand(a, 100, [], "2026-10-19", jetzt).ueberfaellig).toBe(true);
    expect(zahlungsStand(a, 100, [{ betrag: 100 }], "2026-10-19", jetzt).ueberfaellig).toBe(false);
    expect(zahlungsStand(a, 100, [], null, jetzt).ueberfaellig).toBe(false);
  });

  it("Fälligkeit = Rechnungsdatum plus Zahlungsziel", () => {
    expect(faelligkeit("2026-10-09", 14)).toBe("2026-10-23");
    expect(faelligkeit("2026-12-25", 14)).toBe("2027-01-08");
  });
});

describe("Rechnungsnummer und Konfiguration", () => {
  it("Format mit Jahr und vierstelliger Nummer, Nummernkreis je Jahr", () => {
    expect(rechnungsnummer("SW-{JAHR}-{NR}", "2026-10-09", 1)).toBe("SW-2026-0001");
    expect(rechnungsnummer("RE{NR}", "2026-10-09", 12345)).toBe("RE12345");
    expect(nummernkreis("SW-{JAHR}-{NR}", "2026-10-09")).toBe("2026");
    expect(nummernkreis("RE{NR}", "2026-10-09")).toBe("alle");
  });

  it("liest Absender, Steuer- und Bankdaten aus der Umgebung, mit sicheren Standardwerten", () => {
    const leer = rechnungsKonfig({});
    expect(leer).toMatchObject({ zahlungszielTage: 14, nummernFormat: "SW-{JAHR}-{NR}", kleinunternehmer: false });
    expect(rechnungsKonfigFehler(leer)).toHaveLength(2);

    const k = rechnungsKonfig({
      RECHNUNG_ABSENDER_NAME: "Sparschwabe GmbH",
      RECHNUNG_ABSENDER_ANSCHRIFT: "Königstraße 1, 70173 Stuttgart",
      RECHNUNG_STEUERNUMMER: "99/123/45678",
      RECHNUNG_IBAN: "DE02 1203 0000 0000 2020 51",
      RECHNUNG_ZAHLUNGSZIEL_TAGE: "10",
      RECHNUNG_NUMMER_FORMAT: "ohne Platzhalter",
      RECHNUNG_KLEINUNTERNEHMER: "true",
    });
    expect(k.absender.anschrift).toEqual(["Königstraße 1", "70173 Stuttgart"]);
    expect(k.bank).toMatchObject({ inhaber: "Sparschwabe GmbH", iban: "DE02120300000000202051" });
    expect(k).toMatchObject({ zahlungszielTage: 10, nummernFormat: "SW-{JAHR}-{NR}", kleinunternehmer: true });
    expect(rechnungsKonfigFehler(k)).toEqual([]);
  });
});

describe("Rechnungsempfänger", () => {
  const adresse = { strasse: "Vereinsweg 3", zusatz: "", plz: "70173", ort: "Stuttgart" };

  it("leer = Gruppe, Kontaktperson und Lieferadresse; ohne Lieferadresse keine Anschrift", () => {
    expect(rechnungsempfaengerPruefen({})).toEqual({ empfaenger: null, fehler: null });
    expect(rechnungsempfaengerFuer(aktion({ lieferadresse: adresse }))).toEqual({ name: "TSV Testhausen", ansprechperson: "Kim K.", adresse });
    expect(rechnungsempfaengerFuer(aktion({ lieferadresse: null }))).toBeNull();
  });

  it("abweichender Empfänger braucht Name und vollständige Anschrift", () => {
    expect(rechnungsempfaengerPruefen({ name: "TSV e. V.", adresse }).empfaenger).toEqual({ name: "TSV e. V.", ansprechperson: "", adresse });
    expect(rechnungsempfaengerPruefen({ name: "TSV e. V." }).fehler).toMatch(/Rechnungsanschrift/);
    expect(rechnungsempfaengerPruefen({ adresse }).fehler).toMatch(/Namen/);
    expect(rechnungsempfaengerPruefen({ name: "TSV", adresse: { ...adresse, plz: "1" } }).fehler).toMatch(/Rechnungsanschrift/);
    const e = rechnungsempfaengerPruefen({ name: "TSV e. V.", ansprechperson: "Kassenwart", adresse }).empfaenger!;
    expect(rechnungsempfaengerFuer(aktion({ lieferadresse: null, rechnungsempfaenger: e }))).toEqual(e);
  });
});
