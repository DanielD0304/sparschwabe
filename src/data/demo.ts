// Demo-Daten: deterministisch erzeugt (fester Seed), Datumswerte relativ zu „jetzt“,
// damit Countdown und Verlauf beim ersten Start immer plausibel aussehen.
import { AKTION_DAUER_TAGE } from "@/lib/brand";
import { bestellWerte } from "@/lib/berechnungen";
import { KATALOG } from "./produkte";
import type { Aktion, Bestellung, Kampagne, Spur, Teilnehmer, WegStufe } from "./types";

const TAG = 86_400_000;

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rng = () => number;
const pick = <T,>(rng: Rng, arr: readonly T[]) => arr[Math.floor(rng() * arr.length)];
const int = (rng: Rng, min: number, max: number) => min + Math.floor(rng() * (max - min + 1));

const VORNAMEN_KIDS = [
  "Ben", "Paul", "Leon", "Finn", "Noah", "Elias", "Luis", "Felix", "Jonas", "Henry", "Emil", "Theo",
  "Anton", "Matteo", "Jakob", "Moritz", "Mats", "Luca", "Karl", "Oskar", "Milan", "Levi", "Ole",
  "Mia", "Emma", "Hanna", "Lina", "Ella", "Clara", "Lea", "Marie", "Sophie", "Ida", "Frieda", "Mila",
  "Leni", "Nele", "Greta", "Paula", "Amelie", "Lotta", "Zoe", "Jana", "Maja", "Luisa", "Tom", "Nico",
  "Samira", "Yusuf", "Aylin", "Deniz", "Mehmet", "Elif", "Lukas", "Tim", "Nina", "Jule", "Arne",
];
const VORNAMEN_ERW = [
  "Andrea", "Stefan", "Sabine", "Thomas", "Petra", "Michael", "Claudia", "Frank", "Monika", "Jürgen",
  "Birgit", "Uwe", "Anja", "Markus", "Kerstin", "Martin", "Susanne", "Ralf", "Heike", "Christian",
  "Ingrid", "Helmut", "Renate", "Gerhard", "Ursula", "Wolfgang", "Karin", "Dieter", "Gisela", "Klaus",
  "Julia", "Sebastian", "Katharina", "Daniel", "Lena", "Tobias", "Sarah", "Florian", "Ayşe", "Murat",
];
const NACHNAMEN = [
  "Müller", "Schmidt", "Schneider", "Fischer", "Weber", "Meyer", "Wagner", "Becker", "Schulz", "Hoffmann",
  "Koch", "Richter", "Klein", "Wolf", "Schröder", "Neumann", "Schwarz", "Braun", "Zimmermann", "Hofmann",
  "Hartmann", "Krüger", "Lange", "Werner", "Krause", "Lehmann", "Köhler", "Maier", "Herrmann", "Walter",
  "Kaiser", "Fuchs", "Peters", "Möller", "Jung", "Scholz", "Yılmaz", "Kaya", "Nowak", "Vogel",
];

function email(name: string, rng: Rng) {
  const basis = name
    .toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/ş/g, "s").replace(/ı/g, "i")
    .replace(/[^a-z ]/g, "")
    .trim()
    .replace(/\s+/g, ".");
  return `${basis}@${pick(rng, ["beispiel.de", "example.org", "mail.example", "post.example"])}`;
}

// Schlüssel für persönliche Links (Demo: aus dem festen Seed, sonst wie im Betrieb 24 Zeichen base64url)
const SCHLUESSEL_ZEICHEN = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const zufallsSchluessel = (rng: Rng) => Array.from({ length: 24 }, () => pick(rng, SCHLUESSEL_ZEICHEN.split(""))).join("");

function teilnehmerListe(rng: Rng, code: string, anzahl: number, erwachsen = false): Teilnehmer[] {
  const vornamen = erwachsen ? VORNAMEN_ERW : VORNAMEN_KIDS;
  const genutzt = new Set<string>();
  const liste: Teilnehmer[] = [];
  while (liste.length < anzahl) {
    const name = `${pick(rng, vornamen)} ${pick(rng, NACHNAMEN).charAt(0)}.`;
    if (genutzt.has(name)) continue;
    genutzt.add(name);
    liste.push({ id: `${code}-t${liste.length + 1}`, name, schluessel: zufallsSchluessel(rng) });
  }
  return liste;
}

