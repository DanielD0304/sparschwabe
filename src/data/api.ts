// Antwortformate der API-Routen – geteilt zwischen Server und Client.
import type { BestellWerte } from "@/lib/berechnungen";
import type { Aktion, Bestellung, Kampagne, Kontaktanfrage } from "./types";

// Öffentlich (Sammel-Link, Mitmachen-Seite): keine Bestellerdaten, nur Summen. Keine Teilnehmer-IDs, -Schlüssel oder -Namensliste,
// nur die Anzahl. „persoenlich“ ist der (gekürzte) Name zum Schlüssel aus dem persönlichen Link (?t=…), sonst null.
export type OeffentlicheAktion = {
  aktion: Pick<Aktion, "code" | "gruppenname" | "typ" | "projekt" | "zielbetrag" | "startDatum" | "endDatum" | "status"> & { teilnehmerAnzahl: number };
  kennzahlen: { gruppenanteil: number; artikel: number; bestellungen: number; fortschritt: number };
  kampagne: { fehlen: number; istZiel: boolean; zielTitel: string } | null;
  persoenlich: { name: string } | null;
};

// Antwort auf eine Sammel-Link-Bestellung: nur die eigene Bestellung, ohne IDs.
export type SammelBestellAntwort = {
  bestellung: Pick<Bestellung, "positionen" | "datum"> & { besteller: { name: string; email: string }; verkauftVon: string | null };
  werte: BestellWerte;
};

// Antwort beim Eintragen über den Mitmachen-Link: gekürzter Name und Schlüssel für den persönlichen Link (keine ID).
export type MitmachenAntwort = { teilnehmer: { name: string; schluessel: string } };

// Bestellende Person über ihren Link aus der Mail (/bestellung/[token]): nur die eigene Bestellung, ohne E-Mail-Adresse.
export type EigeneBestellung = {
  aktion: Pick<Aktion, "code" | "gruppenname" | "projekt" | "endDatum">;
  bestellung: Pick<Bestellung, "positionen" | "datum" | "bestaetigtAm"> & { besteller: { name: string }; verkauftVon: string | null };
  werte: BestellWerte;
  zustand: "unbestaetigt" | "bestaetigt" | "storniert" | "verfallen";
  aenderbar: boolean; // bestätigt und noch vor Bestellschluss: ändern und stornieren möglich
};

// Dashboard der Gruppe (mit Verwaltungslink) – alle Daten der eigenen Aktion.
// „bestellungen“ sind nur bestätigte (für alle Zahlen); „weitereBestellungen“ (unbestätigt, nicht verfallen, und storniert)
// erscheinen nur in der Bestelltabelle.
export type DashboardDaten = { aktion: Aktion; bestellungen: Bestellung[]; weitereBestellungen: Bestellung[]; kampagnen: Kampagne[] };

export type AdminDaten = {
  aktionen: (Aktion & { verwaltungsToken: string })[];
  bestellungen: Bestellung[];
  kampagnen: Kampagne[];
  kontaktanfragen: Kontaktanfrage[];
  geaenderteBestellungen: Bestellung[]; // Bestellungen mit Änderungsprotokoll, auch stornierte
  demo: boolean;
  loeschfristTage: number; // LOESCHFRIST_TAGE (Paket 08)
};

export type StartseitenDaten = {
  beispiele: { aktion: OeffentlicheAktion["aktion"]; kennzahlen: OeffentlicheAktion["kennzahlen"]; dashboardLink: string | null }[];
  kampagne: Kampagne | null;
};
