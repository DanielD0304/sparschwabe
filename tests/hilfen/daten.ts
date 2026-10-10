// Testdaten-Bausteine: kleine, vollständige Domänenobjekte mit sinnvollen Standardwerten.
import type { Aktion, Belohnung, Bestellposition, Bestellung, Kampagne, Spur } from "@/data/types";

const TAG = 86_400_000;

export function aktion(teil: Partial<Aktion> = {}): Aktion {
  const start = Date.now() - 2 * TAG;
  return {
    code: "TEST01",
    gruppenname: "TSV Testhausen",
    typ: "verein",
    plz: "70173",
    projekt: "Neue Trikots",
    zielbetrag: 500,
    teilnehmer: [
      { id: "t_anna", name: "Anna B.", schluessel: "s_anna" },
      { id: "t_ben", name: "Ben C.", schluessel: "s_ben" },
      { id: "t_cem", name: "Cem D.", schluessel: "s_cem" },
    ],
    wegWahl: {},
    status: "laufend",
    startDatum: new Date(start).toISOString(),
    endDatum: new Date(start + 21 * TAG).toISOString(),
    kontakt: { name: "Kim K.", email: "kim@example.org", telefon: "" },
    ...teil,
  };
}

let laufendeNr = 0;

export function bestellung(positionen: Bestellposition[], teil: Partial<Bestellung> = {}): Bestellung {
  return {
    id: `b_${++laufendeNr}`,
    aktionCode: "TEST01",
    teilnehmerId: null,
    besteller: { name: "Oma Erna", email: "erna@example.org" },
    positionen,
    quelle: "sammellink",
    datum: new Date().toISOString(),
    status: "bestaetigt",
    bestaetigtAm: new Date().toISOString(),
    aenderungen: [],
    uebergebenAm: null,
    kassiertAm: null,
    ...teil,
  };
}

const b = (titel: string, kosten: number, bonusKasse = 0): Belohnung => ({ titel, kosten, bonusKasse });

// Drei Stufen (absichtlich unsortiert, um die Sortierung mitzuprüfen) und ein Ziel bei 100 Artikeln.
export function kampagne(teil: Partial<Kampagne> = {}): Kampagne {
  const optionen = (n: number): Record<Spur, Belohnung> => ({
    kasse: b(`Kasse ${n}`, 10 * n, 10 * n),
    service: b(`Service ${n}`, 4 * n),
    erlebnis: b(`Erlebnis ${n}`, 7 * n),
  });
  return {
    id: "kamp_test",
    name: "Testweg",
    beschreibung: "",
    start: new Date(Date.now() - 365 * TAG).toISOString(),
    ende: new Date(Date.now() + 365 * TAG).toISOString(),
    aktiv: true,
    stufen: [
      { abArtikeln: 30, optionen: optionen(2) },
      { abArtikeln: 10, optionen: optionen(1) },
      { abArtikeln: 60, optionen: optionen(3) },
    ],
    ziel: { abArtikeln: 100, titel: "Ziel", kosten: 50, bonusKasse: 50 },
    margeProArtikel: 4,
    budgetAnteil: 0.25,
    topVerkaeufer: { betrag: 20, beschreibung: "Gutschein für Platz 1" },
    ...teil,
  };
}

export const TAG_MS = TAG;
