// Paket 17: euro, euroGanz, zahl, datum und datumZeit formatieren ohne Intl (schneller beim Laden auf dem Handy),
// müssen aber genau dasselbe liefern wie Intl „de-DE“.
import { describe, expect, it } from "vitest";
import { datum, datumZeit, euro, euroGanz, zahl } from "@/lib/utils";

const EURO = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const EURO_GANZ = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const ZAHL = new Intl.NumberFormat("de-DE");
const DATUM = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
const DATUM_ZEIT = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

// Feste Grenzfälle plus reproduzierbare Zufallswerte (Rundung auf .5, Tausender, negative Beträge, Nachkommastellen)
const FEST = [0, -0, 1, -1, 0.5, 0.005, 1.005, 2.675, 0.125, -0.125, 9.995, 999.995, 1000, 1234.5, -1234.5, 12345.678, 999999.999, 1e6, 123456789.12, 0.0004, -0.0004, 2.5, -2.5, 3.5, 14.95, 4.4999, 1e14 + 0.5];
let saat = 17;
const zufall = () => ((saat = (saat * 16807) % 2147483647) / 2147483647);
const ZUFALL = Array.from({ length: 3000 }, (_, i) => {
  const groesse = 10 ** Math.floor(zufall() * 8);
  const wert = (zufall() - 0.3) * groesse;
  return i % 3 === 0 ? Math.round(wert * 1000) / 1000 : i % 3 === 1 ? Math.round(wert * 200) / 200 : wert;
});
const WERTE = [...FEST, ...ZUFALL];

describe("Zahlen wie Intl de-DE", () => {
  it("euro", () => {
    for (const n of WERTE) expect(euro(n), String(n)).toBe(EURO.format(n));
  });
  it("euroGanz", () => {
    for (const n of WERTE) expect(euroGanz(n), String(n)).toBe(EURO_GANZ.format(n));
  });
  it("zahl", () => {
    for (const n of WERTE) expect(zahl(n), String(n)).toBe(ZAHL.format(n));
  });
  it("Sonderfälle übernimmt Intl", () => {
    for (const n of [NaN, Infinity, -Infinity, 1e21, -3e16]) {
      expect(euro(n)).toBe(EURO.format(n));
      expect(zahl(n)).toBe(ZAHL.format(n));
    }
  });
});

describe("Datum wie Intl de-DE", () => {
  const ZEITEN = ["2026-01-01T00:00:00Z", "2026-03-29T00:30:00Z", "2026-03-29T01:30:00Z", "2026-10-25T00:59:00Z", "2026-10-25T01:00:00Z", "2026-12-31T23:59:59.999Z", "2025-02-28T12:00:00", "1999-07-04T05:06:07Z"];
  for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2027, 0, 1); t += 7 * 3600_000 + 13 * 60_000) ZEITEN.push(new Date(t).toISOString());

  it("datum und datumZeit", () => {
    for (const iso of ZEITEN) {
      expect(datum(iso), iso).toBe(DATUM.format(new Date(iso)));
      expect(datumZeit(iso), iso).toBe(DATUM_ZEIT.format(new Date(iso)));
    }
  });
  it("ungültiges Datum wirft wie Intl", () => {
    expect(() => datum("kein Datum")).toThrow(RangeError);
    expect(() => datumZeit("kein Datum")).toThrow(RangeError);
  });
});
