// Alle Mailvorlagen an einer Stelle (TE-08). Jede Vorlage beschreibt Empfänger, Betreff und Inhalt als Bausteine;
// Rahmen, Text- und HTML-Fassung kommen aus mailInhalt() in src/server/mailLayout.ts. Versand: src/server/mail.ts.
// Neue Mail: hier eine Funktion ergänzen, die eine Mail zurückgibt, und sie mit sendeMailSicher() verschicken.
import { getProdukt } from "@/data/produkte";
import type { Aktion, Bestellposition, Bestellung, Kontaktanfrage } from "@/data/types";
import { ANMELDELINK_MINUTEN } from "@/lib/adminAuth";
import { ANFRAGE_ART_LABEL, PARTNER_ANGEBOTE, PFLICHTANGABEN, RUECKRUF_ZEITEN } from "@/lib/anfragen";
import { bestaetigungFrist, positionsPreis } from "@/lib/berechnungen";
import { BRAND, EMPFEHLUNG_MIN_ARTIKEL, EMPFEHLUNG_PRAEMIE } from "@/lib/brand";
import { adresseZeilen } from "@/lib/lieferadresse";
import { SITE_URL } from "@/lib/seo";
import { type Baustein, datum, euro, type Mail, mailInhalt, type TabellenZeile, teamAdresse, zeitpunkt } from "./mailLayout";

// ---------- Gemeinsame Teile ----------

const hallo = (name: string) => `Hallo ${name},`;
const verwaltungslink = (aktion: Aktion, token: string) => `${SITE_URL}/aktion/${aktion.code}?k=${token}`;
const linkAnfordern = () => `${SITE_URL}/aktion/link-anfordern`;

const aufstellung = (positionen: Bestellposition[]) => {
  const zeilen: (TabellenZeile & { anteil: number })[] = positionen.map((p) => {
    const pr = getProdukt(p.produktId)!;
    const preis = positionsPreis(p) ?? pr; // eingefrorener Preis der Bestellung
    return { name: pr.name, menge: p.menge, summe: preis.vk * p.menge, anteil: preis.gruppenanteil * p.menge };
  });
  return { zeilen, summe: zeilen.reduce((s, z) => s + z.summe, 0), anteil: zeilen.reduce((s, z) => s + z.anteil, 0) };
};

type Ansprechpartner = { name: string; telefon: string; email: string };
const ansprechText = (a: Ansprechpartner | null, vorspann: string) =>
  a ? `${vorspann} ${a.name}${a.telefon ? `, Tel. ${a.telefon}` : ""}, ${a.email}` : null;

// Lieferadresse (Paket 11): beim Anlegen optional, bis zum Bestellschluss Pflicht.
const lieferHinweis = (aktion: Aktion) =>
  aktion.lieferadresse
    ? `Lieferadresse: ${adresseZeilen(aktion.lieferadresse).join(", ")}. Ändern kannst du sie im Dashboard.`
    : `Bitte trag bis zum Bestellschluss im Dashboard ein, wohin wir liefern sollen (Lieferadresse).`;

// Team-Mails: Überschrift und Zeilen „Feld: Wert“ als vorformatierter Block, ohne Anrede und Gruß.
const teamInhalt = (bausteine: Baustein[]) => mailInhalt({ bausteine, gruss: null });

// ---------- Bestellungen ----------

