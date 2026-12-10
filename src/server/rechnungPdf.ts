// Rechnung als PDF (Paket 12), serverseitig mit pdf-lib erzeugt.
// Warum ein echtes PDF statt Druckseite: Die Rechnung geht als Anhang per Mail an die Kontaktperson und muss unverändert
// archivierbar sein – das kann eine Druckseite im Browser nicht. pdf-lib ist reines JavaScript ohne Browser oder native Teile.
// Schrift: Helvetica (Standardschrift jedes PDF-Betrachters, Zeichensatz WinAnsi mit Umlauten, „“ und €).
import { degrees, PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from "pdf-lib";
import type { RechnungVoll } from "./rechnungen";
import { KLEINUNTERNEHMER_HINWEIS } from "@/lib/brand";
import { empfaengerZeilen } from "@/lib/rechnungsempfaenger";

const EURO = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const euro = (n: number) => EURO.format(n).replace(/ /g, " ");
const datum = (tag: string) => new Date(`${tag}T12:00:00Z`).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" });
const iban = (i: string) => i.replace(/(.{4})/g, "$1 ").trim();
const zahl = (n: number) => new Intl.NumberFormat("de-DE").format(n);

const A4 = { breite: 595.28, hoehe: 841.89 };
const RAND = 56;
const RECHTS = A4.breite - RAND;
const GRAU = rgb(0.4, 0.4, 0.4);
const LINIE = rgb(0.8, 0.8, 0.8);
const SCHWARZ = rgb(0.1, 0.1, 0.1);

export const rechnungDateiname = (r: Pick<RechnungVoll, "art" | "nummer" | "inhalt">) =>
  `${r.art === "storno" ? "Stornorechnung" : "Rechnung"}-${r.nummer ?? `Entwurf-${r.inhalt.aktion.code}`}.pdf`;

export async function rechnungPdf(r: RechnungVoll): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const { inhalt } = r;
  const b = inhalt.berechnung;
  const titel = r.status === "entwurf" ? "Rechnungsentwurf" : r.art === "storno" ? "Stornorechnung" : "Rechnung";
  pdf.setTitle(`${titel} ${r.nummer ?? ""} – ${inhalt.aktion.gruppenname}`.trim());
  pdf.setAuthor(inhalt.absender.name);
  pdf.setCreator(inhalt.absender.name);
  pdf.setProducer(inhalt.absender.name);
  pdf.setLanguage("de-DE");

  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const fett = await pdf.embedFont(StandardFonts.HelveticaBold);

  // Zeichen außerhalb von WinAnsi (z. B. Emoji) würden pdf-lib abbrechen lassen – sie werden ersetzt.
  const sauber = (text: string, font: PDFFont) =>
    [...text.normalize("NFC")]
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
    if (r.status === "entwurf") {
      seite.drawText("ENTWURF", { x: 120, y: 300, size: 110, font: fett, color: rgb(0.92, 0.92, 0.92), rotate: degrees(35) });
    }
  };
  const text = (t: string, x: number, opt: { size?: number; font?: PDFFont; farbe?: ReturnType<typeof rgb>; rechts?: boolean; yy?: number } = {}) => {
    const font = opt.font ?? normal;
    const size = opt.size ?? 10;
    const s = sauber(t, font);
    const breite = font.widthOfTextAtSize(s, size);
    seite.drawText(s, { x: opt.rechts ? x - breite : x, y: opt.yy ?? y, size, font, color: opt.farbe ?? SCHWARZ });
  };
  // Zeilenumbruch nach Breite (einfach, an Leerzeichen)
  const umbrechen = (t: string, breite: number, size = 10, font = normal) => {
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
    return zeilen;
  };
  const absatz = (t: string, size = 10, font = normal, farbe = SCHWARZ) => {
    for (const z of umbrechen(t, RECHTS - RAND, size, font)) {
      platz(size + 4);
      text(z, RAND, { size, font, farbe });
      y -= size + 4;
    }
  };
  const linie = (dicke = 0.5, farbe = LINIE) => seite.drawLine({ start: { x: RAND, y }, end: { x: RECHTS, y }, thickness: dicke, color: farbe });
  const platz = (noetig: number) => {
    if (y - noetig < RAND + 60) {
      fusszeile();
      neueSeite();
    }
  };

  const fusszeile = () => {
    const teile = [
      [inhalt.absender.name, ...inhalt.absender.anschrift].join(" · "),
      [inhalt.steuernummer && `Steuernummer: ${inhalt.steuernummer}`, inhalt.ustId && `USt-IdNr.: ${inhalt.ustId}`, inhalt.absender.email, inhalt.absender.telefon].filter(Boolean).join(" · "),
      inhalt.bank.iban ? [inhalt.bank.name, `IBAN ${iban(inhalt.bank.iban)}`, inhalt.bank.bic && `BIC ${inhalt.bank.bic}`].filter(Boolean).join(" · ") : "",
    ].filter(Boolean);
    seite.drawLine({ start: { x: RAND, y: RAND + 36 }, end: { x: RECHTS, y: RAND + 36 }, thickness: 0.5, color: LINIE });
    teile.forEach((t, i) => text(t, RAND, { size: 7.5, farbe: GRAU, yy: RAND + 24 - i * 10 }));
  };

  neueSeite();

  // Kopf: Absender
  text(inhalt.absender.name, RAND, { size: 18, font: fett });
  y -= 14;
  for (const z of [...inhalt.absender.anschrift, inhalt.absender.email, inhalt.absender.telefon].filter(Boolean)) {
    text(z, RAND, { size: 9, farbe: GRAU });
    y -= 11;
  }

  // Anschriftenfeld und Rechnungsangaben
  y = A4.hoehe - 175;
  text([inhalt.absender.name, ...inhalt.absender.anschrift].join(" · "), RAND, { size: 7, farbe: GRAU });
  y -= 16;
  const startY = y;
  for (const z of empfaengerZeilen(inhalt.empfaenger)) {
    text(z, RAND, { size: 10.5 });
    y -= 14;
  }
  const angaben: [string, string][] = [
    [r.art === "storno" ? "Stornorechnung Nr." : "Rechnungsnummer", r.nummer ?? "– (Entwurf)"],
    ["Rechnungsdatum", r.datum ? datum(r.datum) : "–"],
    ["Leistungsdatum", datum(r.leistungsdatum)],
    ["Aktion", inhalt.aktion.code],
    ...(r.faelligAm && r.art === "rechnung" ? [["Zahlbar bis", datum(r.faelligAm)] as [string, string]] : []),
  ];
  angaben.forEach(([k, v], i) => {
    text(k, 350, { size: 9, farbe: GRAU, yy: startY - i * 14 });
    text(v, RECHTS, { size: 9.5, font: fett, rechts: true, yy: startY - i * 14 });
  });
  y = Math.min(y, startY - angaben.length * 14) - 30;

  // Titel und Einleitung
  text(`${titel}${r.nummer ? ` ${r.nummer}` : ""}`, RAND, { size: 16, font: fett });
  y -= 22;
  if (inhalt.storno) {
    absatz(`Storno zur Rechnung ${inhalt.storno.nummer} vom ${datum(inhalt.storno.datum)}. Alle Beträge werden gutgeschrieben.`);
  }
  absatz(
    `Eure Aktion „${inhalt.aktion.gruppenname}“ (Code ${inhalt.aktion.code}) für: ${inhalt.aktion.projekt}. ` +
      `Wir berechnen euch je Artikel den Verkaufspreis abzüglich eures Gruppenanteils. Geliefert in einer Lieferung an eure Kontaktperson.`,
  );
  y -= 10;

  // Positionen
  const spalten = { pos: RAND, artikel: RAND + 22, menge: 290, vk: 342, anteil: 412, preis: 462, mwst: 494, betrag: RECHTS };
  const kopf = () => {
    platz(30);
    const k = { size: 8, font: fett, farbe: GRAU };
    text("Pos.", spalten.pos, k);
    text("Artikel", spalten.artikel, k);
    text("Menge", spalten.menge, { ...k, rechts: true });
    text("VK brutto", spalten.vk, { ...k, rechts: true });
    text("Anteil Gruppe", spalten.anteil, { ...k, rechts: true });
    text("Preis", spalten.preis, { ...k, rechts: true });
    text("USt", spalten.mwst, { ...k, rechts: true });
    text("Betrag", spalten.betrag, { ...k, rechts: true });
    y -= 6;
    linie(0.8, SCHWARZ);
    y -= 13;
  };
  kopf();
  if (b.positionen.length === 0) {
    text("Keine bestätigten Bestellungen.", spalten.artikel, { size: 9.5, farbe: GRAU });
    y -= 14;
  }
  b.positionen.forEach((p, i) => {
    const namen = umbrechen(p.name, spalten.menge - spalten.artikel - 30, 9.5);
    if (y - namen.length * 12 < RAND + 70) {
      fusszeile();
      neueSeite();
      kopf();
    }
    text(String(i + 1), spalten.pos, { size: 9.5 });
    namen.forEach((n, j) => text(n, spalten.artikel, { size: 9.5, yy: y - j * 12 }));
    text(zahl(p.menge), spalten.menge, { size: 9.5, rechts: true });
    text(euro(p.vk), spalten.vk, { size: 9.5, rechts: true });
    text(`- ${euro(p.gruppenanteil)}`, spalten.anteil, { size: 9.5, rechts: true });
    text(euro(p.einzelpreis), spalten.preis, { size: 9.5, rechts: true });
    text(b.kleinunternehmer ? "–" : `${p.mwstSatz} %`, spalten.mwst, { size: 9.5, rechts: true });
    text(euro(p.betrag), spalten.betrag, { size: 9.5, rechts: true });
    y -= namen.length * 12 + 4;
  });
  y += 4;
  linie();
  y -= 16;

  // Summen
  const summe = (label: string, wert: number, fettig = false, size = 9.5) => {
    platz(16);
    text(label, 330, { size, font: fettig ? fett : normal });
    text(euro(wert), RECHTS, { size, font: fettig ? fett : normal, rechts: true });
    y -= size + 6;
  };
  if (b.kleinunternehmer) {
    summe("Gesamtbetrag", b.summeBrutto, true);
  } else {
    for (const s of b.steuern) {
      summe(`Nettobetrag ${s.satz} %`, s.netto);
      summe(`zzgl. ${s.satz} % USt`, s.steuer);
    }
    summe("Gesamtbetrag brutto", b.summeBrutto, true);
  }
  for (const g of b.gutschriften) {
    const zeilen = umbrechen(g.titel, 160, 9.5);
    platz(zeilen.length * 12 + 4);
    zeilen.forEach((z, j) => text(z, 330, { size: 9.5, yy: y - j * 12 }));
    text(euro(-g.betrag), RECHTS, { size: 9.5, rechts: true });
    y -= zeilen.length * 12 + 3;
  }
  y += 2;
  seite.drawLine({ start: { x: 330, y }, end: { x: RECHTS, y }, thickness: 0.8, color: SCHWARZ });
  y -= 16;
  summe(r.art === "storno" ? "Gutschrift gesamt" : "Zu zahlen", b.rechnungsbetrag, true, 11.5);
  y -= 8;

  // Hinweise
  if (b.kleinunternehmer) absatz(KLEINUNTERNEHMER_HINWEIS);
  if (b.gutschriften.length) absatz("Die Gutschriften aus dem Kampagnenweg verrechnen wir direkt mit dieser Rechnung.", 9, normal, GRAU);
  y -= 4;
  if (r.art === "rechnung" && b.rechnungsbetrag > 0) {
    const ziel = r.faelligAm ? `bis zum ${datum(r.faelligAm)}` : `innerhalb von ${inhalt.zahlungszielTage} Tagen nach Rechnungsdatum`;
    // Bezahlt wird bar. Nur wenn eine IBAN konfiguriert ist, steht die Überweisung als zweiter Weg darunter.
    if (!inhalt.bank.iban) {
      absatz(`Bitte zahl den Betrag von ${euro(b.rechnungsbetrag)} ${ziel} bar an unser Team. Wir quittieren dir den Empfang.`);
      y -= 6;
    } else {
      absatz(`Bitte zahl den Betrag von ${euro(b.rechnungsbetrag)} ${ziel} bar an unser Team oder per Überweisung:`);
      y -= 2;
      const konto: [string, string][] = [
        ["Kontoinhaber", inhalt.bank.inhaber],
        ["IBAN", iban(inhalt.bank.iban)],
        ...(inhalt.bank.bic ? [["BIC", inhalt.bank.bic] as [string, string]] : []),
        ...(inhalt.bank.name ? [["Bank", inhalt.bank.name] as [string, string]] : []),
        ["Verwendungszweck", r.nummer ?? `Aktion ${inhalt.aktion.code}`],
      ];
      for (const [k, v] of konto) {
        platz(14);
        text(k, RAND + 10, { size: 9.5, farbe: GRAU });
        text(v, RAND + 120, { size: 9.5, font: k === "Verwendungszweck" || k === "IBAN" ? fett : normal });
        y -= 13;
      }
      y -= 6;
    }
  }
  absatz(
    `Zur Information: Eure Bestellenden zahlen für ${zahl(Math.abs(b.artikel))} Artikel insgesamt ${euro(Math.abs(b.umsatzGruppe))}; ` +
      `davon bleiben ${euro(Math.abs(b.gruppenanteil))} als Gruppenanteil bei euch.`,
    9,
    normal,
    GRAU,
  );
  y -= 4;
  absatz("Danke, dass ihr mit uns gesammelt habt!", 10);

  fusszeile();
  // Seitenzahlen erst am Ende, wenn die Anzahl feststeht
  const seiten = pdf.getPages();
  if (seiten.length > 1) {
    seiten.forEach((s, i) => {
      const t = `Seite ${i + 1} von ${seiten.length}`;
      s.drawText(t, { x: RECHTS - normal.widthOfTextAtSize(t, 7.5), y: RAND - 4, size: 7.5, font: normal, color: GRAU });
    });
  }
  return pdf.save();
}
