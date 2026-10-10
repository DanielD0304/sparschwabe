// Paket 13: Übergabeliste – Gruppierung nach Teilnehmer, Summen und Filter „offen“.
import { describe, expect, it } from "vitest";
import { getProdukt } from "@/data/produkte";
import { aktionKennzahlen, bestellWerte, uebergabeErledigt, uebergabeliste, uebergabeMoeglich } from "@/lib/berechnungen";
import { aktion, bestellung } from "../hilfen/daten";

const jetzt = new Date().toISOString();

describe("uebergabeliste", () => {
  const a = aktion();
  const liste = [
    bestellung([{ produktId: "honig", menge: 2 }], { teilnehmerId: "t_ben", besteller: { name: "Opa Kurt", email: "k@example.org" }, uebergebenAm: jetzt, kassiertAm: jetzt }),
    bestellung([{ produktId: "honig", menge: 1 }, { produktId: "bambussocken", menge: 1 }], { teilnehmerId: "t_anna", uebergebenAm: jetzt }),
    bestellung([{ produktId: "bambussocken", menge: 3 }], { teilnehmerId: null }),
    bestellung([{ produktId: "honig", menge: 5 }], { teilnehmerId: "t_anna", status: "storniert" }),
    bestellung([{ produktId: "honig", menge: 5 }], { teilnehmerId: "t_cem", status: "unbestaetigt" }),
    bestellung([{ produktId: "honig", menge: 1 }], { aktionCode: "ANDERE" }),
  ];
  const u = uebergabeliste(a, liste);

  it("gruppiert nach Teilnehmer, Sammel-Link ohne Zuordnung zuletzt, nur bestätigte der Aktion", () => {
    expect(u.bloecke.map((b) => b.name)).toEqual(["Anna B.", "Ben C.", "Ohne Zuordnung (Sammel-Link)"]);
    expect(u.bloecke.map((b) => b.anzahl)).toEqual([1, 1, 1]);
    expect(u.bloecke[1].bestellungen[0]).toMatchObject({ besteller: "Opa Kurt", positionen: [{ produktId: "honig", menge: 2 }] });
    // keine E-Mail-Adressen in der Liste
    expect(JSON.stringify(u)).not.toContain("@example.org");
  });

  it("Summen stimmen mit der Bestelltabelle (Umsatz) überein", () => {
    const k = aktionKennzahlen(a, liste);
    expect(u.summen.zuKassieren).toBe(k.umsatz);
    const honig = getProdukt("honig")!.vk;
    expect(u.summen.kassiert).toBeCloseTo(2 * honig, 2);
    expect(u.summen.offen).toBeCloseTo(k.umsatz - 2 * honig, 2);
    expect(u.summen.anzahl).toBe(3);
    expect(u.summen.offeneUebergaben).toBe(1); // nur die Sammel-Link-Bestellung
    for (const block of u.bloecke) {
      expect(block.zuKassieren).toBe(block.bestellungen.reduce((s, b) => s + b.betrag, 0));
      for (const b of block.bestellungen) expect(b.betrag).toBe(bestellWerte(liste.find((x) => x.id === b.id)!).umsatz);
    }
  });

  it("erledigt heißt übergeben und kassiert", () => {
    const alle = u.bloecke.flatMap((b) => b.bestellungen);
    expect(alle.filter((b) => !uebergabeErledigt(b)).map((b) => b.besteller)).toEqual(["Oma Erna", "Oma Erna"]);
  });

  it("gibt es erst ab Lieferung und nicht nach der Anonymisierung", () => {
    expect(uebergabeMoeglich(aktion({ status: "eingekauft" }))).toBe(false);
    expect(uebergabeMoeglich(aktion({ status: "laufend" }))).toBe(false);
    for (const status of ["geliefert", "bezahlt", "abgeschlossen"] as const) expect(uebergabeMoeglich(aktion({ status }))).toBe(true);
    expect(uebergabeMoeglich(aktion({ status: "abgeschlossen", anonymisiertAm: jetzt }))).toBe(false);
  });
});
