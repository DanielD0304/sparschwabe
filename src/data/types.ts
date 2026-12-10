import type { AnfrageArt, AnfrageDaten, AnfrageStatus } from "@/lib/anfragen";

export type AktionTyp = "verein" | "schulklasse" | "abschlussjahrgang";
// Ablauf einer Aktion (Paket 10). Gespeichert wird, was das Team setzt; „vorbereitung“, „laufend“ und „bestellschluss“
// ergeben sich aus Start- und Enddatum (siehe aktionStatus in src/lib/berechnungen.ts). Erlaubte Wechsel: STATUS_UEBERGAENGE.
export const AKTION_STATUS = [
  "vorbereitung",
  "laufend",
  "bestellschluss",
  "eingekauft",
  "geliefert",
  "bezahlt",
  "abgeschlossen",
  "storniert",
  "pausiert",
] as const;
export type AktionStatus = (typeof AKTION_STATUS)[number];

// Absprachen mit der Kontaktperson (Paket 10). Nur im internen Bereich sichtbar.
export const NOTIZ_TYPEN = ["anruf", "mail", "absprache", "sonstiges"] as const;
export type NotizTyp = (typeof NOTIZ_TYPEN)[number];
export const NOTIZ_TYP_LABEL: Record<NotizTyp, string> = { anruf: "Anruf", mail: "Mail", absprache: "Absprache", sonstiges: "Sonstiges" };
export type AktionNotiz = { id: string; typ: NotizTyp; text: string; zeitpunkt: string; autorName: string };

// „schluessel“ steht im persönlichen Bestell-Link (/s/CODE?t=…) und geht nur an Dashboard und Admin, nie an öffentliche Seiten.
export type Teilnehmer = { id: string; name: string; schluessel: string };

export type Aktion = {
  code: string; // 6-stellig, URL-tauglich, z. B. "TSV7K2"
  gruppenname: string;
  typ: AktionTyp;
  plz: string;
  projekt: string;
  zielbetrag: number;
  teilnehmerGeplant?: number; // Schätzung beim Anlegen (für die Hochrechnung)
  teilnehmer: Teilnehmer[]; // tragen sich selbst über den Mitmachen-Link ein (alle Produkte sind immer bestellbar)
  wegWahl?: Record<string, Spur>; // Kampagnenweg: gewählte Spur je Stufe (Schlüssel = abArtikeln)
  status: AktionStatus;
  startDatum: string; // ISO
  endDatum: string; // ISO
  kontakt: { name: string; email: string; telefon: string };
  // Bestätigungen beim Anlegen (ISO-Zeitpunkt); fehlen bei Aktionen von vor Paket 06
  volljaehrigBestaetigtAm?: string | null;
  schulleitungBestaetigtAm?: string | null;
  // Löschkonzept (Paket 08): ab Abschluss läuft die Löschfrist, danach sind Kontakt-, Besteller- und Teilnehmernamen anonymisiert
  abgeschlossenAm?: string | null;
  anonymisiertAm?: string | null;
  // Paket 10: zuständiges Teammitglied, Liefertermin (YYYY-MM-DD, vom Team gesetzt), einmalige Verlängerung des Bestellschlusses
  ansprechpartnerId?: string | null;
  liefertermin?: string | null;
  verlaengertAm?: string | null;
  // Paket 11: Lieferadresse der Kontaktperson (beim Anlegen optional, vor Bestellschluss Pflicht). Nie öffentlich.
  lieferadresse?: Lieferadresse | null;
  // Paket 12: abweichender Rechnungsempfänger. Ohne Angabe geht die Rechnung an Gruppenname, Kontaktperson und Lieferadresse.
  rechnungsempfaenger?: Rechnungsempfaenger | null;
  // Paket 14: Start-Assistent – von der Kontaktperson abgehakte Schritte (Schritt → ISO-Zeitpunkt)
  startHaken?: StartHaken;
  // Empfehlungsprogramm: werbende Person, deren Code beim Anlegen angegeben wurde (nur intern, nie öffentlich)
  werbendeId?: string | null;
};

// ---------- Start-Assistent (Paket 14) ----------
// Reihenfolge = Anzeige im Dashboard. Welche Schritte sich selbst abhaken, steht in src/lib/startAssistent.ts.
export const START_SCHRITTE = ["team", "mitmachen", "ersteBestellung", "sammellink", "lieferadresse"] as const;
export type StartSchritt = (typeof START_SCHRITTE)[number];
export type StartHaken = Partial<Record<StartSchritt, string>>;

// Empfänger ist immer die Kontaktperson (kontakt.name); „zusatz“ z. B. „c/o Vereinsheim“ oder „Hinterhaus“ (optional).
export type Lieferadresse = { strasse: string; zusatz: string; plz: string; ort: string };

// ---------- Rechnung und Zahlung (Paket 12) ----------

