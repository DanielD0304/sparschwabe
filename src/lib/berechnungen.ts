// Alle abgeleiteten Werte (Erlös, Provision, Stückzahlen) werden hier berechnet – nie gespeichert.
import { getProdukt, imKatalog, PRODUKTE } from "@/data/produkte";
import { SPUREN, type Aktion, type AktionStatus, type Bestellposition, type Bestellung, type Kampagne, type Produkt, type Spur, type WegStufe, type Zahlung } from "@/data/types";
import { BESTAETIGUNG_STUNDEN, ETAPPENBONUS, ETAPPENBONUS_AB, KUCHENBASAR_ERLOES, LIEFERZEIT_TAGE, MARKT_ANTEIL, STAFFEL_AB, STAFFEL_JE_ARTIKEL } from "./brand";
import { euro } from "./utils";

// Kaufmännisch auf Cent runden (halbe Cent vom Betrag weg); die kleine Zugabe gleicht Gleitkommafehler aus (1,005 → 1,01).
export const cent = (n: number) => (Math.sign(n) * Math.round(Math.abs(n) * 100 + 1e-6)) / 100 || 0;

export type BestellWerte = {
  artikel: number;
  umsatz: number; // Summe VK, zahlt der Besteller
  gruppenanteil: number; // bleibt bei der Gruppe
  plattform: number; // Rohertrag für uns vor Ware und Logistik
};

// ---------- Preise je Bestellposition ----------
// Eingefrorener Preis einer Position: der beim Speichern geschriebene Snapshot, für Altdaten der heutige Katalogwert.
// Alle Beträge bestehender Bestellungen laufen über diese Funktion. null = Produkt unbekannt (zählt nirgends).
export type PositionsPreis = { vk: number; gruppenanteil: number; mwstSatz: 7 | 19 };

export function positionsPreis(pos: Bestellposition): PositionsPreis | null {
  if (pos.vk !== undefined && pos.gruppenanteil !== undefined && pos.mwstSatz !== undefined) {
    return { vk: pos.vk, gruppenanteil: pos.gruppenanteil, mwstSatz: pos.mwstSatz };
  }
  const p = getProdukt(pos.produktId);
  return p ? { vk: p.vk, gruppenanteil: p.gruppenanteil, mwstSatz: p.mwstSatz } : null;
}

// Positionen mit Preis-Snapshot zum Speichern (nur auf dem Server; vom Client mitgeschickte Preise werden ignoriert).
// Produkte, die schon in der Bestellung waren, behalten ihren Preis – auch wenn sich die Menge ändert; neue Produkte
// bekommen den Katalogpreis von jetzt. Unbekannte Produkte bleiben ohne Snapshot (die Prüfung lehnt sie vorher ab).
export function mitPreisen(neu: Bestellposition[], bisher: Bestellposition[] = []): Bestellposition[] {
  return neu.map(({ produktId, menge }) => {
    const alt = bisher.find((p) => p.produktId === produktId);
    const preis = positionsPreis(alt ?? { produktId, menge });
    return preis ? { produktId, menge, ...preis } : { produktId, menge };
  });
}

// Gleiche Produkte und Mengen? Preise und Reihenfolge der Schlüssel (jsonb sortiert sie um) spielen keine Rolle.
export function gleichePositionen(a: Bestellposition[], b: Bestellposition[]): boolean {
  const schluessel = (p: Bestellposition[]) => JSON.stringify([...p].sort((x, y) => x.produktId.localeCompare(y.produktId)).map((x) => [x.produktId, x.menge]));
  return schluessel(a) === schluessel(b);
}

// Hat jede Position einen vollständigen Snapshot? (Backfill-Prüfung)
export const preiseEingefroren = (positionen: Bestellposition[]) =>
  positionen.every((p) => p.vk !== undefined && p.gruppenanteil !== undefined && p.mwstSatz !== undefined);

