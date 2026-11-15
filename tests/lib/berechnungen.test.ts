import { describe, expect, it } from "vitest";
import { getProdukt, PRODUKTE } from "@/data/produkte";
import { AKTION_STATUS } from "@/data/types";
import {
  aktionKennzahlen,
  aktionPhase,
  aktionStatus,
  bestaetigungFrist,
  bestellungVerfallen,
  bestellungZaehlt,
  bestellWerte,
  kampagneFuerAktion,
  kampagnenBudget,
  lieferDatum,
  rechne,
  STATUS_UEBERGAENGE,
  statusUebergangErlaubt,
  verlaengerbar,
  wegStand,
  zahlungsStand,
} from "@/lib/berechnungen";
import { KUCHENBASAR_ERLOES, MARKT_ANTEIL } from "@/lib/brand";
import { aktion, bestellung, kampagne, TAG_MS } from "../hilfen/daten";

// Preise sind Platzhalter – erwartete Werte werden deshalb aus dem Sortiment abgeleitet statt fest eingetragen.
const p = (id: string) => getProdukt(id)!;
const cent = (n: number) => Math.round(n * 100) / 100;

describe("bestellWerte", () => {
  it("berechnet Artikel, Umsatz, Gruppenanteil und Plattformanteil", () => {
    const w = bestellWerte({
      positionen: [
        { produktId: "honig-420-wildbluete", menge: 2 },
        { produktId: "schwarzwald-trio-klein", menge: 1 },
      ],
    });
    const umsatz = cent(p("honig-420-wildbluete").vk * 2 + p("schwarzwald-trio-klein").vk);
    const gruppenanteil = cent(p("honig-420-wildbluete").gruppenanteil * 2 + p("schwarzwald-trio-klein").gruppenanteil);
    expect(w).toEqual({ artikel: 3, umsatz, gruppenanteil, plattform: cent(umsatz - gruppenanteil) });
  });

  it("ignoriert unbekannte Produkte", () => {
    const w = bestellWerte({
      positionen: [
        { produktId: "gibt-es-nicht", menge: 5 },
        { produktId: "honig-200-wildbluete", menge: 1 },
      ],
    });
    expect(w.artikel).toBe(1);
    expect(w.umsatz).toBe(p("honig-200-wildbluete").vk);
  });

  it("liefert Nullen für eine leere Bestellung", () => {
    expect(bestellWerte({ positionen: [] })).toEqual({ artikel: 0, umsatz: 0, gruppenanteil: 0, plattform: 0 });
  });

  it("rundet auf Cent", () => {
    // 3 × 11,90 ergibt in Gleitkomma 35.699999…
    const w = bestellWerte({ positionen: [{ produktId: "aleppo-seife-20", menge: 3 }] });
    expect(w.umsatz).toBe(cent(p("aleppo-seife-20").vk * 3));
    expect(Number.isInteger(Math.round(w.umsatz * 100))).toBe(true);
    expect(w.umsatz.toString()).not.toMatch(/\.\d{3,}/);
  });
});