// „name“ = Gruppe bzw. Verein, „ansprechperson“ optional (z. B. Kassenwart:in).
export type Rechnungsempfaenger = { name: string; ansprechperson: string; adresse: Lieferadresse };

export const ZAHLUNGS_ARTEN = ["ueberweisung", "bar"] as const;
export type ZahlungsArt = (typeof ZAHLUNGS_ARTEN)[number];
export const ZAHLUNGS_ART_LABEL: Record<ZahlungsArt, string> = { ueberweisung: "Überweisung", bar: "Bar" };

// Zahlungseingang, vom Team vermerkt. Teilzahlungen = mehrere Einträge. Bezahlt wird nie über die Website.
export type Zahlung = { id: string; betrag: number; datum: string; art: ZahlungsArt; notiz: string; erfasstVon: string; erstellt: string };

// „entwurf“ hat noch keine Nummer und kein Datum; „gestellt“ wird nie mehr geändert. Korrektur: stornieren (erzeugt eine
// Stornorechnung mit eigener Nummer) und eine neue Rechnung erstellen.
export type RechnungStatus = "entwurf" | "gestellt" | "storniert";
export type RechnungArt = "rechnung" | "storno";

// Preis-Snapshot (vk, gruppenanteil, mwstSatz): schreibt der Server beim Speichern, damit spätere Preisänderungen in
// src/data/produkte.ts bestehende Bestellungen nicht rückwirkend ändern. Fehlt er (Altdaten), gilt der Katalogwert.
// Lesen immer über positionsPreis() in src/lib/berechnungen.ts.
export type Bestellposition = { produktId: string; menge: number; vk?: number; gruppenanteil?: number; mwstSatz?: 7 | 19 };

// Nur „bestaetigt“ zählt in Kennzahlen, Packliste und Rechnung (siehe bestellungZaehlt in src/lib/berechnungen.ts).
export type BestellStatus = "unbestaetigt" | "bestaetigt" | "storniert";

// Änderungsprotokoll je Bestellung: Bestellende ändern oder stornieren selbst über ihren Link (Paket 04),
// die Kontaktperson bearbeitet, storniert oder bestätigt im Dashboard (Paket 05).
export type BestellAenderung = {
  zeitpunkt: string; // ISO
  art: "geaendert" | "storniert" | "bestaetigt";
  von?: "bestellende" | "kontaktperson"; // fehlt bei Einträgen aus Paket 04 = bestellende
  vorher: Bestellposition[];
  nachher: Bestellposition[] | null; // null bei Storno
  verkauftVon?: { vorher: string | null; nachher: string | null }; // Teilnehmer-IDs, nur wenn die Zuordnung geändert wurde
  kundeGeaendert?: boolean; // Name/E-Mail einer Haustür-Bestellung korrigiert (alte Werte werden nicht gespeichert)
};

export type Bestellung = {
  id: string;
  aktionCode: string;
  teilnehmerId: string | null; // null = direkt über den Sammel-Link
  besteller: { name: string; email: string };
  positionen: Bestellposition[];
  quelle: "haustuer" | "sammellink";
  datum: string; // ISO
  status: BestellStatus;
  bestaetigtAm: string | null; // ISO
  aenderungen: BestellAenderung[];
  // Paket 13: Übergabeliste nach der Lieferung (ISO-Zeitpunkt, null = offen). Setzt nur die Kontaktperson.
  uebergebenAm: string | null;
  kassiertAm: string | null;
};

// Die ersten fünf sind das aktuelle Sortiment; die übrigen gehören zu Produkten, die nicht mehr im Katalog sind.
export type Kategorie = "Honig" | "Kaffee" | "Seifen" | "Pflanzen" | "Non-Food" | "Textil" | "Küche" | "Zuhause" | "Bad" | "Unterwegs" | "Papeterie";

export type ProduktIcon =
  | "socken"
  | "gewuerz"
  | "kerze"
  | "tuch"
  | "seife"
  | "honig"
  | "schokolade"
  | "flasche"
  | "karten"
  | "kaffee"
  | "pflanze"
  | "blume"
  | "schlappen";

// Warenart bestimmt die Pflichtangaben (siehe PFLICHTFELDER in src/data/produktPruefung.ts).
// Unabhängig von der Kategorie: Geschirrtücher stehen z. B. unter „Küche“, sind aber Textil.
export type Warenart = "lebensmittel" | "kosmetik" | "textil" | "kerze" | "flasche" | "sonstiges";

// Grundpreis (PAngV): aus Gesamtinhalt und Einheit berechnet (je kg bzw. l) oder als fertiger Text.
export type GrundpreisAngabe = { menge: number; einheit: "g" | "ml" } | { text: string };

