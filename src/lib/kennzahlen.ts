// Kennzahlen im internen Bereich (Paket 15). Alles wird aus den bestehenden Berechnungen abgeleitet:
// aktionKennzahlen (Artikel, Umsatz, Teilnehmende, Sammel-Link), wegStand (Kampagnenweg) und der Abrechnung
// (Rechnungsbetrag, offene Beträge – dieselbe Berechnung wie Rechnung und Dashboard). Keine eigene Preislogik.
// Einkaufspreise und Pauschalen kommen als Parameter (src/server/kalkulation.ts) – diese Datei enthält keine.
import { getProdukt, PRODUKTE } from "@/data/produkte";
import type { Abrechnung } from "@/data/rechnung";
import { SPUREN, type Aktion, type AktionStatus, type AktionTyp, type Bestellung, type Kampagne, type Spur } from "@/data/types";
import { aktionKennzahlen, aktionPhase, aktionStatus, belohnungsKosten, berlinTag, cent, kampagnenBudget, wegStand } from "./berechnungen";

export type Kalkulation = {
  einkaufspreise: Record<string, number>; // je Stück netto, Schlüssel = Produkt-ID
  packenJeArtikel: number;
  betreuungJeAktion: number;
};

export type KennzahlenFilter = { von?: string; bis?: string; typ?: AktionTyp | "alle" };

// ---------- Hilfen ----------

export function median(werte: number[]): number {
  if (werte.length === 0) return 0;
  const s = [...werte].sort((a, b) => a - b);
  const mitte = Math.floor(s.length / 2);
  return s.length % 2 ? s[mitte] : (s[mitte - 1] + s[mitte]) / 2;
}

const schnitt = (werte: number[]) => (werte.length ? werte.reduce((s, w) => s + w, 0) / werte.length : 0);
const eineStelle = (n: number) => Math.round(n * 10) / 10;
const anteil = (teil: number, ganz: number) => (ganz > 0 ? teil / ganz : 0);
const monat = (iso: string) => berlinTag(new Date(iso).getTime()).slice(0, 7);

// Startdatum der Aktion (Kalendertag in Deutschland) im Zeitraum und passender Typ?
export function aktionImFilter(aktion: Pick<Aktion, "startDatum" | "typ">, filter: KennzahlenFilter): boolean {
  const tag = berlinTag(new Date(aktion.startDatum).getTime());
  if (filter.von && tag < filter.von) return false;
  if (filter.bis && tag > filter.bis) return false;
  return !filter.typ || filter.typ === "alle" || aktion.typ === filter.typ;
}

// Ausgewertet werden Artikel je Aktion/Person und Umwandlung nur, wenn die Sammelphase vorbei ist (ab Bestellschluss, ohne Storno).
export const sammelphaseBeendet = (aktion: Pick<Aktion, "status" | "startDatum" | "endDatum">, jetzt = Date.now()) =>
  ["lieferung", "abgeschlossen"].includes(aktionPhase(aktion, jetzt));

function nachAktion(bestellungen: Bestellung[]) {
  const jeAktion = new Map<string, Bestellung[]>();
  for (const b of bestellungen) {
    const liste = jeAktion.get(b.aktionCode);
    if (liste) liste.push(b);
    else jeAktion.set(b.aktionCode, [b]);
  }
  return jeAktion;
}

// ---------- Beliebteste Produkte ----------

export type ProduktZeile = {
  produktId: string;
  name: string;
  farbe: string;
  menge: number;
  umsatz: number;
  gruppenanteil: number;
  anteilArtikel: number; // 0..1 an allen verkauften Artikeln
  aktionen: number; // in so vielen Aktionen mindestens einmal bestellt
  einkauf: number | null; // nur mit Kalkulation (intern)
};

