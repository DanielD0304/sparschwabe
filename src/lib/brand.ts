import type { AktionTyp } from "@/data/types";

// Umbenennen = diese eine Zeile ändern.
export const BRAND = "Sparschwabe";

export const CLAIM = "Eure Aktion. Euer Geld. Ohne Risiko.";

export const PROTOTYP_HINWEIS =
  "Prototyp — kein echtes Angebot, alle Preise und Zahlen sind Annahmen.";

// Geschäftsannahmen, an einer Stelle gebündelt.
export const MARKT_ANTEIL = 4.0; // marktüblicher Anteil pro Artikel bei anderen Anbietern
export const KUCHENBASAR_ERLOES = 80; // Erlös eines Kuchenbasars (Vergleichswert im Rechner, wird nicht angezeigt)
// Ablauf (Vorbestellung): 3 Wochen Bestellungen sammeln → Bestellschluss → wir liefern genau die bestellte Ware,
// in einem Paket, pro Teilnehmer:in vorsortiert. Keine Ware vorab, keine Restware.
export const AKTION_DAUER_TAGE = 21; // Sammelphase bis Bestellschluss
export const LIEFERZEIT_TAGE = 7; // Packen + Versand nach Bestellschluss
export const VEREINSEDITION_MIN_MENGE = 100;
export const AUSZAHLUNG_TAGE = 14; // Abrechnung nach Lieferung
export const LIEFERADRESSE_ERINNERUNG_TAGE = 3; // so lange vor Bestellschluss erinnern wir per Mail, falls die Lieferadresse fehlt
export const START_ASSISTENT_TAGE = 7; // so lange nach dem Start zeigt das Dashboard den Start-Assistenten auch, wenn alles abgehakt ist
export const BESTAETIGUNG_STUNDEN = 48; // so lange gilt der Link in der Bestätigungsmail (höchstens bis Bestellschluss)

// Empfehlungsprogramm (Werbeprämie): Wer uns eine Gruppe vermittelt, bekommt eine Prämie, sobald deren Aktion abgeschlossen
// (geliefert und bezahlt) ist. Ausgezahlt wird bar oder per Überweisung außerhalb der Website. Werte sind Platzhalter.
export const EMPFEHLUNG_PRAEMIE = 20; // € je abgeschlossener Aktion
export const EMPFEHLUNG_MIN_ARTIKEL = 50; // so viele bestätigte Artikel braucht die Aktion mindestens für eine Prämie
// Mengenbonus (ersetzt den Kampagnenweg, solange keine Kampagne läuft). Bezahlt sich aus der Marge, wirkt als Gutschrift
// auf der Rechnung an die Gruppe – kein Geld über die Website. Zählt nur bestätigte Artikel der ganzen Aktion.
export const ETAPPENBONUS_AB = 100; // ab so vielen Artikeln einmalig ETAPPENBONUS in die Kasse
export const ETAPPENBONUS = 5; // €
export const STAFFEL_AB = 150; // für jeden Artikel über dieser Zahl zusätzlich STAFFEL_JE_ARTIKEL
export const STAFFEL_JE_ARTIKEL = 0.5; // €

export const EMPFEHLUNG_TYPEN: readonly AktionTyp[] = ["verein", "schulklasse", "abschlussjahrgang"]; // für diese Gruppen gilt ein Empfehlungscode

// Prototyp-Modus: Hinweisband und „Demo-Bestellung“. Zum echten Betrieb NEXT_PUBLIC_PROTOTYP=false setzen.
export const PROTOTYP = process.env.NEXT_PUBLIC_PROTOTYP !== "false";

// ---------- Rechnung (Paket 12) ----------
// Absender, Steuer- und Bankdaten kommen aus Umgebungsvariablen (siehe .env.example) und werden beim Stellen in die
// Rechnung eingefroren. Nur auf dem Server aufrufen: ohne NEXT_PUBLIC_-Präfix sind die Werte im Browser leer.
export const KLEINUNTERNEHMER_HINWEIS = "Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.";

export type RechnungsKonfig = {
  absender: { name: string; anschrift: string[]; email: string; telefon: string };
  steuernummer: string;
  ustId: string;
  bank: { inhaber: string; iban: string; bic: string; name: string };
  zahlungszielTage: number;
  nummernFormat: string; // Platzhalter {JAHR} und {NR} (vierstellig), z. B. „SW-{JAHR}-{NR}“ → SW-2026-0001
  kleinunternehmer: boolean; // § 19 UStG: keine Steuer ausweisen, Pflichthinweis drucken
};

export function rechnungsKonfig(env: Record<string, string | undefined> = process.env): RechnungsKonfig {
  const t = (name: string) => (env[name] ?? "").trim();
  const ziel = Number(t("RECHNUNG_ZAHLUNGSZIEL_TAGE"));
  const format = t("RECHNUNG_NUMMER_FORMAT");
  return {
    absender: {
      name: t("RECHNUNG_ABSENDER_NAME") || BRAND,
      anschrift: t("RECHNUNG_ABSENDER_ANSCHRIFT").split(/\s*[,\n]\s*/).filter(Boolean), // „Straße 1, 12345 Ort“
      email: t("RECHNUNG_ABSENDER_EMAIL"),
      telefon: t("RECHNUNG_ABSENDER_TELEFON"),
    },
    steuernummer: t("RECHNUNG_STEUERNUMMER"),
    ustId: t("RECHNUNG_UST_ID"),
    bank: { inhaber: t("RECHNUNG_KONTOINHABER") || t("RECHNUNG_ABSENDER_NAME") || BRAND, iban: t("RECHNUNG_IBAN").replace(/\s+/g, ""), bic: t("RECHNUNG_BIC"), name: t("RECHNUNG_BANK") },
    zahlungszielTage: Number.isInteger(ziel) && ziel >= 1 && ziel <= 90 ? ziel : AUSZAHLUNG_TAGE,
    nummernFormat: format.includes("{NR}") ? format : "SW-{JAHR}-{NR}",
    kleinunternehmer: t("RECHNUNG_KLEINUNTERNEHMER") === "true",
  };
}

// Was für eine vollständige Rechnung (§ 14 UStG) in der Konfiguration noch fehlt. Leer = alles da.
export function rechnungsKonfigFehler(k: RechnungsKonfig): string[] {
  const fehlt: string[] = [];
  if (k.absender.anschrift.length < 2) fehlt.push("Anschrift des Absenders (RECHNUNG_ABSENDER_ANSCHRIFT)");
  if (!k.steuernummer && !k.ustId) fehlt.push("Steuernummer oder USt-IdNr. (RECHNUNG_STEUERNUMMER / RECHNUNG_UST_ID)");
  if (!k.bank.iban) fehlt.push("Bankverbindung (RECHNUNG_IBAN)");
  return fehlt;
}

// Text des Bestell-Buttons auf dem Sammel-Link. Nach der Rechtsprüfung nur hier anpassen.
export const BESTELL_BUTTON = "Verbindlich vorbestellen";
