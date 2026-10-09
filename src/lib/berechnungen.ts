// Alle abgeleiteten Werte (Erlös, Provision, Stückzahlen) werden hier berechnet – nie gespeichert.
import { getProdukt, imKatalog, PRODUKTE } from "@/data/produkte";
import { SPUREN, type Aktion, type Bestellung, type Kampagne, type Produkt, type Spur, type WegStufe } from "@/data/types";
import { BESTAETIGUNG_STUNDEN, KUCHENBASAR_ERLOES, LIEFERZEIT_TAGE, MARKT_ANTEIL } from "./brand";
import { euro } from "./utils";

const cent = (n: number) => Math.round(n * 100) / 100;

export type BestellWerte = {
  artikel: number;
  umsatz: number; // Summe VK, zahlt der Besteller
  gruppenanteil: number; // bleibt bei der Gruppe
  plattform: number; // Rohertrag für uns vor Ware und Logistik
};

export function bestellWerte(b: Pick<Bestellung, "positionen">): BestellWerte {
  let artikel = 0;
  let umsatz = 0;
  let gruppenanteil = 0;
  for (const pos of b.positionen) {
    const p = getProdukt(pos.produktId);
    if (!p) continue;
    artikel += pos.menge;
    umsatz += p.vk * pos.menge;
    gruppenanteil += p.gruppenanteil * pos.menge;
  }
  return {
    artikel,
    umsatz: cent(umsatz),
    gruppenanteil: cent(gruppenanteil),
    plattform: cent(umsatz - gruppenanteil),
  };
}

export type AktionKennzahlen = BestellWerte & {
  bestellungen: number;
  fortschritt: number; // 0..1+, nicht gekappt
  restZumZiel: number;
  proProdukt: { produkt: Produkt; menge: number; gruppenanteil: number }[];
  proTeilnehmer: { teilnehmerId: string | null; name: string; artikel: number; gruppenanteil: number }[];
  ueberSammellink: { bestellungen: number; gruppenanteil: number };
};

// Nur bestätigte Bestellungen zählen – für Zielbalken, Rangliste, Packliste, Rechnung und öffentliche Zahlen.
// repo.ts lädt ohnehin nur bestätigte; der Filter hier sichert alle Rechnungen zusätzlich ab.
export const bestellungZaehlt = (b: Pick<Bestellung, "status">) => b.status === "bestaetigt";

// Unbestätigte Bestellungen verfallen nach BESTAETIGUNG_STUNDEN, spätestens mit Bestellschluss (bzw. sobald nicht mehr gesammelt wird).
export function bestaetigungFrist(b: Pick<Bestellung, "datum">, aktion: Pick<Aktion, "endDatum">): Date {
  return new Date(Math.min(new Date(b.datum).getTime() + BESTAETIGUNG_STUNDEN * 3_600_000, new Date(aktion.endDatum).getTime()));
}

export function bestellungVerfallen(
  b: Pick<Bestellung, "status" | "datum">,
  aktion: Pick<Aktion, "status" | "startDatum" | "endDatum">,
  jetzt = Date.now(),
): boolean {
  return b.status === "unbestaetigt" && (jetzt >= bestaetigungFrist(b, aktion).getTime() || aktionPhase(aktion, jetzt) !== "sammeln");
}

// Bestellende ändern oder stornieren selbst – nur bestätigte Bestellungen und nur bis Bestellschluss.
export function bestellungAenderbar(
  b: Pick<Bestellung, "status">,
  aktion: Pick<Aktion, "status" | "startDatum" | "endDatum">,
  jetzt = Date.now(),
): boolean {
  return b.status === "bestaetigt" && aktionPhase(aktion, jetzt) === "sammeln";
}