export function bestellWerte(b: Pick<Bestellung, "positionen">): BestellWerte {
  let artikel = 0;
  let umsatz = 0;
  let gruppenanteil = 0;
  for (const pos of b.positionen) {
    const p = positionsPreis(pos);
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
  proProdukt: { produkt: Produkt; menge: number; umsatz: number; gruppenanteil: number }[];
  proTeilnehmer: { teilnehmerId: string | null; name: string; artikel: number; gruppenanteil: number }[];
  ueberSammellink: { bestellungen: number; umsatz: number; gruppenanteil: number };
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
  const produktMengen = new Map<string, { menge: number; umsatz: number; gruppenanteil: number }>();
  const teilnehmerWerte = new Map<string | null, { artikel: number; gruppenanteil: number }>();
  let linkBestellungen = 0;
  let linkAnteil = 0;
  let linkUmsatz = 0;

  for (const b of bestellungen) {
    const w = bestellWerte(b);
    summe.artikel += w.artikel;
    summe.umsatz += w.umsatz;
    summe.gruppenanteil += w.gruppenanteil;
    summe.plattform += w.plattform;
    for (const pos of b.positionen) {
      const preis = positionsPreis(pos);
      if (!preis) continue;
      const m = produktMengen.get(pos.produktId) ?? { menge: 0, umsatz: 0, gruppenanteil: 0 };
      m.menge += pos.menge;
      m.umsatz += preis.vk * pos.menge;
      m.gruppenanteil += preis.gruppenanteil * pos.menge;
      produktMengen.set(pos.produktId, m);
    }
    const t = teilnehmerWerte.get(b.teilnehmerId) ?? { artikel: 0, gruppenanteil: 0 };
    t.artikel += w.artikel;
    t.gruppenanteil += w.gruppenanteil;
    teilnehmerWerte.set(b.teilnehmerId, t);
    if (b.quelle === "sammellink") {
      linkBestellungen++;
      linkAnteil += w.gruppenanteil;
      linkUmsatz += w.umsatz;
    }
  }

  // Katalogprodukte immer, ausgelaufene nur, wenn sie in dieser Aktion bestellt wurden.
  const proProdukt = PRODUKTE.filter((produkt) => imKatalog(produkt) || produktMengen.has(produkt.id)).map((produkt) => {
      const m = produktMengen.get(produkt.id);
      return { produkt, menge: m?.menge ?? 0, umsatz: cent(m?.umsatz ?? 0), gruppenanteil: cent(m?.gruppenanteil ?? 0) };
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
    ueberSammellink: { bestellungen: linkBestellungen, umsatz: cent(linkUmsatz), gruppenanteil: cent(linkAnteil) },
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
    topVerkaeuferEndgueltig: ["lieferung", "abgeschlossen", "storniert"].includes(aktionPhase(aktion)),
    bonusTop,
  };
}

// ---------- Mengenbonus ----------
// Gilt für alle Aktionen ohne laufende Kampagne: ab ETAPPENBONUS_AB Artikeln einmalig ETAPPENBONUS, für jeden Artikel über
// STAFFEL_AB zusätzlich STAFFEL_JE_ARTIKEL (nicht rückwirkend). Läuft für eine Aktion eine Kampagne, gilt nur der Kampagnenweg.

export type MengenBonus = { etappe: number; staffelArtikel: number; staffel: number; summe: number };

export function mengenBonus(artikel: number): MengenBonus {
  const etappe = artikel >= ETAPPENBONUS_AB ? ETAPPENBONUS : 0;
  const staffelArtikel = Math.max(0, artikel - STAFFEL_AB);
  const staffel = cent(staffelArtikel * STAFFEL_JE_ARTIKEL);
  return { etappe, staffelArtikel, staffel, summe: cent(etappe + staffel) };
}

// Was uns die Belohnungen einer Aktion kosten: Kampagnenweg (falls eine Kampagne gilt), sonst der Mengenbonus.
export function belohnungsKosten(weg: Pick<WegStand, "kostenUns"> | null, artikel: number): number {
  return weg ? weg.kostenUns : mengenBonus(artikel).summe;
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

// Tatsächlicher Status: Was das Team setzt, gilt; „vorbereitung“, „laufend“ und „bestellschluss“ ergeben sich aus dem Datum.
// Bestellschluss wird so automatisch erreicht – ohne Cron und ohne gespeicherten Zwischenstand.
export function aktionStatus(aktion: Pick<Aktion, "status" | "startDatum" | "endDatum">, jetzt = Date.now()): AktionStatus {
  if (aktion.status !== "vorbereitung" && aktion.status !== "laufend") return aktion.status;
  if (new Date(aktion.startDatum).getTime() > jetzt) return "vorbereitung";
  return jetzt < new Date(aktion.endDatum).getTime() ? "laufend" : "bestellschluss";
}

// Erlaubte Wechsel, ausgehend vom tatsächlichen Status. Ein Schritt zurück ist zum Korrigieren möglich.
// „laufend“ als Ziel heißt „fortsetzen“: gespeichert wird „laufend“, das Datum entscheidet dann über Vorbereitung/Bestellschluss.
// „bestellschluss“ als Ziel gibt es nur als Korrektur von „eingekauft“; Verlängern läuft über bestellschlussVerlaengern.
export const STATUS_UEBERGAENGE: Record<AktionStatus, readonly AktionStatus[]> = {
  vorbereitung: ["pausiert", "storniert"],
  laufend: ["pausiert", "storniert"],
  bestellschluss: ["eingekauft", "pausiert", "storniert"],
  pausiert: ["laufend", "storniert"],
  eingekauft: ["geliefert", "bestellschluss"],
  geliefert: ["bezahlt", "eingekauft"],
  bezahlt: ["abgeschlossen", "geliefert"],
  abgeschlossen: ["bezahlt"],
  storniert: [],
};

export const statusUebergangErlaubt = (von: AktionStatus, nach: AktionStatus) => STATUS_UEBERGAENGE[von].includes(nach);

export const STATUS_LABEL: Record<AktionStatus, string> = {
  vorbereitung: "Startet bald",
  laufend: "Bestellungen sammeln",
  bestellschluss: "Bestellschluss",
  eingekauft: "Eingekauft",
  geliefert: "Geliefert",
  bezahlt: "Bezahlt",
  abgeschlossen: "Abgeschlossen",
  storniert: "Storniert",
  pausiert: "Pausiert",
};

export const STATUS_TON: Record<AktionStatus, "warning" | "primary" | "money" | "neutral" | "danger"> = {
  vorbereitung: "warning",
  laufend: "primary",
  bestellschluss: "warning",
  eingekauft: "warning",
  geliefert: "money",
  bezahlt: "money",
  abgeschlossen: "neutral",
  storniert: "danger",
  pausiert: "danger",
};

// Bestellschluss einmalig verlängern: höchstens so viele Tage, nur solange noch nicht eingekauft ist.
export const VERLAENGERUNG_MAX_TAGE = 7;

export function verlaengerbar(aktion: Pick<Aktion, "status" | "startDatum" | "endDatum" | "verlaengertAm">, jetzt = Date.now()): boolean {
  const s = aktionStatus(aktion, jetzt);
  return !aktion.verlaengertAm && (s === "laufend" || s === "bestellschluss");
}

// Grober Abschnitt für die Seiten (abgeleitet aus dem Status, nie gespeichert). Bestellungen gibt es nur in „sammeln“.
// „lieferung“ = nach Bestellschluss bis zur Abrechnung (bestellschluss, eingekauft, geliefert, bezahlt).
export type AktionPhase = "vorbereitung" | "sammeln" | "pausiert" | "lieferung" | "abgeschlossen" | "storniert";

const PHASE_JE_STATUS: Record<AktionStatus, AktionPhase> = {
  vorbereitung: "vorbereitung",
  laufend: "sammeln",
  pausiert: "pausiert",
  bestellschluss: "lieferung",
  eingekauft: "lieferung",
  geliefert: "lieferung",
  bezahlt: "lieferung",
  abgeschlossen: "abgeschlossen",
  storniert: "storniert",
};

export function aktionPhase(aktion: Pick<Aktion, "status" | "startDatum" | "endDatum">, jetzt = Date.now()): AktionPhase {
  return PHASE_JE_STATUS[aktionStatus(aktion, jetzt)];
}

// Liefertermin: vom Team gesetzt, sonst geschätzt (Bestellschluss + Lieferzeit). Mittags UTC, damit das Datum überall gleich bleibt.
export function lieferDatum(aktion: Pick<Aktion, "endDatum" | "liefertermin">): string {
  if (aktion.liefertermin) return `${aktion.liefertermin}T12:00:00.000Z`;
  return new Date(new Date(aktion.endDatum).getTime() + LIEFERZEIT_TAGE * 86_400_000).toISOString();
}

// ---------- Einkauf und Packen (Paket 11) ----------
// Grundlage sind nur bestätigte, nicht stornierte Bestellungen (bestellungZaehlt). Produkte in Sortimentsreihenfolge.

export type MengenZeile = { produkt: Produkt; menge: number };

const PRODUKT_RANG = new Map(PRODUKTE.map((p, i) => [p.id, i]));

function mengenZeilen(mengen: Map<string, number>): MengenZeile[] {
  return [...mengen]
    .map(([id, menge]) => ({ produkt: getProdukt(id), menge }))
    .filter((z): z is MengenZeile => !!z.produkt && z.menge > 0)
    .sort((a, b) => (PRODUKT_RANG.get(a.produkt.id) ?? 0) - (PRODUKT_RANG.get(b.produkt.id) ?? 0));
}

function mengenAddieren(ziel: Map<string, number>, positionen: Bestellung["positionen"]) {
  for (const pos of positionen) if (getProdukt(pos.produktId)) ziel.set(pos.produktId, (ziel.get(pos.produktId) ?? 0) + pos.menge);
}

const artikelSumme = (zeilen: MengenZeile[]) => zeilen.reduce((s, z) => s + z.menge, 0);

export type PackBestellung = { id: string; besteller: string; positionen: MengenZeile[]; artikel: number; betrag: number };

// Eine Tüte: ein Teilnehmer bzw. (teilnehmerId null) alle Sammel-Link-Bestellungen ohne Zuordnung.
export type PackBlock = { teilnehmerId: string | null; name: string; positionen: MengenZeile[]; artikel: number; bestellungen: PackBestellung[] };

export type Packliste = {
  teilnehmer: PackBlock[]; // nur Teilnehmende mit Bestellungen, nach Namen sortiert
  ohneZuordnung: PackBlock | null; // übergibt die Kontaktperson
  summe: MengenZeile[];
  artikel: number;
};

export const OHNE_ZUORDNUNG = "Ohne Zuordnung (Sammel-Link)";

export function packliste(aktion: Pick<Aktion, "code" | "teilnehmer">, alleBestellungen: Bestellung[]): Packliste {
  const bekannt = new Map(aktion.teilnehmer.map((t) => [t.id, t.name]));
  const gruppen = new Map<string | null, Bestellung[]>();
  for (const b of alleBestellungen) {
    if (b.aktionCode !== aktion.code || !bestellungZaehlt(b)) continue;
    const id = b.teilnehmerId && bekannt.has(b.teilnehmerId) ? b.teilnehmerId : null;
    gruppen.set(id, [...(gruppen.get(id) ?? []), b]);
  }
  const block = (id: string | null, liste: Bestellung[]): PackBlock => {
    const mengen = new Map<string, number>();
    const bestellungen = liste.map((b) => {
      mengenAddieren(mengen, b.positionen);
      const einzeln = new Map<string, number>();
      mengenAddieren(einzeln, b.positionen);
      const positionen = mengenZeilen(einzeln);
      return { id: b.id, besteller: b.besteller.name, positionen, artikel: artikelSumme(positionen), betrag: bestellWerte(b).umsatz };
    });
    const positionen = mengenZeilen(mengen);
    return { teilnehmerId: id, name: id ? bekannt.get(id)! : OHNE_ZUORDNUNG, positionen, artikel: artikelSumme(positionen), bestellungen };
  };
  const teilnehmer = [...gruppen]
    .filter(([id]) => id !== null)
    .map(([id, liste]) => block(id, liste))
    .filter((b) => b.artikel > 0)
    .sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true }));
  const ohne = gruppen.has(null) ? block(null, gruppen.get(null)!) : null;
  const ohneZuordnung = ohne && ohne.artikel > 0 ? ohne : null;

  const summe = new Map<string, number>();
  for (const b of [...teilnehmer, ...(ohneZuordnung ? [ohneZuordnung] : [])]) for (const z of b.positionen) summe.set(z.produkt.id, (summe.get(z.produkt.id) ?? 0) + z.menge);
  const summeZeilen = mengenZeilen(summe);
  return { teilnehmer, ohneZuordnung, summe: summeZeilen, artikel: artikelSumme(summeZeilen) };
}

