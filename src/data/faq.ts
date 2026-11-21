import { AUSZAHLUNG_TAGE, EMPFEHLUNG_MIN_ARTIKEL, EMPFEHLUNG_PRAEMIE, ETAPPENBONUS, ETAPPENBONUS_AB, STAFFEL_AB, STAFFEL_JE_ARTIKEL, VEREINSEDITION_MIN_MENGE } from "@/lib/brand";
import { euro, euroGanz } from "@/lib/utils";
import { anteilText } from "@/lib/vorlagen";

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
      `Je nach Produkt ${anteilText()} pro verkauftem Artikel – bei Saatgut und Komplimente-Bechern 2 €, bei den Saatgeschwister-Sets 4 €, bei den Badeschlappen 5 €. Der Gewinnrechner zeigt euch, was das für eure Gruppengröße bedeutet.`,
  },
  {
    kategorie: "Geld",
    frage: "Gibt es einen Bonus, wenn wir viel verkaufen?",
    antwort: `Ja. Ab ${ETAPPENBONUS_AB} verkauften Artikeln bekommt ihr ${euroGanz(ETAPPENBONUS)} extra, und für jeden Artikel über ${STAFFEL_AB} noch einmal ${euro(STAFFEL_JE_ARTIKEL)} – zusätzlich zu eurem Anteil. Wir ziehen den Bonus direkt von unserer Rechnung ab.`,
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
      "In einer Lieferung an eure Kontaktperson – nach Bestellschluss und genau in der bestellten Menge. Wir packen pro Teilnehmer:in eine beschriftete Tüte, Online-Bestellungen sind schon einsortiert. Ihr müsst nichts mehr zählen.",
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
    antwort: `Eure Bestellenden zahlen bar bei der Übergabe der Ware an euch – es gibt keine Online-Zahlung, auch nicht über den Sammel-Link. Euren Anteil von ${anteilText()} pro Artikel behaltet ihr direkt. Nach der Lieferung bekommt eure Kontaktperson unsere Rechnung über den Rest und zahlt sie innerhalb von ${AUSZAHLUNG_TAGE} Tagen bar oder per Überweisung.`,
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
    antwort: `Ja, mit der Vereinsedition. Die Badeschlappen gibt es ab ${VEREINSEDITION_MIN_MENGE} Stück mit eurem Logo oder Jahrgangsmotiv.`,
  },
  {
    kategorie: "Verkauf",
    frage: "Müssen wir Größen abfragen?",
    antwort:
      "Kaum. Fast nichts im Sortiment muss anprobiert werden. Nur die Badeschlappen gibt es in verschiedenen Größen.",
  },
  {
    kategorie: "Start",
    frage: "Wer darf eine Aktion starten?",
    antwort: `Vereine, Schulklassen, Abschlussjahrgänge und Fördervereine. Bei Minderjährigen braucht es eine volljährige Kontaktperson – bei Abikassen etwa eine Lehrkraft oder ein Elternteil. Bei Schulklassen und Abschlussjahrgängen muss außerdem die Schulleitung informiert und einverstanden sein.`,
  },
  {
    kategorie: "Geld",
    frage: "Bekomme ich etwas, wenn ich euch weiterempfehle?",
    antwort: `Ja. Hol dir unter „Empfehlen“ deinen Empfehlungscode und gib ihn an Vereine, Schulklassen oder Abijahrgänge weiter. Legt eine Gruppe damit ihre Aktion an, bekommst du ${euroGanz(EMPFEHLUNG_PRAEMIE)}, sobald die Aktion mit mindestens ${EMPFEHLUNG_MIN_ARTIKEL} verkauften Artikeln abgeschlossen ist – bar oder per Überweisung.`,
  },
];