export function aktionKennzahlen(aktion: Aktion, alleBestellungen: Bestellung[]): AktionKennzahlen {
  const bestellungen = alleBestellungen.filter((b) => b.aktionCode === aktion.code && bestellungZaehlt(b));
  const summe: BestellWerte = { artikel: 0, umsatz: 0, gruppenanteil: 0, plattform: 0 };
  const produktMengen = new Map<string, number>();
  const teilnehmerWerte = new Map<string | null, { artikel: number; gruppenanteil: number }>();
  let linkBestellungen = 0;
  let linkAnteil = 0;

  for (const b of bestellungen) {
    const w = bestellWerte(b);
    summe.artikel += w.artikel;
    summe.umsatz += w.umsatz;
    summe.gruppenanteil += w.gruppenanteil;
    summe.plattform += w.plattform;
    for (const pos of b.positionen) {
      produktMengen.set(pos.produktId, (produktMengen.get(pos.produktId) ?? 0) + pos.menge);
    }
    const t = teilnehmerWerte.get(b.teilnehmerId) ?? { artikel: 0, gruppenanteil: 0 };
    t.artikel += w.artikel;
    t.gruppenanteil += w.gruppenanteil;
    teilnehmerWerte.set(b.teilnehmerId, t);
    if (b.quelle === "sammellink") {
      linkBestellungen++;
      linkAnteil += w.gruppenanteil;
    }
  }

  // Katalogprodukte immer, ausgelaufene nur, wenn sie in dieser Aktion bestellt wurden.
  const proProdukt = PRODUKTE.filter((produkt) => imKatalog(produkt) || produktMengen.has(produkt.id)).map((produkt) => {
      const menge = produktMengen.get(produkt.id) ?? 0;
      return { produkt, menge, gruppenanteil: cent(menge * produkt.gruppenanteil) };
    });

  const proTeilnehmer = [
    ...aktion.teilnehmer.map((t) => ({
      teilnehmerId: t.id as string | null,
      name: t.name,
      artikel: teilnehmerWerte.get(t.id)?.artikel ?? 0,
      gruppenanteil: cent(teilnehmerWerte.get(t.id)?.gruppenanteil ?? 0),
    })),
    ...(teilnehmerWerte.has(null)
      ? [
          {
            teilnehmerId: null,
            name: "Direkt über den Sammel-Link",
            artikel: teilnehmerWerte.get(null)!.artikel,
            gruppenanteil: cent(teilnehmerWerte.get(null)!.gruppenanteil),
          },
        ]
      : []),
  ].sort((a, b) => b.gruppenanteil - a.gruppenanteil || a.name.localeCompare(b.name, "de", { numeric: true }));

  const gruppenanteil = cent(summe.gruppenanteil);
  return {
    artikel: summe.artikel,
    umsatz: cent(summe.umsatz),
    gruppenanteil,
    plattform: cent(summe.plattform),
    bestellungen: bestellungen.length,
    fortschritt: aktion.zielbetrag > 0 ? gruppenanteil / aktion.zielbetrag : 0,
    restZumZiel: cent(Math.max(0, aktion.zielbetrag - gruppenanteil)),
    proProdukt,
    proTeilnehmer,
    ueberSammellink: { bestellungen: linkBestellungen, gruppenanteil: cent(linkAnteil) },
  };
}

// ---------- Grundpreis (PAngV: je 1 kg bzw. 1 l) ----------

export function grundpreis(p: Pick<Produkt, "vk" | "grundpreis">): { betrag: number; einheit: "kg" | "l" } | null {
  const g = p.grundpreis;
  if (!g || "text" in g || !(g.menge > 0)) return null;
  return { betrag: cent((p.vk / g.menge) * 1000), einheit: g.einheit === "g" ? "kg" : "l" };
}

// Anzeige, z. B. „27,80 € / kg“; null, wenn das Produkt keinen Grundpreis braucht.
export function grundpreisText(p: Pick<Produkt, "vk" | "grundpreis">): string | null {
  if (p.grundpreis && "text" in p.grundpreis) return p.grundpreis.text;
  const g = grundpreis(p);
  return g ? `${euro(g.betrag)} / ${g.einheit}` : null;
}

// ---------- Gewinnrechner ----------

export type RechnerEingabe = {
  gruppengroesse: number;
  verkaeufeProPerson: number;
  produktIds: string[];
};

export type RechnerErgebnis = {
  artikelGesamt: number;
  durchschnittAnteil: number; // ungerundet
  erloes: number;
  erloesMarkt: number;
  mehrAlsMarkt: number;
  kuchenbasare: number; // ungerundet
  anteile: { name: string; anteil: number }[];
};

