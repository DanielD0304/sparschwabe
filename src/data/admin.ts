// Interner Bereich (Paket 09): Rollen, Protokoll-Aktionen und Antwortformate – geteilt zwischen Server und Client.

// nur_lesen sieht alles und ändert nichts; team bearbeitet Aktionen, Zahlungen, Notizen;
// admin zusätzlich Nutzerverwaltung, Kampagnen und Löschfunktionen.
export const ADMIN_ROLLEN = ["admin", "team", "nur_lesen"] as const;
export type AdminRolle = (typeof ADMIN_ROLLEN)[number];

export const ROLLE_LABEL: Record<AdminRolle, string> = { admin: "Admin", team: "Team", nur_lesen: "Nur lesen" };

// Was eine Rolle mindestens braucht. Reihenfolge = Rang.
export type Berechtigung = "lesen" | "team" | "admin";
const RANG: Record<AdminRolle, number> = { nur_lesen: 0, team: 1, admin: 2 };
const NOETIG: Record<Berechtigung, number> = { lesen: 0, team: 1, admin: 2 };
export const darf = (rolle: AdminRolle, b: Berechtigung) => RANG[rolle] >= NOETIG[b];

export const PROTOKOLL_LABEL = {
  angemeldet: "Angemeldet",
  status_geaendert: "Status geändert",
  bestellschluss_verlaengert: "Bestellschluss verlängert",
  liefertermin_gesetzt: "Liefertermin gesetzt",
  ansprechpartner_gesetzt: "Ansprechpartner zugewiesen",
  lieferadresse_gesetzt: "Lieferadresse geändert",
  notiz_angelegt: "Notiz angelegt",
  rechnungsempfaenger_gesetzt: "Rechnungsempfänger geändert",
  rechnung_erstellt: "Rechnungsentwurf erstellt",
  rechnung_entwurf_verworfen: "Rechnungsentwurf verworfen",
  rechnung_gestellt: "Rechnung gestellt",
  rechnung_storniert: "Rechnung storniert",
  rechnung_versendet: "Rechnung per Mail versendet",
  zahlung_vermerkt: "Zahlung vermerkt",
  zahlung_geloescht: "Zahlung gelöscht",
  kampagne_gespeichert: "Kampagne gespeichert",
  kampagne_umgeschaltet: "Kampagne pausiert/aktiviert",
  kampagne_geloescht: "Kampagne gelöscht",
  bestellungen_aufgeraeumt: "Verfallene Bestellungen gelöscht",
  loeschfrist_angewendet: "Löschfrist angewendet",
  auskunft_abgefragt: "Auskunft abgefragt",
  auskunft_geloescht: "Daten auf Anfrage gelöscht",
  demo_zurueckgesetzt: "Demo zurückgesetzt",
  nutzer_angelegt: "Teammitglied angelegt",
  nutzer_geaendert: "Teammitglied geändert",
  sitzungen_beendet: "Sitzungen beendet",
  testfehler_ausgeloest: "Testfehler ausgelöst",
  testmail_gesendet: "Testmail gesendet",
  anfrage_bearbeitet: "Anfrage bearbeitet",
  praemie_ausgezahlt: "Prämie als ausgezahlt vermerkt",
  praemie_auszahlung_zurueckgenommen: "Prämien-Auszahlung zurückgenommen",
} as const;
export type ProtokollAktion = keyof typeof PROTOKOLL_LABEL;

export type AdminNutzer = { id: string; name: string; email: string; telefon: string; rolle: AdminRolle; aktiv: boolean; erstellt: string };

// Seite „Team“: Konten mit Zahl der laufenden Sitzungen.
export type TeamDaten = { nutzer: (AdminNutzer & { sitzungen: number })[] };

export type ProtokollEintrag = {
  id: string;
  zeitpunkt: string;
  nutzerId: string | null;
  nutzerName: string;
  aktion: ProtokollAktion;
  aktionCode: string | null;
  datensatz: string | null;
  details: Record<string, unknown>;
};

export type ProtokollDaten = { eintraege: ProtokollEintrag[]; nutzer: { id: string; name: string }[]; begrenzt: boolean };

// ---------- Betrieb (Paket 16) ----------

export const MAIL_EMPFAENGER = { team: "Team", kontaktperson: "Kontaktperson", bestellende: "Bestellende", werbende: "Werbende (Empfehlung)", intern: "Teammitglied (Anmeldung)" } as const;
export type MailEmpfaenger = keyof typeof MAIL_EMPFAENGER;

export const MAIL_STATUS = { versendet: "Versendet", postausgang: "Postausgang (ohne SMTP)", fehler: "Fehlgeschlagen", unterdrueckt: "Nicht gesendet" } as const;
export type MailStatus = keyof typeof MAIL_STATUS;

export type MailLogEintrag = {
  id: string;
  zeitpunkt: string;
  art: string;
  empfaenger: MailEmpfaenger;
  betreff: string;
  status: MailStatus;
  umgeleitet: boolean;
  fehler: string | null;
  aktionCode: string | null;
};

export type BetriebDaten = {
  umgebung: "lokal" | "staging" | "produktion";
  version: string;
  commit: string | null;
  datenbank: { ok: boolean; art: "postgres" | "pglite"; dauerMs: number };
  fehlerdienst: { aktiv: boolean; host: string | null };
  mail: { smtp: boolean; absender: string; stagingAn: boolean };
  hinweise: string[];
  mails: { eintraege: MailLogEintrag[]; letzte7Tage: Record<MailStatus, number>; begrenzt: boolean };
};
