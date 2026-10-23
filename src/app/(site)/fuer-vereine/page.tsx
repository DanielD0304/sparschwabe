import type { Metadata } from "next";
import { ZielgruppenSeite } from "@/components/ZielgruppenSeite";
import { seite } from "@/lib/seo";

export const metadata: Metadata = seite(
  "Spendenaktion für Vereine – Geld für Trikots & Projekte",
  "Fundraising für Sportvereine, Musikvereine und Fördervereine: Produkte verkaufen statt Kuchen backen, 5 € pro Artikel behalten, Vereinsedition mit eigenem Logo ab 100 Stück.",
  "/fuer-vereine",
);

export default function FuerVereine() {
  return (
    <ZielgruppenSeite
      inhalt={{
        eyebrow: "Für Vereine",
        titel: "Neue Trikots, ohne dass jemand Kuchen backen muss",
        intro:
          "Für Jugendabteilungen, Musikvereine und Fördervereine. Die Kinder verkaufen im Bekanntenkreis, ihr behaltet 5 € pro Artikel – und seht live im Dashboard, wie weit ihr seid.",
        beispiele: [
          { titel: "E-Jugend", wofuer: "Trikotsatz für 18 Kinder", gruppe: 18, verkaeufe: 8, produktIds: ["bambussocken", "schokolade", "gewuerz-trio"] },
          { titel: "Ganze Jugendabteilung", wofuer: "Neuer Mannschaftsbus-Zuschuss", gruppe: 85, verkaeufe: 7, produktIds: ["bambussocken", "trinkflasche", "honig", "schokolade"] },
          { titel: "Musikverein", wofuer: "Instrumente für die Bläserklasse", gruppe: 40, verkaeufe: 10, produktIds: ["duftkerze", "honig", "grusskarten"] },
        ],
        vorteile: [
          "Kein Vorstandsbeschluss über Vorkasse nötig – ihr zahlt nichts im Voraus und habt keine Restware.",
          "Vereinsedition ab 100 Stück: Socken oder Trinkflaschen mit eurem Wappen.",
          "Rangliste im Dashboard – kleiner Wettbewerb zwischen den Mannschaften inklusive.",
          "CSV-Export der Bestellungen für die Kassenprüfung.",
          "Keine Online-Zahlung: Ihr kassiert bar bei der Übergabe und zahlt unsere Rechnung bar oder per Überweisung.",
          "Großeltern in anderen Städten bestellen über den persönlichen Link des Kindes – die Ware kommt mit in eure Sammellieferung.",
        ],
        produktIds: ["bambussocken", "trinkflasche", "gewuerz-trio", "schokolade"],
        zitat: {
          text: "Wir haben früher zwei Kuchenbasare im Jahr gemacht. Eine Aktion hat mehr gebracht als beide zusammen – und niemand musste um sechs Uhr früh backen.",
          wer: "Jugendleiterin eines Fußballvereins",
        },
        rechnerStart: 28,
      }}
    />
  );
}