// ---------- Übergabe nach der Lieferung (Paket 13) ----------
// Die Kontaktperson hakt je Bestellung „übergeben“ und „kassiert“ ab. Gruppiert wie die Packliste (eine Tüte je Teilnehmer).
// Beträge sind die Bestellsummen (bestellWerte.umsatz) – zusammen genau der Umsatz aus aktionKennzahlen.

// Ab Lieferung sichtbar; danach bis zum Abschluss (und darüber hinaus bis zur Anonymisierung) abhakbar.
export const UEBERGABE_STATUS: readonly AktionStatus[] = ["geliefert", "bezahlt", "abgeschlossen"];

export function uebergabeMoeglich(aktion: Pick<Aktion, "status" | "startDatum" | "endDatum" | "anonymisiertAm">, jetzt = Date.now()): boolean {
  return UEBERGABE_STATUS.includes(aktionStatus(aktion, jetzt)) && !aktion.anonymisiertAm;
}

export type UebergabeFeld = "uebergeben" | "kassiert";

export type UebergabeBestellung = {
  id: string;
  besteller: string;
  positionen: { produktId: string; name: string; menge: number }[];
  artikel: number;
  betrag: number;
  uebergebenAm: string | null;
  kassiertAm: string | null;
};

export type UebergabeSummen = {
  zuKassieren: number;
  kassiert: number;
  offen: number;
  anzahl: number; // Bestellungen
  offeneUebergaben: number;
};

