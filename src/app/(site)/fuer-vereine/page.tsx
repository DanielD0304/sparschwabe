import type { Metadata } from "next";
import { ZielgruppenSeite } from "@/components/ZielgruppenSeite";
import { seite } from "@/lib/seo";
import { anteilText } from "@/lib/vorlagen";

export const metadata: Metadata = seite(
  "Spendenaktion für Vereine – Geld für Trikots & Projekte",
  `Fundraising für Sportvereine, Musikvereine und Fördervereine: Produkte verkaufen statt Kuchen backen, ${anteilText()} pro Artikel behalten, Vereinsedition mit eigenem Logo ab 100 Stück.`,
  "/fuer-vereine",
);

export default function FuerVereine() {
  return (
    <ZielgruppenSeite
      inhalt={{
        eyebrow: "Für Vereine",
        titel: "Neue Trikots, ohne dass jemand Kuchen backen muss",
        intro:
          `Für Jugendabteilungen, Musikvereine und Fördervereine. Die Kinder verkaufen im Bekanntenkreis, ihr behaltet ${anteilText()} pro Artikel – und seht live im Dashboard, wie weit ihr seid.`,
        beispiele: [
          { titel: "E-Jugend", wofuer: "Trikotsatz für 18 Kinder", gruppe: 18, verkaeufe: 8, produktIds: ["honig-200", "kaffee-enzkreis-250-gemahlen", "saatgut-basilikum"] },
          { titel: "Ganze Jugendabteilung", wofuer: "Neuer Mannschaftsbus-Zuschuss", gruppe: 85, verkaeufe: 7, produktIds: ["badeschlappen-riemen", "honig-420", "kaffee-crema-500-bohne", "aleppo-seife-20"] },
          { titel: "Musikverein", wofuer: "Instrumente für die Bläserklasse", gruppe: 40, verkaeufe: 10, produktIds: ["schwarzwald-duo-klein", "kaffee-crema-250-gemahlen", "becher-gans-lieben-dank"] },
        ],
        vorteile: [
          "Kein Vorstandsbeschluss über Vorkasse nötig – ihr zahlt nichts im Voraus und habt keine Restware.",
          "Vereinsedition ab 100 Stück: Badeschlappen mit eurem Wappen auf dem Riemen.",
          "Rangliste im Dashboard – kleiner Wettbewerb zwischen den Mannschaften inklusive.",
          "CSV-Export der Bestellungen für die Kassenprüfung.",
          "Keine Online-Zahlung: Ihr kassiert bar bei der Übergabe und zahlt unsere Rechnung bar oder per Überweisung.",
          "Großeltern in anderen Städten bestellen über den persönlichen Link des Kindes – die Ware kommt mit in eure Sammellieferung.",
        ],
        produktIds: ["badeschlappen-riemen", "honig-200", "kaffee-enzkreis-250-gemahlen", "saatgeschwister-kuechenkraeuter"],
        zitat: {
          text: "Wir haben früher zwei Kuchenbasare im Jahr gemacht. Eine Aktion hat mehr gebracht als beide zusammen – und niemand musste um sechs Uhr früh backen.",
          wer: "Jugendleiterin eines Fußballvereins",
        },
        rechnerStart: 28,
        empfehlenText: "Du kennst andere Vereine, Abteilungen oder die Klasse deines Kindes? Gib deinen Empfehlungscode weiter – für jede abgeschlossene Aktion bekommst du eine Prämie.",
      }}
    />
  );
}
