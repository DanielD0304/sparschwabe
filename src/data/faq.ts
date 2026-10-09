import { AUSZAHLUNG_TAGE, VEREINSEDITION_MIN_MENGE } from "@/lib/brand";

export type FaqEintrag = { frage: string; antwort: string; kategorie: "Start" | "Verkauf" | "Geld" | "Ware" };

export const FAQ: FaqEintrag[] = [
  {
    kategorie: "Start",
    frage: "Was kostet uns das?",
    antwort:
      "Nichts. Ihr sammelt erst Bestellungen, wir liefern danach genau das Bestellte in einer Lieferung an eure Kontaktperson. Ihr streckt kein Geld vor, habt keine Ware übrig, und den Versand übernehmen wir. Bezahlt wird erst, wenn die Ware da ist.",
  },
  {
    kategorie: "Geld",
    frage: "Wie viel bleibt bei uns?",
    antwort:
      "Bei den meisten Produkten 5,00 € pro verkauftem Artikel, bei der Trinkflasche 7,00 €, bei den Grußkarten 4,00 €. Der Gewinnrechner zeigt euch, was das für eure Gruppengröße bedeutet.",
  },
  {
    kategorie: "Ware",
    frage: "Was passiert, wenn wir weniger verkaufen als gedacht?",
    antwort:
      "Nichts. Es gibt keine Restware: Wir liefern erst nach Bestellschluss und nur, was wirklich bestellt wurde. Ihr müsst nichts lagern und nichts zurückschicken.",
  },
  {
    kategorie: "Ware",
    frage: "Wie kommt die Ware zu uns?",
    antwort:
      "In einer Lieferung an eure Kontaktperson – nach Bestellschluss und genau in der bestellten Menge. Wir packen pro Teilnehmer:in eine beschriftete Tüte, Sammel-Link-Bestellungen sind schon einsortiert. Ihr müsst nichts mehr zählen.",
  },
  {
    kategorie: "Verkauf",
    frage: "Was ist der Sammel-Link?",
    antwort:
      "Jede Aktion bekommt eine eigene Bestellseite. Den Link verschickt ihr per WhatsApp an Verwandte und Bekannte, die nicht um die Ecke wohnen. Deren Bestellungen landen automatisch in eurer Aktion und zählen für euer Ziel.",
  },
  {
    kategorie: "Geld",
    frage: `Wann und wie wird bezahlt?`,
    antwort: `Eure Bestellenden zahlen bar bei der Übergabe der Ware an euch – es gibt keine Online-Zahlung, auch nicht über den Sammel-Link. Euren Anteil von 5 € pro Artikel behaltet ihr direkt. Nach der Lieferung bekommt eure Kontaktperson unsere Rechnung über den Rest und zahlt sie innerhalb von ${AUSZAHLUNG_TAGE} Tagen bar oder per Überweisung. Geld-Belohnungen vom Kampagnenweg ziehen wir direkt von der Rechnung ab.`,
  },
  {
    kategorie: "Start",
    frage: "Wie lange dauert eine Aktion?",
    antwort:
      "Drei Wochen sammelt ihr Bestellungen, danach liefern wir innerhalb von etwa einer Woche. Lang genug für den Bekanntenkreis, kurz genug, dass die Motivation nicht einschläft.",
  },
  {
    kategorie: "Ware",
    frage: "Können wir Produkte mit unserem Logo bekommen?",
    antwort: `Ja, mit der Vereinsedition. Ausgewählte Produkte (Socken, Kerze, Geschirrtücher, Trinkflasche, Grußkarten) gibt es ab ${VEREINSEDITION_MIN_MENGE} Stück mit eurem Logo oder Jahrgangsmotiv.`,
  },
  {
    kategorie: "Verkauf",
    frage: "Müssen wir Größen abfragen?",
    antwort:
      "Kaum. Wir haben das Sortiment bewusst so gewählt, dass nichts anprobiert werden muss. Nur bei den Socken gibt es zwei Größenbereiche.",
  },
  {
    kategorie: "Start",
    frage: "Wer darf eine Aktion starten?",
    antwort: `Vereine, Schulklassen, Abschlussjahrgänge und Fördervereine. Bei Minderjährigen braucht es eine volljährige Kontaktperson – bei Abikassen etwa eine Lehrkraft oder ein Elternteil. Bei Schulklassen und Abschlussjahrgängen muss außerdem die Schulleitung informiert und einverstanden sein.`,
  },
];