export function bestellMail(aktion: Aktion, b: Bestellung): Mail {
  const { zeilen, summe, anteil } = aufstellung(b.positionen);
  const quelle = b.quelle === "haustuer" ? "Haustür (eingetragen)" : "Sammel-Link";
  const verkauftVon = b.teilnehmerId ? (aktion.teilnehmer.find((t) => t.id === b.teilnehmerId)?.name ?? "?") : "direkt über den Sammel-Link";
  const besteller = `${b.besteller.name}${b.besteller.email ? ` <${b.besteller.email}>` : ""}`;
  return {
    art: "bestellung_team", empfaenger: "team", aktionCode: aktion.code,
    an: teamAdresse(),
    antwortAn: b.besteller.email,
    betreff: `Neue Bestellung ${euro(summe)} – ${aktion.gruppenname} (${aktion.code})`,
    ...teamInhalt([
      { vor: [`Neue Bestellung – ${quelle}`, ``, `Aktion:       ${aktion.gruppenname} (${aktion.code})`, `Projekt:      ${aktion.projekt}`, `Zeitpunkt:    ${zeitpunkt(b.datum)}`, `Besteller:    ${besteller}`, `Verkauft von: ${verkauftVon}`].join("\n") },
      { tabelle: zeilen, summen: [{ label: "Summe (bar bei Übergabe)", betrag: summe, fett: true }, { label: "Anteil Gruppe", betrag: anteil }] },
      { klein: `Bestell-ID: ${b.id}` },
    ]),
  };
}

// An die bestellende Person (Sammel-Link): Aufstellung und Bestätigungslink. Erst nach dem Klick zählt die Bestellung.
export function bestaetigungsMail(aktion: Aktion, b: Bestellung, zugriffsToken: string): Mail {
  const { zeilen, summe } = aufstellung(b.positionen);
  const link = `${SITE_URL}/bestellung/${zugriffsToken}`;
  const frist = zeitpunkt(bestaetigungFrist(b, aktion).toISOString());
  return {
    art: "bestellung_bestaetigen", empfaenger: "bestellende", aktionCode: aktion.code,
    an: b.besteller.email,
    antwortAn: teamAdresse(),
    betreff: `Bitte bestätige deine Bestellung für ${aktion.gruppenname}`,
    ...mailInhalt({
      anrede: hallo(b.besteller.name),
      vorschau: `Bitte bestätige deine Bestellung bis ${frist} – erst dann zählt sie.`,
      bausteine: [
        `danke für deine Bestellung bei ${aktion.gruppenname} für „${aktion.projekt}“:`,
        { tabelle: zeilen, summen: [{ label: "Summe", betrag: summe, fett: true }] },
        `Bezahlt wird bei Übergabe an die Gruppe – nicht jetzt und nicht online. Geliefert wird gesammelt an die Gruppe, die dir die Ware vorbeibringt.`,
        `Bitte bestätige deine Bestellung bis ${frist} – erst dann zählt sie.`,
        { knopf: "Bestellung bestätigen", href: link },
        `Über denselben Link kannst du deine Bestellung nach der Bestätigung bis zum Bestellschluss ändern oder stornieren.`,
        { klein: `Du hast nichts bestellt? Dann ignoriere diese Mail einfach, die Bestellung verfällt von selbst.`, links: [{ text: "Hinweise für Bestellende", href: `${SITE_URL}/hinweise-bestellende` }] },
      ],
    }),
  };
}

// An die bestellende Person nach einer Änderung über ihren Link: aktualisierte Aufstellung.
export function bestellungGeaendertMail(aktion: Aktion, b: Bestellung, zugriffsToken: string): Mail {
  const { zeilen, summe } = aufstellung(b.positionen);
  const link = `${SITE_URL}/bestellung/${zugriffsToken}`;
  return {
    art: "bestellung_geaendert", empfaenger: "bestellende", aktionCode: aktion.code,
    an: b.besteller.email,
    antwortAn: teamAdresse(),
    betreff: `Deine geänderte Bestellung für ${aktion.gruppenname}`,
    ...mailInhalt({
      anrede: hallo(b.besteller.name),
      bausteine: [
        `deine Bestellung bei ${aktion.gruppenname} für „${aktion.projekt}“ ist geändert. Sie lautet jetzt:`,
        { tabelle: zeilen, summen: [{ label: "Summe", betrag: summe, fett: true }] },
        `Bezahlt wird bei Übergabe an die Gruppe – nicht online.`,
        { link: `Bis zum Bestellschluss am ${datum(aktion.endDatum)} kannst du sie hier weiter ändern oder stornieren:`, href: link },
      ],
    }),
  };
}