type BestellOptionen = {
  aktion: Aktion;
  rng: Rng;
  von: number;
  bis: number;
  anteilSammellink: number; // 0..1
  stopp: (bestellungen: Bestellung[]) => boolean;
};

// Alle Produkte sind bestellbar; Honig und Kaffee gehen voraussichtlich am besten (Annahme), nicht genannte zählen 1.
const BELIEBTHEIT: Record<string, number> = {
  "honig-200": 5, "honig-420": 4, "schwarzwald-duo-klein": 2.5, "kaffee-enzkreis-250-gemahlen": 3, "kaffee-crema-250-gemahlen": 3,
  "kaffee-crema-500-bohne": 2, "aleppo-seife-20": 2, "saatgut-basilikum": 2, "becher-gans-lieben-dank": 2, "badeschlappen-vollflaechig": 0.5,
};
function waehleProdukt(rng: Rng) {
  const summe = KATALOG.reduce((s, p) => s + (BELIEBTHEIT[p.id] ?? 1), 0);
  let r = rng() * summe;
  for (const p of KATALOG) {
    r -= BELIEBTHEIT[p.id] ?? 1;
    if (r <= 0) return p.id;
  }
  return KATALOG[0].id;
}

function erzeugeBestellungen({ aktion, rng, von, bis, anteilSammellink, stopp }: BestellOptionen) {
  // Ungleich verteilte Verkaufsstärke: ein paar Teilnehmende ziehen die Aktion.
  const gewichte = aktion.teilnehmer.map(() => Math.pow(rng(), 2.2) + 0.05);
  const gewichtSumme = gewichte.reduce((a, b) => a + b, 0);
  const waehleTeilnehmer = () => {
    let r = rng() * gewichtSumme;
    for (let i = 0; i < gewichte.length; i++) {
      r -= gewichte[i];
      if (r <= 0) return aktion.teilnehmer[i];
    }
    return aktion.teilnehmer[aktion.teilnehmer.length - 1];
  };

  const bestellungen: Bestellung[] = [];
  while (!stopp(bestellungen)) {
    const quelle = rng() < anteilSammellink ? "sammellink" : "haustuer";
    // Jede Bestellung gehört zu einer Person – online über deren persönlichen Link, an der Haustür über die Auswahl.
    const teilnehmerId = waehleTeilnehmer().id;
    const name = `${pick(rng, VORNAMEN_ERW)} ${pick(rng, NACHNAMEN)}`;
    const anzahlPositionen = rng() < 0.55 ? 1 : 2;
    const produkte: string[] = [];
    while (produkte.length < anzahlPositionen) {
      const p = waehleProdukt(rng);
      if (!produkte.includes(p)) produkte.push(p);
    }
    // Früh in der Aktion wird mehr verkauft (Bekanntenkreis zuerst).
    const t = von + Math.pow(rng(), 1.35) * (bis - von);
    bestellungen.push({
      id: `${aktion.code}-b${bestellungen.length + 1}`,
      aktionCode: aktion.code,
      teilnehmerId,
      besteller: { name, email: email(name, rng) },
      positionen: produkte.map((produktId) => ({ produktId, menge: pick(rng, [1, 1, 2, 2, 3, 4]) })),
      quelle,
      datum: new Date(t).toISOString(),
      status: "bestaetigt",
      bestaetigtAm: new Date(t).toISOString(),
      aenderungen: [],
      uebergebenAm: null,
      kassiertAm: null,
    });
  }
  return bestellungen.sort((a, b) => a.datum.localeCompare(b.datum));
}

