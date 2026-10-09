import { getProdukt } from "@/data/produkte";
import type { Aktion, Bestellung } from "@/data/types";
import type { Einkaufsliste, Packliste } from "./berechnungen";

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
      if (!p) continue;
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
          feld(p.vk),
          feld(p.vk * pos.menge),
          feld(p.gruppenanteil * pos.menge),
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