// Kurzer Hinweis ans Team, wenn Bestellende (über ihren Link) oder die Kontaktperson (im Dashboard) ändern oder stornieren.
export function bestellAenderungTeamMail(
  aktion: Aktion,
  b: Bestellung,
  vorher: Bestellposition[],
  art: "geaendert" | "storniert",
  von: "bestellende" | "kontaktperson" = "bestellende",
  verkauftVon?: { vorher: string | null; nachher: string | null },
): Mail {
  const alt = aufstellung(vorher);
  const neu = aufstellung(b.positionen);
  const liste = (a: typeof alt) => a.zeilen.map((z) => `  ${z.menge}× ${z.name}  ${euro(z.summe)}`);
  const wer = von === "kontaktperson" ? `von der Kontaktperson im Dashboard` : `von der bestellenden Person selbst`;
  const person = (id: string | null) => (id ? (aktion.teilnehmer.find((t) => t.id === id)?.name ?? "?") : "Direkt (Sammel-Link)");
  const titel = art === "storniert" ? "Bestellung storniert" : "Bestellung geändert";
  return {
    art: "bestellung_aenderung_team", empfaenger: "team", aktionCode: aktion.code,
    an: teamAdresse(),
    antwortAn: b.besteller.email || undefined,
    betreff: `${titel} – ${aktion.gruppenname} (${aktion.code})`,
    ...teamInhalt([
      {
        vor: [
          `${titel} – ${wer}`,
          ``,
          `Aktion:     ${aktion.gruppenname} (${aktion.code})`,
          `Besteller:  ${b.besteller.name}${b.besteller.email ? ` <${b.besteller.email}>` : ""}`,
          `Bestell-ID: ${b.id}`,
          ...(verkauftVon ? [`Verkauft von: ${person(verkauftVon.vorher)} → ${person(verkauftVon.nachher)}`] : []),
          ``,
          `Vorher (${euro(alt.summe)}):`,
          ...liste(alt),
          ...(art === "storniert" ? [``, `Jetzt: storniert – zählt nicht mehr.`] : [``, `Jetzt (${euro(neu.summe)}):`, ...liste(neu)]),
        ].join("\n"),
      },
    ]),
  };
}

// ---------- Aktion und Verwaltungslink ----------

// An die Kontaktperson: Verwaltungslink + Mitmachen-Link. Ins Dashboard geht es über den Verwaltungslink oder – wenn festgelegt – mit Aktionscode und Passwort.
export function aktionAngelegtMail(aktion: Aktion, token: string): Mail {
  return {
    art: "aktion_angelegt", empfaenger: "kontaktperson", aktionCode: aktion.code,
    an: aktion.kontakt.email,
    antwortAn: teamAdresse(),
    betreff: `Eure Aktion „${aktion.projekt}“ ist angelegt (${aktion.code})`,
    ...mailInhalt({
      anrede: hallo(aktion.kontakt.name),
      gruss: "Viel Erfolg!",
      bausteine: [
        `eure Aktion für ${aktion.gruppenname} ist angelegt. Aktionscode: ${aktion.code}`,
        { knopf: "1) Euer Dashboard", zusatz: "(nur für euch – nicht weiterleiten)", href: verwaltungslink(aktion, token) },
        {
          link: `2) Euer Gruppen-Link – einfach in die WhatsApp-Gruppe schicken. Jede:r trägt sich mit Namen ein und bekommt den eigenen Bestell-Link für Familie und Freunde. Bestellt wird nur über diese persönlichen Links, damit jede Bestellung in der richtigen Tüte landet:`,
          href: `${SITE_URL}/mitmachen/${aktion.code}`,
        },
        `Bestellschluss: ${datum(aktion.endDatum)}. Danach liefern wir alle Bestellungen in einer Lieferung an dich, pro Person vorsortiert. Den Versand übernehmen wir.`,
        lieferHinweis(aktion),
        `Eure Bestellenden zahlen bar bei der Übergabe. Nach der Lieferung bekommst du unsere Rechnung und zahlst sie bar oder per Überweisung – eine Online-Zahlung gibt es nicht.`,
        { link: `Tipp: Leg im Dashboard unter „Anmelden ohne Mail-Link“ ein Passwort fest. Dann kommst du jederzeit mit Aktionscode ${aktion.code} und Passwort unter „Mein Dashboard“ hinein:`, href: `${SITE_URL}/aktion/anmelden?code=${aktion.code}` },
        { link: `Link verloren oder versehentlich weitergeleitet? Hier bekommst du einen neuen:`, href: linkAnfordern() },
        { klein: `Es gelten unsere`, links: [{ text: "Nutzungsbedingungen für Gruppen", href: `${SITE_URL}/nutzungsbedingungen` }] },
      ],
    }),
  };
}