describe("aktionKennzahlen", () => {
  const a = aktion({ zielbetrag: 100 });
  const bestellungen = [
    bestellung([{ produktId: "honig-420-wildbluete", menge: 3 }], { teilnehmerId: "t_anna", quelle: "sammellink" }),
    bestellung([{ produktId: "honig-420-wildbluete", menge: 1 }, { produktId: "honig-200-wildbluete", menge: 2 }], { teilnehmerId: "t_ben", quelle: "haustuer" }),
    bestellung([{ produktId: "honig-200-wildbluete", menge: 1 }], { teilnehmerId: null, quelle: "sammellink" }),
    // gehört zu einer anderen Aktion und darf nicht mitzählen
    bestellung([{ produktId: "honig-200-wildbluete", menge: 10 }], { aktionCode: "ANDERE", teilnehmerId: "t_anna" }),
  ];
  const k = aktionKennzahlen(a, bestellungen);
  const anteil = (id: string) => p(id).gruppenanteil;

  it("summiert nur Bestellungen dieser Aktion", () => {
    expect(k.bestellungen).toBe(3);
    expect(k.artikel).toBe(7);
    expect(k.gruppenanteil).toBe(cent(4 * anteil("honig-420-wildbluete") + 3 * anteil("honig-200-wildbluete")));
    expect(k.umsatz).toBe(cent(4 * p("honig-420-wildbluete").vk + 3 * p("honig-200-wildbluete").vk));
    expect(k.plattform).toBe(cent(k.umsatz - k.gruppenanteil));
  });

  it("listet jedes Produkt des Sortiments mit seiner Menge", () => {
    expect(k.proProdukt.map((x) => x.produkt.id)).toEqual(PRODUKTE.filter((x) => x.imKatalog !== false).map((x) => x.id));
    const menge = (id: string) => k.proProdukt.find((x) => x.produkt.id === id)!;
    expect(menge("honig-420-wildbluete").menge).toBe(4);
    expect(menge("honig-200-wildbluete").menge).toBe(3);
    expect(menge("honig-200-wildbluete").gruppenanteil).toBe(cent(3 * anteil("honig-200-wildbluete")));
    expect(menge("honig-200-wildbluete").umsatz).toBe(cent(3 * p("honig-200-wildbluete").vk));
    expect(menge("saatgut-erdbeere").menge).toBe(0);
  });

  it("summiert je Teilnehmer, inklusive Sammel-Link-Zeile, absteigend sortiert", () => {
    expect(k.proTeilnehmer).toEqual([
      { teilnehmerId: "t_anna", name: "Anna B.", artikel: 3, gruppenanteil: cent(3 * anteil("honig-420-wildbluete")) },
      { teilnehmerId: "t_ben", name: "Ben C.", artikel: 3, gruppenanteil: cent(anteil("honig-420-wildbluete") + 2 * anteil("honig-200-wildbluete")) },
      { teilnehmerId: null, name: "Direkt über den Sammel-Link", artikel: 1, gruppenanteil: anteil("honig-200-wildbluete") },
      { teilnehmerId: "t_cem", name: "Cem D.", artikel: 0, gruppenanteil: 0 },
    ]);
  });

  it("zeigt keine Sammel-Link-Zeile, wenn niemand direkt bestellt hat", () => {
    const ohne = aktionKennzahlen(a, [bestellung([{ produktId: "honig-200-wildbluete", menge: 1 }], { teilnehmerId: "t_cem" })]);
    expect(ohne.proTeilnehmer.some((t) => t.teilnehmerId === null)).toBe(false);
  });

  it("zählt Online-Bestellungen (Quelle Sammel-Link) separat, Haustür-Bestellungen nicht", () => {
    expect(k.ueberSammellink).toEqual({
      bestellungen: 2,
      umsatz: cent(3 * p("honig-420-wildbluete").vk + p("honig-200-wildbluete").vk),
      gruppenanteil: cent(3 * anteil("honig-420-wildbluete") + anteil("honig-200-wildbluete")),
    });
  });

  it("berechnet Fortschritt (ungekappt) und Rest zum Ziel", () => {
    expect(k.fortschritt).toBeCloseTo(k.gruppenanteil / 100);
    expect(k.restZumZiel).toBe(cent(Math.max(0, 100 - k.gruppenanteil)));

    const viel = aktionKennzahlen(a, [bestellung([{ produktId: "honig-420-wildbluete", menge: 40 }])]);
    expect(viel.fortschritt).toBeGreaterThan(1);
    expect(viel.restZumZiel).toBe(0);
  });

  it("liefert Fortschritt 0 bei Zielbetrag 0", () => {
    const k0 = aktionKennzahlen(aktion({ zielbetrag: 0 }), bestellungen);
    expect(k0.fortschritt).toBe(0);
  });

  it("liefert Nullen ohne Bestellungen", () => {
    const leer = aktionKennzahlen(a, []);
    expect(leer).toMatchObject({ bestellungen: 0, artikel: 0, umsatz: 0, gruppenanteil: 0, fortschritt: 0, restZumZiel: 100 });
    expect(leer.ueberSammellink).toEqual({ bestellungen: 0, umsatz: 0, gruppenanteil: 0 });
  });
});