// Nach Menge absteigend, nur Produkte mit Verkäufen. Grundlage: aktionKennzahlen je Aktion (nur bestätigte Bestellungen).
export function topProdukte(aktionen: Aktion[], bestellungen: Bestellung[], kalkulation?: Kalkulation): ProduktZeile[] {
  const summe = new Map<string, { menge: number; umsatz: number; gruppenanteil: number; aktionen: number }>();
  const jeAktion = nachAktion(bestellungen);
  for (const a of aktionen) {
    for (const z of aktionKennzahlen(a, jeAktion.get(a.code) ?? []).proProdukt) {
      if (z.menge === 0) continue;
      const s = summe.get(z.produkt.id) ?? { menge: 0, umsatz: 0, gruppenanteil: 0, aktionen: 0 };
      s.menge += z.menge;
      s.umsatz += z.umsatz;
      s.gruppenanteil += z.gruppenanteil;
      s.aktionen++;
      summe.set(z.produkt.id, s);
    }
  }
  const artikel = [...summe.values()].reduce((s, z) => s + z.menge, 0);
  return PRODUKTE.filter((p) => summe.has(p.id))
    .map((p) => {
      const s = summe.get(p.id)!;
      return {
        produktId: p.id,
        name: p.name,
        farbe: p.farbe,
        menge: s.menge,
        umsatz: cent(s.umsatz),
        gruppenanteil: cent(s.gruppenanteil),
        anteilArtikel: anteil(s.menge, artikel),
        aktionen: s.aktionen,
        einkauf: kalkulation ? cent(s.menge * (kalkulation.einkaufspreise[p.id] ?? 0)) : null,
      };
    })
    .sort((a, b) => b.menge - a.menge || b.umsatz - a.umsatz);
}

// ---------- Deckungsbeitrag ----------

export type Deckungsbeitrag = {
  nettoerloes: number; // Rechnungsbetrag netto, vor Gutschriften (Geld-Boni stecken in „kampagnenweg“)
  einkauf: number;
  kampagnenweg: number; // belohnungsKosten: Kampagnenweg (kostenUns inkl. Ziel und Platz 1) oder Mengenbonus
  packen: number;
  betreuung: number;
  deckungsbeitrag: number;
  ohneEinkaufspreis: string[]; // Produkt-IDs ohne Einkaufspreis in der Kalkulation
};

// Rechnungsbetrag netto minus Einkauf minus Kosten des Kampagnenwegs minus Pack- und Betreuungspauschale.
// Netto vor Gutschriften: Die Geld-Boni mindern zwar den Rechnungsbetrag, sind aber schon in kostenUns enthalten.
export function deckungsbeitrag(
  berechnung: Pick<Abrechnung["berechnung"], "positionen" | "summeNetto" | "artikel">,
  kostenKampagnenweg: number,
  kalkulation: Kalkulation,
): Deckungsbeitrag {
  const ohneEinkaufspreis: string[] = [];
  let einkauf = 0;
  for (const p of berechnung.positionen) {
    const ek = kalkulation.einkaufspreise[p.produktId];
    if (ek === undefined && !ohneEinkaufspreis.includes(p.produktId)) ohneEinkaufspreis.push(p.produktId); // Produkt kann mit zwei Preisen zweimal vorkommen
    einkauf += (ek ?? 0) * p.menge;
  }
  const packen = cent(berechnung.artikel * kalkulation.packenJeArtikel);
  const betreuung = cent(kalkulation.betreuungJeAktion);
  return {
    nettoerloes: berechnung.summeNetto,
    einkauf: cent(einkauf),
    kampagnenweg: cent(kostenKampagnenweg),
    packen,
    betreuung,
    deckungsbeitrag: cent(berechnung.summeNetto - einkauf - kostenKampagnenweg - packen - betreuung),
    ohneEinkaufspreis,
  };
}

// ---------- Auswertung ----------

export type AktionAuswertung = {
  code: string;
  gruppenname: string;
  typ: AktionTyp;
  status: AktionStatus;
  startDatum: string;
  ausgewertet: boolean; // Sammelphase beendet, nicht storniert
  teilnehmer: number;
  mitBestellung: number; // Teilnehmende mit mindestens einem Artikel
  bestellungen: number;
  artikel: number;
  artikelJePerson: number | null; // null ohne Teilnehmende
  umsatz: number;
  gruppenanteil: number;
  sammellink: { bestellungen: number; umsatz: number };
  rechnungsbetrag: number;
  vorlaeufig: boolean; // noch keine gestellte Rechnung
  bezahlt: number;
  offen: number;
  db: Deckungsbeitrag | null; // null bei Storno
};

export type MonatsZeile = { monat: string; gestartet: number; abgeschlossen: number; storniert: number };

