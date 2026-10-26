// Antwortformate der API-Routen – geteilt zwischen Server und Client.
import type { StartAssistent } from "@/lib/startAssistent";
import type { BestellWerte, UebergabeBestellung, Uebergabeliste, UebergabeSummen } from "@/lib/berechnungen";
import type { ProtokollEintrag } from "./admin";
import type { Abrechnung, RechnungKurz } from "./rechnung";
import type { Aktion, AktionNotiz, Bestellung, Kampagne, Kontaktanfrage, Zahlung } from "./types";

// Öffentlich (Sammel-Link, Mitmachen-Seite): keine Bestellerdaten, nur Summen. Keine Teilnehmer-IDs, -Schlüssel oder -Namensliste,
// nur die Anzahl. „persoenlich“ ist der (gekürzte) Name zum Schlüssel aus dem persönlichen Link (?t=…), sonst null.
export type OeffentlicheAktion = {
  aktion: Pick<Aktion, "code" | "gruppenname" | "typ" | "projekt" | "zielbetrag" | "startDatum" | "endDatum" | "status" | "liefertermin"> & { teilnehmerAnzahl: number };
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
// „ansprechpartner“: zuständiges Teammitglied (Paket 10), null solange niemand zugewiesen ist.
export type DashboardDaten = {
  aktion: Aktion;
  bestellungen: Bestellung[];
  weitereBestellungen: Bestellung[];
  kampagnen: Kampagne[];
  ansprechpartner: { name: string; telefon: string; email: string } | null;
  // Paket 12: Abrechnung (vom Server berechnet) und gestellte Rechnungen inkl. Storno zum Herunterladen (keine Entwürfe)
  abrechnung: Abrechnung;
  rechnungen: RechnungKurz[];
  // Paket 13: Übergabeliste ab Lieferung (vom Server berechnet), sonst null. „abhaken“: Zugriff über den Verwaltungslink
  // (nur damit lassen sich die Haken setzen; über eine Admin-Sitzung ohne Link nur lesen).
  uebergabe: Uebergabeliste | null;
  abhaken: boolean;
  // Paket 14: Start-Assistent (Checkliste der ersten Tage), solange er angezeigt wird, sonst null
  start: StartAssistent | null;
  // Anmeldung mit Aktionscode: Hat die Kontaktperson ein Passwort festgelegt? (der Hash bleibt auf dem Server)
  passwortGesetzt: boolean;
};

// Teilnehmende über den persönlichen Link (Paket 13): nur die eigenen Bestellungen, Haken nur lesen.
// „bereit“ = Lieferung ist da (vorher sind Bestellungen und Summen leer).
export type TeilnehmerUebergabe = {
  aktion: Pick<Aktion, "code" | "gruppenname" | "projekt">;
  name: string;
  bereit: boolean;
  bestellungen: Omit<UebergabeBestellung, "id">[];
  summen: UebergabeSummen | null;
};

// Teammitglieder zur Anzeige und Auswahl als Ansprechpartner (Paket 10).
export type TeamKurz = { id: string; name: string; aktiv: boolean; waehlbar: boolean };

export type AdminDaten = {
  aktionen: (Aktion & { verwaltungsToken: string })[];
  bestellungen: Bestellung[];
  kampagnen: Kampagne[];
  kontaktanfragen: Kontaktanfrage[];
  geaenderteBestellungen: Bestellung[]; // Bestellungen mit Änderungsprotokoll, auch stornierte
  demo: boolean;
  loeschfristTage: number; // LOESCHFRIST_TAGE (Paket 08)
  team: TeamKurz[];
  abrechnungen: Record<string, AbrechnungKurz>; // je Aktionscode (Paket 12)
};

// Offener Betrag je Aktion für Übersicht und „Offene Beträge“ (Paket 12)
export type AbrechnungKurz = Pick<Abrechnung, "vorlaeufig" | "stand" | "faelligAm"> & { nummer: string | null };

// Detailseite einer Aktion im internen Bereich (Paket 10): Ablauf, Notizen und Protokoll dieser Aktion.
export type AdminAktionDaten = {
  aktion: Aktion & { verwaltungsToken: string };
  bestellungen: Bestellung[];
  kampagnen: Kampagne[];
  notizen: AktionNotiz[];
  protokoll: ProtokollEintrag[];
  team: TeamKurz[];
  // Paket 12
  abrechnung: Abrechnung;
  rechnungen: RechnungKurz[]; // alle, auch Entwürfe und Stornorechnungen, neueste zuerst
  zahlungen: Zahlung[];
  rechnungKonfigFehler: string[]; // was in der Konfiguration für eine vollständige Rechnung fehlt
};

export type StartseitenDaten = {
  // bestellLink: persönlicher Link einer Demo-Person (bestellt wird nur über persönliche Links)
  beispiele: { aktion: OeffentlicheAktion["aktion"]; kennzahlen: OeffentlicheAktion["kennzahlen"]; dashboardLink: string | null; bestellLink: string | null }[];
  kampagne: Kampagne | null;
};