// Erinnerung an die Kontaktperson, wenn kurz vor dem Bestellschluss noch die Lieferadresse fehlt (Cron, einmal je Aktion).
export function lieferadresseErinnerungMail(aktion: Aktion, token: string): Mail {
  const vorbei = new Date(aktion.endDatum).getTime() <= Date.now();
  const satz = vorbei
    ? `der Bestellschluss eurer Aktion war am ${datum(aktion.endDatum)}. Damit wir eure Ware einkaufen und liefern können, fehlt uns noch deine Lieferadresse.`
    : `am ${datum(aktion.endDatum)} ist Bestellschluss für eure Aktion. Damit wir danach gleich liefern können, fehlt uns noch deine Lieferadresse.`;
  return {
    art: "lieferadresse_erinnerung", empfaenger: "kontaktperson", aktionCode: aktion.code,
    an: aktion.kontakt.email,
    antwortAn: teamAdresse(),
    betreff: `Bitte Lieferadresse eintragen – ${aktion.gruppenname} (${aktion.code})`,
    ...mailInhalt({
      anrede: hallo(aktion.kontakt.name),
      bausteine: [
        satz,
        `Bitte trag sie in eurem Dashboard ein – das dauert eine Minute.`,
        { knopf: "Lieferadresse eintragen", zusatz: "(nicht weiterleiten)", href: verwaltungslink(aktion, token) },
        `Wir liefern alles in einer Lieferung an dich, pro Person vorsortiert.`,
      ],
    }),
  };
}

// An die Kontaktperson: neuer Verwaltungslink (angefordert über „Link verloren?“ oder im Dashboard erneuert).
export function verwaltungslinkMail(aktion: Aktion, token: string): Mail {
  return {
    art: "verwaltungslink", empfaenger: "kontaktperson", aktionCode: aktion.code,
    an: aktion.kontakt.email,
    antwortAn: teamAdresse(),
    betreff: `Dein neuer Verwaltungslink für ${aktion.gruppenname} (${aktion.code})`,
    ...mailInhalt({
      anrede: hallo(aktion.kontakt.name),
      bausteine: [
        { link: `hier ist dein neuer Verwaltungslink für die Aktion „${aktion.projekt}“ (${aktion.code}):`, href: verwaltungslink(aktion, token) },
        `Der bisherige Link funktioniert ab sofort nicht mehr. Bitte gib den neuen nicht weiter – wer ihn hat, sieht alle Bestellungen.`,
        `Du hast keinen neuen Link angefordert? Dann antworte einfach auf diese Mail.`,
      ],
    }),
  };
}

export function neueAktionTeamMail(aktion: Aktion): Mail {
  return {
    art: "aktion_neu_team", empfaenger: "team", aktionCode: aktion.code,
    an: teamAdresse(),
    antwortAn: aktion.kontakt.email,
    betreff: `Neue Aktion: ${aktion.gruppenname} (${aktion.code})`,
    ...teamInhalt([
      {
        vor: [
          `Neue Aktion: ${aktion.gruppenname} (${aktion.code}) – ${aktion.projekt}, Ziel ${euro(aktion.zielbetrag)}, ca. ${aktion.teilnehmerGeplant ?? 0} Teilnehmende, PLZ ${aktion.plz}.`,
          `Kontakt: ${aktion.kontakt.name}, ${aktion.kontakt.email}, ${aktion.kontakt.telefon}`,
          `Bestellschluss: ${datum(aktion.endDatum)}`,
        ].join("\n"),
      },
    ]),
  };
}

