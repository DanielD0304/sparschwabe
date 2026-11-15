// Paket 07: Sortimentsprüfung. Scheitert, sobald in src/data/produkte.ts eine Pflichtangabe fehlt.
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { produktFehler, sortimentFehler } from "@/data/produktPruefung";
import { getProdukt, KATALOG, PRODUKTE } from "@/data/produkte";
import type { Produkt } from "@/data/types";
import { grundpreis, grundpreisText } from "@/lib/berechnungen";
import { euro } from "@/lib/utils";

describe("Sortiment in src/data/produkte.ts", () => {
  it("hat alle Pflichtangaben, gültige Preise und eindeutige IDs", () => {
    expect(sortimentFehler(PRODUKTE)).toEqual([]);
  });

  it.each(PRODUKTE.map((p) => [p.id, p] as const))("%s: angegebene Bilder liegen unter public/", (_, p) => {
    for (const bild of p.bilder ?? []) expect(existsSync(path.join(process.cwd(), "public", bild)), bild).toBe(true);
  });

  it("zeigt im Katalog genau die Produkte mit imKatalog ≠ false", () => {
    expect(KATALOG).toEqual(PRODUKTE.filter((p) => p.imKatalog !== false));
  });
});

// Vollständiges Lebensmittel als Ausgangspunkt; jeder Test nimmt eine Angabe weg oder verfälscht sie.
const honig = (): Produkt => structuredClone(getProdukt("honig-200-wildbluete")!);

describe("Produktprüfung erkennt fehlende oder falsche Angaben", () => {
  it("Lebensmittel ohne Allergenangabe", () => {
    const p = { ...honig(), allergene: undefined };
    expect(produktFehler(p)).toEqual([expect.stringContaining("„allergene“ fehlt")]);
    expect(produktFehler({ ...honig(), allergene: "  " })).toHaveLength(1);
  });

  it("Lebensmittel ohne Zutaten oder Grundpreis", () => {
    expect(produktFehler({ ...honig(), zutaten: "" })).toEqual([expect.stringContaining("zutaten")]);
    expect(produktFehler({ ...honig(), grundpreis: undefined })).toEqual([expect.stringContaining("grundpreis")]);
    expect(produktFehler({ ...honig(), grundpreis: { menge: 0, einheit: "g" } })).toHaveLength(1);
  });

  it("Pflichtfelder je Warenart", () => {
    expect(produktFehler({ ...honig(), warenart: "kosmetik" })).toEqual([expect.stringContaining("inhaltsstoffe")]);
    expect(produktFehler({ ...honig(), warenart: "textil" })).toHaveLength(2); // material, pflege
    expect(produktFehler({ ...honig(), warenart: "kerze" })).toEqual([expect.stringContaining("sicherheitshinweise")]);
    expect(produktFehler({ ...honig(), warenart: "flasche" })).toEqual([expect.stringContaining("sicherheitshinweise")]);
    expect(produktFehler({ ...honig(), warenart: "sonstiges" })).toEqual([]);
  });

  it("Hersteller, Inhalt, Preise und MwSt.", () => {
    expect(produktFehler({ ...honig(), hersteller: { name: "Imkerei", anschrift: "" } })).toHaveLength(1);
    expect(produktFehler({ ...honig(), inhalt: "" })).toHaveLength(1);
    expect(produktFehler({ ...honig(), vk: 5, gruppenanteil: 5 })).toEqual([expect.stringContaining("vk")]);
    expect(produktFehler({ ...honig(), gruppenanteil: 0 })).toEqual([expect.stringContaining("gruppenanteil")]);
    expect(produktFehler({ ...honig(), mwstSatz: 16 as 7 })).toEqual([expect.stringContaining("mwstSatz")]);
  });

  it("Bildpfade außerhalb von /produkte/", () => {
    expect(produktFehler({ ...honig(), bilder: ["/marke/sparschwabe-logo.png"] })).toHaveLength(1);
  });

  it("doppelte IDs", () => {
    expect(sortimentFehler([honig(), honig()])).toEqual([expect.stringContaining("doppelt")]);
  });
});

describe("Grundpreis", () => {
  it("rechnet je kg bzw. l", () => {
    expect(grundpreis({ vk: 13.9, grundpreis: { menge: 500, einheit: "g" } })).toEqual({ betrag: 27.8, einheit: "kg" });
    expect(grundpreis({ vk: 2.99, grundpreis: { menge: 330, einheit: "ml" } })).toEqual({ betrag: 9.06, einheit: "l" });
    expect(grundpreisText({ vk: 13.9, grundpreis: { menge: 500, einheit: "g" } })).toBe(`${euro(27.8)} / kg`);
  });

  it("übernimmt Text und fehlt bei Stückware", () => {
    expect(grundpreisText({ vk: 9, grundpreis: { text: "1,00 € / Stück" } })).toBe("1,00 € / Stück");
    expect(grundpreisText({ vk: 9 })).toBeNull();
  });
});
