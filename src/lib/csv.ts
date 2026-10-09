import { getProdukt } from "@/data/produkte";
import type { Aktion, Bestellung } from "@/data/types";

const feld = (v: string | number) => {
  const s = typeof v === "number" ? v.toFixed(2).replace(".", ",") : v;
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const STATUS: Record<Bestellung["status"], string> = { bestaetigt: "bestätigt", unbestaetigt: "unbestätigt", storniert: "storniert" };

// Semikolon + BOM: öffnet sich in deutschem Excel ohne Import-Dialog korrekt.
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
  return "﻿" + zeilen.join("\r\n");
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