export type UebergabeBlock = UebergabeSummen & { teilnehmerId: string | null; name: string; bestellungen: UebergabeBestellung[] };

export type Uebergabeliste = { bloecke: UebergabeBlock[]; summen: UebergabeSummen };

// Erledigt = übergeben und kassiert. Für den Filter „offen“.
export const uebergabeErledigt = (b: Pick<UebergabeBestellung, "uebergebenAm" | "kassiertAm">) => !!b.uebergebenAm && !!b.kassiertAm;

function uebergabeSummen(liste: UebergabeBestellung[]): UebergabeSummen {
  const zuKassieren = cent(liste.reduce((s, b) => s + b.betrag, 0));
  const kassiert = cent(liste.reduce((s, b) => s + (b.kassiertAm ? b.betrag : 0), 0));
  return {
    zuKassieren,
    kassiert,
    offen: cent(zuKassieren - kassiert),
    anzahl: liste.length,
    offeneUebergaben: liste.filter((b) => !b.uebergebenAm).length,
  };
}

// Teilnehmende nach Namen, „Ohne Zuordnung (Sammel-Link)“ zuletzt – die übergibt die Kontaktperson selbst.
export function uebergabeliste(aktion: Pick<Aktion, "code" | "teilnehmer">, alleBestellungen: Bestellung[]): Uebergabeliste {
  const original = new Map(alleBestellungen.map((b) => [b.id, b]));
  const pack = packliste(aktion, alleBestellungen);
  const bloecke = [...pack.teilnehmer, ...(pack.ohneZuordnung ? [pack.ohneZuordnung] : [])].map((block): UebergabeBlock => {
    const bestellungen = block.bestellungen.map((b): UebergabeBestellung => {
      const o = original.get(b.id);
      return {
        id: b.id,
        besteller: b.besteller,
        positionen: b.positionen.map((z) => ({ produktId: z.produkt.id, name: z.produkt.name, menge: z.menge })),
        artikel: b.artikel,
        betrag: b.betrag,
        uebergebenAm: o?.uebergebenAm ?? null,
        kassiertAm: o?.kassiertAm ?? null,
      };
    });
    return { teilnehmerId: block.teilnehmerId, name: block.name, bestellungen, ...uebergabeSummen(bestellungen) };
  });
  return { bloecke, summen: uebergabeSummen(bloecke.flatMap((b) => b.bestellungen)) };
}