describe("wegStand", () => {
  // Bestellungen mit genau n Artikeln, alle von Anna (persönlicher Link).
  const mitArtikeln = (n: number, teilnehmerId: string | null = "t_anna") =>
    n > 0 ? [bestellung([{ produktId: "honig-420-wildbluete", menge: n }], { teilnehmerId })] : [];
  const stand = (n: number, teil: Parameters<typeof aktion>[0] = {}, kampagnen = [kampagne()]) => {
    const a = aktion(teil);
    return wegStand(a, aktionKennzahlen(a, mitArtikeln(n)), kampagnen)!;
  };

  it("liefert null, wenn keine Kampagne für die Aktion gilt", () => {
    const a = aktion();
    expect(wegStand(a, aktionKennzahlen(a, []), [])).toBeNull();
    expect(wegStand(a, aktionKennzahlen(a, []), [kampagne({ aktiv: false })])).toBeNull();
  });

  it("sortiert die Stufen nach Artikelzahl", () => {
    expect(stand(0).stufen.map((s) => s.stufe.abArtikeln)).toEqual([10, 30, 60]);
  });

  it("macht eine Stufe erst ab ihrer Artikelzahl wählbar", () => {
    const vorher = stand(9);
    expect(vorher.stufen[0]).toMatchObject({ erreicht: false, jetztWaehlbar: false });
    expect(vorher.offeneWahl).toBeNull();
    expect(vorher.naechsteSchwelle).toEqual({ abArtikeln: 10, fehlen: 1, istZiel: false });

    const genau = stand(10);
    expect(genau.stufen[0]).toMatchObject({ erreicht: true, gewaehlt: null, jetztWaehlbar: true });
    expect(genau.stufen[0].erlaubt).toEqual(["kasse", "service", "erlebnis"]);
    expect(genau.offeneWahl?.stufe.abArtikeln).toBe(10);
    expect(genau.naechsteSchwelle).toEqual({ abArtikeln: 30, fehlen: 20, istZiel: false });
  });

  it("sperrt spätere Stufen, solange die vorherige nicht gewählt ist", () => {
    const s = stand(35);
    expect(s.stufen[1]).toMatchObject({ erreicht: true, erlaubt: [], jetztWaehlbar: false });
    expect(s.offeneWahl?.stufe.abArtikeln).toBe(10);
  });

  it("erlaubt nach einer Wahl nur dieselbe oder eine benachbarte Spur", () => {
    expect(stand(35, { wegWahl: { "10": "kasse" } }).stufen[1].erlaubt).toEqual(["kasse", "service"]);
    expect(stand(35, { wegWahl: { "10": "service" } }).stufen[1].erlaubt).toEqual(["kasse", "service", "erlebnis"]);
    expect(stand(35, { wegWahl: { "10": "erlebnis" } }).stufen[1].erlaubt).toEqual(["service", "erlebnis"]);
    expect(stand(35, { wegWahl: { "10": "kasse" } }).offeneWahl?.stufe.abArtikeln).toBe(30);
  });

  it("verwirft gespeicherte Wahlen, die nicht (mehr) regelkonform sind", () => {
    // kasse → erlebnis ist ein Sprung über zwei Spuren
    const s = stand(65, { wegWahl: { "10": "kasse", "30": "erlebnis", "60": "erlebnis" } });
    expect(s.stufen.map((x) => x.gewaehlt)).toEqual(["kasse", null, null]);
    expect(s.stufen[2].erlaubt).toEqual([]);
  });

  it("summiert bonusKasse und kostenUns der gewählten Belohnungen", () => {
    const k = kampagne();
    const s = stand(40, { wegWahl: { "10": "kasse", "30": "service" } }, [k]);
    // Stufe 10 kasse: kosten 10, bonus 10; Stufe 30 service: kosten 8, bonus 0; Platz 1 (Anna): 20
    expect(s.zielErreicht).toBe(false);
    expect(s.bonusKasse).toBe(10);
    expect(s.kostenUns).toBe(10 + 8 + k.topVerkaeufer!.betrag);
  });

  it("rechnet das Ziel in bonusKasse und kostenUns ein, sobald es erreicht ist", () => {
    const s = stand(100, { wegWahl: { "10": "kasse", "30": "kasse", "60": "kasse" } });
    expect(s.zielErreicht).toBe(true);
    expect(s.naechsteSchwelle).toBeNull();
    expect(s.bonusKasse).toBe(10 + 20 + 30 + 50);
    expect(s.kostenUns).toBe(10 + 20 + 30 + 50 + 20);
  });

  it("nennt das Ziel als nächste Schwelle nach der letzten Stufe", () => {
    expect(stand(70).naechsteSchwelle).toEqual({ abArtikeln: 100, fehlen: 30, istZiel: true });
  });

  it("ermittelt den Top-Verkäufer und dessen Bonus", () => {
    const a = aktion();
    const best = [
      bestellung([{ produktId: "honig-200-wildbluete", menge: 2 }], { teilnehmerId: "t_anna" }),
      bestellung([{ produktId: "honig-200-wildbluete", menge: 5 }], { teilnehmerId: "t_ben" }),
      bestellung([{ produktId: "honig-200-wildbluete", menge: 9 }], { teilnehmerId: null }), // Sammel-Link zählt nicht als Person
    ];
    const s = wegStand(a, aktionKennzahlen(a, best), [kampagne()])!;
    expect(s.topVerkaeufer).toEqual({ teilnehmerId: "t_ben", name: "Ben C.", artikel: 5 });
    expect(s.bonusTop).toBe(20);
  });

  it("vergibt keinen Top-Bonus ohne Verkäufe oder ohne Top-Verkäufer-Regel", () => {
    const leer = stand(0);
    expect(leer.topVerkaeufer).toBeNull();
    expect(leer.bonusTop).toBe(0);
    expect(leer.kostenUns).toBe(0);

    const ohneRegel = stand(5, {}, [kampagne({ topVerkaeufer: null })]);
    expect(ohneRegel.topVerkaeufer?.teilnehmerId).toBe("t_anna");
    expect(ohneRegel.bonusTop).toBe(0);
  });

  it("macht den Top-Verkäufer erst nach Bestellschluss endgültig", () => {
    expect(stand(5).topVerkaeuferEndgueltig).toBe(false);
    const vorbei = Date.now() - 30 * TAG_MS;
    const s = stand(5, { startDatum: new Date(vorbei).toISOString(), endDatum: new Date(vorbei + 21 * TAG_MS).toISOString() });
    expect(s.topVerkaeuferEndgueltig).toBe(true);
    expect(stand(5, { status: "abgeschlossen" }).topVerkaeuferEndgueltig).toBe(true);
  });
});

