// E-Mail-Versand. Mit SMTP-Daten in der Umgebung wird echt versendet; sonst landet jede Mail als .eml
// im Ordner "postausgang/" (lokal zum Ansehen in Outlook/Thunderbird). Auf Staging nur an STAGING_MAIL_AN (Paket 16).
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";
import { MAIL_EMPFAENGER, type MailEmpfaenger } from "@/data/admin";
import { getProdukt } from "@/data/produkte";
import type { Aktion, Bestellposition, Bestellung, Kontaktanfrage } from "@/data/types";
import { ANFRAGE_ART_LABEL, PARTNER_ANGEBOTE, PFLICHTANGABEN, RUECKRUF_ZEITEN } from "@/lib/anfragen";
import { ANMELDELINK_MINUTEN } from "@/lib/adminAuth";
import { bestaetigungFrist } from "@/lib/berechnungen";
import { BRAND, EMPFEHLUNG_MIN_ARTIKEL, EMPFEHLUNG_PRAEMIE } from "@/lib/brand";
import { adresseZeilen } from "@/lib/lieferadresse";
import { SITE_URL } from "@/lib/seo";
import { istStaging } from "@/lib/umgebung";
import { db } from "./db";
import { meldeFehler } from "./fehlerbericht";
import { fehlerInfo, log } from "./log";
import { mailLog } from "./schema";

const html = (s: string) => s.replace(/[&<>"']/g, (z) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[z]!);
const euro = (n: number) => new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(n);
const zeitpunkt = (iso: string) => new Date(iso).toLocaleString("de-DE", { timeZone: "Europe/Berlin" });
const datum = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" });

type Anhang = { dateiname: string; inhalt: Uint8Array; typ: string };
type Mail = {
  // Für das Mail-Protokoll (Tabelle mail_log): Art der Mail, Empfänger-Typ, Aktion. Die Adresse wird nie protokolliert.
  art: string;
  empfaenger: MailEmpfaenger;
  aktionCode?: string;
  // Betreff fürs Protokoll, falls der echte Betreff personenbezogene Daten enthält (z. B. Name bei Kontaktanfragen)
  betreffLog?: string;
  an: string;
  betreff: string;
  text: string;
  html: string;
  antwortAn?: string;
  anhaenge?: Anhang[];
};

export type Versandstatus = "versendet" | "postausgang" | "unterdrueckt";

// Staging (UMGEBUNG=staging): jede Mail geht an STAGING_MAIL_AN statt an den echten Empfänger, mit „[Staging]“ im
// Betreff. Ohne STAGING_MAIL_AN wird mit SMTP gar nichts versendet (Status „unterdrueckt“).
export function stagingZiel(m: Mail, env: Record<string, string | undefined> = process.env): Mail | null {
  const an = (env.STAGING_MAIL_AN ?? "").trim();
  if (!an) return null;
  const hinweis = `Testumgebung: Diese Mail ging eigentlich an ${MAIL_EMPFAENGER[m.empfaenger]} (${m.art}).`;
  return {
    ...m,
    an,
    antwortAn: undefined,
    betreff: `[Staging] ${m.betreff}`,
    text: `${hinweis}\n\n${m.text}`,
    html: `<p style="font-family:Arial,sans-serif;background:#fde68a;padding:8px">${html(hinweis)}</p>${m.html}`,
  };
}

export async function sendeMail(m: Mail): Promise<Versandstatus> {
  const staging = istStaging();
  if (staging) {
    const umgeleitet = stagingZiel(m);
    if (!umgeleitet && process.env.SMTP_HOST) return "unterdrueckt";
    if (umgeleitet) m = umgeleitet;
  }
  const nachricht = {
    from: process.env.MAIL_ABSENDER || `${BRAND} <noreply@localhost>`,
    to: m.an,
    subject: m.betreff,
    text: m.text,
    html: m.html,
    replyTo: m.antwortAn || undefined,
    attachments: m.anhaenge?.map((a) => ({ filename: a.dateiname, content: Buffer.from(a.inhalt), contentType: a.typ })),
  };
  if (process.env.SMTP_HOST) {
    const port = Number(process.env.SMTP_PORT || 587);
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
    await transport.sendMail(nachricht);
    return "versendet";
  }
  const transport = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "windows" });
  const info = await transport.sendMail(nachricht);
  const ordner = path.join(process.cwd(), "postausgang");
  await mkdir(ordner, { recursive: true });
  const datei = `${new Date().toISOString().replace(/[:.]/g, "-")}_${m.art}.eml`;
  await writeFile(path.join(ordner, datei), info.message as Buffer);
  log("info", "mail_postausgang", { art: m.art, datei: `postausgang/${datei}` });
  return "postausgang";
}

// Fehler beim Mailversand sollen nie eine Bestellung oder Aktion verhindern. Jede Mail landet im Mail-Protokoll
// (Admin „Betrieb“); Fehler werden zusätzlich bereinigt geloggt und an den Fehlerdienst gemeldet.
export async function sendeMailSicher(m: Mail): Promise<Versandstatus | "fehler"> {
  let status: Versandstatus | "fehler";
  let code: string | null = null;
  try {
    status = await sendeMail(m);
  } catch (e) {
    status = "fehler";
    const info = fehlerInfo(e);
    code = info.code ?? info.typ;
    log("fehler", "mail_fehlgeschlagen", { art: m.art, empfaenger: m.empfaenger, aktionCode: m.aktionCode ?? null, fehler: info });
    await meldeFehler(e, { quelle: "mail" });
  }
  await mailProtokollieren(m, status, code);
  return status;
}