export type EinkaufsZeile = { produkt: Produkt; jeAktion: Record<string, number>; menge: number };

export type Einkaufsliste = {
  aktionen: { code: string; gruppenname: string; artikel: number }[];
  zeilen: EinkaufsZeile[]; // nur Produkte mit Menge > 0
  artikel: number;
};

// Sammel-Einkaufsliste über mehrere Aktionen: Summe je Produkt, aufgeteilt nach Aktion.
// Rechnet bewusst direkt aus den Bestellungen (nicht aus der Packliste) – der Test prüft, dass beides übereinstimmt.
export function einkaufsliste(auswahl: { aktion: Pick<Aktion, "code" | "gruppenname">; bestellungen: Bestellung[] }[]): Einkaufsliste {
  const gesamt = new Map<string, number>();
  const jeAktion = new Map<string, Map<string, number>>();
  const aktionen = auswahl.map(({ aktion, bestellungen }) => {
    const mengen = new Map<string, number>();
    for (const b of bestellungen) if (b.aktionCode === aktion.code && bestellungZaehlt(b)) mengenAddieren(mengen, b.positionen);
    jeAktion.set(aktion.code, mengen);
    for (const [id, m] of mengen) gesamt.set(id, (gesamt.get(id) ?? 0) + m);
    return { code: aktion.code, gruppenname: aktion.gruppenname, artikel: [...mengen.values()].reduce((s, m) => s + m, 0) };
  });
  const zeilen = mengenZeilen(gesamt).map(({ produkt, menge }) => ({
    produkt,
    menge,
    jeAktion: Object.fromEntries(aktionen.map((a) => [a.code, jeAktion.get(a.code)!.get(produkt.id) ?? 0])),
  }));
  return { aktionen, zeilen, artikel: artikelSumme(zeilen) };
}

