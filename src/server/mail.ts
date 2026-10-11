// E-Mail-Versand (Vorlagen: src/server/mailvorlagen.ts, Layout: src/server/mailLayout.ts). Mit SMTP-Daten in der Umgebung wird echt versendet; sonst landet jede Mail als .eml
// im Ordner "postausgang/" (lokal zum Ansehen in Outlook/Thunderbird). Auf Staging nur an STAGING_MAIL_AN (Paket 16).
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";
import { MAIL_EMPFAENGER } from "@/data/admin";
import { BRAND } from "@/lib/brand";
import { istStaging } from "@/lib/umgebung";
import { db } from "./db";
import { meldeFehler } from "./fehlerbericht";
import { fehlerInfo, log } from "./log";
import { hinweisEinfuegen, type Mail } from "./mailLayout";
import { mailLog } from "./schema";

// Vorlagen und Layout liegen getrennt (TE-08); hier weiter exportiert, damit Aufrufer nur „@/server/mail“ brauchen.
export * from "./mailvorlagen";
export type { Mail } from "./mailLayout";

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
    ...hinweisEinfuegen(m, hinweis),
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