describe("kampagneFuerAktion", () => {
  it("wählt die aktive Kampagne mit dem spätesten Start, die das Startdatum der Aktion umfasst", () => {
    const a = aktion();
    const alt = kampagne({ id: "alt", start: new Date(Date.now() - 100 * TAG_MS).toISOString() });
    const neu = kampagne({ id: "neu", start: new Date(Date.now() - 10 * TAG_MS).toISOString() });
    const inaktiv = kampagne({ id: "inaktiv", aktiv: false, start: new Date(Date.now() - 5 * TAG_MS).toISOString() });
    const zukunft = kampagne({ id: "zukunft", start: new Date(Date.now() + 5 * TAG_MS).toISOString() });
    expect(kampagneFuerAktion(a, [alt, neu, inaktiv, zukunft])?.id).toBe("neu");
  });
});

describe("kampagnenBudget", () => {
  it("prüft die teuerste Wegkombination gegen den Budgetanteil der Marge", () => {
    // Marge bis Ziel 100 × 4 = 400, Budget 25 % = 100; teuerster Weg 10+20+30 + Ziel 50 = 110
    expect(kampagnenBudget(kampagne())).toEqual({ margeBisZiel: 400, budget: 100, teuerster: 110, guenstigster: 4 + 8 + 12 + 50, imBudget: false });
    expect(kampagnenBudget(kampagne({ budgetAnteil: 0.5 })).imBudget).toBe(true);
  });
});

describe("aktionPhase", () => {
  const jetzt = Date.parse("2026-05-10T12:00:00Z");
  const a = { status: "laufend" as const, startDatum: "2026-05-01T00:00:00Z", endDatum: "2026-05-22T00:00:00Z" };

  it("leitet die Phase aus Status und Datum ab", () => {
    expect(aktionPhase(a, jetzt)).toBe("sammeln");
    expect(aktionPhase({ ...a, status: "vorbereitung" }, Date.parse("2026-04-30T00:00:00Z"))).toBe("vorbereitung");
    expect(aktionPhase(a, Date.parse("2026-05-22T00:00:00Z"))).toBe("lieferung");
    expect(aktionPhase({ ...a, status: "abgeschlossen" }, jetzt)).toBe("abgeschlossen");
  });

  it("richtet sich nach dem Datum, nicht nach dem gespeicherten Status vorbereitung", () => {
    expect(aktionPhase({ ...a, status: "vorbereitung" }, jetzt)).toBe("sammeln");
  });
});