async function mailProtokollieren(m: Mail, status: Versandstatus | "fehler", fehler: string | null) {
  try {
    const d = await db();
    await d.insert(mailLog).values({
      id: `m_${randomUUID()}`,
      art: m.art.slice(0, 60),
      empfaenger: m.empfaenger,
      betreff: (m.betreffLog ?? m.betreff).slice(0, 300),
      status,
      umgeleitet: istStaging() && status !== "unterdrueckt" && !!process.env.STAGING_MAIL_AN?.trim(),
      fehler: fehler?.slice(0, 60) ?? null,
      aktionCode: m.aktionCode ?? null,
    });
  } catch (e) {
    log("warn", "mail_protokoll_fehlgeschlagen", { fehler: fehlerInfo(e) });
  }
}

const teamAdresse = () => process.env.BESTELL_MAIL_AN || "bestellungen@localhost";

export function bestellMail(aktion: Aktion, b: Bestellung): Mail {
  const zeilen = b.positionen.map((p) => {
    const pr = getProdukt(p.produktId)!;
    return { name: pr.name, menge: p.menge, summe: pr.vk * p.menge, anteil: pr.gruppenanteil * p.menge };
  });
  const summe = zeilen.reduce((s, z) => s + z.summe, 0);
  const anteil = zeilen.reduce((s, z) => s + z.anteil, 0);
  const quelle = b.quelle === "haustuer" ? "Haustür (eingetragen)" : "Sammel-Link";
  const verkauftVon = b.teilnehmerId ? (aktion.teilnehmer.find((t) => t.id === b.teilnehmerId)?.name ?? "?") : "direkt über den Sammel-Link";
  const besteller = `${b.besteller.name}${b.besteller.email ? ` <${b.besteller.email}>` : ""}`;
  return {
    art: "bestellung_team", empfaenger: "team", aktionCode: aktion.code,
    an: teamAdresse(),
    antwortAn: b.besteller.email,
    betreff: `Neue Bestellung ${euro(summe)} – ${aktion.gruppenname} (${aktion.code})`,
    text: [
      `Neue Bestellung – ${quelle}`,
      ``,
      `Aktion:       ${aktion.gruppenname} (${aktion.code})`,
      `Projekt:      ${aktion.projekt}`,
      `Zeitpunkt:    ${zeitpunkt(b.datum)}`,
      `Besteller:    ${besteller}`,
      `Verkauft von: ${verkauftVon}`,
      ``,
      ...zeilen.map((z) => `  ${z.menge}× ${z.name}  ${euro(z.summe)}`),
      ``,
      `Summe (bar bei Übergabe): ${euro(summe)}`,
      `Anteil Gruppe:            ${euro(anteil)}`,
      ``,
      `Bestell-ID: ${b.id}`,
    ].join("\n"),
    html: `<h2 style="font-family:Arial,sans-serif">Neue Bestellung – ${html(quelle)}</h2>
      <p style="font-family:Arial,sans-serif"><strong>${html(aktion.gruppenname)}</strong> (${html(aktion.code)}) – ${html(aktion.projekt)}<br>
      ${html(zeitpunkt(b.datum))} · ${html(besteller)}<br>Verkauft von: ${html(verkauftVon)}</p>
      <table style="font-family:Arial,sans-serif;border-collapse:collapse" cellpadding="6">
        ${zeilen.map((z) => `<tr><td>${z.menge}×</td><td>${html(z.name)}</td><td align="right">${euro(z.summe)}</td></tr>`).join("")}
        <tr style="border-top:1px solid #ccc"><td></td><td><strong>Summe (bar bei Übergabe)</strong></td><td align="right"><strong>${euro(summe)}</strong></td></tr>
        <tr><td></td><td>Anteil Gruppe</td><td align="right">${euro(anteil)}</td></tr>
      </table>
      <p style="font-family:Arial,sans-serif;color:#777;font-size:12px">Bestell-ID ${html(b.id)}</p>`,
  };
}