// ---------- Interner Bereich ----------

// Anmeldung im internen Bereich (Paket 09). Der Link führt zur Login-Seite, die ihn per Klick einlöst.
export function adminAnmeldeMail(nutzer: { name: string; email: string }, schluessel: string): Mail {
  const link = `${SITE_URL}/admin/login?t=${encodeURIComponent(schluessel)}`;
  return {
    art: "admin_anmeldung", empfaenger: "intern",
    an: nutzer.email,
    betreff: `Anmeldung im internen Bereich – ${BRAND}`,
    ...mailInhalt({
      anrede: hallo(nutzer.name),
      bausteine: [
        `hier ist dein Anmeldelink für den internen Bereich. Er gilt ${ANMELDELINK_MINUTEN} Minuten und nur einmal.`,
        { knopf: "Anmelden", href: link, dunkel: true },
        { klein: `Du hast keine Anmeldung angefordert? Dann ignoriere diese Mail einfach.` },
      ],
    }),
  };
}

// Betrieb (Paket 16): Testmail an das eigene Konto, um Versand, SPF, DKIM und DMARC zu prüfen.
export function testMail(an: string): Mail {
  return {
    art: "testmail", empfaenger: "intern",
    an,
    betreff: `Testmail – ${BRAND}`,
    ...mailInhalt({
      bausteine: [
        `Diese Testmail wurde im internen Bereich (Betrieb) ausgelöst.`,
        `Zum Prüfen der Zustellbarkeit im Mailprogramm „Original anzeigen“ öffnen: SPF, DKIM und DMARC sollten „pass“ zeigen.`,
      ],
    }),
  };
}

// ---------- Anfragen (Kontaktformular, Rückruf, Musterpaket, Hersteller & Partner) ----------

export function kontaktMail(k: { name: string; email: string; gruppe: string; nachricht: string }): Mail {
  return {
    art: "kontaktanfrage", empfaenger: "team",
    betreffLog: "Kontaktanfrage",
    an: teamAdresse(),
    antwortAn: k.email,
    betreff: `Kontaktanfrage: ${k.name}`,
    ...teamInhalt([{ vor: `Kontaktanfrage von ${k.name} <${k.email}>${k.gruppe ? ` (${k.gruppe})` : ""}:\n\n${k.nachricht}` }, { link: "Bearbeiten:", href: `${SITE_URL}/admin/anfragen` }]),
  };
}

// Rückruf, Musterpaket, Hersteller & Partner (AD-09, WE-06): kurze Übersicht ans Team, Bearbeitung unter /admin/anfragen.
// Name, Firma und Adressen nie im Betreff fürs Protokoll.
export function anfrageTeamMail(a: Kontaktanfrage): Mail {
  const d = a.daten;
  const zeilen = [
    `${ANFRAGE_ART_LABEL[a.art]} – neue Anfrage`,
    ``,
    `Name:     ${a.name}`,
    ...(a.email ? [`E-Mail:   ${a.email}`] : []),
    ...(d.telefon ? [`Telefon:  ${d.telefon}`] : []),
    ...(d.zeit ? [`Erreichbar: ${RUECKRUF_ZEITEN[d.zeit]}`] : []),
    ...(a.gruppe ? [`Gruppe:   ${a.gruppe}`] : []),
    ...(d.teilnehmer ? [`Gruppengröße: ca. ${d.teilnehmer}`] : []),
    ...(d.adresse ? [`Versand an: ${adresseZeilen(d.adresse).join(", ")}`] : []),
    ...(d.firma ? [`Firma:    ${d.firma}`] : []),
    ...(d.website ? [`Website:  ${d.website}`] : []),
    ...(d.angebot ? [`Angebot:  ${PARTNER_ANGEBOTE[d.angebot]}`] : []),
    ...(d.kategorie ? [`Kategorie: ${d.kategorie}`] : []),
    ...(d.pflichtangaben ? [`Pflichtangaben vorhanden: ${PFLICHTANGABEN[d.pflichtangaben]}`] : []),
    ...(a.nachricht ? [``, a.nachricht] : []),
  ];
  return {
    art: `anfrage_${a.art}`, empfaenger: "team",
    betreffLog: `Anfrage ${ANFRAGE_ART_LABEL[a.art]}`,
    an: teamAdresse(),
    antwortAn: a.email || undefined,
    betreff: a.art === "partner" ? `${ANFRAGE_ART_LABEL[a.art]}: ${d.firma}` : `${ANFRAGE_ART_LABEL[a.art]}: ${a.name}`,
    ...teamInhalt([{ vor: zeilen.join("\n") }, { link: "Bearbeiten:", href: `${SITE_URL}/admin/anfragen` }]),
  };
}

