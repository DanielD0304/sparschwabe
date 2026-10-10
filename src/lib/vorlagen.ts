// Textvorlagen und Druckmaterial für die Kontaktperson (Paket 14): WhatsApp, E-Mail, Elternbrief, Flyer, Plakat, Bestellzettel.
// Alle Texte im Ton der Gruppe an Familie und Bekannte (Du/Ihr-Form). Daten kommen aus der Aktion; der Link ist der Sammel-Link.
import { KATALOG } from "@/data/produkte";
import type { Aktion } from "@/data/types";
import { grundpreisText } from "@/lib/berechnungen";
import { datum, euro, euroGanz } from "@/lib/utils";

export type VorlagenAktion = Pick<Aktion, "code" | "gruppenname" | "projekt" | "zielbetrag" | "endDatum" | "typ"> & { kontakt: Pick<Aktion["kontakt"], "name"> };

export const sammelLinkPfad = (code: string) => `/s/${code.toUpperCase()}`;
export const sammelLinkUrl = (herkunft: string, code: string) => `${herkunft.replace(/\/$/, "")}${sammelLinkPfad(code)}`;
// Für Druck: ohne „https://“ und „www.“, damit der Link kurz und abtippbar bleibt
export const kurzLink = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "");

// Gruppenanteil je Artikel aus dem Sortiment: „5 €“ oder „4 € bis 7 €“
export function anteilText(produkte = KATALOG): string {
  const werte = produkte.map((p) => p.gruppenanteil);
  if (werte.length === 0) return "ein Teil";
  const min = Math.min(...werte);
  const max = Math.max(...werte);
  const f = (n: number) => (Number.isInteger(n) ? euroGanz(n) : euro(n));
  return min === max ? f(min) : `${f(min)} bis ${f(max)}`;
}

const schule = (a: Pick<Aktion, "typ">) => a.typ !== "verein";

export function whatsappVorlage(a: VorlagenAktion, url: string): string {
  return [
    `Hallo zusammen! ${a.gruppenname} sammelt für „${a.projekt}“ – unser Ziel sind ${euroGanz(a.zielbetrag)}.`,
    `Bis zum ${datum(a.endDatum)} könnt ihr hier schöne Kleinigkeiten vorbestellen. Von jedem Artikel gehen ${anteilText()} direkt an uns: ${url}`,
    `Bezahlt wird bar bei der Übergabe, keine Vorkasse. Danke fürs Mitmachen und Weitersagen!`,
  ].join("\n\n");
}

export function emailVorlage(a: VorlagenAktion, url: string): { betreff: string; text: string } {
  return {
    betreff: `${a.gruppenname} sammelt für „${a.projekt}“ – Vorbestellung bis ${datum(a.endDatum)}`,
    text: [
      "Hallo,",
      `${a.gruppenname} sammelt Geld für „${a.projekt}“. Unser Ziel sind ${euroGanz(a.zielbetrag)}.`,
      `Dafür verkaufen wir bis zum ${datum(a.endDatum)} ausgewählte Produkte vor – von jedem Artikel gehen ${anteilText()} an uns. Hier könnt ihr bestellen:\n${url}`,
      "Nach dem Bestellschluss wird genau die bestellte Ware geliefert und von uns verteilt. Bezahlt wird bar bei der Übergabe, es gibt keine Vorkasse.",
      "Wir freuen uns, wenn ihr den Link auch an Familie und Freunde weitergebt. Danke für eure Unterstützung!",
      `Viele Grüße\n${a.kontakt.name || a.gruppenname}${a.kontakt.name ? `\nfür ${a.gruppenname}` : ""}`,
    ].join("\n\n"),
  };
}

export type Brief = { betreff: string; anrede: string; absaetze: string[]; gruss: string[] };

