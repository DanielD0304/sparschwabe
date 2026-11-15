import { describe, expect, it } from "vitest";
import { positionenPruefen } from "@/server/oeffentlich";
import { Ablehnung } from "@/server/repo";

const abgelehnt = (roh: unknown) => {
  try {
    positionenPruefen(roh);
  } catch (e) {
    expect(e).toBeInstanceOf(Ablehnung);
    return (e as Ablehnung).status;
  }
  throw new Error("Es wurde keine Ablehnung geworfen.");
};

describe("positionenPruefen", () => {
  it("übernimmt gültige Positionen", () => {
    expect(positionenPruefen([{ produktId: "honig-200-wildbluete", menge: 1 }, { produktId: "saatbomben", menge: 20 }])).toEqual([
      { produktId: "honig-200-wildbluete", menge: 1 },
      { produktId: "saatbomben", menge: 20 },
    ]);
  });

  it("akzeptiert nur ganze Mengen von 1 bis 20", () => {
    for (const menge of [0, -1, 21, 1.5, Number.NaN, "abc", null]) {
      expect(abgelehnt([{ produktId: "honig-200-wildbluete", menge }])).toBe(400);
    }
  });

  it("fasst doppelte Produkte zusammen", () => {
    expect(positionenPruefen([
      { produktId: "honig-200-wildbluete", menge: 2 },
      { produktId: "aleppo-seife-20", menge: 1 },
      { produktId: "honig-200-wildbluete", menge: 3 },
    ])).toEqual([
      { produktId: "honig-200-wildbluete", menge: 5 },
      { produktId: "aleppo-seife-20", menge: 1 },
    ]);
  });

  it("begrenzt zusammengefasste Mengen auf 40", () => {
    expect(positionenPruefen([20, 20, 20].map((menge) => ({ produktId: "honig-200-wildbluete", menge })))).toEqual([{ produktId: "honig-200-wildbluete", menge: 40 }]);
  });

  it("lehnt unbekannte Produkte ab", () => {
    expect(abgelehnt([{ produktId: "gibt-es-nicht", menge: 1 }])).toBe(400);
    expect(abgelehnt([{ produktId: 42, menge: 1 }])).toBe(400);
    expect(abgelehnt([{ menge: 1 }])).toBe(400);
  });

  it("verlangt mindestens eine und höchstens 30 Positionen", () => {
    expect(abgelehnt([])).toBe(400);
    expect(abgelehnt(null)).toBe(400);
    expect(abgelehnt({ produktId: "honig-200-wildbluete", menge: 1 })).toBe(400);
    expect(abgelehnt(Array.from({ length: 31 }, () => ({ produktId: "honig-200-wildbluete", menge: 1 })))).toBe(400);
    expect(positionenPruefen(Array.from({ length: 30 }, () => ({ produktId: "honig-200-wildbluete", menge: 1 })))).toEqual([{ produktId: "honig-200-wildbluete", menge: 30 }]);
  });
});