describe("aktionStatus und Übergänge (Paket 10)", () => {
  const jetzt = Date.parse("2026-05-10T12:00:00Z");
  const a = { status: "laufend" as const, startDatum: "2026-05-01T00:00:00Z", endDatum: "2026-05-22T00:00:00Z" };

  it("erreicht Bestellschluss automatisch mit dem Datum", () => {
    expect(aktionStatus(a, jetzt)).toBe("laufend");
    expect(aktionStatus(a, Date.parse("2026-05-22T00:00:00Z"))).toBe("bestellschluss");
    expect(aktionStatus({ ...a, status: "vorbereitung" }, Date.parse("2026-04-30T00:00:00Z"))).toBe("vorbereitung");
    expect(aktionStatus({ ...a, status: "vorbereitung" }, jetzt)).toBe("laufend");
  });

  it("vom Team gesetzte Status gelten unabhängig vom Datum", () => {
    for (const s of ["eingekauft", "geliefert", "bezahlt", "abgeschlossen", "storniert", "pausiert"] as const) {
      expect(aktionStatus({ ...a, status: s }, jetzt)).toBe(s);
    }
    expect(aktionPhase({ ...a, status: "pausiert" }, jetzt)).toBe("pausiert");
    expect(aktionPhase({ ...a, status: "storniert" }, jetzt)).toBe("storniert");
    expect(aktionPhase({ ...a, status: "geliefert" }, jetzt)).toBe("lieferung");
  });

  it("lehnt unzulässige Übergänge ab, z. B. vorbereitung → bezahlt", () => {
    expect(statusUebergangErlaubt("vorbereitung", "bezahlt")).toBe(false);
    expect(statusUebergangErlaubt("laufend", "eingekauft")).toBe(false); // erst nach Bestellschluss
    expect(statusUebergangErlaubt("laufend", "abgeschlossen")).toBe(false);
    expect(statusUebergangErlaubt("eingekauft", "pausiert")).toBe(false);
    expect(statusUebergangErlaubt("storniert", "laufend")).toBe(false);
    expect(statusUebergangErlaubt("bestellschluss", "eingekauft")).toBe(true);
    expect(statusUebergangErlaubt("pausiert", "laufend")).toBe(true);
    expect(statusUebergangErlaubt("bezahlt", "abgeschlossen")).toBe(true);
  });

  it("der reguläre Weg ist vollständig erlaubt, Storno ist endgültig", () => {
    const weg = ["bestellschluss", "eingekauft", "geliefert", "bezahlt", "abgeschlossen"] as const;
    for (let i = 1; i < weg.length; i++) expect(statusUebergangErlaubt(weg[i - 1], weg[i]), `${weg[i - 1]} → ${weg[i]}`).toBe(true);
    expect(STATUS_UEBERGAENGE.storniert).toEqual([]);
    // jedes Ziel ist ein bekannter Status und nie der Status selbst
    for (const von of AKTION_STATUS) for (const nach of STATUS_UEBERGAENGE[von]) {
      expect(AKTION_STATUS).toContain(nach);
      expect(nach).not.toBe(von);
    }
  });

  it("verlängerbar nur einmal und nur laufend oder bei Bestellschluss", () => {
    const ende = Date.parse("2026-05-23T00:00:00Z");
    expect(verlaengerbar({ ...a, verlaengertAm: null }, jetzt)).toBe(true);
    expect(verlaengerbar({ ...a, verlaengertAm: null }, ende)).toBe(true);
    expect(verlaengerbar({ ...a, verlaengertAm: "2026-05-20T00:00:00Z" }, jetzt)).toBe(false);
    expect(verlaengerbar({ ...a, status: "eingekauft", verlaengertAm: null }, ende)).toBe(false);
    expect(verlaengerbar({ ...a, status: "pausiert", verlaengertAm: null }, jetzt)).toBe(false);
  });

  it("Liefertermin vom Team hat Vorrang vor der Schätzung", () => {
    expect(lieferDatum({ endDatum: a.endDatum, liefertermin: "2026-06-03" })).toBe("2026-06-03T12:00:00.000Z");
    expect(lieferDatum({ endDatum: a.endDatum, liefertermin: null })).toBe("2026-05-29T00:00:00.000Z");
  });

  it("offener Betrag: Rechnungsbetrag minus Zahlungen, nach „bezahlt“ und bei Storno null", () => {
    expect(zahlungsStand({ ...a, status: "geliefert" }, 125, [], null).offen).toBe(125);
    expect(zahlungsStand({ ...a, status: "geliefert" }, 125, [{ betrag: 100 }, { betrag: 0.1 }], null).offen).toBe(24.9);
    expect(zahlungsStand({ ...a, status: "bezahlt" }, 125, [], null).offen).toBe(0);
    expect(zahlungsStand({ ...a, status: "storniert" }, 125, [], null).offen).toBe(0);
  });
});