// An die bestellende Person (Sammel-Link): Aufstellung und Bestätigungslink. Erst nach dem Klick zählt die Bestellung.
export function bestaetigungsMail(aktion: Aktion, b: Bestellung, zugriffsToken: string): Mail {
  const zeilen = b.positionen.map((p) => {
    const pr = getProdukt(p.produktId)!;
    return { name: pr.name, menge: p.menge, summe: pr.vk * p.menge };
  });
  const summe = zeilen.reduce((s, z) => s + z.summe, 0);
  const link = `${SITE_URL}/bestellung/${zugriffsToken}`;
  const frist = zeitpunkt(bestaetigungFrist(b, aktion).toISOString());
  return {
    art: "bestellung_bestaetigen", empfaenger: "bestellende", aktionCode: aktion.code,
    an: b.besteller.email,
    antwortAn: teamAdresse(),
    betreff: `Bitte bestätige deine Bestellung für ${aktion.gruppenname}`,
    text: [
      `Hallo ${b.besteller.name},`,
      ``,
      `danke für deine Bestellung bei ${aktion.gruppenname} für „${aktion.projekt}“:`,
      ``,
      ...zeilen.map((z) => `  ${z.menge}× ${z.name}  ${euro(z.summe)}`),
      ``,
      `Summe: ${euro(summe)}`,
      `Bezahlt wird bei Übergabe an die Gruppe – nicht jetzt und nicht online. Geliefert wird gesammelt an die Gruppe, die dir die Ware vorbeibringt.`,
      ``,
      `Bitte bestätige deine Bestellung bis ${frist} über diesen Link – erst dann zählt sie:`,
      link,
      ``,
      `Über denselben Link kannst du deine Bestellung nach der Bestätigung bis zum Bestellschluss ändern oder stornieren.`,
      ``,
      `Du hast nichts bestellt? Dann ignoriere diese Mail einfach, die Bestellung verfällt von selbst.`,
      ``,
      `Hinweise für Bestellende: ${SITE_URL}/hinweise-bestellende`,
      ``,
      `${BRAND}`,
    ].join("\n"),
    html: `<p style="font-family:Arial,sans-serif">Hallo ${html(b.besteller.name)},</p>
      <p style="font-family:Arial,sans-serif">danke für deine Bestellung bei <strong>${html(aktion.gruppenname)}</strong> für „${html(aktion.projekt)}“:</p>
      <table style="font-family:Arial,sans-serif;border-collapse:collapse" cellpadding="6">
        ${zeilen.map((z) => `<tr><td>${z.menge}×</td><td>${html(z.name)}</td><td align="right">${euro(z.summe)}</td></tr>`).join("")}
        <tr style="border-top:1px solid #ccc"><td></td><td><strong>Summe</strong></td><td align="right"><strong>${euro(summe)}</strong></td></tr>
      </table>
      <p style="font-family:Arial,sans-serif">Bezahlt wird bei Übergabe an die Gruppe – nicht jetzt und nicht online. Geliefert wird gesammelt an die Gruppe, die dir die Ware vorbeibringt.</p>
      <p style="font-family:Arial,sans-serif"><a href="${html(link)}" style="display:inline-block;background:#b53f1f;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Bestellung bestätigen</a></p>
      <p style="font-family:Arial,sans-serif">Bitte bis ${html(frist)} bestätigen – erst dann zählt deine Bestellung. Falls der Knopf nicht geht: <a href="${html(link)}">${html(link)}</a></p>
      <p style="font-family:Arial,sans-serif">Über denselben Link kannst du deine Bestellung nach der Bestätigung bis zum Bestellschluss ändern oder stornieren.</p>
      <p style="font-family:Arial,sans-serif;color:#777;font-size:12px">Du hast nichts bestellt? Dann ignoriere diese Mail einfach, die Bestellung verfällt von selbst. <a href="${html(`${SITE_URL}/hinweise-bestellende`)}">Hinweise für Bestellende</a></p>`,
  };
}

const aufstellung = (positionen: Bestellposition[]) => {
  const zeilen = positionen.map((p) => {
    const pr = getProdukt(p.produktId)!;
    return { name: pr.name, menge: p.menge, summe: pr.vk * p.menge };
  });
  return { zeilen, summe: zeilen.reduce((s, z) => s + z.summe, 0) };
};