export function elternbrief(a: VorlagenAktion, url: string): Brief {
  return {
    betreff: `Unsere Spendenaktion für „${a.projekt}“`,
    anrede: schule(a) ? "Liebe Eltern, liebe Familien," : "Liebe Mitglieder, liebe Familien,",
    absaetze: [
      `${a.gruppenname} sammelt Geld für „${a.projekt}“. Unser Ziel sind ${euroGanz(a.zielbetrag)}. Dafür verkaufen wir bis zum ${datum(a.endDatum)} ausgewählte Produkte im Bekanntenkreis vor – von jedem Artikel gehen ${anteilText()} direkt an uns.`,
      `So geht’s: Bestellen könnt ihr über den Link oder den QR-Code unten${schule(a) ? " – oder bei eurem Kind auf dem Bestellzettel" : " – oder bei uns auf dem Bestellzettel"}. Es wird nur vorbestellt: Nach dem Bestellschluss wird genau die bestellte Menge geliefert, und wir verteilen alles.`,
      "Bezahlt wird bar bei der Übergabe der Ware. Es gibt keine Vorkasse und keine Online-Zahlung.",
      "Wir freuen uns, wenn ihr den Link auch an Großeltern, Verwandte und Freunde weitergebt. Vielen Dank für eure Unterstützung!",
    ],
    gruss: ["Viele Grüße", ...(a.kontakt.name ? [a.kontakt.name, `für ${a.gruppenname}`] : [a.gruppenname])],
  };
}

export const briefText = (b: Brief, url: string) =>
  [b.anrede, ...b.absaetze, `Link zur Bestellung: ${url}`, b.gruss.join("\n")].join("\n\n");

// Bestellzettel für die Haustür: jedes Produkt im Katalog, in derselben Reihenfolge wie die Haustür-Erfassung im Dashboard.
export type ZettelProdukt = { nr: number; id: string; name: string; kurzname: string; inhalt: string; preis: number; grundpreis: string | null };

export function bestellzettelProdukte(produkte = KATALOG): ZettelProdukt[] {
  return produkte.map((p, i) => ({
    nr: i + 1,
    id: p.id,
    name: p.name,
    kurzname: p.name.split(", ")[0], // „Gewürz-Trio, bio“ → „Gewürz-Trio“; „0,5 l“ bleibt ganz
    inhalt: p.inhalt,
    preis: p.vk,
    grundpreis: grundpreisText(p),
  }));
}

// ---------- Druckvorlagen ----------
// Seitengröße und Rand je Format; „breite“/„hoehe“ = bedruckbare Fläche in mm (für Flyer und Plakat, die genau ein Blatt füllen).
export type DruckFormat = { id: string; label: string; seite: string; rand: string; breite: number; hoehe: number };
export type DruckVorlage = { id: "elternbrief" | "flyer" | "plakat" | "bestellzettel"; titel: string; formate: DruckFormat[] };

export const DRUCK_VORLAGEN: DruckVorlage[] = [
  { id: "elternbrief", titel: "Elternbrief", formate: [{ id: "a4", label: "A4", seite: "A4 portrait", rand: "18mm 20mm", breite: 170, hoehe: 261 }] },
  {
    id: "flyer",
    titel: "Flyer",
    formate: [
      { id: "a5", label: "A5", seite: "A5 portrait", rand: "8mm", breite: 132, hoehe: 193 },
      { id: "a4-2", label: "2 × A5 auf A4", seite: "A4 landscape", rand: "8mm", breite: 132, hoehe: 193 },
    ],
  },
  {
    id: "plakat",
    titel: "Plakat",
    formate: [
      { id: "a4", label: "A4", seite: "A4 portrait", rand: "10mm", breite: 190, hoehe: 276 },
      { id: "a3", label: "A3", seite: "A3 portrait", rand: "14mm", breite: 269, hoehe: 391 },
    ],
  },
  { id: "bestellzettel", titel: "Bestellzettel", formate: [{ id: "a4", label: "A4 quer", seite: "A4 landscape", rand: "10mm", breite: 277, hoehe: 190 }] },
];

export const druckVorlage = (id: string) => DRUCK_VORLAGEN.find((v) => v.id === id);

export function druckPfad(code: string, vorlage: DruckVorlage["id"], token: string | null, format?: string): string {
  const q = new URLSearchParams();
  if (format) q.set("format", format);
  if (token) q.set("k", token);
  const s = q.toString();
  return `/druck/${code.toUpperCase()}/${vorlage}${s ? `?${s}` : ""}`;
}