// ---------- Ablauf der Aktion (Paket 10): Mail an die Kontaktperson bei Verlängerung, Pause, Storno und Lieferung ----------

export type AblaufAenderung =
  | { art: "verlaengert"; vorher: string }
  | { art: "pausiert" }
  | { art: "fortgesetzt" }
  | { art: "storniert" }
  | { art: "eingekauft" }
  | { art: "geliefert" }
  | { art: "liefertermin"; vorher: string | null };

function ablaufText(aktion: Aktion, a: AblaufAenderung): { betreff: string; absaetze: string[] } {
  const termin = aktion.liefertermin ? datum(`${aktion.liefertermin}T12:00:00Z`) : null;
  const lieferung = termin ? `Liefertermin: ${termin}.` : "Den Liefertermin teilen wir dir mit, sobald er feststeht.";
  switch (a.art) {
    case "verlaengert":
      return {
        betreff: `Bestellschluss verlängert bis ${datum(aktion.endDatum)}`,
        absaetze: [
          `wir haben den Bestellschluss eurer Aktion von ${datum(a.vorher)} auf ${datum(aktion.endDatum)} verlängert.`,
          `Bis dahin nehmen der Sammel-Link, die persönlichen Bestell-Links und die Haustür-Erfassung wieder Bestellungen an.`,
        ],
      };
    case "pausiert":
      return {
        betreff: "Eure Aktion ist pausiert",
        absaetze: [
          `wir haben eure Aktion vorübergehend pausiert. Solange nimmt der Sammel-Link keine Bestellungen an; bestehende Bestellungen bleiben erhalten.`,
          `Wir melden uns, sobald es weitergeht. Fragen? Antworte einfach auf diese Mail.`,
        ],
      };
    case "fortgesetzt":
      return { betreff: "Eure Aktion geht weiter", absaetze: [`eure Aktion ist nicht mehr pausiert. Bestellschluss ist am ${datum(aktion.endDatum)}.`] };
    case "storniert":
      return {
        betreff: "Eure Aktion wurde storniert",
        absaetze: [
          `eure Aktion wurde storniert. Es werden keine Bestellungen mehr angenommen und es wird nichts geliefert oder berechnet.`,
          `Bitte gib deinen Teilnehmenden Bescheid, damit sie ihre Bestellenden informieren. Fragen? Antworte einfach auf diese Mail.`,
        ],
      };
    case "eingekauft":
      return { betreff: "Eure Ware ist eingekauft", absaetze: [`wir haben die bestellte Ware eingekauft und packen sie jetzt pro Person vorsortiert.`, lieferung] };
    case "geliefert":
      return {
        betreff: "Eure Lieferung ist da",
        absaetze: [`laut unseren Unterlagen ist eure Lieferung bei dir angekommen. Viel Spaß beim Verteilen!`, `Unsere Rechnung zahlst du danach bar oder per Überweisung – eine Online-Zahlung gibt es nicht.`],
      };
    case "liefertermin":
      return {
        betreff: termin ? `Liefertermin: ${termin}` : "Liefertermin wird neu abgestimmt",
        absaetze: [
          termin
            ? a.vorher
              ? `der Liefertermin eurer Aktion hat sich geändert: neu ist der ${termin} (bisher ${datum(`${a.vorher}T12:00:00Z`)}).`
              : `wir liefern eure Bestellungen am ${termin} in einer Lieferung an dich, pro Person vorsortiert.`
            : `der bisherige Liefertermin gilt nicht mehr. Wir melden uns mit einem neuen Termin.`,
        ],
      };
  }
}