// Kampagnenweg aus dem Finanzplan (Tab „Stufen“, Stand Oktober 2026). Kosten = grobe Schätzungen, 0 € = Partnerleistung.
const b = (titel: string, kosten = 0, bonusKasse = 0) => ({ titel, kosten, bonusKasse });
const SPARSCHWABE_WEG: WegStufe[] = [
  { abArtikeln: 10, optionen: { kasse: b("Abikassen-Planer (Excel-Tool)"), service: b("Digitales Abzeichen + Instagram-Feature"), erlebnis: b("WhatsApp-Sticker-Pack im Jahrgangsdesign") } },
  { abArtikeln: 40, optionen: { kasse: b("Beratungsgespräch zur Abikasse (30 Min.)"), service: b("Eigene Jahrgangsseite mit Fortschrittsbalken"), erlebnis: b("Canva-Vorlagen für Abizeitung und Plakate") } },
  { abArtikeln: 50, optionen: { kasse: b("Vermittlung eines lokalen Sponsors"), service: b("Premium-Box wird freigeschaltet"), erlebnis: b("Pizza fürs Komitee") } },
  { abArtikeln: 60, optionen: { kasse: b("Eltern-Werbepaket: fertige Texte für WhatsApp"), service: b("Dankeskarte mit Jahrgangsgruß in jedem Paket", 6), erlebnis: b("Café-Gutschein fürs Komitee") } },
  { abArtikeln: 70, optionen: { kasse: b("Sponsor-Woche: Bonus verdoppelt"), service: b("Eigenes Etikett mit Jahrgangsname", 8), erlebnis: b("Kino-, Bowling- oder Escape-Room-Gutschein") } },
  { abArtikeln: 80, optionen: { kasse: b("+10 € Extra-Bonus in die Abikasse", 10, 10), service: b("Eltern-Geschenkbox zum Abiball freigeschaltet"), erlebnis: b("Fotobox-Requisiten mit Abi-Motto", 10) } },
  { abArtikeln: 90, optionen: { kasse: b("Abiball-Budget-Check: Kosten und Einnahmen durchgerechnet"), service: b("Limitierte Jahrgangs-Box, Geheimprodukt wird enthüllt", 8), erlebnis: b("Jahrgangslogo, gestaltet von euch") } },
  { abArtikeln: 100, optionen: { kasse: b("Zweite Sponsor-Woche"), service: b("Sammel-Pins für das Komitee", 8), erlebnis: b("Fotobox-Rabatt beim Partner") } },
  { abArtikeln: 110, optionen: { kasse: b("Restposten-Aktion: übrige Boxen fürs Abiball-Buffet"), service: b("Ab jetzt 1 Baum pro Box", 5), erlebnis: b("Druckerei-Rabatt für Tisch- und Menükarten") } },
  { abArtikeln: 120, optionen: { kasse: b("Kontakte zu Abiball-Dienstleistern (Location, Catering)"), service: b("Wunschprodukt für den Endspurt"), erlebnis: b("DJ- oder Location-Rabatt beim Partner") } },
  { abArtikeln: 130, optionen: { kasse: b("+10 € Extra-Bonus in die Abikasse", 10, 10), service: b("Abschluss-Feature auf allen Kanälen"), erlebnis: b("Deko-Rabatt beim Partner") } },
];

export function erzeugeDemoKampagnen(jetzt = Date.now()): Kampagne[] {
  return [
    {
      id: "kampagne-sparschwabe-weg",
      name: "Sparschwabe-Kampagnenweg",
      beschreibung:
        "Unten starten, oben wartet das Ziel. Auf jeder Stufe wählt ihr genau eine Belohnung – geradeaus weiter oder eine Spur schräg.",
      start: new Date(jetzt - 70 * TAG).toISOString(),
      ende: new Date(jetzt + 120 * TAG).toISOString(),
      aktiv: true,
      stufen: SPARSCHWABE_WEG,
      ziel: { abArtikeln: 140, titel: "50 € Bonus in die Abikasse", kosten: 50, bonusKasse: 50 },
      margeProArtikel: 3.04, // Finanzplan, Tab „Fazit“: Ø Marge pro Box
      budgetAnteil: 0.25,
      topVerkaeufer: null, // optional im Admin zuschaltbar
    },
  ];
}

// Beispielweg aus dem Finanzplan (Tab „Stufen“, Spalte H)
const BEISPIELWEG: Spur[] = ["service", "service", "kasse", "kasse", "service", "erlebnis", "erlebnis", "service", "service", "erlebnis", "erlebnis"];
const wegBis = (anzahlStufen: number) =>
  Object.fromEntries(SPARSCHWABE_WEG.slice(0, anzahlStufen).map((st, i) => [String(st.abArtikeln), BEISPIELWEG[i]]));

