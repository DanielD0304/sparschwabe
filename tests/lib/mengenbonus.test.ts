// Mengenbonus (Issue #73): ab 100 Artikeln 5 €, für jeden Artikel über 150 zusätzlich 0,50 € – als Gutschrift auf der Rechnung.
import { describe, expect, it } from "vitest";
import { KATALOG } from "@/data/produkte";
import { aktionKennzahlen, belohnungsKosten, cent, mengenBonus, rechnungFuerAktion, wegStand } from "@/lib/berechnungen";
import { ETAPPENBONUS, ETAPPENBONUS_AB, STAFFEL_AB, STAFFEL_JE_ARTIKEL } from "@/lib/brand";
import { aktion, bestellung, kampagne } from "../hilfen/daten";

const P = KATALOG.find((p) => !p.nurKontaktperson)!;

describe("mengenBonus", () => {
  it("nutzt die vereinbarten Werte", () => {
    expect([ETAPPENBONUS_AB, ETAPPENBONUS, STAFFEL_AB, STAFFEL_JE_ARTIKEL]).toEqual([100, 5, 150, 0.5]);
  });

  it.each([
    [0, 0, 0, 0],
    [99, 0, 0, 0],
    [100, 5, 0, 5],
    [150, 5, 0, 5],
    [151, 5, 0.5, 5.5],
    [200, 5, 25, 30],
    [333, 5, 91.5, 96.5],
  ])("%i Artikel → Etappe %d €, Staffel %d €, Summe %d €", (artikel, etappe, staffel, summe) => {
    expect(mengenBonus(artikel)).toEqual({ etappe, staffelArtikel: Math.max(0, artikel - 150), staffel, summe });
  });
});

describe("Mengenbonus auf der Rechnung", () => {
  const mitArtikeln = (n: number, teil: Parameters<typeof bestellung>[1] = {}) => bestellung([{ produktId: P.id, menge: n }], teil);

  it("steht ohne Kampagne als zwei Gutschriften auf der Rechnung und mindert den Zahlbetrag", () => {
    const a = aktion();
    const r = rechnungFuerAktion(a, [mitArtikeln(40), mitArtikeln(40), mitArtikeln(40), mitArtikeln(40), mitArtikeln(40)], []);
    expect(r.artikel).toBe(200);
    expect(r.gutschriften).toEqual([
      { titel: "Gutschrift Bonus ab 100 Artikeln", betrag: 5 },
      { titel: expect.stringContaining("50 Artikel über 150"), betrag: 25 },
    ]);
    expect(r.rechnungsbetrag).toBe(cent(r.summeBrutto - 30));
  });

  it("zählt nur bestätigte Bestellungen", () => {
    const a = aktion();
    const r = rechnungFuerAktion(a, [mitArtikeln(99), mitArtikeln(30, { status: "unbestaetigt" }), mitArtikeln(30, { status: "storniert" })], []);
    expect(r.artikel).toBe(99);
    expect(r.gutschriften).toEqual([]);
    expect(r.rechnungsbetrag).toBe(r.summeBrutto);
  });

  it("gilt nicht zusätzlich, wenn für die Aktion eine Kampagne läuft", () => {
    const a = aktion();
    const best = [mitArtikeln(40), mitArtikeln(40), mitArtikeln(40), mitArtikeln(40), mitArtikeln(40)];
    const k = kampagne();
    const r = rechnungFuerAktion(a, best, [k]);
    expect(r.gutschriften.some((g) => g.titel.includes("Mengenbonus") || g.titel.includes("ab 100 Artikeln"))).toBe(false);
    const weg = wegStand(a, aktionKennzahlen(a, best), [k]);
    expect(weg).not.toBeNull();
    expect(belohnungsKosten(weg, 200)).toBe(weg!.kostenUns);
  });

  it("zählt in den Kosten der Belohnungen, wenn keine Kampagne läuft", () => {
    expect(belohnungsKosten(null, 200)).toBe(30);
    expect(belohnungsKosten(null, 50)).toBe(0);
  });
});
