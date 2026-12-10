// Textvorlagen und Druckmaterial für die Kontaktperson (Paket 14): WhatsApp, E-Mail, Elternbrief, Flyer, Plakat, Bestellzettel.
// Alle Texte im Ton der Gruppe (Du/Ihr-Form). Daten kommen aus der Aktion; der Link ist der Gruppen-Link (/mitmachen/CODE):
// Darüber holt sich jede:r den persönlichen Bestell-Link – bestellt wird nur über diese persönlichen Links.
import { KATALOG, KATALOG_ANZEIGE, nurKontaktperson } from "@/data/produkte";
import type { Aktion } from "@/data/types";
import { grundpreisText } from "@/lib/berechnungen";
import { datum, euro, euroGanz } from "@/lib/utils";

export type VorlagenAktion = Pick<Aktion, "code" | "gruppenname" | "projekt" | "zielbetrag" | "endDatum" | "typ"> & { kontakt: Pick<Aktion["kontakt"], "name"> };

export const gruppenLinkPfad = (code: string) => `/mitmachen/${code.toUpperCase()}`;
export const gruppenLinkUrl = (herkunft: string, code: string) => `${herkunft.replace(/\/$/, "")}${gruppenLinkPfad(code)}`;
// Für Druck: ohne „https://“ und „www.“, damit der Link kurz und abtippbar bleibt
export const kurzLink = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "");

// Gruppenanteil je Artikel aus dem Sortiment: „3 €“ oder „2 € bis 5 €“
export function anteilText(produkte = KATALOG): string {
  const werte = produkte.map((p) => p.gruppenanteil);
  if (werte.length === 0) return "ein Teil";
  const min = Math.min(...werte);
  const max = Math.max(...werte);
  const f = (n: number) => (Number.isInteger(n) ? euroGanz(n) : euro(n));
  return min === max ? f(min) : `${f(min)} bis ${f(max)}`;
}

// Durchschnittlicher Gruppenanteil je Artikel und sein Anteil am Verkaufspreis, aus dem Katalog berechnet.
// Standard wie im Gewinnrechner: jede Produktgruppe einmal (Honigsorten zählen als ein Produkt), alle gleich oft verkauft.
export function anteilSchnitt(produkte = KATALOG_ANZEIGE): { betrag: number; quote: number } {
  if (produkte.length === 0) return { betrag: 0, quote: 0 };
  const betrag = produkte.reduce((s, p) => s + p.gruppenanteil, 0) / produkte.length;
  const quote = produkte.reduce((s, p) => s + p.gruppenanteil / p.vk, 0) / produkte.length;
  return { betrag, quote };
}

// Anteil am Preis in Worten: „ein Viertel“, „ein Drittel“ … – sonst gerundete Prozent.
export function quoteText(quote: number): string {
  const brueche: [number, string][] = [[1 / 5, "ein Fünftel"], [1 / 4, "ein Viertel"], [1 / 3, "ein Drittel"], [1 / 2, "die Hälfte"]];
  const treffer = brueche.find(([w]) => Math.abs(quote - w) <= 0.02);
  return treffer ? treffer[1] : `${Math.round(quote * 100)} %`;
}

// „im Schnitt rund 2,91 €, etwa ein Viertel des Verkaufspreises“
export function anteilSchnittText(produkte = KATALOG_ANZEIGE): string {
  const { betrag, quote } = anteilSchnitt(produkte);
  return `im Schnitt rund ${euro(betrag)}, etwa ${quoteText(quote)} des Verkaufspreises`;
}

const schule = (a: Pick<Aktion, "typ">) => a.typ !== "verein";

export function whatsappVorlage(a: VorlagenAktion, url: string): string {
  return [
    `Hallo zusammen! ${a.gruppenname} sammelt für „${a.projekt}“ – unser Ziel sind ${euroGanz(a.zielbetrag)}.`,
    `So geht's: Hier tragt ihr euren Namen ein und bekommt euren persönlichen Bestell-Link: ${url}`,
    `Den Link schickt ihr an Familie und Freunde. Bis zum ${datum(a.endDatum)} können sie darüber schöne Kleinigkeiten vorbestellen – von jedem Artikel gehen ${anteilText()} an uns, und alles landet sortiert in eurer Tüte.`,
    `Bezahlt wird bar bei der Übergabe, keine Vorkasse. Danke fürs Mitmachen!`,
  ].join("\n\n");
}

export function emailVorlage(a: VorlagenAktion, url: string): { betreff: string; text: string } {
  return {
    betreff: `${a.gruppenname} sammelt für „${a.projekt}“ – Vorbestellung bis ${datum(a.endDatum)}`,
    text: [
      "Hallo,",
      `${a.gruppenname} sammelt Geld für „${a.projekt}“. Unser Ziel sind ${euroGanz(a.zielbetrag)}.`,
      `Dafür verkaufen wir bis zum ${datum(a.endDatum)} ausgewählte Produkte vor – von jedem Artikel gehen ${anteilText()} an uns.`,
      `So geht's: Über diesen Link tragt ihr euren Namen ein und bekommt einen persönlichen Bestell-Link:\n${url}`,
      "Den persönlichen Link schickt ihr an Familie, Freunde und Nachbarn – alles, was darüber bestellt wird, zählt für euch. Nach dem Bestellschluss wird genau die bestellte Ware geliefert, pro Person sortiert. Bezahlt wird bar bei der Übergabe, es gibt keine Vorkasse.",
      "Danke für eure Unterstützung!",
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
      `So geht’s: Über den Link oder den QR-Code unten ${schule(a) ? "trägt sich euer Kind (oder ihr für euer Kind)" : "tragt ihr euch"} mit Vornamen ein und bekommt einen persönlichen Bestell-Link. Den schickt ihr an Großeltern, Verwandte und Freunde – alles, was darüber bestellt wird, zählt für ${schule(a) ? "euer Kind" : "euch"}. Wer lieber auf Papier bestellt, nutzt den Bestellzettel.`,
      "Es wird nur vorbestellt: Nach dem Bestellschluss wird genau die bestellte Menge geliefert, pro Person sortiert. Bezahlt wird bar bei der Übergabe der Ware – keine Vorkasse, keine Online-Zahlung.",
      "Vielen Dank für eure Unterstützung!",
    ],
    gruss: ["Viele Grüße", ...(a.kontakt.name ? [a.kontakt.name, `für ${a.gruppenname}`] : [a.gruppenname])],
  };
}

export const briefText = (b: Brief, url: string) =>
  [b.anrede, ...b.absaetze, `Link zum Mitmachen: ${url}`, b.gruss.join("\n")].join("\n\n");

// Bestellzettel für die Haustür: jedes Produkt im Katalog außer „nurKontaktperson“ (stehen im Katalog ganz hinten), in
// derselben Reihenfolge und mit denselben Nummern wie die Haustür-Erfassung im Dashboard.
export type ZettelProdukt = { nr: number; id: string; name: string; kurzname: string; inhalt: string; preis: number; grundpreis: string | null };

export function bestellzettelProdukte(produkte = KATALOG): ZettelProdukt[] {
  return produkte.filter((p) => !nurKontaktperson(p)).map((p, i) => ({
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
