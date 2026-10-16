// Anfragen über die Website (Kontakt, Rückruf, Musterpaket, Hersteller & Partner) – Arten, Status und Prüfung der Angaben.
// Geteilt zwischen Server (src/app/api/anfragen/) und Formularen. Alle Anfragen landen in der Tabelle „kontaktanfragen“.
import type { Kategorie } from "@/data/types";
import { lieferadressePruefen } from "./lieferadresse";

export const ANFRAGE_ARTEN = ["kontakt", "rueckruf", "musterpaket", "partner"] as const;
export type AnfrageArt = (typeof ANFRAGE_ARTEN)[number];
export const ANFRAGE_ART_LABEL: Record<AnfrageArt, string> = {
  kontakt: "Nachricht",
  rueckruf: "Rückruf",
  musterpaket: "Musterpaket",
  partner: "Hersteller & Partner",
};

// „neu“ → „in_bearbeitung“ → „erledigt“ bzw. „abgelehnt“. Wechsel in jede Richtung erlaubt (Korrekturen).
export const ANFRAGE_STATUS = ["neu", "in_bearbeitung", "erledigt", "abgelehnt"] as const;
export type AnfrageStatus = (typeof ANFRAGE_STATUS)[number];
export const ANFRAGE_STATUS_LABEL: Record<AnfrageStatus, string> = { neu: "Neu", in_bearbeitung: "In Bearbeitung", erledigt: "Erledigt", abgelehnt: "Abgelehnt" };
export const ANFRAGE_STATUS_TON: Record<AnfrageStatus, "primary" | "warning" | "neutral" | "danger"> = { neu: "primary", in_bearbeitung: "warning", erledigt: "neutral", abgelehnt: "danger" };
export const anfrageOffen = (s: AnfrageStatus) => s === "neu" || s === "in_bearbeitung";

export const RUECKRUF_ZEITEN = { vormittags: "Vormittags (9–12 Uhr)", nachmittags: "Nachmittags (12–17 Uhr)", abends: "Abends (17–19 Uhr)", egal: "Egal" } as const;
export type RueckrufZeit = keyof typeof RUECKRUF_ZEITEN;

export const PARTNER_ANGEBOTE = { produkt: "Produkt für unser Sortiment", belohnung: "Belohnung oder Rabatt für Gruppen (Kampagnenweg)" } as const;
export type PartnerAngebot = keyof typeof PARTNER_ANGEBOTE;
export const PARTNER_KATEGORIEN: (Kategorie | "Sonstiges")[] = ["Textil", "Küche", "Zuhause", "Bad", "Unterwegs", "Papeterie", "Sonstiges"];
export const PFLICHTANGABEN = { ja: "Ja, vollständig", teilweise: "Teilweise", nein: "Noch nicht" } as const;
export type PflichtangabenStand = keyof typeof PFLICHTANGABEN;

// Art-spezifische Angaben (Spalte „daten“). Nichts davon erscheint je öffentlich.
export type AnfrageDaten = {
  telefon?: string; // Rückruf (Pflicht), Partner (optional)
  zeit?: RueckrufZeit; // Rückruf
  adresse?: { strasse: string; zusatz: string; plz: string; ort: string }; // Musterpaket
  teilnehmer?: number; // Musterpaket: ungefähre Gruppengröße
  firma?: string; // Partner
  website?: string; // Partner
  angebot?: PartnerAngebot; // Partner
  kategorie?: string; // Partner, nur bei Produkt
  pflichtangaben?: PflichtangabenStand; // Partner, nur bei Produkt
};

