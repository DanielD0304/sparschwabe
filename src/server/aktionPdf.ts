// Aktionsübersicht als PDF für die Kontaktperson: alles zur Aktion auf einem Dokument (Angaben, Ergebnis, Produkte,
// Teilnehmende, jede Bestellung). Zum Prüfen vor dem Bezahlen der Rechnung und zum Ablegen – deshalb steht der
// Prüf-Hinweis ganz oben. Gleiche Technik wie die Rechnung (rechnungPdf.ts): pdf-lib, Helvetica (WinAnsi).
import { PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from "pdf-lib";
import type { Abrechnung } from "@/data/rechnung";
import { getProdukt } from "@/data/produkte";
import { AKTION_TYP_LABEL, type Aktion, type Bestellung } from "@/data/types";
import { aktionKennzahlen, aktionStatus, bestellWerte, lieferDatum, STATUS_LABEL } from "@/lib/berechnungen";
import { BRAND } from "@/lib/brand";
import { adresseZeilen } from "@/lib/lieferadresse";

const EURO = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const euro = (n: number) => EURO.format(n).replace(/ /g, " ");
const zahl = (n: number) => new Intl.NumberFormat("de-DE").format(n);
const tag = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" });
const zeitpunkt = (d: Date) => d.toLocaleString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

const A4 = { breite: 595.28, hoehe: 841.89 };
const RAND = 50;
const RECHTS = A4.breite - RAND;
const GRAU = rgb(0.4, 0.4, 0.4);
const LINIE = rgb(0.8, 0.8, 0.8);
const SCHWARZ = rgb(0.1, 0.1, 0.1);
const HINWEIS = rgb(0.996, 0.953, 0.878);
const HINWEIS_RAND = rgb(0.85, 0.6, 0.2);

export const PRUEF_HINWEIS =
  "Bitte geht diese Übersicht noch einmal in Ruhe durch und prüft alles auf Richtigkeit: Namen, Artikel, Mengen und Beträge. " +
  "Stimmt etwas nicht, meldet euch bei uns, bevor ihr die Rechnung bezahlt.";

export const aktionPdfDateiname = (aktion: Pick<Aktion, "code">) => `Aktionsuebersicht-${aktion.code}.pdf`;

export async function aktionPdf(aktion: Aktion, bestellungen: Bestellung[], abrechnung: Abrechnung, jetzt = new Date()): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Aktionsübersicht ${aktion.code} – ${aktion.gruppenname}`);
  pdf.setAuthor(BRAND);
  pdf.setCreator(BRAND);
  pdf.setProducer(BRAND);
  pdf.setLanguage("de-DE");
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const fett = await pdf.embedFont(StandardFonts.HelveticaBold);

  // Zeichen außerhalb von WinAnsi (z. B. Emoji in Namen) würden pdf-lib abbrechen lassen – sie werden ersetzt.
  const sauber = (t: string, font: PDFFont) =>
    [...t.normalize("NFC")]
      .map((z) => {
        try {
          font.encodeText(z);
          return z;
        } catch {
          return "?";
        }
      })
      .join("");

  let seite!: PDFPage;
  let y = 0;
  const neueSeite = () => {
    seite = pdf.addPage([A4.breite, A4.hoehe]);
    y = A4.hoehe - RAND;
  };
  const text = (t: string, x: number, opt: { size?: number; font?: PDFFont; farbe?: ReturnType<typeof rgb>; rechts?: boolean; yy?: number } = {}) => {
    const font = opt.font ?? normal;
    const size = opt.size ?? 9.5;
    const s = sauber(t, font);
    seite.drawText(s, { x: opt.rechts ? x - font.widthOfTextAtSize(s, size) : x, y: opt.yy ?? y, size, font, color: opt.farbe ?? SCHWARZ });
  };
  const umbrechen = (t: string, breite: number, size = 9.5, font = normal) => {
    const zeilen: string[] = [];
    let zeile = "";
    for (const wort of sauber(t, font).split(/\s+/)) {
      const probe = zeile ? `${zeile} ${wort}` : wort;
      if (font.widthOfTextAtSize(probe, size) > breite && zeile) {
        zeilen.push(zeile);
        zeile = wort;
      } else zeile = probe;
    }
    if (zeile) zeilen.push(zeile);
    return zeilen.length ? zeilen : [""];
  };
  const platz = (noetig: number) => {
    if (y - noetig < RAND + 20) neueSeite();
  };
  const absatz = (t: string, size = 9.5, font = normal, farbe = SCHWARZ) => {
    for (const z of umbrechen(t, RECHTS - RAND, size, font)) {
      platz(size + 4);
      text(z, RAND, { size, font, farbe });
      y -= size + 4;
    }
  };
  const linie = (dicke = 0.5, farbe = LINIE) => seite.drawLine({ start: { x: RAND, y }, end: { x: RECHTS, y }, thickness: dicke, color: farbe });
  const ueberschrift = (t: string) => {
    platz(50);
    y -= 10;
    text(t, RAND, { size: 12.5, font: fett });
    y -= 8;
    linie(0.8, SCHWARZ);
    y -= 14;
  };
  const paare = (zeilen: [string, string][]) => {
    for (const [k, v] of zeilen) {
      const werte = umbrechen(v, RECHTS - RAND - 180);
      platz(werte.length * 12 + 2);
      text(k, RAND, { farbe: GRAU });
      werte.forEach((w, i) => text(w, RAND + 180, { yy: y - i * 12 }));
      y -= werte.length * 12 + 2;
    }
  };
  // Tabelle: Spalten mit x-Position (rechtsbündig, wenn rechts); die erste Spalte darf umbrechen.
  type Spalte = { titel: string; x: number; rechts?: boolean; breite?: number };
  const tabelle = (spalten: Spalte[], zeilen: string[][], fussZeile?: string[]) => {
    const kopf = () => {
      platz(30);
      for (const s of spalten) text(s.titel, s.x, { size: 8, font: fett, farbe: GRAU, rechts: s.rechts });
      y -= 5;
      linie();
      y -= 12;
    };
    kopf();
    for (const z of zeilen) {
      const umbrochen = spalten.map((s, i) => (s.breite ? umbrechen(z[i] ?? "", s.breite, 9) : [z[i] ?? ""]));
      const hoehe = Math.max(...umbrochen.map((u) => u.length)) * 11;
      if (y - hoehe < RAND + 20) {
        neueSeite();
        kopf();
      }
      umbrochen.forEach((u, i) => u.forEach((t, j) => text(t, spalten[i].x, { size: 9, rechts: spalten[i].rechts, yy: y - j * 11 })));
      y -= hoehe + 3;
    }
    if (fussZeile) {
      platz(16);
      y += 2;
      linie(0.6, SCHWARZ);
      y -= 12;
      fussZeile.forEach((t, i) => t && text(t, spalten[i].x, { size: 9, font: fett, rechts: spalten[i].rechts }));
      y -= 14;
    }
  };

  const k = aktionKennzahlen(aktion, bestellungen);
  const status = aktionStatus(aktion, jetzt.getTime());
  const teilnehmerName = new Map(aktion.teilnehmer.map((t) => [t.id, t.name]));

  neueSeite();
  text(BRAND, RAND, { size: 10, font: fett, farbe: GRAU });
  y -= 24;
  text("Aktionsübersicht", RAND, { size: 20, font: fett });
  y -= 18;
  text(`${aktion.gruppenname} · Code ${aktion.code}`, RAND, { size: 12 });
  y -= 14;
  text(`Stand: ${zeitpunkt(jetzt)} Uhr · ${STATUS_LABEL[status]}`, RAND, { size: 9, farbe: GRAU });
  y -= 22;

  // Prüf-Hinweis als Kasten
  const hinweis = umbrechen(PRUEF_HINWEIS, RECHTS - RAND - 24, 9.5, fett);
  const kastenHoehe = hinweis.length * 13 + 16;
  seite.drawRectangle({ x: RAND, y: y - kastenHoehe + 12, width: RECHTS - RAND, height: kastenHoehe, color: HINWEIS, borderColor: HINWEIS_RAND, borderWidth: 1 });
  y -= 4;
  hinweis.forEach((z) => {
    text(z, RAND + 12, { font: fett });
    y -= 13;
  });
  y -= 14;

  ueberschrift("Aktion");
  paare([
    ["Gruppe", `${aktion.gruppenname} (${AKTION_TYP_LABEL[aktion.typ]})`],
    ["Sammelt für", aktion.projekt],
    ["Zielbetrag", euro(aktion.zielbetrag)],
    ["Zeitraum", `${tag(aktion.startDatum)} bis ${tag(aktion.endDatum)} (Bestellschluss)`],
    [aktion.liefertermin ? "Liefertermin" : "Lieferung voraussichtlich", tag(lieferDatum(aktion))],
    ["Kontaktperson", [aktion.kontakt.name, aktion.kontakt.email, aktion.kontakt.telefon].filter(Boolean).join(" · ")],
    ["Lieferadresse", aktion.lieferadresse ? adresseZeilen(aktion.lieferadresse).join(", ") : "noch nicht angegeben"],
  ]);

  ueberschrift("Ergebnis");
  paare([
    ["Bestellungen", zahl(k.bestellungen)],
    ["Artikel", zahl(k.artikel)],
    ["Umsatz (zahlen die Bestellenden)", euro(k.umsatz)],
    ["Davon für eure Gruppe", `${euro(k.gruppenanteil)} (${Math.round(k.fortschritt * 100)} % vom Ziel)`],
    [
      abrechnung.vorlaeufig ? "An uns zu zahlen (vorläufig)" : abrechnung.rechnung?.nummer ? `An uns zu zahlen (Rechnung ${abrechnung.rechnung.nummer})` : "An uns zu zahlen",
      euro(abrechnung.berechnung.rechnungsbetrag),
    ],
  ]);
  if (abrechnung.vorlaeufig) {
    y -= 2;
    absatz("„Vorläufig“: Die Rechnung ist noch nicht gestellt. Der Betrag kann sich bis dahin noch ändern.", 8.5, normal, GRAU);
  }

  ueberschrift("Artikel nach Produkt");
  const produkte = k.proProdukt.filter((p) => p.menge > 0);
  if (produkte.length) {
    tabelle(
      [
        { titel: "Produkt", x: RAND, breite: 290 },
        { titel: "Menge", x: 395, rechts: true },
        { titel: "Umsatz", x: 470, rechts: true },
        { titel: "Für die Gruppe", x: RECHTS, rechts: true },
      ],
      produkte.map((p) => [p.produkt.name, zahl(p.menge), euro(p.umsatz), euro(p.gruppenanteil)]),
      ["Summe", zahl(k.artikel), euro(k.umsatz), euro(k.gruppenanteil)],
    );
  } else absatz("Noch keine bestätigten Bestellungen.", 9.5, normal, GRAU);

  ueberschrift("Teilnehmende");
  if (k.proTeilnehmer.length) {
    tabelle(
      [
        { titel: "Name", x: RAND, breite: 330 },
        { titel: "Artikel", x: 440, rechts: true },
        { titel: "Für die Gruppe", x: RECHTS, rechts: true },
      ],
      k.proTeilnehmer.map((t) => [t.name, zahl(t.artikel), euro(t.gruppenanteil)]),
    );
  } else absatz("Noch niemand eingetragen.", 9.5, normal, GRAU);

  ueberschrift(`Alle Bestellungen (${zahl(k.bestellungen)})`);
  if (bestellungen.length) {
    tabelle(
      [
        { titel: "Datum", x: RAND },
        { titel: "Bestellt von", x: RAND + 58, breite: 100 },
        { titel: "Verkauft von", x: RAND + 165, breite: 80 },
        { titel: "Artikel", x: RAND + 252, breite: 175 },
        { titel: "Betrag", x: RECHTS, rechts: true },
      ],
      bestellungen.map((b) => [
        tag(b.datum),
        b.besteller.name,
        b.teilnehmerId ? (teilnehmerName.get(b.teilnehmerId) ?? "–") : "Sammel-Link",
        b.positionen.map((p) => `${p.menge}× ${getProdukt(p.produktId)?.name ?? p.produktId}`).join(", "),
        euro(bestellWerte(b).umsatz),
      ]),
      ["", "", "", "Summe", euro(k.umsatz)],
    );
  } else absatz("Noch keine bestätigten Bestellungen.", 9.5, normal, GRAU);

  y -= 6;
  absatz("Gezählt sind nur bestätigte Bestellungen. Bezahlt wird bar bei der Übergabe; unsere Rechnung zahlt ihr bar oder per Überweisung.", 8.5, normal, GRAU);

  // Seitenzahlen am Ende, wenn die Anzahl feststeht
  const seiten = pdf.getPages();
  seiten.forEach((s, i) => {
    const t = `${aktion.code} · Seite ${i + 1} von ${seiten.length}`;
    s.drawText(t, { x: RECHTS - normal.widthOfTextAtSize(t, 7.5), y: RAND - 22, size: 7.5, font: normal, color: GRAU });
  });
  return pdf.save();
}