// Kandidaten für den Einkauf: Bestellschluss erreicht, noch nicht eingekauft (optional auch schon eingekaufte, z. B. zum Nachdrucken).
// Zeitraum bezieht sich auf das Datum des Bestellschlusses (YYYY-MM-DD, jeweils einschließlich, Ortszeit Berlin).
export function fuerEinkauf(
  aktion: Pick<Aktion, "status" | "startDatum" | "endDatum">,
  filter: { von?: string; bis?: string; mitEingekauft?: boolean } = {},
  jetzt = Date.now(),
): boolean {
  const s = aktionStatus(aktion, jetzt);
  if (s !== "bestellschluss" && !(filter.mitEingekauft && s === "eingekauft")) return false;
  const tag = berlinTag(new Date(aktion.endDatum).getTime());
  return (!filter.von || tag >= filter.von) && (!filter.bis || tag <= filter.bis);
}

// Kalendertag (YYYY-MM-DD) in Deutschland – für Rechnungsdatum, Fälligkeit und Zeiträume.
export const berlinTag = (ms = Date.now()) => new Date(ms).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });

// ---------- Rechnung an die Gruppe (Paket 12) ----------
// Eine Berechnung für alles: Rechnung (PDF), Abrechnung im Dashboard, offene Beträge im internen Bereich.
// Wir berechnen der Gruppe je Artikel Verkaufspreis minus Gruppenanteil (brutto); den Rest behält die Gruppe.

