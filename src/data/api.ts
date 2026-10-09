// Antwortformate der API-Routen – geteilt zwischen Server und Client.
import type { BestellWerte } from "@/lib/berechnungen";
import type { Aktion, Bestellung, Kampagne, Kontaktanfrage } from "./types";

// Öffentlich (Sammel-Link, Mitmachen-Seite): keine Bestellerdaten, nur Summen.
export type OeffentlicheAktion = {
  aktion: Pick<Aktion, "code" | "gruppenname" | "typ" | "projekt" | "zielbetrag" | "startDatum" | "endDatum" | "status" | "teilnehmer">;
  kennzahlen: { gruppenanteil: number; artikel: number; bestellungen: number; fortschritt: number };
  kampagne: { fehlen: number; istZiel: boolean; zielTitel: string } | null;
};

// Bestellende Person über ihren Link aus der Mail (/bestellung/[token]): nur die eigene Bestellung, ohne E-Mail-Adresse.
export type EigeneBestellung = {
  aktion: Pick<Aktion, "code" | "gruppenname" | "projekt" | "endDatum">;
  bestellung: Pick<Bestellung, "positionen" | "datum" | "bestaetigtAm"> & { besteller: { name: string }; verkauftVon: string | null };
  werte: BestellWerte;
  zustand: "unbestaetigt" | "bestaetigt" | "storniert" | "verfallen";
  aenderbar: boolean; // bestätigt und noch vor Bestellschluss: ändern und stornieren möglich
};

// Dashboard der Gruppe (mit Verwaltungslink) – alle Daten der eigenen Aktion.
export type DashboardDaten = { aktion: Aktion; bestellungen: Bestellung[]; kampagnen: Kampagne[] };

export type AdminDaten = {
  aktionen: (Aktion & { verwaltungsToken: string })[];
  bestellungen: Bestellung[];
  kampagnen: Kampagne[];
  kontaktanfragen: Kontaktanfrage[];
  geaenderteBestellungen: Bestellung[]; // Bestellungen mit Änderungsprotokoll, auch stornierte
  demo: boolean;
};

export type StartseitenDaten = {
  beispiele: { aktion: OeffentlicheAktion["aktion"]; kennzahlen: OeffentlicheAktion["kennzahlen"]; dashboardLink: string | null }[];
  kampagne: Kampagne | null;
};