export type StufenAuswertung = { abArtikeln: number; erreicht: number; gewaehlt: Record<Spur, number>; offen: number };

export type KampagnenAuswertung = {
  id: string;
  name: string;
  aktionen: number;
  zielErreicht: number;
  stufen: StufenAuswertung[];
  kosten: number; // Summe kostenUns
  kostenJeAktion: number;
  kostenMax: number; // teuerste Aktion
  budgetJeAktion: number; // kampagnenBudget(...).budget
  budgetGesamt: number; // budgetJeAktion × Aktionen
  imBudget: boolean; // Summe der Kosten ≤ Budget gesamt
  ueberBudget: number; // Aktionen, deren Kosten das Budget je Aktion übersteigen
};

export type KennzahlenDaten = {
  filter: { von: string | null; bis: string | null; typ: AktionTyp | "alle" };
  stand: string;
  aktionen: AktionAuswertung[];
  monate: MonatsZeile[];
  anzahl: { gesamt: number; storniert: number; ausgewertet: number };
  artikelJeAktion: { durchschnitt: number; median: number };
  artikelJePerson: { durchschnitt: number; median: number; personen: number };
  sammellink: { bestellungen: number; bestellungenGesamt: number; anteilBestellungen: number; umsatz: number; anteilUmsatz: number };
  umwandlung: { teilnehmer: number; mitBestellung: number; anteil: number };
  geld: { umsatz: number; gruppenanteil: number; rechnungsbetraege: number; bezahlt: number; offen: number };
  deckungsbeitrag: { summe: number; jeAktion: number; einkauf: number; kampagnenweg: number; pauschalen: number };
  kampagnen: KampagnenAuswertung[];
  produkte: ProduktZeile[];
  annahmen: { packenJeArtikel: number; betreuungJeAktion: number; ohneEinkaufspreis: string[] };
};

export type KennzahlenEingabe = {
  aktionen: Aktion[];
  bestellungen: Bestellung[]; // nur bestätigte zählen (aktionKennzahlen filtert zusätzlich)
  kampagnen: Kampagne[];
  abrechnungen: Record<string, Pick<Abrechnung, "vorlaeufig" | "berechnung" | "stand">>;
  kalkulation: Kalkulation;
  filter?: KennzahlenFilter;
  jetzt?: number;
};

const MAX_MONATE = 60;

function monatsfolge(von: string, bis: string): string[] {
  const liste: string[] = [];
  let [j, m] = von.split("-").map(Number);
  const ende = bis;
  while (liste.length < MAX_MONATE) {
    const s = `${j}-${String(m).padStart(2, "0")}`;
    if (s > ende) break;
    liste.push(s);
    if (++m > 12) {
      m = 1;
      j++;
    }
  }
  return liste;
}

