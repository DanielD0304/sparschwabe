import { getProdukt } from "@/data/produkte";
import type { Aktion, Bestellung } from "@/data/types";
import { AKTION_TYP_LABEL, SPUR_LABEL, SPUREN } from "@/data/types";
import type { Einkaufsliste, Packliste } from "./berechnungen";
import { positionsPreis, STATUS_LABEL } from "./berechnungen";
import { type KennzahlenDaten, produktName } from "./kennzahlen";

const feld = (v: string | number) => {
  const s = typeof v === "number" ? v.toFixed(2).replace(".", ",") : v;
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const STATUS: Record<Bestellung["status"], string> = { bestaetigt: "bestätigt", unbestaetigt: "unbestätigt", storniert: "storniert" };

// Semikolon + BOM + CRLF: öffnet sich in deutschem Excel ohne Import-Dialog korrekt.
const BOM = "﻿";
const ZEILENENDE = "\r\n";

// Alle Bestellungen einer Aktion, eine Zeile je Position.
export function bestellungenAlsCsv(aktion: Aktion, bestellungen: Bestellung[]): string {
  const namen = new Map(aktion.teilnehmer.map((t) => [t.id, t.name]));
  const kopf = [
    "Bestell-ID", "Datum", "Besteller", "E-Mail", "Verkauft von", "Quelle", "Status",
    "Produkt", "Menge", "Einzelpreis", "Summe", "Anteil Gruppe",
  ];
  const zeilen = [kopf.join(";")];
  for (const b of bestellungen) {
    for (const pos of b.positionen) {
      const p = getProdukt(pos.produktId);
      const preis = positionsPreis(pos);
      if (!p || !preis) continue;
      zeilen.push(
        [
          feld(b.id),
          feld(new Date(b.datum).toLocaleString("de-DE")),
          feld(b.besteller.name),
          feld(b.besteller.email),
          feld(b.teilnehmerId ? (namen.get(b.teilnehmerId) ?? "") : "Direkt (Sammel-Link)"),
          feld(b.quelle === "sammellink" ? "Sammel-Link" : "Haustür"),
          feld(STATUS[b.status]),
          feld(p.name),
          String(pos.menge),
          feld(preis.vk),
          feld(preis.vk * pos.menge),
          feld(preis.gruppenanteil * pos.menge),
        ].join(";"),
      );
    }
  }
  return BOM + zeilen.join(ZEILENENDE);
}

// Sammel-Einkaufsliste (Paket 11): eine Zeile je Produkt, eine Spalte je Aktion, dann die Summe.
export function einkaufslisteAlsCsv(liste: Einkaufsliste): string {
  const kopf = ["Produkt", "Artikelnummer", ...liste.aktionen.map((a) => `${a.gruppenname} (${a.code})`), "Summe"];
  const zeilen = [kopf.map(feld).join(";")];
  for (const z of liste.zeilen) {
    zeilen.push([feld(z.produkt.name), feld(z.produkt.id), ...liste.aktionen.map((a) => String(z.jeAktion[a.code] ?? 0)), String(z.menge)].join(";"));
  }
  zeilen.push(["Summe", "", ...liste.aktionen.map((a) => String(a.artikel)), String(liste.artikel)].map((x) => feld(x)).join(";"));
  return BOM + zeilen.join(ZEILENENDE);
}

// Etiketten je Tüte (Paket 11) für den Etikettendrucker: Name, Aktionscode, Anzahl Artikel.
// Die Sammel-Link-Bestellungen ohne Zuordnung bekommen ein eigenes Etikett (übergibt die Kontaktperson).
export function etikettenAlsCsv(aktion: Pick<Aktion, "code">, liste: Packliste): string {
  const zeilen = ["Name;Aktionscode;Artikel"];
  for (const b of [...liste.teilnehmer, ...(liste.ohneZuordnung ? [liste.ohneZuordnung] : [])]) {
    zeilen.push([feld(b.name), feld(aktion.code), String(b.artikel)].join(";"));
  }
  return BOM + zeilen.join(ZEILENENDE);
}

// Kennzahlen (Paket 15): alle Abschnitte der Seite untereinander, getrennt durch eine Leerzeile.
// Beträge mit zwei Nachkommastellen, Anteile in Prozent, Durchschnitte mit einer Nachkommastelle.
export function kennzahlenAlsCsv(d: KennzahlenDaten): string {
  const geld = (n: number) => feld(n);
  const stelle = (n: number) => n.toFixed(1).replace(".", ",");
  const prozent = (n: number) => stelle(n * 100);
  const zeile = (...werte: (string | number)[]) => werte.map((w) => (typeof w === "number" ? String(w) : feld(w))).join(";");
  const z: string[] = [];
  const abschnitt = (titel: string) => {
    if (z.length) z.push("");
    z.push(feld(titel));
  };

  abschnitt("Kennzahlen");
  z.push(zeile("Stand", new Date(d.stand).toLocaleString("de-DE")));
  z.push(zeile("Zeitraum (Start der Aktion)", `${d.filter.von ?? "Anfang"} bis ${d.filter.bis ?? "heute"}`));
  z.push(zeile("Aktionstyp", d.filter.typ === "alle" ? "alle" : AKTION_TYP_LABEL[d.filter.typ]));

  abschnitt("Überblick");
  z.push(zeile("Kennzahl", "Wert"));
  z.push(zeile("Aktionen im Zeitraum", d.anzahl.gesamt));
  z.push(zeile("davon storniert", d.anzahl.storniert));
  z.push(zeile("davon ausgewertet (nach Bestellschluss)", d.anzahl.ausgewertet));
  z.push([feld("Artikel je Aktion (Durchschnitt)"), stelle(d.artikelJeAktion.durchschnitt)].join(";"));
  z.push([feld("Artikel je Aktion (Median)"), stelle(d.artikelJeAktion.median)].join(";"));
  z.push([feld("Artikel je teilnehmender Person (Durchschnitt)"), stelle(d.artikelJePerson.durchschnitt)].join(";"));
  z.push([feld("Artikel je teilnehmender Person (Median)"), stelle(d.artikelJePerson.median)].join(";"));
  z.push(zeile("Teilnehmende ausgewertet", d.umwandlung.teilnehmer));
  z.push(zeile("davon mit mindestens einer Bestellung", d.umwandlung.mitBestellung));
  z.push([feld("Umwandlung in %"), prozent(d.umwandlung.anteil)].join(";"));
  z.push(zeile("Bestellungen über Sammel-Link", d.sammellink.bestellungen));
  z.push([feld("Anteil Sammel-Link an Bestellungen in %"), prozent(d.sammellink.anteilBestellungen)].join(";"));
  z.push([feld("Umsatz über Sammel-Link"), geld(d.sammellink.umsatz)].join(";"));
  z.push([feld("Anteil Sammel-Link am Umsatz in %"), prozent(d.sammellink.anteilUmsatz)].join(";"));
  z.push([feld("Umsatz"), geld(d.geld.umsatz)].join(";"));
  z.push([feld("Gruppenanteil"), geld(d.geld.gruppenanteil)].join(";"));
  z.push([feld("Rechnungsbeträge"), geld(d.geld.rechnungsbetraege)].join(";"));
  z.push([feld("Bezahlt"), geld(d.geld.bezahlt)].join(";"));
  z.push([feld("Offen"), geld(d.geld.offen)].join(";"));
  z.push([feld("Deckungsbeitrag (Annahmen)"), geld(d.deckungsbeitrag.summe)].join(";"));
  z.push([feld("Deckungsbeitrag je ausgewerteter Aktion (Annahmen)"), geld(d.deckungsbeitrag.jeAktion)].join(";"));

  abschnitt("Aktionen je Monat");
  z.push(zeile("Monat", "Gestartet", "Abgeschlossen", "Storniert"));
  for (const m of d.monate) z.push(zeile(m.monat, m.gestartet, m.abgeschlossen, m.storniert));

  abschnitt("Aktionen");
  z.push(
    zeile("Code", "Gruppe", "Typ", "Status", "Start", "Ausgewertet", "Teilnehmende", "mit Bestellung", "Bestellungen", "Artikel", "Artikel je Person",
      "Umsatz", "Gruppenanteil", "Bestellungen Sammel-Link", "Umsatz Sammel-Link", "Rechnungsbetrag", "Rechnung vorläufig", "Bezahlt", "Offen",
      "Rechnung netto", "Einkauf", "Kampagnenweg", "Packen", "Betreuung", "Deckungsbeitrag"),
  );
  for (const a of d.aktionen) {
    z.push(
      [
        feld(a.code), feld(a.gruppenname), feld(AKTION_TYP_LABEL[a.typ]), feld(STATUS_LABEL[a.status]), feld(a.startDatum.slice(0, 10)), a.ausgewertet ? "ja" : "nein",
        String(a.teilnehmer), String(a.mitBestellung), String(a.bestellungen), String(a.artikel), a.artikelJePerson === null ? "" : stelle(a.artikelJePerson),
        geld(a.umsatz), geld(a.gruppenanteil), String(a.sammellink.bestellungen), geld(a.sammellink.umsatz), geld(a.rechnungsbetrag), a.vorlaeufig ? "ja" : "nein",
        geld(a.bezahlt), geld(a.offen),
        ...(a.db ? [geld(a.db.nettoerloes), geld(a.db.einkauf), geld(a.db.kampagnenweg), geld(a.db.packen), geld(a.db.betreuung), geld(a.db.deckungsbeitrag)] : ["", "", "", "", "", ""]),
      ].join(";"),
    );
  }

  abschnitt("Kampagnenweg");
  z.push(zeile("Kampagne", "Stufe ab Artikeln", "Erreicht", ...SPUREN.map((sp) => SPUR_LABEL[sp]), "Noch nicht gewählt"));
  for (const k of d.kampagnen) for (const st of k.stufen) z.push(zeile(k.name, st.abArtikeln, st.erreicht, ...SPUREN.map((sp) => st.gewaehlt[sp]), st.offen));
  z.push("");
  z.push(zeile("Kampagne", "Aktionen", "Ziel erreicht", "Kosten gesamt", "Kosten je Aktion", "Kosten teuerste Aktion", "Budget je Aktion", "Budget gesamt", "Im Budget", "Aktionen über Budget"));
  for (const k of d.kampagnen) {
    z.push([feld(k.name), String(k.aktionen), String(k.zielErreicht), geld(k.kosten), geld(k.kostenJeAktion), geld(k.kostenMax), geld(k.budgetJeAktion), geld(k.budgetGesamt), k.imBudget ? "ja" : "nein", String(k.ueberBudget)].join(";"));
  }

  abschnitt("Beliebteste Produkte");
  z.push(zeile("Produkt", "Artikelnummer", "Stück", "Anteil an Artikeln in %", "Aktionen", "Umsatz", "Gruppenanteil", "Einkauf (Annahme)"));
  for (const p of d.produkte) z.push([feld(p.name), feld(p.produktId), String(p.menge), prozent(p.anteilArtikel), String(p.aktionen), geld(p.umsatz), geld(p.gruppenanteil), p.einkauf === null ? "" : geld(p.einkauf)].join(";"));

  abschnitt("Annahmen (keine echten Werte)");
  z.push([feld("Packen je Artikel"), geld(d.annahmen.packenJeArtikel)].join(";"));
  z.push([feld("Betreuung je Aktion"), geld(d.annahmen.betreuungJeAktion)].join(";"));
  if (d.annahmen.ohneEinkaufspreis.length) z.push(zeile("Ohne Einkaufspreis", d.annahmen.ohneEinkaufspreis.map(produktName).join(", ")));

  return BOM + z.join(ZEILENENDE);
}

export function csvHerunterladen(dateiname: string, inhalt: string) {
  dateiHerunterladen(dateiname, inhalt, "text/csv;charset=utf-8");
}

export function dateiHerunterladen(dateiname: string, inhalt: string, typ: string) {
  const blob = new Blob([inhalt], { type: typ });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = dateiname;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