// Annahme: Die ausgewählten Produkte verkaufen sich gleich häufig,
// daher ist der gewichtete Durchschnitt hier das arithmetische Mittel der Anteile.
export function rechne(e: RechnerEingabe): RechnerErgebnis {
  const produkte = e.produktIds.map((id) => getProdukt(id)).filter((p): p is Produkt => !!p);
  const anteile = produkte.map((p) => ({ name: p.name, anteil: p.gruppenanteil }));
  const durchschnittAnteil = anteile.length
    ? anteile.reduce((s, a) => s + a.anteil, 0) / anteile.length
    : 0;
  const artikelGesamt = e.gruppengroesse * e.verkaeufeProPerson;
  const erloes = artikelGesamt * durchschnittAnteil;
  const erloesMarkt = artikelGesamt * MARKT_ANTEIL;
  return {
    artikelGesamt,
    durchschnittAnteil,
    erloes,
    erloesMarkt,
    mehrAlsMarkt: erloes - erloesMarkt,
    kuchenbasare: erloes / KUCHENBASAR_ERLOES,
    anteile,
  };
}

// ---------- Zeit ----------

export function restzeit(endIso: string, jetzt = Date.now()) {
  const ms = Math.max(0, new Date(endIso).getTime() - jetzt);
  return {
    abgelaufen: ms === 0,
    tage: Math.floor(ms / 86_400_000),
    stunden: Math.floor((ms % 86_400_000) / 3_600_000),
    minuten: Math.floor((ms % 3_600_000) / 60_000),
    sekunden: Math.floor((ms % 60_000) / 1000),
  };
}

// ---------- Kampagnenweg ----------

export type StufenStand = {
  stufe: WegStufe;
  index: number;
  erreicht: boolean;
  gewaehlt: Spur | null;
  erlaubt: Spur[]; // Spuren, die von der vorherigen Wahl aus erreichbar sind
  jetztWaehlbar: boolean; // erreicht, noch nicht gewählt, vorherige Stufe entschieden
};

export type WegStand = {
  kampagne: Kampagne;
  artikel: number;
  stufen: StufenStand[];
  zielErreicht: boolean;
  offeneWahl: StufenStand | null; // erste erreichte Stufe ohne Wahl
  naechsteSchwelle: { abArtikeln: number; fehlen: number; istZiel: boolean } | null;
  bonusKasse: number; // € in die Kasse der Gruppe (gewählte Geld-Belohnungen + Ziel)
  kostenUns: number; // was uns die gewählten Belohnungen kosten (inkl. Ziel und Platz 1)
  topVerkaeufer: { teilnehmerId: string; name: string; artikel: number } | null;
  topVerkaeuferEndgueltig: boolean;
  bonusTop: number;
};

const nachbar = (a: Spur, b: Spur) => Math.abs(SPUREN.indexOf(a) - SPUREN.indexOf(b)) <= 1;

// Gilt die Kampagne für diese Aktion? Maßgeblich ist das Startdatum der Aktion.
export function kampagneFuerAktion(aktion: Aktion, kampagnen: Kampagne[]): Kampagne | undefined {
  const start = new Date(aktion.startDatum).getTime();
  return kampagnen
    .filter((k) => k.aktiv && new Date(k.start).getTime() <= start && start <= new Date(k.ende).getTime())
    .sort((a, b) => b.start.localeCompare(a.start))[0];
}