export function aktionAblaufMail(aktion: Aktion, token: string, a: AblaufAenderung, ansprechpartner: Ansprechpartner | null): Mail {
  const { betreff, absaetze } = ablaufText(aktion, a);
  const kontakt = ansprechText(ansprechpartner, "Deine Ansprechperson bei uns:");
  return {
    art: `ablauf_${a.art}`, empfaenger: "kontaktperson", aktionCode: aktion.code,
    an: aktion.kontakt.email,
    antwortAn: ansprechpartner?.email || teamAdresse(),
    betreff: `${betreff} – ${aktion.gruppenname} (${aktion.code})`,
    ...mailInhalt({
      anrede: hallo(aktion.kontakt.name),
      bausteine: [...absaetze, { link: `Alle Details in eurem Dashboard (nicht weiterleiten):`, href: verwaltungslink(aktion, token) }, ...(kontakt ? [kontakt] : [])],
    }),
  };
}

// ---------- Rechnung (Paket 12): an die Kontaktperson, PDF im Anhang ----------

export function rechnungMail(
  aktion: Aktion,
  token: string,
  r: { art: "rechnung" | "storno"; nummer: string; betrag: number; faelligAm: string | null; bank: { inhaber: string; iban: string } },
  pdf: { dateiname: string; inhalt: Uint8Array },
  ansprechpartner: Ansprechpartner | null,
): Mail {
  const absaetze =
    r.art === "storno"
      ? [`anbei die Stornorechnung ${r.nummer}. Die ursprüngliche Rechnung ist damit aufgehoben; du bekommst von uns eine neue Rechnung.`]
      : [
          `anbei unsere Rechnung ${r.nummer} für eure Aktion über ${euro(r.betrag)}.`,
          ...(r.betrag > 0
            ? [
                `Bitte zahl den Betrag${r.faelligAm ? ` bis zum ${datum(`${r.faelligAm}T12:00:00Z`)}` : ""} bar an unser Team oder per Überweisung` +
                  (r.bank.iban ? ` an ${r.bank.inhaber}, IBAN ${r.bank.iban.replace(/(.{4})/g, "$1 ").trim()}, Verwendungszweck ${r.nummer}.` : "."),
                `Eine Online-Zahlung gibt es nicht. Sobald dein Geld da ist, siehst du das im Dashboard.`,
              ]
            : []),
        ];
  const kontakt = ansprechText(ansprechpartner, "Fragen? Deine Ansprechperson:");
  return {
    art: r.art === "storno" ? "stornorechnung" : "rechnung", empfaenger: "kontaktperson", aktionCode: aktion.code,
    an: aktion.kontakt.email,
    antwortAn: ansprechpartner?.email || teamAdresse(),
    betreff: `${r.art === "storno" ? "Stornorechnung" : "Rechnung"} ${r.nummer} – ${aktion.gruppenname} (${aktion.code})`,
    ...mailInhalt({
      anrede: hallo(aktion.kontakt.name),
      bausteine: [...absaetze, { link: `Die Abrechnung findest du auch in eurem Dashboard (nicht weiterleiten):`, href: verwaltungslink(aktion, token) }, ...(kontakt ? [kontakt] : [])],
    }),
    anhaenge: [{ dateiname: pdf.dateiname, inhalt: pdf.inhalt, typ: "application/pdf" }],
  };
}

// ---------- Empfehlungsprogramm (Werbeprämie) ----------

const empfehlungslink = (code: string) => `${SITE_URL}/aktion-starten?empfehlung=${encodeURIComponent(code)}`;
const statuslink = (token: string) => `${SITE_URL}/empfehlen/status/${token}`;