export type Produkt = {
  id: string;
  name: string;
  kurzbeschreibung: string;
  beschreibung: string;
  vk: number; // Bruttopreis
  gruppenanteil: number;
  kategorie: Kategorie;
  farbe: string; // Hex, für den SVG-Platzhalter
  icon: ProduktIcon;
  vereinsedition: boolean;
  herkunft: string;
  imKatalog?: boolean; // Standard true; false = nicht mehr bestellbar, bleibt in alten Bestellungen lesbar. Nie löschen!
  nurKontaktperson?: boolean; // true = nur die Kontaktperson trägt es im Dashboard ein, nicht über Bestell-Links
  bilder?: string[]; // Pfade unter public/, z. B. "/produkte/honig-1.jpg"; ohne Bild das SVG-Icon
  variantengruppe?: string; // Produkte mit derselben Gruppe erscheinen als ein Produkt mit Auswahl (z. B. Honigsorten)
  variante?: string; // Bezeichnung in der Auswahl, z. B. „Waldhonig“

  // Pflichtangaben für den Verkauf an Verbraucher
  warenart: Warenart;
  inhalt: string; // z. B. „2 Gläser à 250 g“
  grundpreis?: GrundpreisAngabe; // Pflicht bei Lebensmitteln und Kosmetik
  mwstSatz: 7 | 19;
  hersteller: { name: string; anschrift: string }; // Hersteller bzw. Inverkehrbringer
  zutaten?: string; // Lebensmittel
  allergene?: string; // Lebensmittel; ohne Allergene ausdrücklich „Keine“
  inhaltsstoffe?: string; // Kosmetik (INCI)
  material?: string; // Textil
  pflege?: string; // Textil
  sicherheitshinweise?: string; // Kerzen, Flaschen
};

// ---------- Kampagnenweg (siehe Finanzplan, Tabs „Kampagnenweg“ und „Stufen“) ----------
// Drei Spuren, Stufen nach bestellten Artikeln („Boxen“). Pro Stufe wählt die Gruppe genau EINE Belohnung:
// geradeaus in derselben Spur oder eine Spur schräg weiter. Oben wartet das Ziel.
export type Spur = "kasse" | "service" | "erlebnis";
export const SPUREN: Spur[] = ["kasse", "service", "erlebnis"];
export const SPUR_LABEL: Record<Spur, string> = { kasse: "Kassen-Weg", service: "Service-Weg", erlebnis: "Erlebnis-Weg" };

export type Belohnung = {
  titel: string;
  kosten: number; // was uns die Belohnung kostet (0 = Partnerleistung oder kostenlos)
  bonusKasse: number; // davon € direkt in die Kasse der Gruppe
};

export type WegStufe = { abArtikeln: number; optionen: Record<Spur, Belohnung> };

export type Kampagne = {
  id: string;
  name: string;
  beschreibung: string;
  start: string; // ISO – gilt für Aktionen, die in diesem Zeitraum starten
  ende: string; // ISO
  aktiv: boolean;
  stufen: WegStufe[];
  ziel: { abArtikeln: number } & Belohnung; // alle Wege enden hier
  margeProArtikel: number; // für die Budgetprüfung (Finanzplan: Fazit)
  budgetAnteil: number; // max. Anteil der Marge für Belohnungen, z. B. 0.25
  topVerkaeufer: { betrag: number; beschreibung: string } | null; // optional: Extra für Platz 1 jeder Aktion
};

// ---------- Empfehlungsprogramm (Werbeprämie) ----------
// Werbende melden sich mit Name und E-Mail an und bekommen einen Empfehlungscode. Legt eine Gruppe damit eine Aktion an und
// wird diese abgeschlossen, entsteht eine Prämie. Ausgezahlt wird außerhalb der Website; das Team vermerkt es im Admin.
export type PraemieStatus = "offen" | "ausgezahlt";
export const PRAEMIE_STATUS_LABEL: Record<PraemieStatus, string> = { offen: "Auszahlung offen", ausgezahlt: "Ausgezahlt" };

export type Praemie = {
  id: string;
  werbendeId: string;
  aktionCode: string;
  betrag: number;
  verdientAm: string;
  status: PraemieStatus;
  ausgezahltAm: string | null; // YYYY-MM-DD
  auszahlungArt: ZahlungsArt | null;
  ausgezahltVon: string | null;
};

export type Werbende = { id: string; code: string; name: string; email: string; erstellt: string; anonymisiertAm: string | null };

// Anfragen über die Website (Kontakt, Rückruf, Musterpaket, Hersteller & Partner), siehe src/lib/anfragen.ts.
export type Kontaktanfrage = {
  id: string;
  art: AnfrageArt;
  name: string;
  email: string;
  gruppe: string;
  nachricht: string;
  daten: AnfrageDaten;
  datum: string;
  status: AnfrageStatus;
  wiedervorlage: string | null; // YYYY-MM-DD
  notiz: string;
  bearbeitetAm: string | null;
  bearbeitetVonName: string | null;
};

export const AKTION_TYP_LABEL: Record<AktionTyp, string> = {
  verein: "Verein",
  schulklasse: "Schulklasse",
  abschlussjahrgang: "Abschlussjahrgang",
};

