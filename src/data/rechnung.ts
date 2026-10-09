// Rechnung und Abrechnung (Paket 12) – Formate, geteilt zwischen Server und Client.
import type { RechnungsBerechnung, ZahlungsStand } from "@/lib/berechnungen";
import type { RechnungsKonfig } from "@/lib/brand";
import type { RechnungArt, Rechnungsempfaenger, RechnungStatus } from "./types";

// Eingefrorener Inhalt einer Rechnung: alles, was auf dem PDF steht. Bei einer Stornorechnung sind alle Beträge negativ.
export type RechnungInhalt = {
  berechnung: RechnungsBerechnung;
  empfaenger: Rechnungsempfaenger;
  absender: RechnungsKonfig["absender"];
  steuernummer: string;
  ustId: string;
  bank: RechnungsKonfig["bank"];
  zahlungszielTage: number;
  aktion: { code: string; gruppenname: string; projekt: string };
  storno: { nummer: string; datum: string } | null; // bei einer Stornorechnung: die stornierte Rechnung
};

export type RechnungKurz = {
  id: string;
  art: RechnungArt;
  status: RechnungStatus;
  nummer: string | null; // null = Entwurf
  datum: string | null;
  leistungsdatum: string;
  faelligAm: string | null;
  betrag: number;
  versendetAm: string | null;
  stornoVonNummer: string | null;
  erstellt: string;
};

// Abrechnung einer Aktion: vor der Rechnung vorläufig (live berechnet), danach laut gestellter Rechnung.
// Dashboard, Rechnung und interner Bereich zeigen genau diese Werte (berechnet nur auf dem Server).
export type Abrechnung = {
  vorlaeufig: boolean;
  berechnung: RechnungsBerechnung;
  rechnung: RechnungKurz | null; // gültige, gestellte Rechnung
  stand: ZahlungsStand;
  faelligAm: string | null;
  zahlungszielTage: number;
  bank: RechnungsKonfig["bank"];
  verwendungszweck: string; // Rechnungsnummer, vorher Aktionscode
};