describe("rechne", () => {
  it("rechnet mit dem Mittel der Gruppenanteile der gewählten Produkte", () => {
    const r = rechne({ gruppengroesse: 20, verkaeufeProPerson: 5, produktIds: ["honig-420-wildbluete", "schwarzwald-trio-klein", "unbekannt"] });
    const schnitt = (p("honig-420-wildbluete").gruppenanteil + p("schwarzwald-trio-klein").gruppenanteil) / 2;
    expect(r.artikelGesamt).toBe(100);
    expect(r.anteile.map((x) => x.name)).toEqual([p("honig-420-wildbluete").name, p("schwarzwald-trio-klein").name]);
    expect(r.durchschnittAnteil).toBeCloseTo(schnitt);
    expect(r.erloes).toBeCloseTo(100 * schnitt);
    expect(r.erloesMarkt).toBeCloseTo(100 * MARKT_ANTEIL);
    expect(r.mehrAlsMarkt).toBeCloseTo(100 * (schnitt - MARKT_ANTEIL));
    expect(r.kuchenbasare).toBeCloseTo((100 * schnitt) / KUCHENBASAR_ERLOES);
  });

  it("liefert Erlös 0 ohne Produktauswahl", () => {
    const r = rechne({ gruppengroesse: 10, verkaeufeProPerson: 3, produktIds: [] });
    expect(r.durchschnittAnteil).toBe(0);
    expect(r.erloes).toBe(0);
    expect(r.artikelGesamt).toBe(30);
  });
});

describe("Bestellbestätigung", () => {
  const STUNDE = 3_600_000;
  const jetzt = Date.now();
  const offen = (vorStunden: number) => bestellung([{ produktId: "honig-200-wildbluete", menge: 1 }], { status: "unbestaetigt", bestaetigtAm: null, datum: new Date(jetzt - vorStunden * STUNDE).toISOString() });

  it("nur bestätigte Bestellungen zählen", () => {
    expect(bestellungZaehlt({ status: "bestaetigt" })).toBe(true);
    expect(bestellungZaehlt({ status: "unbestaetigt" })).toBe(false);
    expect(bestellungZaehlt({ status: "storniert" })).toBe(false);
  });

  it("unbestätigte Bestellungen verfallen nach 48 Stunden", () => {
    const a = aktion();
    expect(bestellungVerfallen(offen(47), a, jetzt)).toBe(false);
    expect(bestellungVerfallen(offen(48), a, jetzt)).toBe(true);
    // bestätigte verfallen nie
    expect(bestellungVerfallen({ ...offen(100), status: "bestaetigt" }, a, jetzt)).toBe(false);
  });

  it("die Frist endet spätestens mit Bestellschluss", () => {
    const a = aktion({ endDatum: new Date(jetzt + STUNDE).toISOString() });
    expect(bestaetigungFrist(offen(0), a).getTime()).toBe(jetzt + STUNDE);
    expect(bestellungVerfallen(offen(0), a, jetzt)).toBe(false);
    expect(bestellungVerfallen(offen(0), a, jetzt + 2 * STUNDE)).toBe(true);
    expect(bestellungVerfallen(offen(0), aktion({ status: "abgeschlossen" }), jetzt)).toBe(true);
  });
});