export function kennzahlen({ aktionen: alle, bestellungen, kampagnen, abrechnungen, kalkulation, filter = {}, jetzt = Date.now() }: KennzahlenEingabe): KennzahlenDaten {
  const jeAktion = nachAktion(bestellungen);

  const imZeitraum = alle.filter((a) => aktionImFilter(a, filter));
  const auswertungen: AktionAuswertung[] = [];
  const personen: number[] = [];
  const kampagnenSumme = new Map<string, { kampagne: Kampagne; staende: NonNullable<ReturnType<typeof wegStand>>[] }>();
  const nichtStorniert: Aktion[] = [];

  for (const a of imZeitraum) {
    const status = aktionStatus(a, jetzt);
    const eigene = jeAktion.get(a.code) ?? [];
    const k = aktionKennzahlen(a, eigene);
    const weg = wegStand(a, k, kampagnen);
    const ab = abrechnungen[a.code];
    const storniert = status === "storniert";
    const ausgewertet = !storniert && sammelphaseBeendet(a, jetzt);
    const tn = k.proTeilnehmer.filter((t) => t.teilnehmerId !== null);
    if (ausgewertet) personen.push(...tn.map((t) => t.artikel));
    if (!storniert) {
      nichtStorniert.push(a);
      if (weg) {
        const s = kampagnenSumme.get(weg.kampagne.id) ?? { kampagne: weg.kampagne, staende: [] };
        s.staende.push(weg);
        kampagnenSumme.set(weg.kampagne.id, s);
      }
    }
    auswertungen.push({
      code: a.code,
      gruppenname: a.gruppenname,
      typ: a.typ,
      status,
      startDatum: a.startDatum,
      ausgewertet,
      teilnehmer: tn.length,
      mitBestellung: tn.filter((t) => t.artikel > 0).length,
      bestellungen: k.bestellungen,
      artikel: k.artikel,
      artikelJePerson: tn.length ? eineStelle(tn.reduce((s, t) => s + t.artikel, 0) / tn.length) : null,
      umsatz: k.umsatz,
      gruppenanteil: k.gruppenanteil,
      sammellink: { bestellungen: k.ueberSammellink.bestellungen, umsatz: k.ueberSammellink.umsatz },
      rechnungsbetrag: storniert ? 0 : (ab?.stand.betrag ?? 0),
      vorlaeufig: ab?.vorlaeufig ?? true,
      bezahlt: ab?.stand.bezahlt ?? 0,
      offen: ab?.stand.offen ?? 0,
      db: storniert || !ab ? null : deckungsbeitrag(ab.berechnung, belohnungsKosten(weg, k.artikel), kalkulation),
    });
  }

  // Monate: gestartet nach Startdatum, abgeschlossen und storniert nach dem Tag des Wechsels (abgeschlossenAm).
  const typPasst = alle.filter((a) => aktionImFilter(a, { typ: filter.typ }));
  const ereignisse: { monat: string; art: keyof Omit<MonatsZeile, "monat"> }[] = [];
  for (const a of typPasst) {
    const startTag = berlinTag(new Date(a.startDatum).getTime());
    if ((!filter.von || startTag >= filter.von) && (!filter.bis || startTag <= filter.bis)) ereignisse.push({ monat: monat(a.startDatum), art: "gestartet" });
    const status = aktionStatus(a, jetzt);
    if (status === "abgeschlossen" || status === "storniert") {
      const iso = a.abgeschlossenAm ?? a.endDatum;
      const tag = berlinTag(new Date(iso).getTime());
      if ((!filter.von || tag >= filter.von) && (!filter.bis || tag <= filter.bis)) ereignisse.push({ monat: monat(iso), art: status === "abgeschlossen" ? "abgeschlossen" : "storniert" });
    }
  }
  const monatsListe = ereignisse.map((e) => e.monat).sort();
  const vonMonat = filter.von?.slice(0, 7) ?? monatsListe[0];
  const bisMonat = filter.bis?.slice(0, 7) ?? monatsListe.at(-1);
  const monate: MonatsZeile[] =
    vonMonat && bisMonat
      ? monatsfolge(vonMonat, bisMonat).map((m) => ({
          monat: m,
          gestartet: ereignisse.filter((e) => e.monat === m && e.art === "gestartet").length,
          abgeschlossen: ereignisse.filter((e) => e.monat === m && e.art === "abgeschlossen").length,
          storniert: ereignisse.filter((e) => e.monat === m && e.art === "storniert").length,
        }))
      : [];

  const ausgewertet = auswertungen.filter((x) => x.ausgewertet);
  const aktiv = auswertungen.filter((x) => x.status !== "storniert");
  const summe = (liste: AktionAuswertung[], f: (x: AktionAuswertung) => number) => liste.reduce((s, x) => s + f(x), 0);

  const linkBestellungen = summe(aktiv, (x) => x.sammellink.bestellungen);
  const alleBestellungen = summe(aktiv, (x) => x.bestellungen);
  const linkUmsatz = cent(summe(aktiv, (x) => x.sammellink.umsatz));
  const umsatz = cent(summe(aktiv, (x) => x.umsatz));
  const teilnehmer = summe(ausgewertet, (x) => x.teilnehmer);
  const mitBestellung = summe(ausgewertet, (x) => x.mitBestellung);
  const mitDb = aktiv.filter((x) => x.db);
  const dbAusgewertet = ausgewertet.filter((x) => x.db).map((x) => x.db!.deckungsbeitrag);

  const kampagnenAuswertung: KampagnenAuswertung[] = [...kampagnenSumme.values()].map(({ kampagne, staende }) => {
    const sortiert = [...kampagne.stufen].sort((a, b) => a.abArtikeln - b.abArtikeln);
    const stufen = sortiert.map((stufe, i): StufenAuswertung => {
      const gewaehlt = Object.fromEntries(SPUREN.map((sp) => [sp, 0])) as Record<Spur, number>;
      let erreicht = 0;
      for (const w of staende) {
        const st = w.stufen[i];
        if (!st?.erreicht) continue;
        erreicht++;
        if (st.gewaehlt) gewaehlt[st.gewaehlt]++;
      }
      return { abArtikeln: stufe.abArtikeln, erreicht, gewaehlt, offen: erreicht - SPUREN.reduce((s, sp) => s + gewaehlt[sp], 0) };
    });
    const kosten = cent(staende.reduce((s, w) => s + w.kostenUns, 0));
    const budgetJeAktion = cent(kampagnenBudget(kampagne).budget);
    const budgetGesamt = cent(budgetJeAktion * staende.length);
    return {
      id: kampagne.id,
      name: kampagne.name,
      aktionen: staende.length,
      zielErreicht: staende.filter((w) => w.zielErreicht).length,
      stufen,
      kosten,
      kostenJeAktion: cent(anteil(kosten, staende.length)),
      kostenMax: cent(Math.max(0, ...staende.map((w) => w.kostenUns))),
      budgetJeAktion,
      budgetGesamt,
      imBudget: kosten <= budgetGesamt,
      ueberBudget: staende.filter((w) => w.kostenUns > budgetJeAktion).length,
    };
  });

  const ohneEinkaufspreis = PRODUKTE.filter((p) => kalkulation.einkaufspreise[p.id] === undefined).map((p) => p.id);
  const artikelAktion = ausgewertet.map((x) => x.artikel);

  return {
    filter: { von: filter.von ?? null, bis: filter.bis ?? null, typ: filter.typ ?? "alle" },
    stand: new Date(jetzt).toISOString(),
    aktionen: auswertungen.sort((a, b) => b.startDatum.localeCompare(a.startDatum)),
    monate,
    anzahl: { gesamt: auswertungen.length, storniert: auswertungen.length - aktiv.length, ausgewertet: ausgewertet.length },
    artikelJeAktion: { durchschnitt: eineStelle(schnitt(artikelAktion)), median: median(artikelAktion) },
    artikelJePerson: { durchschnitt: eineStelle(schnitt(personen)), median: median(personen), personen: personen.length },
    sammellink: {
      bestellungen: linkBestellungen,
      bestellungenGesamt: alleBestellungen,
      anteilBestellungen: anteil(linkBestellungen, alleBestellungen),
      umsatz: linkUmsatz,
      anteilUmsatz: anteil(linkUmsatz, umsatz),
    },
    umwandlung: { teilnehmer, mitBestellung, anteil: anteil(mitBestellung, teilnehmer) },
    geld: {
      umsatz,
      gruppenanteil: cent(summe(aktiv, (x) => x.gruppenanteil)),
      rechnungsbetraege: cent(summe(aktiv, (x) => x.rechnungsbetrag)),
      bezahlt: cent(summe(aktiv, (x) => x.bezahlt)),
      offen: cent(summe(aktiv, (x) => x.offen)),
    },
    deckungsbeitrag: {
      summe: cent(summe(mitDb, (x) => x.db!.deckungsbeitrag)),
      jeAktion: cent(schnitt(dbAusgewertet)),
      einkauf: cent(summe(mitDb, (x) => x.db!.einkauf)),
      kampagnenweg: cent(summe(mitDb, (x) => x.db!.kampagnenweg)),
      pauschalen: cent(summe(mitDb, (x) => x.db!.packen + x.db!.betreuung)),
    },
    kampagnen: kampagnenAuswertung,
    produkte: topProdukte(nichtStorniert, bestellungen, kalkulation),
    annahmen: { packenJeArtikel: kalkulation.packenJeArtikel, betreuungJeAktion: kalkulation.betreuungJeAktion, ohneEinkaufspreis },
  };
}

// Für Anzeige und CSV: Produktname zur ID (auch ausgelaufene Produkte).
export const produktName = (id: string) => getProdukt(id)?.name ?? id;