export type RechnungsPosition = {
  produktId: string;
  name: string;
  menge: number;
  vk: number; // Verkaufspreis brutto
  gruppenanteil: number; // je Stück, bleibt bei der Gruppe
  einzelpreis: number; // vk − gruppenanteil, brutto
  mwstSatz: 7 | 19;
  betrag: number; // einzelpreis × menge, brutto
};
export type SteuerZeile = { satz: 7 | 19; brutto: number; netto: number; steuer: number };
export type Gutschrift = { titel: string; betrag: number }; // Betrag positiv, wird abgezogen

export type RechnungsBerechnung = {
  positionen: RechnungsPosition[]; // Sortimentsreihenfolge, nur bestellte Produkte (auch solche außerhalb des Katalogs)
  steuern: SteuerZeile[]; // je Steuersatz; leer bei Kleinunternehmerregelung
  summeBrutto: number;
  summeNetto: number;
  summeSteuer: number;
  gutschriften: Gutschrift[]; // Geld-Boni vom Kampagnenweg bzw. Mengenbonus; Sachleistungen erscheinen hier nicht
  rechnungsbetrag: number; // zu zahlen: summeBrutto − Gutschriften, nie unter 0
  kleinunternehmer: boolean;
  // zur Information (nicht Teil der Rechnungssumme)
  artikel: number;
  umsatzGruppe: number; // was die Bestellenden insgesamt bezahlen
  gruppenanteil: number; // was davon bei der Gruppe bleibt
};

