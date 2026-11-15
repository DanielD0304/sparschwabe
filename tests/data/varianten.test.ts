// Sorten (Variantengruppen): eigene Produkte für Bestellung und Einkauf, auf der Website ein Eintrag mit Auswahl.
import { describe, expect, it } from "vitest";
import { auswahlEintraege, auswahlListe } from "@/components/ProduktAuswahl";
import { getProdukt, istBestellbar, KATALOG, KATALOG_ANZEIGE, preisAb, VARIANTENGRUPPEN, varianten } from "@/data/produkte";

const honig200 = KATALOG.filter((p) => p.variantengruppe === "honig-200");

describe("Honigsorten", () => {
  it("gibt es in beiden Größen mit eigener ID, Sorte und Preis", () => {
    expect(honig200.length).toBeGreaterThan(1);
    expect(KATALOG.filter((p) => p.variantengruppe === "honig-420")).toHaveLength(honig200.length);
    for (const p of honig200) {
      expect(p.variante).toBeTruthy();
      expect(istBestellbar(p.id)).toBe(true);
      expect(p.vk).toBeGreaterThan(p.gruppenanteil);
    }
    expect(getProdukt("honig-200-wald")?.vk).toBeGreaterThan(getProdukt("honig-200-wildbluete")!.vk);
  });

  it("alte Produkte ohne Sorte bleiben lesbar, sind aber nicht mehr bestellbar", () => {
    expect(getProdukt("honig-200")).toBeDefined();
    expect(istBestellbar("honig-200")).toBe(false);
    expect(istBestellbar("honig-420")).toBe(false);
  });
});

describe("Anzeige im Katalog", () => {
  it("zeigt jede Gruppe einmal mit Gruppenname und günstigstem Preis", () => {
    const eintraege = KATALOG_ANZEIGE.filter((p) => p.variantengruppe === "honig-200");
    expect(eintraege).toHaveLength(1);
    expect(eintraege[0].name).toBe(VARIANTENGRUPPEN["honig-200"].name);
    expect(eintraege[0].vk).toBe(Math.min(...honig200.map((p) => p.vk)));
    expect(preisAb(eintraege[0])).toBe(true);
  });

  it("lässt Produkte ohne Gruppe unverändert", () => {
    const ohne = KATALOG.filter((p) => !p.variantengruppe);
    expect(KATALOG_ANZEIGE.filter((p) => !p.variantengruppe)).toEqual(ohne);
    expect(varianten(ohne[0])).toEqual([ohne[0]]);
  });
});

describe("Bestellauswahl", () => {
  it("fasst Sorten zu einer Zeile mit Auswahl zusammen, alle Sorten bleiben wählbar", () => {
    const eintraege = auswahlEintraege(auswahlListe(undefined, true), true);
    const honig = eintraege.find((e) => e.schluessel === "g:honig-200")!;
    expect(honig.auswahlLabel).toBe("Sorte");
    expect(honig.produkte.map((p) => p.id)).toEqual(honig200.map((p) => p.id));
    expect(eintraege.filter((e) => e.produkte.some((p) => p.variantengruppe === "honig-200"))).toHaveLength(1);
  });

  it("zeigt nicht mehr bestellbare Produkte aus einer bestehenden Bestellung einzeln", () => {
    const eintraege = auswahlEintraege(auswahlListe({ "honig-200": 2 }, true), true);
    expect(eintraege.find((e) => e.schluessel === "p:honig-200")?.produkte[0].id).toBe("honig-200");
  });
});
