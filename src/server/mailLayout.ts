// Gemeinsames Layout aller Mails (TE-08): Vorlagen beschreiben ihren Inhalt als Bausteine, mailInhalt() macht daraus
// Text- und HTML-Fassung im selben Rahmen (Kopf mit Marke, Inhalt, Fuß mit Impressum/Datenschutz).
// HTML bewusst mit Tabellen und Inline-Styles – so sieht es auch in Outlook und Webmailern gleich aus.
import type { MailEmpfaenger } from "@/data/admin";
import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/seo";

export type Anhang = { dateiname: string; inhalt: Uint8Array; typ: string };
export type Mail = {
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

export const html = (s: string) => s.replace(/[&<>"']/g, (z) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[z]!);
export const euro = (n: number) => new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(n);
export const zeitpunkt = (iso: string) => new Date(iso).toLocaleString("de-DE", { timeZone: "Europe/Berlin" });
export const datum = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" });

export const teamAdresse = () => process.env.BESTELL_MAIL_AN || "bestellungen@localhost";

// ---------- Farben und Schrift (an das Designsystem angelehnt, siehe docs/design.md) ----------
const FARBE = { primaer: "#b53f1f", dunkel: "#1f2a37", text: "#2b2420", leise: "#6f645b", linie: "#e7ddd0", grund: "#f6f1ea" } as const;
const SCHRIFT = "font-family:Arial,Helvetica,sans-serif";
const P = `margin:0 0 16px;${SCHRIFT};font-size:16px;line-height:1.5;color:${FARBE.text}`;

// ---------- Bausteine ----------

export type TabellenZeile = { menge: number; name: string; summe: number };

export type Baustein =
  | string // Absatz
  | { knopf: string; href: string; dunkel?: boolean; zusatz?: string } // Knopf mit Ersatz-Link darunter; „zusatz“ z. B. „(nicht weiterleiten)“
  | { link: string; href: string } // „Text:“ und darunter der Link
  | { tabelle: TabellenZeile[]; summen: { label: string; betrag: number; fett?: boolean }[] }
  | { klein: string; links?: { text: string; href: string }[] } // Kleingedrucktes
  | { vor: string }; // vorformatierter Text (Team-Mails mit Spalten)

// Lange Links (Verwaltungs-, Status-Links) dürfen umbrechen, sonst schieben sie die Mail auf dem Handy aus dem Bild.
const lk = (href: string, text = href) => `<a href="${html(href)}" style="color:${FARBE.primaer};word-break:break-all">${html(text)}</a>`;

function alsText(b: Baustein): string {
  if (typeof b === "string") return b;
  if ("knopf" in b) return `${b.knopf}${b.zusatz ? ` ${b.zusatz}` : ""}:\n${b.href}`;
  if ("link" in b) return `${b.link}\n${b.href}`;
  if ("tabelle" in b) return [...b.tabelle.map((z) => `  ${z.menge}× ${z.name}  ${euro(z.summe)}`), ``, ...b.summen.map((s) => `${s.label}: ${euro(s.betrag)}`)].join("\n");
  if ("klein" in b) return [b.klein, ...(b.links ?? []).map((l) => `${l.text}: ${l.href}`)].join("\n");
  return b.vor;
}

function alsHtml(b: Baustein): string {
  if (typeof b === "string") return `<p style="${P}">${html(b)}</p>`;
  if ("knopf" in b) {
    const farbe = b.dunkel ? FARBE.dunkel : FARBE.primaer;
    return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 8px"><tr><td style="border-radius:8px;background:${farbe}">` +
      `<a href="${html(b.href)}" style="display:inline-block;padding:12px 20px;${SCHRIFT};font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none">${html(b.knopf)}</a></td></tr></table>` +
      `<p style="${P};font-size:13px;color:${FARBE.leise}">Falls der Knopf nicht geht: ${lk(b.href)}${b.zusatz ? ` ${html(b.zusatz)}` : ""}</p>`;
  }
  if ("link" in b) return `<p style="${P}">${html(b.link)}<br>${lk(b.href)}</p>`;
  if ("tabelle" in b) {
    const zelle = `padding:6px 8px;${SCHRIFT};font-size:15px;color:${FARBE.text}`;
    return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;border-collapse:collapse">` +
      b.tabelle.map((z) => `<tr><td style="${zelle}">${z.menge}×</td><td style="${zelle}">${html(z.name)}</td><td align="right" style="${zelle}">${euro(z.summe)}</td></tr>`).join("") +
      b.summen.map((s, i) => {
        const st = `${zelle}${i === 0 ? `;border-top:1px solid ${FARBE.linie}` : ""}${s.fett ? ";font-weight:bold" : ""}`;
        return `<tr><td style="${st}"></td><td style="${st}">${html(s.label)}</td><td align="right" style="${st}">${euro(s.betrag)}</td></tr>`;
      }).join("") +
      `</table>`;
  }
  if ("klein" in b) return `<p style="${P};font-size:13px;color:${FARBE.leise}">${html(b.klein)}${(b.links ?? []).map((l) => ` ${lk(l.href, l.text)}`).join("")}</p>`;
  return `<pre style="margin:0 0 16px;${SCHRIFT};font-size:15px;line-height:1.5;white-space:pre-wrap;color:${FARBE.text}">${html(b.vor)}</pre>`;
}

// ---------- Rahmen ----------

export type MailInhalt = {
  anrede?: string; // „Hallo Kim,“ – ohne Anrede z. B. bei Team-Mails
  bausteine: Baustein[];
  gruss?: string | null; // Zeile vor dem Markennamen, z. B. „Viel Erfolg!“; null = gar kein Gruß (Team-Mails)
  vorschau?: string; // Vorschautext im Postfach (sonst der erste Absatz)
};

export function mailInhalt({ anrede, bausteine, gruss, vorschau }: MailInhalt): { text: string; html: string } {
  const schluss = gruss === null ? [] : [gruss ? `${gruss}\n${BRAND}` : BRAND];
  const text = [...(anrede ? [anrede] : []), ...bausteine.map(alsText), ...schluss, `--\n${BRAND} · ${SITE_URL}`].join("\n\n");

  const vorschauText = vorschau ?? bausteine.find((b): b is string => typeof b === "string") ?? "";
  const inhalt = [
    ...(anrede ? [`<p style="${P}">${html(anrede)}</p>`] : []),
    ...bausteine.map(alsHtml),
    ...(gruss === null ? [] : [`<p style="${P}">${gruss ? `${html(gruss)}<br>` : ""}${html(BRAND)}</p>`]),
  ].join("\n");
  const fuss = `${html(BRAND)} · ${lk(SITE_URL, SITE_URL.replace(/^https?:\/\//, ""))} · ${lk(`${SITE_URL}/impressum`, "Impressum")} · ${lk(`${SITE_URL}/datenschutz`, "Datenschutz")}`;
  const seite = `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:${FARBE.grund}">
<div style="display:none;max-height:0;overflow:hidden">${html(vorschauText.slice(0, 140))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${FARBE.grund}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid ${FARBE.linie};border-radius:12px">
<tr><td style="padding:18px 28px;border-bottom:1px solid ${FARBE.linie};${SCHRIFT};font-size:20px;font-weight:bold;color:${FARBE.primaer}">${html(BRAND)}</td></tr>
<tr><td style="padding:24px 28px 8px;overflow-wrap:anywhere;word-break:break-word">
${inhalt}
</td></tr>
<tr><td style="padding:14px 28px;border-top:1px solid ${FARBE.linie};${SCHRIFT};font-size:12px;line-height:1.5;color:${FARBE.leise}">${fuss}</td></tr>
</table>
</td></tr></table>
</body></html>`;
  return { text, html: seite };
}

// Hinweis oben in die Mail setzen (Staging-Umleitung): direkt nach <body>, damit er im Rahmen sichtbar bleibt.
export function hinweisEinfuegen(m: Pick<Mail, "text" | "html">, hinweis: string): Pick<Mail, "text" | "html"> {
  const banner = `<p style="margin:0;padding:8px 12px;${SCHRIFT};font-size:14px;background:#fde68a;color:#1f2a37">${html(hinweis)}</p>`;
  return {
    text: `${hinweis}\n\n${m.text}`,
    html: /<body[^>]*>/.test(m.html) ? m.html.replace(/<body[^>]*>/, (b) => `${b}${banner}`) : `${banner}${m.html}`,
  };
}