// An die bestellende Person nach einer Änderung über ihren Link: aktualisierte Aufstellung.
export function bestellungGeaendertMail(aktion: Aktion, b: Bestellung, zugriffsToken: string): Mail {
  const { zeilen, summe } = aufstellung(b.positionen);
  const link = `${SITE_URL}/bestellung/${zugriffsToken}`;
  return {
    art: "bestellung_geaendert", empfaenger: "bestellende", aktionCode: aktion.code,
    an: b.besteller.email,
    antwortAn: teamAdresse(),
    betreff: `Deine geänderte Bestellung für ${aktion.gruppenname}`,
    text: [
      `Hallo ${b.besteller.name},`,
      ``,
      `deine Bestellung bei ${aktion.gruppenname} für „${aktion.projekt}“ ist geändert. Sie lautet jetzt:`,
      ``,
      ...zeilen.map((z) => `  ${z.menge}× ${z.name}  ${euro(z.summe)}`),
      ``,
      `Summe: ${euro(summe)}`,
      `Bezahlt wird bei Übergabe an die Gruppe – nicht online.`,
      ``,
      `Bis zum Bestellschluss am ${datum(aktion.endDatum)} kannst du sie hier weiter ändern oder stornieren:`,
      link,
      ``,
      `${BRAND}`,
    ].join("\n"),
    html: `<p style="font-family:Arial,sans-serif">Hallo ${html(b.besteller.name)},</p>
      <p style="font-family:Arial,sans-serif">deine Bestellung bei <strong>${html(aktion.gruppenname)}</strong> für „${html(aktion.projekt)}“ ist geändert. Sie lautet jetzt:</p>
      <table style="font-family:Arial,sans-serif;border-collapse:collapse" cellpadding="6">
        ${zeilen.map((z) => `<tr><td>${z.menge}×</td><td>${html(z.name)}</td><td align="right">${euro(z.summe)}</td></tr>`).join("")}
        <tr style="border-top:1px solid #ccc"><td></td><td><strong>Summe</strong></td><td align="right"><strong>${euro(summe)}</strong></td></tr>
      </table>
      <p style="font-family:Arial,sans-serif">Bezahlt wird bei Übergabe an die Gruppe – nicht online.</p>
      <p style="font-family:Arial,sans-serif">Bis zum Bestellschluss am ${html(datum(aktion.endDatum))} kannst du sie hier weiter ändern oder stornieren: <a href="${html(link)}">${html(link)}</a></p>
      <p style="font-family:Arial,sans-serif">${html(BRAND)}</p>`,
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
  const text = [
    `${art === "storniert" ? "Bestellung storniert" : "Bestellung geändert"} – ${wer}`,
    ``,
    `Aktion:     ${aktion.gruppenname} (${aktion.code})`,
    `Besteller:  ${b.besteller.name}${b.besteller.email ? ` <${b.besteller.email}>` : ""}`,
    `Bestell-ID: ${b.id}`,
    ...(verkauftVon ? [`Verkauft von: ${person(verkauftVon.vorher)} → ${person(verkauftVon.nachher)}`] : []),
    ``,
    `Vorher (${euro(alt.summe)}):`,
    ...liste(alt),
    ...(art === "storniert" ? [``, `Jetzt: storniert – zählt nicht mehr.`] : [``, `Jetzt (${euro(neu.summe)}):`, ...liste(neu)]),
  ].join("\n");
  return {
    art: "bestellung_aenderung_team", empfaenger: "team", aktionCode: aktion.code,
    an: teamAdresse(),
    antwortAn: b.besteller.email || undefined,
    betreff: `${art === "storniert" ? "Bestellung storniert" : "Bestellung geändert"} – ${aktion.gruppenname} (${aktion.code})`,
    text,
    html: `<pre style="font-family:Arial,sans-serif;white-space:pre-wrap">${html(text)}</pre>`,
  };
}

// An die Kontaktperson: Verwaltungslink + Mitmachen-Link. Der Verwaltungslink ist der einzige Zugang zum Dashboard.
export function aktionAngelegtMail(aktion: Aktion, token: string): Mail {
  const verwaltung = `${SITE_URL}/aktion/${aktion.code}?k=${token}`;
  const mitmachen = `${SITE_URL}/mitmachen/${aktion.code}`;
  return {
    art: "aktion_angelegt", empfaenger: "kontaktperson", aktionCode: aktion.code,
    an: aktion.kontakt.email,
    antwortAn: teamAdresse(),
    betreff: `Eure Aktion „${aktion.projekt}“ ist angelegt (${aktion.code})`,
    text: [
      `Hallo ${aktion.kontakt.name},`,
      ``,
      `eure Aktion für ${aktion.gruppenname} ist angelegt. Aktionscode: ${aktion.code}`,
      ``,
      `1) Euer Dashboard (nur für euch – nicht weiterleiten):`,
      verwaltung,
      ``,
      `2) Link für alle Teilnehmenden – jede:r trägt sich mit Namen ein und bekommt den persönlichen Bestell-Link:`,
      mitmachen,
      ``,
      `Bestellschluss: ${datum(aktion.endDatum)}. Danach liefern wir alle Bestellungen in einer Lieferung an dich, pro Person vorsortiert. Den Versand übernehmen wir.`,
      lieferHinweis(aktion),
      `Eure Bestellenden zahlen bar bei der Übergabe. Nach der Lieferung bekommst du unsere Rechnung und zahlst sie bar oder per Überweisung – eine Online-Zahlung gibt es nicht.`,
      ``,
      `Es gelten unsere Nutzungsbedingungen für Gruppen: ${SITE_URL}/nutzungsbedingungen`,
      ``,
      `Link verloren oder versehentlich weitergeleitet? Hier bekommst du einen neuen: ${linkAnfordern()}`,
      ``,
      `Viel Erfolg!`,
      `${BRAND}`,
    ].join("\n"),
    html: `<p style="font-family:Arial,sans-serif">Hallo ${html(aktion.kontakt.name)},</p>
      <p style="font-family:Arial,sans-serif">eure Aktion für <strong>${html(aktion.gruppenname)}</strong> ist angelegt. Aktionscode: <strong>${html(aktion.code)}</strong></p>
      <p style="font-family:Arial,sans-serif"><strong>1) Euer Dashboard</strong> (nur für euch – nicht weiterleiten):<br><a href="${html(verwaltung)}">${html(verwaltung)}</a></p>
      <p style="font-family:Arial,sans-serif"><strong>2) Link für alle Teilnehmenden</strong> – jede:r trägt sich mit Namen ein und bekommt den persönlichen Bestell-Link:<br><a href="${html(mitmachen)}">${html(mitmachen)}</a></p>
      <p style="font-family:Arial,sans-serif">Bestellschluss: ${html(datum(aktion.endDatum))}. Danach liefern wir alle Bestellungen in einer Lieferung an dich, pro Person vorsortiert. Den Versand übernehmen wir.</p>
      <p style="font-family:Arial,sans-serif">${html(lieferHinweis(aktion))}</p>
      <p style="font-family:Arial,sans-serif">Eure Bestellenden zahlen bar bei der Übergabe. Nach der Lieferung bekommst du unsere Rechnung und zahlst sie bar oder per Überweisung – eine Online-Zahlung gibt es nicht.</p>
      <p style="font-family:Arial,sans-serif;color:#777;font-size:12px">Es gelten unsere <a href="${html(`${SITE_URL}/nutzungsbedingungen`)}">Nutzungsbedingungen für Gruppen</a>.</p>
      <p style="font-family:Arial,sans-serif">Link verloren oder versehentlich weitergeleitet? Hier bekommst du einen neuen: <a href="${html(linkAnfordern())}">${html(linkAnfordern())}</a></p>
      <p style="font-family:Arial,sans-serif">Viel Erfolg!<br>${html(BRAND)}</p>`,
  };
}

const linkAnfordern = () => `${SITE_URL}/aktion/link-anfordern`;

// Lieferadresse (Paket 11): beim Anlegen optional, bis zum Bestellschluss Pflicht.
const lieferHinweis = (aktion: Aktion) =>
  aktion.lieferadresse
    ? `Lieferadresse: ${adresseZeilen(aktion.lieferadresse).join(", ")}. Ändern kannst du sie im Dashboard.`
    : `Bitte trag bis zum Bestellschluss im Dashboard ein, wohin wir liefern sollen (Lieferadresse).`;

// Erinnerung an die Kontaktperson, wenn kurz vor dem Bestellschluss noch die Lieferadresse fehlt (Cron, einmal je Aktion).
export function lieferadresseErinnerungMail(aktion: Aktion, token: string): Mail {
  const verwaltung = `${SITE_URL}/aktion/${aktion.code}?k=${token}`;
  const vorbei = new Date(aktion.endDatum).getTime() <= Date.now();
  const satz = vorbei
    ? `der Bestellschluss eurer Aktion war am ${datum(aktion.endDatum)}. Damit wir eure Ware einkaufen und liefern können, fehlt uns noch deine Lieferadresse.`
    : `am ${datum(aktion.endDatum)} ist Bestellschluss für eure Aktion. Damit wir danach gleich liefern können, fehlt uns noch deine Lieferadresse.`;
  const text = [
    `Hallo ${aktion.kontakt.name},`,
    ``,
    satz,
    ``,
    `Bitte trag sie in eurem Dashboard ein (dauert eine Minute, nicht weiterleiten):`,
    verwaltung,
    ``,
    `Wir liefern alles in einer Lieferung an dich, pro Person vorsortiert.`,
    ``,
    `${BRAND}`,
  ].join("\n");
  return {
    art: "lieferadresse_erinnerung", empfaenger: "kontaktperson", aktionCode: aktion.code,
    an: aktion.kontakt.email,
    antwortAn: teamAdresse(),
    betreff: `Bitte Lieferadresse eintragen – ${aktion.gruppenname} (${aktion.code})`,
    text,
    html: `<p style="font-family:Arial,sans-serif">Hallo ${html(aktion.kontakt.name)},</p>
      <p style="font-family:Arial,sans-serif">${html(satz)}</p>
      <p style="font-family:Arial,sans-serif"><a href="${html(verwaltung)}" style="display:inline-block;background:#b53f1f;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Lieferadresse eintragen</a></p>
      <p style="font-family:Arial,sans-serif">Falls der Knopf nicht geht: <a href="${html(verwaltung)}">${html(verwaltung)}</a> (nicht weiterleiten)</p>
      <p style="font-family:Arial,sans-serif">Wir liefern alles in einer Lieferung an dich, pro Person vorsortiert.</p>
      <p style="font-family:Arial,sans-serif">${html(BRAND)}</p>`,
  };
}

// An die Kontaktperson: neuer Verwaltungslink (angefordert über „Link verloren?“ oder im Dashboard erneuert).
export function verwaltungslinkMail(aktion: Aktion, token: string): Mail {
  const verwaltung = `${SITE_URL}/aktion/${aktion.code}?k=${token}`;
  return {
    art: "verwaltungslink", empfaenger: "kontaktperson", aktionCode: aktion.code,
    an: aktion.kontakt.email,
    antwortAn: teamAdresse(),
    betreff: `Dein neuer Verwaltungslink für ${aktion.gruppenname} (${aktion.code})`,
    text: [
      `Hallo ${aktion.kontakt.name},`,
      ``,
      `hier ist dein neuer Verwaltungslink für die Aktion „${aktion.projekt}“ (${aktion.code}):`,
      verwaltung,
      ``,
      `Der bisherige Link funktioniert ab sofort nicht mehr. Bitte gib den neuen nicht weiter – wer ihn hat, sieht alle Bestellungen.`,
      ``,
      `Du hast keinen neuen Link angefordert? Dann antworte einfach auf diese Mail.`,
      ``,
      `${BRAND}`,
    ].join("\n"),
    html: `<p style="font-family:Arial,sans-serif">Hallo ${html(aktion.kontakt.name)},</p>
      <p style="font-family:Arial,sans-serif">hier ist dein neuer Verwaltungslink für die Aktion „${html(aktion.projekt)}“ (${html(aktion.code)}):<br><a href="${html(verwaltung)}">${html(verwaltung)}</a></p>
      <p style="font-family:Arial,sans-serif">Der bisherige Link funktioniert ab sofort nicht mehr. Bitte gib den neuen nicht weiter – wer ihn hat, sieht alle Bestellungen.</p>
      <p style="font-family:Arial,sans-serif">Du hast keinen neuen Link angefordert? Dann antworte einfach auf diese Mail.</p>
      <p style="font-family:Arial,sans-serif">${html(BRAND)}</p>`,
  };
}

// Anmeldung im internen Bereich (Paket 09). Der Link führt zur Login-Seite, die ihn per Klick einlöst.
export function adminAnmeldeMail(nutzer: { name: string; email: string }, schluessel: string): Mail {
  const link = `${SITE_URL}/admin/login?t=${encodeURIComponent(schluessel)}`;
  return {
    art: "admin_anmeldung", empfaenger: "intern",
    an: nutzer.email,
    betreff: `Anmeldung im internen Bereich – ${BRAND}`,
    text: [
      `Hallo ${nutzer.name},`,
      ``,
      `hier ist dein Anmeldelink für den internen Bereich. Er gilt ${ANMELDELINK_MINUTEN} Minuten und nur einmal:`,
      link,
      ``,
      `Du hast keine Anmeldung angefordert? Dann ignoriere diese Mail einfach.`,
      ``,
      `${BRAND}`,
    ].join("\n"),
    html: `<p style="font-family:Arial,sans-serif">Hallo ${html(nutzer.name)},</p>
      <p style="font-family:Arial,sans-serif">hier ist dein Anmeldelink für den internen Bereich. Er gilt ${ANMELDELINK_MINUTEN} Minuten und nur einmal:</p>
      <p style="font-family:Arial,sans-serif"><a href="${html(link)}" style="display:inline-block;background:#1f2a37;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Anmelden</a></p>
      <p style="font-family:Arial,sans-serif">Falls der Knopf nicht geht: <a href="${html(link)}">${html(link)}</a></p>
      <p style="font-family:Arial,sans-serif;color:#777;font-size:12px">Du hast keine Anmeldung angefordert? Dann ignoriere diese Mail einfach.</p>`,
  };
}

export function neueAktionTeamMail(aktion: Aktion): Mail {
  const text = `Neue Aktion: ${aktion.gruppenname} (${aktion.code}) – ${aktion.projekt}, Ziel ${euro(aktion.zielbetrag)}, ca. ${aktion.teilnehmerGeplant ?? 0} Teilnehmende, PLZ ${aktion.plz}.\nKontakt: ${aktion.kontakt.name}, ${aktion.kontakt.email}, ${aktion.kontakt.telefon}\nBestellschluss: ${datum(aktion.endDatum)}`;
  return { art: "aktion_neu_team", empfaenger: "team", aktionCode: aktion.code, an: teamAdresse(), antwortAn: aktion.kontakt.email, betreff: `Neue Aktion: ${aktion.gruppenname} (${aktion.code})`, text, html: `<pre style="font-family:Arial,sans-serif">${html(text)}</pre>` };
}

export function kontaktMail(k: { name: string; email: string; gruppe: string; nachricht: string }): Mail {
  const text = `Kontaktanfrage von ${k.name} <${k.email}>${k.gruppe ? ` (${k.gruppe})` : ""}:\n\n${k.nachricht}`;
  return { art: "kontaktanfrage", empfaenger: "team", betreffLog: "Kontaktanfrage", an: teamAdresse(), antwortAn: k.email, betreff: `Kontaktanfrage: ${k.name}`, text, html: `<pre style="font-family:Arial,sans-serif;white-space:pre-wrap">${html(text)}</pre>` };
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
    ``,
    `Bearbeiten: ${SITE_URL}/admin/anfragen`,
  ];
  const text = zeilen.join("\n");
  const titel = a.art === "partner" ? `${ANFRAGE_ART_LABEL[a.art]}: ${d.firma}` : `${ANFRAGE_ART_LABEL[a.art]}: ${a.name}`;
  return {
    art: `anfrage_${a.art}`, empfaenger: "team",
    betreffLog: `Anfrage ${ANFRAGE_ART_LABEL[a.art]}`,
    an: teamAdresse(),
    antwortAn: a.email || undefined,
    betreff: titel,
    text,
    html: `<pre style="font-family:Arial,sans-serif;white-space:pre-wrap">${html(text)}</pre>`,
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

type Ansprechpartner = { name: string; telefon: string; email: string };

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
      return {
        betreff: "Eure Aktion geht weiter",
        absaetze: [`eure Aktion ist nicht mehr pausiert. Bestellschluss ist am ${datum(aktion.endDatum)}.`],
      };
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
  const verwaltung = `${SITE_URL}/aktion/${aktion.code}?k=${token}`;
  const { betreff, absaetze } = ablaufText(aktion, a);
  const kontakt = ansprechpartner
    ? `Deine Ansprechperson bei uns: ${ansprechpartner.name}${ansprechpartner.telefon ? `, Tel. ${ansprechpartner.telefon}` : ""}, ${ansprechpartner.email}`
    : null;
  const text = [
    `Hallo ${aktion.kontakt.name},`,
    ``,
    ...absaetze.flatMap((x) => [x, ``]),
    `Alle Details in eurem Dashboard (nicht weiterleiten):`,
    verwaltung,
    ``,
    ...(kontakt ? [kontakt, ``] : []),
    `${BRAND}`,
  ].join("\n");
  return {
    art: `ablauf_${a.art}`, empfaenger: "kontaktperson", aktionCode: aktion.code,
    an: aktion.kontakt.email,
    antwortAn: ansprechpartner?.email || teamAdresse(),
    betreff: `${betreff} – ${aktion.gruppenname} (${aktion.code})`,
    text,
    html: `<p style="font-family:Arial,sans-serif">Hallo ${html(aktion.kontakt.name)},</p>
      ${absaetze.map((x) => `<p style="font-family:Arial,sans-serif">${html(x)}</p>`).join("\n      ")}
      <p style="font-family:Arial,sans-serif">Alle Details in eurem Dashboard (nicht weiterleiten):<br><a href="${html(verwaltung)}">${html(verwaltung)}</a></p>
      ${kontakt ? `<p style="font-family:Arial,sans-serif">${html(kontakt)}</p>` : ""}
      <p style="font-family:Arial,sans-serif">${html(BRAND)}</p>`,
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
  const verwaltung = `${SITE_URL}/aktion/${aktion.code}?k=${token}`;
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
  const kontakt = ansprechpartner ? `Fragen? Deine Ansprechperson: ${ansprechpartner.name}${ansprechpartner.telefon ? `, Tel. ${ansprechpartner.telefon}` : ""}, ${ansprechpartner.email}` : null;
  const text = [`Hallo ${aktion.kontakt.name},`, ``, ...absaetze.flatMap((x) => [x, ``]), `Die Abrechnung findest du auch in eurem Dashboard (nicht weiterleiten):`, verwaltung, ``, ...(kontakt ? [kontakt, ``] : []), `${BRAND}`].join("\n");
  return {
    art: r.art === "storno" ? "stornorechnung" : "rechnung", empfaenger: "kontaktperson", aktionCode: aktion.code,
    an: aktion.kontakt.email,
    antwortAn: ansprechpartner?.email || teamAdresse(),
    betreff: `${r.art === "storno" ? "Stornorechnung" : "Rechnung"} ${r.nummer} – ${aktion.gruppenname} (${aktion.code})`,
    text,
    html: `<p style="font-family:Arial,sans-serif">Hallo ${html(aktion.kontakt.name)},</p>
      ${absaetze.map((x) => `<p style="font-family:Arial,sans-serif">${html(x)}</p>`).join("\n      ")}
      <p style="font-family:Arial,sans-serif">Die Abrechnung findest du auch in eurem Dashboard (nicht weiterleiten):<br><a href="${html(verwaltung)}">${html(verwaltung)}</a></p>
      ${kontakt ? `<p style="font-family:Arial,sans-serif">${html(kontakt)}</p>` : ""}
      <p style="font-family:Arial,sans-serif">${html(BRAND)}</p>`,
    anhaenge: [{ dateiname: pdf.dateiname, inhalt: pdf.inhalt, typ: "application/pdf" }],
  };
}

// ---------- Empfehlungsprogramm (Werbeprämie) ----------

const empfehlungslink = (code: string) => `${SITE_URL}/aktion-starten?empfehlung=${encodeURIComponent(code)}`;
const statuslink = (token: string) => `${SITE_URL}/empfehlen/status/${token}`;

// Nach der Anmeldung (oder erneuter Anmeldung mit derselben Adresse): Empfehlungscode, Link zum Weitergeben, Statuslink.
export function werbendeAnmeldungMail(w: { name: string; email: string; code: string }, statusToken: string): Mail {
  const link = empfehlungslink(w.code);
  const status = statuslink(statusToken);
  const text = [
    `Hallo ${w.name},`,
    ``,
    `schön, dass du uns Abschlussjahrgänge empfiehlst! Dein Empfehlungscode: ${w.code}`,
    ``,
    `Gib diesen Link an euren oder einen anderen Abijahrgang weiter. Wer darüber eine Aktion anlegt, ist dir zugeordnet:`,
    link,
    ``,
    `Für jede so angelegte Aktion, die mit mindestens ${EMPFEHLUNG_MIN_ARTIKEL} verkauften Artikeln abgeschlossen (geliefert und bezahlt) ist, bekommst du ${euro(EMPFEHLUNG_PRAEMIE)} Prämie. Wir zahlen sie bar oder per Überweisung aus und melden uns dazu bei dir.`,
    ``,
    `Hier siehst du jederzeit, welche Gruppen du geworben hast und wie es um deine Prämien steht (nicht weiterleiten):`,
    status,
    ``,
    `Teilnahmebedingungen: ${SITE_URL}/empfehlen`,
    ``,
    `${BRAND}`,
  ].join("\n");
  return {
    art: "empfehlung_anmeldung", empfaenger: "werbende",
    betreffLog: "Dein Empfehlungscode",
    an: w.email,
    antwortAn: teamAdresse(),
    betreff: `Dein Empfehlungscode ${w.code} – ${BRAND}`,
    text,
    html: `<p style="font-family:Arial,sans-serif">Hallo ${html(w.name)},</p>
      <p style="font-family:Arial,sans-serif">schön, dass du uns Abschlussjahrgänge empfiehlst! Dein Empfehlungscode: <strong>${html(w.code)}</strong></p>
      <p style="font-family:Arial,sans-serif">Gib diesen Link an euren oder einen anderen Abijahrgang weiter. Wer darüber eine Aktion anlegt, ist dir zugeordnet:<br><a href="${html(link)}">${html(link)}</a></p>
      <p style="font-family:Arial,sans-serif">Für jede so angelegte Aktion, die mit mindestens ${EMPFEHLUNG_MIN_ARTIKEL} verkauften Artikeln abgeschlossen (geliefert und bezahlt) ist, bekommst du <strong>${euro(EMPFEHLUNG_PRAEMIE)} Prämie</strong>. Wir zahlen sie bar oder per Überweisung aus und melden uns dazu bei dir.</p>
      <p style="font-family:Arial,sans-serif"><a href="${html(status)}" style="display:inline-block;background:#b53f1f;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Meine Empfehlungen ansehen</a></p>
      <p style="font-family:Arial,sans-serif;color:#777;font-size:12px">Den Statuslink bitte nicht weiterleiten. <a href="${html(`${SITE_URL}/empfehlen`)}">Teilnahmebedingungen</a></p>
      <p style="font-family:Arial,sans-serif">${html(BRAND)}</p>`,
  };
}

// An die werbende Person, sobald die Prämie entstanden ist (Aktion abgeschlossen).
export function praemieVerdientMail(aktion: Aktion, p: { betrag: number; werbende: { name: string; email: string; statusToken: string } }): Mail {
  const status = statuslink(p.werbende.statusToken);
  const absaetze = [
    `die Aktion von ${aktion.gruppenname}, die über deinen Empfehlungscode angelegt wurde, ist abgeschlossen. Dafür bekommst du ${euro(p.betrag)} Prämie – danke!`,
    `Wir zahlen die Prämie bar oder per Überweisung aus und melden uns dazu in den nächsten Tagen bei dir. Bitte schick uns keine Bankdaten über ein Formular; antworte einfach auf diese Mail, wenn du Fragen hast.`,
  ];
  return {
    art: "praemie_verdient", empfaenger: "werbende", aktionCode: aktion.code,
    betreffLog: "Deine Prämie",
    an: p.werbende.email,
    antwortAn: teamAdresse(),
    betreff: `Deine Prämie über ${euro(p.betrag)} – ${BRAND}`,
    text: [`Hallo ${p.werbende.name},`, ``, ...absaetze.flatMap((x) => [x, ``]), `Deine Empfehlungen im Überblick (nicht weiterleiten):`, status, ``, `${BRAND}`].join("\n"),
    html: `<p style="font-family:Arial,sans-serif">Hallo ${html(p.werbende.name)},</p>
      ${absaetze.map((x) => `<p style="font-family:Arial,sans-serif">${html(x)}</p>`).join("\n      ")}
      <p style="font-family:Arial,sans-serif">Deine Empfehlungen im Überblick (nicht weiterleiten):<br><a href="${html(status)}">${html(status)}</a></p>
      <p style="font-family:Arial,sans-serif">${html(BRAND)}</p>`,
  };
}

// Ans Team: Prämie ist fällig und muss außerhalb der Website ausgezahlt und im Admin vermerkt werden.
export function praemieTeamMail(aktion: Aktion, p: { betrag: number; werbende: { name: string; email: string } }): Mail {
  const text = [
    `Prämie fällig: ${euro(p.betrag)}`,
    ``,
    `Aktion:   ${aktion.gruppenname} (${aktion.code}) – abgeschlossen`,
    `Werbende: ${p.werbende.name} <${p.werbende.email}>`,
    ``,
    `Bitte bar oder per Überweisung auszahlen und unter ${SITE_URL}/admin/empfehlungen als ausgezahlt vermerken.`,
  ].join("\n");
  return {
    art: "praemie_team", empfaenger: "team", aktionCode: aktion.code,
    an: teamAdresse(),
    antwortAn: p.werbende.email,
    betreff: `Prämie fällig ${euro(p.betrag)} – ${aktion.gruppenname} (${aktion.code})`,
    text,
    html: `<pre style="font-family:Arial,sans-serif;white-space:pre-wrap">${html(text)}</pre>`,
  };
}

// ---------- Betrieb (Paket 16): Testmail an das eigene Konto, um Versand, SPF, DKIM und DMARC zu prüfen ----------

export function testMail(an: string): Mail {
  const text = [
    `Diese Testmail wurde im internen Bereich (Betrieb) ausgelöst.`,
    ``,
    `Zum Prüfen der Zustellbarkeit im Mailprogramm „Original anzeigen“ öffnen: SPF, DKIM und DMARC sollten „pass“ zeigen.`,
    ``,
    `${BRAND}`,
  ].join("\n");
  return {
    art: "testmail",
    empfaenger: "intern",
    an,
    betreff: `Testmail – ${BRAND}`,
    text,
    html: `<pre style="font-family:Arial,sans-serif;white-space:pre-wrap">${html(text)}</pre>`,
  };
}
