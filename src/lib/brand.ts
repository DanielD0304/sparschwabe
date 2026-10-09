// Umbenennen = diese eine Zeile ändern.
export const BRAND = "Sparschwabe";

export const CLAIM = "Eure Aktion. Euer Geld. Ohne Risiko.";

export const PROTOTYP_HINWEIS =
  "Prototyp — kein echtes Angebot, alle Preise und Zahlen sind Annahmen.";

// Geschäftsannahmen, an einer Stelle gebündelt.
export const MARKT_ANTEIL = 4.0; // marktüblicher Anteil pro Artikel bei anderen Anbietern
export const KUCHENBASAR_ERLOES = 150; // Erlös eines typischen Kuchenbasars
// Ablauf (Vorbestellung): 3 Wochen Bestellungen sammeln → Bestellschluss → wir liefern genau die bestellte Ware,
// in einem Paket, pro Teilnehmer:in vorsortiert. Keine Ware vorab, keine Restware.
export const AKTION_DAUER_TAGE = 21; // Sammelphase bis Bestellschluss
export const LIEFERZEIT_TAGE = 7; // Packen + Versand nach Bestellschluss
export const VEREINSEDITION_MIN_MENGE = 100;
export const AUSZAHLUNG_TAGE = 14; // Abrechnung nach Lieferung
export const LIEFERADRESSE_ERINNERUNG_TAGE = 3; // so lange vor Bestellschluss erinnern wir per Mail, falls die Lieferadresse fehlt
export const BESTAETIGUNG_STUNDEN = 48; // so lange gilt der Link in der Bestätigungsmail (höchstens bis Bestellschluss)

// Prototyp-Modus: Hinweisband und „Demo-Bestellung“. Zum echten Betrieb NEXT_PUBLIC_PROTOTYP=false setzen.
export const PROTOTYP = process.env.NEXT_PUBLIC_PROTOTYP !== "false";

// Text des Bestell-Buttons auf dem Sammel-Link. Nach der Rechtsprüfung nur hier anpassen.
export const BESTELL_BUTTON = "Verbindlich vorbestellen";
