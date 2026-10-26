import type { Metadata } from "next";
import { ZielgruppenSeite } from "@/components/ZielgruppenSeite";
import { seite } from "@/lib/seo";

export const metadata: Metadata = seite(
  "Klassenkasse & Abikasse auffüllen – Spendenaktion für Schulklassen",
  "Geld für Klassenfahrt, Abiball oder Abschlussfahrt sammeln: Produkte im Bekanntenkreis verkaufen, persönliche Bestell-Links für jedes Kind, Lieferung pro Person vorsortiert.",
  "/fuer-schulklassen",
);

export default function FuerSchulklassen() {
  return (
    <ZielgruppenSeite
      inhalt={{
        eyebrow: "Für Schulklassen & Abijahrgänge",
        titel: "Die Klassenfahrt bezahlt sich (fast) von selbst",
        intro:
          "Für Klassenkassen, Abikassen und Abschlussfahrten. Einmal anlegen, Gruppen-Link in die Elterngruppe – jedes Kind holt sich seinen Bestell-Link, und ihr wisst jederzeit, wie viel noch fehlt.",
        beispiele: [
          { titel: "Klasse 5b", wofuer: "Zuschuss zur Klassenfahrt", gruppe: 22, verkaeufe: 10, produktIds: ["honig-200", "saatgut-erdbeere", "becher-klimabaum", "aleppo-seife-12"] },
          { titel: "Abschlussjahrgang", wofuer: "Abiball-Location und DJ", gruppe: 94, verkaeufe: 12, produktIds: ["badeschlappen-riemen", "kaffee-crema-250-gemahlen", "honig-420", "saatgut-erdbeere"] },
          { titel: "Kursstufe Bio", wofuer: "Exkursion ins Wattenmeer", gruppe: 26, verkaeufe: 6, produktIds: ["saatgeschwister-tomaten", "saatgeschwister-kuechenkraeuter", "honig-200"] },
        ],
        vorteile: [
          "Eine volljährige Kontaktperson reicht – Lehrkraft oder Elternteil.",
          "Eine Lieferung an die Kontaktperson, pro Person eine beschriftete Tüte – das Verteilen in der Klasse dauert fünf Minuten.",
          "Keine Online-Zahlung, keine Bankdaten von Schüler:innen: Bezahlt wird bar bei der Übergabe, die Rechnung begleicht die Kontaktperson bar oder per Überweisung.",
          "Abi-Motto auf Badeschlappen – ab 100 Stück als Vereinsedition.",
          "Dashboard mit Zielbalken, den ihr am Elternabend an die Wand werfen könnt.",
          "Erst 3 Wochen Bestellungen sammeln, dann kommt genau das Bestellte – nichts bleibt übrig.",
        ],
        produktIds: ["honig-200", "becher-gans-lieben-dank", "saatgut-erdbeere", "kaffee-enzkreis-250-gemahlen"],
        zitat: {
          text: "Als Abikassenwartin will ich nicht 90 Leuten hinterherrennen. Mit dem Dashboard sehe ich einfach, wer schon verkauft hat.",
          wer: "Abikassen-Verantwortliche, 17",
        },
        rechnerStart: 24,
        empfehlenText: "Du kennst Parallelklassen, den nächsten Abijahrgang oder den Sportverein nebenan? Gib deinen Empfehlungscode weiter – für jede abgeschlossene Aktion bekommst du eine Prämie.",
      }}
    />
  );
}