export function erzeugeDemoDaten(jetzt = Date.now()): { aktionen: Aktion[]; bestellungen: Bestellung[] } {
  const rng = mulberry32(20260924);

  // --- TSV Musterstadt: läuft, gut unterwegs ---
  const tsvStart = jetzt - 17 * TAG;
  const tsv: Aktion = {
    code: "TSV7K2",
    gruppenname: "TSV Musterstadt – Fußballjugend",
    typ: "verein",
    plz: "72070",
    projekt: "Neue Trikots für die D- und E-Jugend",
    zielbetrag: 3000,
    teilnehmer: teilnehmerListe(rng, "TSV7K2", 28),
    status: "laufend",
    wegWahl: wegBis(7),
    startDatum: new Date(tsvStart).toISOString(),
    endDatum: new Date(tsvStart + AKTION_DAUER_TAGE * TAG).toISOString(),
    kontakt: { name: "Sabine Krüger", email: "jugend@tsv-musterstadt.example", telefon: "07071 555 0123" },
    lieferadresse: { strasse: "Sportplatzweg 3", zusatz: "c/o Vereinsheim TSV", plz: "72070", ort: "Musterstadt" },
  };
  const tsvBestellungen = erzeugeBestellungen({
    aktion: tsv,
    rng,
    von: tsvStart + 2 * 3_600_000,
    bis: jetzt - 40 * 60_000,
    anteilSammellink: 0.35,
    stopp: (b) => b.length >= 60,
  });

  // --- Abschlussjahrgang 2026: erst 3 Tage alt ---
  const abiStart = jetzt - 3 * TAG;
  const abi: Aktion = {
    code: "ABI26X",
    gruppenname: "Abschlussjahrgang 2026, Schiller-Gymnasium",
    typ: "abschlussjahrgang",
    plz: "50667",
    projekt: "Abiball 2026",
    zielbetrag: 12000,
    teilnehmer: teilnehmerListe(rng, "ABI26X", 94),
    status: "laufend",
    startDatum: new Date(abiStart).toISOString(),
    endDatum: new Date(abiStart + AKTION_DAUER_TAGE * TAG).toISOString(),
    kontakt: { name: "Lena Hoffmann", email: "abikasse@schiller.example", telefon: "0176 555 04 26" },
  };
  const abiBestellungen = erzeugeBestellungen({
    aktion: abi,
    rng,
    von: abiStart + 5 * 3_600_000,
    bis: jetzt - 2 * 3_600_000,
    anteilSammellink: 0.5,
    stopp: (b) => b.length >= 11,
  });

  // --- Klasse 5b: abgeschlossen, Ziel übertroffen ---
  const klaStart = jetzt - 58 * TAG;
  const kla: Aktion = {
    code: "KLA5B9",
    gruppenname: "Klasse 5b, Gesamtschule am Park",
    typ: "schulklasse",
    plz: "04109",
    projekt: "Klassenfahrt an die Ostsee",
    zielbetrag: 1200,
    teilnehmer: teilnehmerListe(rng, "KLA5B9", 22),
    status: "abgeschlossen",
    wegWahl: wegBis(11),
    startDatum: new Date(klaStart).toISOString(),
    endDatum: new Date(klaStart + AKTION_DAUER_TAGE * TAG).toISOString(),
    kontakt: { name: "Herr Scholz", email: "5b@gesamtschule-am-park.example", telefon: "0341 555 0588" },
    lieferadresse: { strasse: "Parkallee 12", zusatz: "Sekretariat", plz: "04109", ort: "Leipzig" },
  };
  const klaBestellungen = erzeugeBestellungen({
    aktion: kla,
    rng,
    von: klaStart + 3 * 3_600_000,
    bis: klaStart + AKTION_DAUER_TAGE * TAG - 3 * 3_600_000,
    anteilSammellink: 0.3,
    stopp: (b) => b.reduce((s, x) => s + bestellWerte(x).gruppenanteil, 0) >= kla.zielbetrag * 1.12,
  });

  return {
    aktionen: [tsv, abi, kla],
    bestellungen: [...tsvBestellungen, ...abiBestellungen, ...klaBestellungen],
  };
}