// Nach der Anmeldung (oder erneuter Anmeldung mit derselben Adresse): Empfehlungscode, Link zum Weitergeben, Statuslink.
export function werbendeAnmeldungMail(w: { name: string; email: string; code: string }, statusToken: string): Mail {
  return {
    art: "empfehlung_anmeldung", empfaenger: "werbende",
    betreffLog: "Dein Empfehlungscode",
    an: w.email,
    antwortAn: teamAdresse(),
    betreff: `Dein Empfehlungscode ${w.code} – ${BRAND}`,
    ...mailInhalt({
      anrede: hallo(w.name),
      bausteine: [
        `schön, dass du uns weiterempfiehlst! Dein Empfehlungscode: ${w.code}`,
        { link: `Gib diesen Link an Vereine, Schulklassen oder Abijahrgänge weiter. Wer darüber eine Aktion anlegt, ist dir zugeordnet:`, href: empfehlungslink(w.code) },
        `Für jede so angelegte Aktion, die mit mindestens ${EMPFEHLUNG_MIN_ARTIKEL} verkauften Artikeln abgeschlossen (geliefert und bezahlt) ist, bekommst du ${euro(EMPFEHLUNG_PRAEMIE)} Prämie. Wir zahlen sie bar oder per Überweisung aus und melden uns dazu bei dir.`,
        `Hier siehst du jederzeit, welche Gruppen du geworben hast und wie es um deine Prämien steht.`,
        { knopf: "Meine Empfehlungen ansehen", zusatz: "(nicht weiterleiten)", href: statuslink(statusToken) },
        { klein: `Es gelten unsere`, links: [{ text: "Teilnahmebedingungen", href: `${SITE_URL}/empfehlen` }] },
      ],
    }),
  };
}

// An die werbende Person, sobald die Prämie entstanden ist (Aktion abgeschlossen).
export function praemieVerdientMail(aktion: Aktion, p: { betrag: number; werbende: { name: string; email: string; statusToken: string } }): Mail {
  return {
    art: "praemie_verdient", empfaenger: "werbende", aktionCode: aktion.code,
    betreffLog: "Deine Prämie",
    an: p.werbende.email,
    antwortAn: teamAdresse(),
    betreff: `Deine Prämie über ${euro(p.betrag)} – ${BRAND}`,
    ...mailInhalt({
      anrede: hallo(p.werbende.name),
      bausteine: [
        `die Aktion von ${aktion.gruppenname}, die über deinen Empfehlungscode angelegt wurde, ist abgeschlossen. Dafür bekommst du ${euro(p.betrag)} Prämie – danke!`,
        `Wir zahlen die Prämie bar oder per Überweisung aus und melden uns dazu in den nächsten Tagen bei dir. Bitte schick uns keine Bankdaten über ein Formular; antworte einfach auf diese Mail, wenn du Fragen hast.`,
        { link: `Deine Empfehlungen im Überblick (nicht weiterleiten):`, href: statuslink(p.werbende.statusToken) },
      ],
    }),
  };
}

// Ans Team: Prämie ist fällig und muss außerhalb der Website ausgezahlt und im Admin vermerkt werden.
export function praemieTeamMail(aktion: Aktion, p: { betrag: number; werbende: { name: string; email: string } }): Mail {
  return {
    art: "praemie_team", empfaenger: "team", aktionCode: aktion.code,
    an: teamAdresse(),
    antwortAn: p.werbende.email,
    betreff: `Prämie fällig ${euro(p.betrag)} – ${aktion.gruppenname} (${aktion.code})`,
    ...teamInhalt([
      { vor: [`Prämie fällig: ${euro(p.betrag)}`, ``, `Aktion:   ${aktion.gruppenname} (${aktion.code}) – abgeschlossen`, `Werbende: ${p.werbende.name} <${p.werbende.email}>`].join("\n") },
      { link: `Bitte bar oder per Überweisung auszahlen und hier als ausgezahlt vermerken:`, href: `${SITE_URL}/admin/empfehlungen` },
    ]),
  };
}
