// Paket 16: Bereinigung von Fehlertexten, Stacks und Pfaden (keine personenbezogenen Daten in Logs und Fehlerberichten).
import { describe, expect, it } from "vitest";
import { bereinigen, pfadBereinigen } from "@/lib/bereinigen";

describe("bereinigen", () => {
  it("entfernt E-Mail-Adressen, Telefonnummern, IBAN und Schlüssel", () => {
    const t = bereinigen(
      "Bestellung von erika.musterfrau@example.org, Tel. +49 170 1234567, IBAN DE89 3704 0044 0532 0130 00, Link /bestellung/Ab3dEf6hIj9kLm2nOp5qRs?k=geheim",
    );
    for (const verboten of ["erika", "example.org", "1234567", "DE89", "Ab3dEf6", "geheim"]) expect(t).not.toContain(verboten);
    expect(t).toContain("[E-Mail]");
    expect(t).toContain("[IBAN]");
    expect(t).toContain("[Nummer]");
    expect(t).toContain("/bestellung/[Schlüssel]");
  });

  it("entfernt Werte aus Datenbankfehlern", () => {
    expect(bereinigen("Failed query: insert into bestellungen values ($1, $2) params: Max Mustermann,max@example.org")).toBe(
      "Failed query: insert into bestellungen values ($1, $2) params: [entfernt]",
    );
    expect(bereinigen('duplicate key value violates unique constraint "x" Key (lower(name))=(lena m.) already exists')).not.toContain("lena");
    expect(bereinigen("new row violates check constraint. Failing row contains (b_1, Max, max@x.de).")).not.toContain("Max");
  });

  it("lässt Bezeichner, Dateien und Zeilennummern lesbar", () => {
    const stack = "Error: kaputt\n    at verfalleneBestellungenLoeschen (/app/src/server/repo.ts:812:13)";
    expect(bereinigen(stack)).toBe(stack);
    expect(bereinigen("Aktion SW7K2 nicht gefunden")).toBe("Aktion SW7K2 nicht gefunden");
  });

  it("kürzt lange Texte", () => {
    expect(bereinigen("a".repeat(50), 10)).toBe("aaaaaaaaaa …");
    expect(bereinigen(undefined)).toBe("");
  });
});

describe("pfadBereinigen", () => {
  it("ohne Abfrage und ohne Schlüssel-Segmente", () => {
    expect(pfadBereinigen("/aktion/SW7K2?k=geheimer-verwaltungslink")).toBe("/aktion/SW7K2");
    expect(pfadBereinigen("/bestellung/Ab3dEf6hIj9kLm2nOp5qRs")).toBe("/bestellung/[schluessel]");
    expect(pfadBereinigen("/s/SW7K2#mitte")).toBe("/s/SW7K2");
    expect(pfadBereinigen(42)).toBe("/");
  });
});