// Basis: bestätigte, nicht stornierte Bestellungen der Aktion. Gerundet wird je Steuersatz auf Cent, nicht je Position:
// Positionsbeträge sind brutto und centgenau, Netto und Steuer ergeben sich erst aus der Summe je Satz.
// Die Gutschrift mindert den Zahlbetrag, nicht die Steuer (Verrechnung des Bonus mit der Rechnung).
export function rechnungFuerAktion(aktion: Aktion, bestellungen: Bestellung[], kampagnen: Kampagne[], optionen: { kleinunternehmer?: boolean } = {}): RechnungsBerechnung {
  const k = aktionKennzahlen(aktion, bestellungen);
  const weg = wegStand(aktion, k, kampagnen);
  // Eine Zeile je Produkt und eingefrorenem Preis: Hat sich ein Preis während der Aktion geändert, stehen alter und neuer
  // Preis in getrennten Zeilen. Sortimentsreihenfolge, bei gleichem Produkt nach Preis.
  const zeilen = new Map<string, { produkt: Produkt; preis: PositionsPreis; menge: number }>();
  for (const b of bestellungen) {
    if (b.aktionCode !== aktion.code || !bestellungZaehlt(b)) continue;
    for (const pos of b.positionen) {
      const produkt = getProdukt(pos.produktId);
      const preis = positionsPreis(pos);
      if (!produkt || !preis) continue;
      const schluessel = JSON.stringify([pos.produktId, preis.vk, preis.gruppenanteil, preis.mwstSatz]);
      const z = zeilen.get(schluessel) ?? { produkt, preis, menge: 0 };
      z.menge += pos.menge;
      zeilen.set(schluessel, z);
    }
  }
  const positionen: RechnungsPosition[] = [...zeilen.values()]
    .filter((z) => z.menge > 0)
    .sort((a, b) => (PRODUKT_RANG.get(a.produkt.id) ?? 0) - (PRODUKT_RANG.get(b.produkt.id) ?? 0) || a.preis.vk - b.preis.vk)
    .map(({ produkt: p, preis, menge }) => {
      const einzelpreis = cent(preis.vk - preis.gruppenanteil);
      return { produktId: p.id, name: p.name, menge, vk: preis.vk, gruppenanteil: preis.gruppenanteil, einzelpreis, mwstSatz: preis.mwstSatz, betrag: cent(einzelpreis * menge) };
    });

  const kleinunternehmer = !!optionen.kleinunternehmer;
  const saetze = [...new Set(positionen.map((p) => p.mwstSatz))].sort((a, b) => a - b);
  const steuern: SteuerZeile[] = kleinunternehmer
    ? []
    : saetze.map((satz) => {
        const brutto = cent(positionen.filter((p) => p.mwstSatz === satz).reduce((s, p) => s + p.betrag, 0));
        const netto = cent(brutto / (1 + satz / 100));
        return { satz, brutto, netto, steuer: cent(brutto - netto) };
      });
  const summeBrutto = cent(positionen.reduce((s, p) => s + p.betrag, 0));
  const summeSteuer = cent(steuern.reduce((s, z) => s + z.steuer, 0));

  const gutschriften: Gutschrift[] = [];
  if (weg) {
    if (weg.bonusKasse > 0) gutschriften.push({ titel: "Gutschrift Kampagnenweg: Bonus für eure Kasse", betrag: cent(weg.bonusKasse) });
    if (weg.bonusTop > 0) gutschriften.push({ titel: "Gutschrift Kampagnenweg: Extra für Platz 1", betrag: cent(weg.bonusTop) });
  } else {
    const mb = mengenBonus(k.artikel);
    if (mb.etappe > 0) gutschriften.push({ titel: `Gutschrift Bonus ab ${ETAPPENBONUS_AB} Artikeln`, betrag: mb.etappe });
    if (mb.staffel > 0) gutschriften.push({ titel: `Gutschrift Mengenbonus: ${mb.staffelArtikel} Artikel über ${STAFFEL_AB} × ${euro(STAFFEL_JE_ARTIKEL)}`, betrag: mb.staffel });
  }
  const abzug = gutschriften.reduce((s, g) => s + g.betrag, 0);

  return {
    positionen,
    steuern,
    summeBrutto,
    summeNetto: cent(summeBrutto - summeSteuer),
    summeSteuer,
    gutschriften,
    rechnungsbetrag: cent(Math.max(0, summeBrutto - abzug)),
    kleinunternehmer,
    artikel: k.artikel,
    umsatzGruppe: k.umsatz,
    gruppenanteil: k.gruppenanteil,
  };
}

// Fälligkeit: Rechnungsdatum (YYYY-MM-DD) plus Zahlungsziel in Tagen.
export function faelligkeit(rechnungsdatum: string, tage: number): string {
  return new Date(Date.parse(`${rechnungsdatum}T12:00:00Z`) + tage * 86_400_000).toISOString().slice(0, 10);
}

export type ZahlungsStand = {
  betrag: number; // Rechnungsbetrag (vorläufig oder laut gestellter Rechnung)
  bezahlt: number; // Summe der vermerkten Zahlungen
  offen: number;
  gedeckt: boolean; // Zahlungen decken den Betrag → Vorschlag: Status „bezahlt“
  ueberfaellig: boolean;
};

// Offener Betrag: Rechnungsbetrag minus Zahlungen. Nach „bezahlt“ (vom Team bestätigt) und bei Storno ist nichts mehr offen.
export function zahlungsStand(
  aktion: Pick<Aktion, "status" | "startDatum" | "endDatum">,
  betrag: number,
  zahlungen: Pick<Zahlung, "betrag">[],
  faelligAm: string | null,
  jetzt = Date.now(),
): ZahlungsStand {
  const s = aktionStatus(aktion, jetzt);
  const bezahlt = cent(zahlungen.reduce((sum, z) => sum + z.betrag, 0));
  const offen = s === "bezahlt" || s === "abgeschlossen" || s === "storniert" ? 0 : cent(Math.max(0, betrag - bezahlt));
  return { betrag, bezahlt, offen, gedeckt: bezahlt >= betrag, ueberfaellig: offen > 0 && !!faelligAm && berlinTag(jetzt) > faelligAm };
}