export function wegStand(aktion: Aktion, k: AktionKennzahlen, kampagnen: Kampagne[]): WegStand | null {
  const kampagne = kampagneFuerAktion(aktion, kampagnen);
  if (!kampagne) return null;
  const wahl = aktion.wegWahl ?? {};
  const sortiert = [...kampagne.stufen].sort((a, b) => a.abArtikeln - b.abArtikeln);

  const stufen: StufenStand[] = [];
  sortiert.forEach((stufe, index) => {
    const vorher = stufen[index - 1];
    const erlaubt = index === 0 ? SPUREN : vorher?.gewaehlt ? SPUREN.filter((sp) => nachbar(sp, vorher.gewaehlt!)) : [];
    const gespeichert = wahl[String(stufe.abArtikeln)] ?? null;
    // Eine gespeicherte Wahl zählt nur, wenn sie (noch) regelkonform ist – z. B. nach Änderung der Kampagne.
    const gewaehlt = gespeichert && erlaubt.includes(gespeichert) ? gespeichert : null;
    const erreicht = k.artikel >= stufe.abArtikeln;
    stufen.push({ stufe, index, erreicht, gewaehlt, erlaubt, jetztWaehlbar: erreicht && !gewaehlt && erlaubt.length > 0 });
  });

  const zielErreicht = k.artikel >= kampagne.ziel.abArtikeln;
  const naechste = sortiert.find((st) => k.artikel < st.abArtikeln);
  const naechsteSchwelle = naechste
    ? { abArtikeln: naechste.abArtikeln, fehlen: naechste.abArtikeln - k.artikel, istZiel: false }
    : !zielErreicht
      ? { abArtikeln: kampagne.ziel.abArtikeln, fehlen: kampagne.ziel.abArtikeln - k.artikel, istZiel: true }
      : null;

  const gewaehlteBelohnungen = stufen.filter((st) => st.gewaehlt).map((st) => st.stufe.optionen[st.gewaehlt!]);
  const erster = k.proTeilnehmer.find((t) => t.teilnehmerId !== null && t.artikel > 0);
  const bonusTop = erster && kampagne.topVerkaeufer ? kampagne.topVerkaeufer.betrag : 0;

  return {
    kampagne,
    artikel: k.artikel,
    stufen,
    zielErreicht,
    offeneWahl: stufen.find((st) => st.jetztWaehlbar) ?? null,
    naechsteSchwelle,
    bonusKasse: gewaehlteBelohnungen.reduce((sum, b) => sum + b.bonusKasse, 0) + (zielErreicht ? kampagne.ziel.bonusKasse : 0),
    kostenUns: gewaehlteBelohnungen.reduce((sum, b) => sum + b.kosten, 0) + (zielErreicht ? kampagne.ziel.kosten : 0) + bonusTop,
    topVerkaeufer: erster ? { teilnehmerId: erster.teilnehmerId!, name: erster.name, artikel: erster.artikel } : null,
    topVerkaeuferEndgueltig: aktionPhase(aktion) !== "sammeln" && aktionPhase(aktion) !== "vorbereitung",
    bonusTop,
  };
}

// Budgetprüfung wie im Finanzplan (Tab „Stufen“): Belohnungen dürfen max. X % der Marge bis zum Ziel kosten.
export function kampagnenBudget(kampagne: Kampagne) {
  const margeBisZiel = kampagne.ziel.abArtikeln * kampagne.margeProArtikel;
  const budget = margeBisZiel * kampagne.budgetAnteil;
  const teuerster = kampagne.stufen.reduce((s, st) => s + Math.max(...SPUREN.map((sp) => st.optionen[sp].kosten)), 0) + kampagne.ziel.kosten;
  const guenstigster = kampagne.stufen.reduce((s, st) => s + Math.min(...SPUREN.map((sp) => st.optionen[sp].kosten)), 0) + kampagne.ziel.kosten;
  return { margeBisZiel, budget, teuerster, guenstigster, imBudget: teuerster <= budget };
}

// ---------- Ablauf ----------

// Abgeleitet aus Status und Datum – nie gespeichert.
export type AktionPhase = "vorbereitung" | "sammeln" | "lieferung" | "abgeschlossen";

export const PHASE_LABEL: Record<AktionPhase, string> = {
  vorbereitung: "Startet bald",
  sammeln: "Bestellungen sammeln",
  lieferung: "Bestellschluss – in Lieferung",
  abgeschlossen: "Abgeschlossen",
};

export const PHASE_TON: Record<AktionPhase, "warning" | "primary" | "money" | "neutral"> = {
  vorbereitung: "warning",
  sammeln: "primary",
  lieferung: "warning",
  abgeschlossen: "money",
};

export function aktionPhase(aktion: Pick<Aktion, "status" | "startDatum" | "endDatum">, jetzt = Date.now()): AktionPhase {
  if (aktion.status === "abgeschlossen") return "abgeschlossen";
  if (new Date(aktion.startDatum).getTime() > jetzt) return "vorbereitung";
  if (jetzt < new Date(aktion.endDatum).getTime()) return "sammeln";
  return "lieferung";
}

// Voraussichtliche Ankunft der Sammellieferung bei der Gruppe.
export function lieferDatum(aktion: Pick<Aktion, "endDatum">): string {
  return new Date(new Date(aktion.endDatum).getTime() + LIEFERZEIT_TAGE * 86_400_000).toISOString();
}
