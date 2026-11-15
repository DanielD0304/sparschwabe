// Kalkulation für den Deckungsbeitrag (Paket 15). Einkaufspreise des aktuellen Sortiments aus der Kalkulation (Okt. 2026);
// Packen und Betreuung sind weiter Annahmen. Nur intern: Diese Datei liegt bewusst unter src/server und nicht in
// src/data/produkte.ts oder src/lib/brand.ts – beide landen auch im Browser-Code der öffentlichen Seiten.
// Nie aus Client-Komponenten importieren (ein Test prüft das); die Kennzahlen rechnet /api/admin/kennzahlen.
import type { Kalkulation } from "@/lib/kennzahlen";

// Einkaufspreis je Stück, netto, frei Lager. Schlüssel = Produkt-ID aus src/data/produkte.ts.
// Fehlt ein Produkt, zählt es mit 0 € und die Kennzahlen-Seite weist darauf hin.
export const EINKAUFSPREISE: Record<string, number> = {
  // Honig je Sorte: 90 % des Shoppreises der Imkerei (Kleinunternehmer, ohne USt.)
  "honig-200-wildbluete": 4.5,
  "honig-420-wildbluete": 8.1,
  "honig-200-fruehtracht": 4.5,
  "honig-420-fruehtracht": 8.1,
  "honig-200-sommertracht": 4.5,
  "honig-420-sommertracht": 8.1,
  "honig-200-robinie": 4.95,
  "honig-420-robinie": 9.27,
  "honig-200-edelkastanie": 4.95,
  "honig-420-edelkastanie": 9.27,
  "honig-200-linde": 4.95,
  "honig-420-linde": 9.27,
  "honig-200-wald": 5.04,
  "honig-420-wald": 9.72,
  "honig-200-tanne": 5.85,
  "honig-420-tanne": 11.7,
  "honig-200": 4.5,
  "honig-420": 8.1,
  "schwarzwald-duo-klein": 9.0,
  "schwarzwald-trio-klein": 13.5,
  "schwarzwald-duo-gross": 16.2,
  "aleppo-seife-12": 2.6,
  "aleppo-seife-20": 2.9,
  "aleppo-seife-35": 3.5,
  "fluessigseife-zitrone-eukalyptus": 5.7,
  "saatgeschwister-tomaten": 6.9,
  "saatgeschwister-kuechenkraeuter": 6.9,
  "saatgeschwister-gartengemuese": 6.9,
  "saatgeschwister-balkongemuese": 6.9,
  "becher-klimabaum": 3.75,
  "becher-unentbeerlich": 3.75,
  "becher-gans-lieben-dank": 3.75,
  "becher-frohe-weihnachten": 3.75,
  saatbomben: 3.16,
  "saatgut-erdbeere": 1.66,
  "saatgut-schnittlauch": 1.66,
  "saatgut-basilikum": 1.66,
  "saatgut-sonnenblume": 1.66,
  "badeschlappen-riemen": 16.08,
  "badeschlappen-vollflaechig": 27.9,
  "kaffee-guatemala-500-bohne": 13.25,
  "kaffee-enzkreis-250-gemahlen": 6.76,
  "kaffee-enzkreis-500-bohne": 12.67,
  "kaffee-crema-250-gemahlen": 6.98,
  "kaffee-crema-500-bohne": 13.1,
  "kaffee-espresso-250-gemahlen": 6.83,
  // Ausgelaufenes Demo-Sortiment (Annahmen), für alte Aktionen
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