export type AnfrageEingabe = { art: AnfrageArt; name: string; email: string; gruppe: string; nachricht: string; daten: AnfrageDaten };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const t = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// Prüft die Rohdaten aus dem Formular. Fehler als verständliche deutsche Meldung, sonst die bereinigte Anfrage.
export function anfragePruefen(roh: Record<string, unknown>): { anfrage: AnfrageEingabe; fehler: null } | { anfrage: null; fehler: string } {
  const art = (ANFRAGE_ARTEN as readonly string[]).includes(roh.art as string) ? (roh.art as AnfrageArt) : "kontakt";
  const name = t(roh.name, 120);
  const email = t(roh.email, 200);
  const gruppe = t(roh.gruppe, 160);
  const nachricht = t(roh.nachricht, 4000);
  const fehler = (text: string) => ({ anfrage: null, fehler: text }) as const;
  if (name.length < 2) return fehler("Bitte gib deinen Namen an.");

  if (art === "kontakt") {
    if (!EMAIL.test(email) || nachricht.length < 10) return fehler("Bitte Name, E-Mail und eine Nachricht angeben.");
    return { anfrage: { art, name, email, gruppe, nachricht, daten: {} }, fehler: null };
  }

  if (art === "rueckruf") {
    const telefon = t(roh.telefon, 40);
    if (telefon.replace(/\D/g, "").length < 6) return fehler("Bitte eine Telefonnummer angeben, unter der wir dich erreichen.");
    if (email && !EMAIL.test(email)) return fehler("Diese E-Mail-Adresse sieht nicht vollständig aus.");
    const zeit = (Object.keys(RUECKRUF_ZEITEN) as RueckrufZeit[]).includes(roh.zeit as RueckrufZeit) ? (roh.zeit as RueckrufZeit) : "egal";
    return { anfrage: { art, name, email, gruppe, nachricht, daten: { telefon, zeit } }, fehler: null };
  }

  if (art === "musterpaket") {
    if (!EMAIL.test(email)) return fehler("Bitte eine E-Mail-Adresse angeben.");
    if (gruppe.length < 3) return fehler("Bitte gib an, für welche Gruppe das Musterpaket ist.");
    const { adresse, fehler: adressFehler } = lieferadressePruefen(roh.adresse);
    if (adressFehler) return fehler(adressFehler);
    if (!adresse) return fehler("Bitte gib an, wohin wir das Musterpaket schicken sollen.");
    const n = Math.round(Number(roh.teilnehmer));
    const teilnehmer = Number.isFinite(n) && n >= 1 && n <= 500 ? n : undefined;
    return { anfrage: { art, name, email, gruppe, nachricht, daten: { adresse, ...(teilnehmer && { teilnehmer }) } }, fehler: null };
  }

  // Hersteller & Partner
  const firma = t(roh.firma, 160);
  if (firma.length < 2) return fehler("Bitte gib den Namen des Unternehmens an.");
  if (!EMAIL.test(email)) return fehler("Bitte eine E-Mail-Adresse angeben.");
  const angebot = (Object.keys(PARTNER_ANGEBOTE) as PartnerAngebot[]).includes(roh.angebot as PartnerAngebot) ? (roh.angebot as PartnerAngebot) : null;
  if (!angebot) return fehler("Bitte wähle, was du uns anbieten möchtest.");
  if (nachricht.length < 20) return fehler("Bitte beschreib dein Angebot in ein paar Sätzen (mind. 20 Zeichen).");
  const website = t(roh.website, 200);
  if (website && !/^(https?:\/\/)?[^\s/$.?#][^\s]*\.[^\s]{2,}$/i.test(website)) return fehler("Die Website-Adresse sieht nicht vollständig aus.");
  const telefon = t(roh.telefon, 40);
  const daten: AnfrageDaten = { firma, angebot, ...(website && { website }), ...(telefon && { telefon }) };
  if (angebot === "produkt") {
    const kategorie = t(roh.kategorie, 40);
    daten.kategorie = (PARTNER_KATEGORIEN as string[]).includes(kategorie) ? kategorie : "Sonstiges";
    daten.pflichtangaben = (Object.keys(PFLICHTANGABEN) as PflichtangabenStand[]).includes(roh.pflichtangaben as PflichtangabenStand) ? (roh.pflichtangaben as PflichtangabenStand) : "nein";
  }
  return { anfrage: { art, name, email, gruppe: "", nachricht, daten }, fehler: null };
}
