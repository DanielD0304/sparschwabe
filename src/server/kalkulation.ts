// Kalkulation für den Deckungsbeitrag (Paket 15) – ANNAHMEN, keine echten Einkaufspreise.
// Vor dem Start durch echte Werte ersetzen. Nur intern: Diese Datei liegt bewusst unter src/server und nicht in
// src/data/produkte.ts oder src/lib/brand.ts – beide landen auch im Browser-Code der öffentlichen Seiten.
// Nie aus Client-Komponenten importieren (ein Test prüft das); die Kennzahlen rechnet /api/admin/kennzahlen.
import type { Kalkulation } from "@/lib/kennzahlen";

// Einkaufspreis je Stück, netto, frei Lager. Schlüssel = Produkt-ID aus src/data/produkte.ts.
// Fehlt ein Produkt, zählt es mit 0 € und die Kennzahlen-Seite weist darauf hin.
export const EINKAUFSPREISE: Record<string, number> = {
  bambussocken: 3.2,
  "gewuerz-trio": 4.1,
  duftkerze: 3.6,
  geschirrtuecher: 3.9,
  "seife-set": 2.8,
  honig: 4.4,
  schokolade: 3.1,
  trinkflasche: 6.2,
  grusskarten: 1.9,
};

export const KALKULATION: Kalkulation = {
  einkaufspreise: EINKAUFSPREISE,
  // Packen und Versand der Sammellieferung je Artikel (Tüten, Etiketten, Karton, Anteil Versand), netto
  packenJeArtikel: 0.6,
  // Betreuung je Aktion (Telefonate, Mails, Abrechnung), netto
  betreuungJeAktion: 25,
};
