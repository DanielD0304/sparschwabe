// Datenbankschema (PostgreSQL). Lokal läuft dasselbe Schema in PGlite (eingebettetes Postgres).
// Änderungen: Schema anpassen → `npm run db:generate` → Migration wird beim nächsten Start angewendet.
import { sql } from "drizzle-orm";
import { type AnyPgColumn, boolean, check, date, index, integer, jsonb, numeric, pgTable, real, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import type { AdminRolle, MailEmpfaenger, MailStatus, ProtokollAktion } from "@/data/admin";
import type { RechnungInhalt } from "@/data/rechnung";
import { ANFRAGE_ARTEN, ANFRAGE_STATUS, type AnfrageArt, type AnfrageDaten, type AnfrageStatus } from "@/lib/anfragen";
import {
  AKTION_STATUS,
  type AktionStatus,
  type AktionTyp,
  type Belohnung,
  type BestellAenderung,
  type BestellStatus,
  type Bestellposition,
  type Lieferadresse,
  type NotizTyp,
  type RechnungArt,
  type Rechnungsempfaenger,
  type RechnungStatus,
  type Spur,
  type StartHaken,
  type WegStufe,
  type ZahlungsArt,
} from "@/data/types";

export const aktionen = pgTable(
  "aktionen",
  {
  code: text("code").primaryKey(),
  // Geheimer Schlüssel für das Dashboard der Gruppe (steht im Verwaltungslink, nie öffentlich)
  verwaltungsToken: text("verwaltungs_token").notNull().unique(),
  // Optionales Passwort der Kontaktperson für die Anmeldung mit Aktionscode (/aktion/anmelden), nur als scrypt-Hash
  passwortHash: text("passwort_hash"),
  gruppenname: text("gruppenname").notNull(),
  typ: text("typ").$type<AktionTyp>().notNull(),
  plz: text("plz").notNull(),
  projekt: text("projekt").notNull(),
  zielbetrag: integer("zielbetrag").notNull(),
  teilnehmerGeplant: integer("teilnehmer_geplant").notNull().default(0),
  status: text("status").$type<AktionStatus>().notNull(),
  startDatum: timestamp("start_datum", { withTimezone: true }).notNull(),
  endDatum: timestamp("end_datum", { withTimezone: true }).notNull(),
  kontakt: jsonb("kontakt").$type<{ name: string; email: string; telefon: string }>().notNull(),
  wegWahl: jsonb("weg_wahl").$type<Record<string, Spur>>().notNull().default({}),
  // Bestätigungen beim Anlegen (Paket 06): volljährige Kontaktperson; bei Schulklasse/Abschlussjahrgang Schulleitung informiert.
  // Bei Aktionen von vor Paket 06 leer.
  volljaehrigBestaetigtAm: timestamp("volljaehrig_bestaetigt_am", { withTimezone: true }),
  schulleitungBestaetigtAm: timestamp("schulleitung_bestaetigt_am", { withTimezone: true }),
  // Löschkonzept (Paket 08): Zeitpunkt des Abschlusses startet die Löschfrist; danach sind die Personendaten anonymisiert.
  abgeschlossenAm: timestamp("abgeschlossen_am", { withTimezone: true }),
  anonymisiertAm: timestamp("anonymisiert_am", { withTimezone: true }),
  // Paket 10: zuständiges Teammitglied (Kontaktperson sieht Name, Telefon, E-Mail), Liefertermin, einmalige Verlängerung
  ansprechpartnerId: text("ansprechpartner_id").references((): AnyPgColumn => adminNutzer.id, { onDelete: "set null" }),
  liefertermin: date("liefertermin", { mode: "string" }),
  verlaengertAm: timestamp("verlaengert_am", { withTimezone: true }),
  // Paket 11: Lieferadresse der Kontaktperson; Zeitpunkt der Erinnerungsmail, falls sie kurz vor Bestellschluss noch fehlt
  lieferadresse: jsonb("lieferadresse").$type<Lieferadresse>(),
  lieferadresseErinnertAm: timestamp("lieferadresse_erinnert_am", { withTimezone: true }),
  // Paket 12: abweichender Rechnungsempfänger (sonst Gruppe, Kontaktperson, Lieferadresse). Wird mit der Aktion anonymisiert.
  rechnungsempfaenger: jsonb("rechnungsempfaenger").$type<Rechnungsempfaenger>(),
  // Paket 14: Start-Assistent im Dashboard – von Hand abgehakte Schritte (Schritt → Zeitpunkt). Keine Personendaten.
  startHaken: jsonb("start_haken").$type<StartHaken>().notNull().default({}),
  // Empfehlungsprogramm: werbende Person (Empfehlungscode beim Anlegen). Nur intern; bleibt beim Anonymisieren der Aktion.
  werbendeId: text("werbende_id").references((): AnyPgColumn => werbende.id, { onDelete: "set null" }),
  erstellt: timestamp("erstellt", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("aktionen_status_check", sql.raw(`${"status"} in (${AKTION_STATUS.map((s) => `'${s}'`).join(", ")})`))],
);

export const teilnehmer = pgTable(
  "teilnehmer",
  {
    id: text("id").primaryKey(),
    aktionCode: text("aktion_code").notNull().references(() => aktionen.code, { onDelete: "cascade" }),
    name: text("name").notNull(),
    // Zufälliger Schlüssel für den persönlichen Bestell-Link (/s/CODE?t=…). Nur darüber ordnet der Sammel-Link Bestellungen zu.
    schluessel: text("schluessel").notNull().unique(),
    erstellt: timestamp("erstellt", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("teilnehmer_aktion_idx").on(t.aktionCode),
    // Ein Name je Aktion, ohne Groß-/Kleinschreibung („Ben M.“ = „ben m.“) – hält auch bei gleichzeitigen Anmeldungen
    uniqueIndex("teilnehmer_aktion_name_uidx").on(t.aktionCode, sql`lower(${t.name})`),
  ],
);

export const bestellungen = pgTable(
  "bestellungen",
  {
    id: text("id").primaryKey(),
    aktionCode: text("aktion_code").notNull().references(() => aktionen.code, { onDelete: "cascade" }),
    teilnehmerId: text("teilnehmer_id").references(() => teilnehmer.id, { onDelete: "set null" }),
    besteller: jsonb("besteller").$type<{ name: string; email: string }>().notNull(),
    positionen: jsonb("positionen").$type<Bestellposition[]>().notNull(),
    quelle: text("quelle").$type<"haustuer" | "sammellink">().notNull(),
    datum: timestamp("datum", { withTimezone: true }).notNull().defaultNow(),
    // Sammel-Link-Bestellungen starten „unbestaetigt“ und zählen erst nach Klick auf den Link in der Bestätigungsmail.
    status: text("status").$type<BestellStatus>().notNull(),
    bestaetigtAm: timestamp("bestaetigt_am", { withTimezone: true }),
    // Geheimer Schlüssel der bestellenden Person (Bestätigungs-/Bestelllink), nie an Dashboard oder Admin ausgeben
    zugriffsToken: text("zugriffs_token").notNull().unique(),
    // Änderungen und Storno durch die bestellende Person (Zeitpunkt, alte und neue Positionen)
    aenderungen: jsonb("aenderungen").$type<BestellAenderung[]>().notNull().default([]),
    // Paket 13: Übergabeliste der Kontaktperson nach der Lieferung – wann die Ware übergeben und das Geld kassiert wurde.
    // Nur über den Verwaltungslink änderbar; null = noch offen.
    uebergebenAm: timestamp("uebergeben_am", { withTimezone: true }),
    kassiertAm: timestamp("kassiert_am", { withTimezone: true }),
  },
  (t) => [index("bestellungen_aktion_idx").on(t.aktionCode)],
);

export const kampagnen = pgTable("kampagnen", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  beschreibung: text("beschreibung").notNull().default(""),
  start: timestamp("start", { withTimezone: true }).notNull(),
  ende: timestamp("ende", { withTimezone: true }).notNull(),
  aktiv: boolean("aktiv").notNull().default(true),
  stufen: jsonb("stufen").$type<WegStufe[]>().notNull(),
  ziel: jsonb("ziel").$type<{ abArtikeln: number } & Belohnung>().notNull(),
  margeProArtikel: real("marge_pro_artikel").notNull(),
  budgetAnteil: real("budget_anteil").notNull(),
  topVerkaeufer: jsonb("top_verkaeufer").$type<{ betrag: number; beschreibung: string } | null>(),
});

// Anfragen über die Website (AD-09): Kontakt, Rückruf, Musterpaket, Hersteller & Partner (Arten: src/lib/anfragen.ts).
// „daten“: art-spezifische Angaben (Telefon, Adresse fürs Musterpaket, Firma …). Status, Wiedervorlage und Notiz setzt das Team.
// E-Mail kann bei Rückrufen leer sein. Löschfrist ab der letzten Bearbeitung (src/server/loeschen.ts).
export const kontaktanfragen = pgTable(
  "kontaktanfragen",
  {
    id: text("id").primaryKey(),
    art: text("art").$type<AnfrageArt>().notNull().default("kontakt"),
    name: text("name").notNull(),
    email: text("email").notNull(),
    gruppe: text("gruppe").notNull().default(""),
    nachricht: text("nachricht").notNull(),
    daten: jsonb("daten").$type<AnfrageDaten>().notNull().default({}),
    datum: timestamp("datum", { withTimezone: true }).notNull().defaultNow(),
    status: text("status").$type<AnfrageStatus>().notNull().default("neu"),
    wiedervorlage: date("wiedervorlage", { mode: "string" }),
    notiz: text("notiz").notNull().default(""),
    bearbeitetAm: timestamp("bearbeitet_am", { withTimezone: true }),
    bearbeitetVonName: text("bearbeitet_von_name"),
  },
  (t) => [
    index("kontaktanfragen_status_idx").on(t.status, t.datum),
    check("kontaktanfragen_art_check", sql.raw(`"art" in (${ANFRAGE_ARTEN.map((s) => `'${s}'`).join(", ")})`)),
    check("kontaktanfragen_status_check", sql.raw(`"status" in (${ANFRAGE_STATUS.map((s) => `'${s}'`).join(", ")})`)),
  ],
);

// Zähler für Rate-Limits (src/lib/rateLimit.ts). In der Datenbank statt im Arbeitsspeicher, damit die Grenzen
// auch bei mehreren Server-Instanzen gelten. Abgelaufene Zeilen räumt src/server/zaehler.ts gelegentlich weg.
export const rateLimits = pgTable(
  "rate_limits",
  {
    schluessel: text("schluessel").primaryKey(),
    anzahl: integer("anzahl").notNull(),
    bis: timestamp("bis", { withTimezone: true }).notNull(),
  },
  (t) => [index("rate_limits_bis_idx").on(t.bis)],
);

// ---------- Interner Bereich (Paket 09) ----------

// Persönliche Konten des Teams. Keine Passwörter: Anmeldung nur per E-Mail-Link (admin_anmeldelinks).
// Konten werden nie gelöscht, nur deaktiviert – das Protokoll bleibt so jeder Person zuordenbar.
export const adminNutzer = pgTable(
  "admin_nutzer",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    rolle: text("rolle").$type<AdminRolle>().notNull(),
    // Paket 10: sieht die Kontaktperson, wenn die Person Ansprechpartner einer Aktion ist
    telefon: text("telefon").notNull().default(""),
    aktiv: boolean("aktiv").notNull().default(true),
    erstellt: timestamp("erstellt", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("admin_nutzer_email_uidx").on(sql`lower(${t.email})`)],
);

// Anmeldelinks: gespeichert ist nur der SHA-256-Hash des Schlüssels aus der Mail. 15 Minuten gültig, einmal verwendbar.
export const adminAnmeldelinks = pgTable(
  "admin_anmeldelinks",
  {
    hash: text("hash").primaryKey(),
    nutzerId: text("nutzer_id").notNull().references(() => adminNutzer.id, { onDelete: "cascade" }),
    ablauf: timestamp("ablauf", { withTimezone: true }).notNull(),
    verwendetAm: timestamp("verwendet_am", { withTimezone: true }),
    erstellt: timestamp("erstellt", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("admin_anmeldelinks_ablauf_idx").on(t.ablauf)],
);

// Sitzungen serverseitig: Das Cookie enthält einen Zufallsschlüssel, hier steht nur dessen Hash. Löschen = widerrufen.
export const adminSitzungen = pgTable(
  "admin_sitzungen",
  {
    hash: text("hash").primaryKey(),
    nutzerId: text("nutzer_id").notNull().references(() => adminNutzer.id, { onDelete: "cascade" }),
    ablauf: timestamp("ablauf", { withTimezone: true }).notNull(),
    // „Dieses Gerät merken“: Sitzung gilt GERAET_MERKEN_TAGE und verlängert sich bei Nutzung (src/lib/adminAuth.ts)
    gemerkt: boolean("gemerkt").notNull().default(false),
    erstellt: timestamp("erstellt", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("admin_sitzungen_nutzer_idx").on(t.nutzerId), index("admin_sitzungen_ablauf_idx").on(t.ablauf)],
);

// Änderungsprotokoll des internen Bereichs. Name zum Zeitpunkt der Änderung mitgespeichert; ohne Nutzer = System (Cron).
// Details nie mit Personendaten von Bestellenden oder Kontaktpersonen füllen (Löschkonzept).
export const protokoll = pgTable(
  "protokoll",
  {
    id: text("id").primaryKey(),
    zeitpunkt: timestamp("zeitpunkt", { withTimezone: true }).notNull().defaultNow(),
    nutzerId: text("nutzer_id").references(() => adminNutzer.id, { onDelete: "set null" }),
    nutzerName: text("nutzer_name").notNull(),
    aktion: text("aktion").$type<ProtokollAktion>().notNull(),
    aktionCode: text("aktion_code"),
    datensatz: text("datensatz"),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
  },
  (t) => [index("protokoll_zeitpunkt_idx").on(t.zeitpunkt), index("protokoll_nutzer_idx").on(t.nutzerId), index("protokoll_aktion_idx").on(t.aktion)],
);

// Notizen je Aktion (Paket 10): Absprachen mit der Kontaktperson. Nur intern; werden mit der Aktion anonymisiert (gelöscht).
export const aktionNotizen = pgTable(
  "aktion_notizen",
  {
    id: text("id").primaryKey(),
    aktionCode: text("aktion_code").notNull().references(() => aktionen.code, { onDelete: "cascade" }),
    typ: text("typ").$type<NotizTyp>().notNull(),
    text: text("text").notNull(),
    zeitpunkt: timestamp("zeitpunkt", { withTimezone: true }).notNull().defaultNow(),
    autorId: text("autor_id").references(() => adminNutzer.id, { onDelete: "set null" }),
    autorName: text("autor_name").notNull(),
  },
  (t) => [index("aktion_notizen_aktion_idx").on(t.aktionCode, t.zeitpunkt)],
);

// ---------- Rechnung und Zahlung (Paket 12) ----------

// Rechnungen an die Gruppe. Inhalt (Positionen, Summen, Empfänger, Absender, Bankdaten) wird eingefroren und nie mehr
// geändert, auch nicht beim Anonymisieren der Aktion (Aufbewahrungspflicht). Keine Löschweitergabe von der Aktion.
// Höchstens eine Rechnung je Aktion ist offen (Entwurf oder gestellt); Korrektur = Stornorechnung + neue Rechnung.
export const rechnungen = pgTable(
  "rechnungen",
  {
    id: text("id").primaryKey(),
    aktionCode: text("aktion_code").notNull().references(() => aktionen.code),
    art: text("art").$type<RechnungArt>().notNull(),
    status: text("status").$type<RechnungStatus>().notNull(),
    // Erst beim Stellen vergeben (lückenlos über rechnungs_zaehler)
    nummer: text("nummer").unique(),
    datum: date("datum", { mode: "string" }),
    leistungsdatum: date("leistungsdatum", { mode: "string" }).notNull(),
    faelligAm: date("faellig_am", { mode: "string" }),
    betrag: numeric("betrag", { precision: 12, scale: 2, mode: "number" }).notNull(),
    inhalt: jsonb("inhalt").$type<RechnungInhalt>().notNull(),
    stornoVonId: text("storno_von_id").references((): AnyPgColumn => rechnungen.id),
    versendetAm: timestamp("versendet_am", { withTimezone: true }),
    erstellt: timestamp("erstellt", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("rechnungen_aktion_idx").on(t.aktionCode),
    uniqueIndex("rechnungen_offen_uidx").on(t.aktionCode).where(sql`${t.art} = 'rechnung' and ${t.status} in ('entwurf', 'gestellt')`),
    check("rechnungen_status_check", sql`${t.status} in ('entwurf', 'gestellt', 'storniert')`),
    check("rechnungen_art_check", sql`${t.art} in ('rechnung', 'storno')`),
    check("rechnungen_nummer_check", sql`${t.status} = 'entwurf' or (${t.nummer} is not null and ${t.datum} is not null)`),
  ],
);

// Zähler für lückenlose Rechnungsnummern, je Nummernkreis (Jahr, bzw. „alle“ ohne {JAHR} im Format).
// Bewusst keine Postgres-Sequenz: deren Werte gehen bei abgebrochenen Transaktionen verloren (Lücken). Der Zähler wird
// in derselben Transaktion erhöht, in der die Rechnung gestellt wird – die Zeilensperre hält gleichzeitige Rechnungen in Reihe.
export const rechnungsZaehler = pgTable("rechnungs_zaehler", {
  kreis: text("kreis").primaryKey(),
  letzte: integer("letzte").notNull(),
});

// Zahlungseingänge je Aktion (bar oder Überweisung, außerhalb der Website), vom Team vermerkt. Teilzahlungen möglich.
export const zahlungen = pgTable(
  "zahlungen",
  {
    id: text("id").primaryKey(),
    aktionCode: text("aktion_code").notNull().references(() => aktionen.code),
    betrag: numeric("betrag", { precision: 12, scale: 2, mode: "number" }).notNull(),
    datum: date("datum", { mode: "string" }).notNull(),
    art: text("art").$type<ZahlungsArt>().notNull(),
    notiz: text("notiz").notNull().default(""),
    erfasstVonId: text("erfasst_von_id").references(() => adminNutzer.id, { onDelete: "set null" }),
    erfasstVonName: text("erfasst_von_name").notNull(),
    erstellt: timestamp("erstellt", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("zahlungen_aktion_idx").on(t.aktionCode), check("zahlungen_betrag_check", sql`${t.betrag} > 0`), check("zahlungen_art_check", sql`${t.art} in ('ueberweisung', 'bar')`)],
);

// ---------- Betrieb (Paket 16) ----------

// Protokoll aller Mails (Admin „Betrieb“): Art, Empfänger-Typ, Betreff, Status – ohne Empfängeradresse und ohne Inhalt.
// Fehler nur als Code (z. B. EAUTH), nie der Text des Mailservers (kann Adressen enthalten). Löschfrist wie Kontaktanfragen.
export const mailLog = pgTable(
  "mail_log",
  {
    id: text("id").primaryKey(),
    zeitpunkt: timestamp("zeitpunkt", { withTimezone: true }).notNull().defaultNow(),
    art: text("art").notNull(),
    empfaenger: text("empfaenger").$type<MailEmpfaenger>().notNull(),
    betreff: text("betreff").notNull(),
    status: text("status").$type<MailStatus>().notNull(),
    // Staging: an STAGING_MAIL_AN umgeleitet
    umgeleitet: boolean("umgeleitet").notNull().default(false),
    fehler: text("fehler"),
    aktionCode: text("aktion_code"),
  },
  (t) => [
    index("mail_log_zeitpunkt_idx").on(t.zeitpunkt),
    index("mail_log_status_idx").on(t.status, t.zeitpunkt),
    check("mail_log_status_check", sql`${t.status} in ('versendet', 'postausgang', 'fehler', 'unterdrueckt')`),
  ],
);

// ---------- Empfehlungsprogramm (Werbeprämie) ----------

// Werbende Personen: nur Name und E-Mail (volljährig bestätigt). „code“ steht im öffentlichen Empfehlungslink,
// „statusToken“ ist geheim (Statusseite aus der Mail). Anonymisieren: Name/E-Mail leeren, Tokens neu würfeln.
export const werbende = pgTable(
  "werbende",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull().unique(),
    statusToken: text("status_token").notNull().unique(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    volljaehrigBestaetigtAm: timestamp("volljaehrig_bestaetigt_am", { withTimezone: true }).notNull(),
    erstellt: timestamp("erstellt", { withTimezone: true }).notNull().defaultNow(),
    anonymisiertAm: timestamp("anonymisiert_am", { withTimezone: true }),
  },
  (t) => [uniqueIndex("werbende_email_uidx").on(sql`lower(${t.email})`).where(sql`${t.email} <> ''`)],
);

// Prämien: höchstens eine je Aktion, entsteht beim Abschluss der Aktion. Auszahlung bar oder per Überweisung außerhalb der
// Website, vom Team vermerkt. Betrag wird beim Entstehen eingefroren.
export const praemien = pgTable(
  "praemien",
  {
    id: text("id").primaryKey(),
    werbendeId: text("werbende_id").notNull().references(() => werbende.id),
    aktionCode: text("aktion_code").notNull().unique().references(() => aktionen.code),
    betrag: numeric("betrag", { precision: 12, scale: 2, mode: "number" }).notNull(),
    verdientAm: timestamp("verdient_am", { withTimezone: true }).notNull().defaultNow(),
    ausgezahltAm: date("ausgezahlt_am", { mode: "string" }),
    auszahlungArt: text("auszahlung_art").$type<ZahlungsArt>(),
    ausgezahltVonId: text("ausgezahlt_von_id").references(() => adminNutzer.id, { onDelete: "set null" }),
    ausgezahltVonName: text("ausgezahlt_von_name"),
  },
  (t) => [
    index("praemien_werbende_idx").on(t.werbendeId),
    check("praemien_betrag_check", sql`${t.betrag} > 0`),
    check("praemien_art_check", sql`${t.auszahlungArt} is null or ${t.auszahlungArt} in ('ueberweisung', 'bar')`),
  ],
);
