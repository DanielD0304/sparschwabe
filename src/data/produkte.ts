import type { Kategorie, Produkt } from "./types";

// Auswahlregeln: keine Größen, keine Kühlung, ≥ 12 Monate haltbar,
// geschenktauglich, unter 20 €, für jedes Alter anschlussfähig.
// Preise sind Annahmen für die Demo.
export const PRODUKTE: Produkt[] = [
  {
    id: "bambussocken",
    name: "Bambussocken",
    kurzbeschreibung: "Weiche Unisex-Socken aus Bambusviskose – das Geschenk, das jeder braucht.",
    beschreibung:
      "Atmungsaktiv, weich und angenehm kühl im Sommer, warm im Winter. Es gibt nur zwei Größenbereiche (36–40 und 41–46), damit beim Verkauf niemand lange nachfragen muss. Im 2er-Pack in einer schlichten Banderole, die sich auch gut verschenken lässt. Waschbar bei 40 °C, ohne dass sie ausleiern.",
    vk: 12.9,
    gruppenanteil: 5.0,
    kategorie: "Textil",
    farbe: "#3F6E8C",
    icon: "socken",
    vereinsedition: true,
    herkunft: "genäht in der EU",
  },
  {
    id: "gewuerz-trio",
    name: "Gewürz-Trio, bio",
    kurzbeschreibung: "Drei Bio-Mischungen für Grill, Ofengemüse und alles andere.",
    beschreibung:
      "Drei Streudosen mit Mischungen, die wirklich benutzt werden: Grill, Ofengemüse und ein Alleskönner für Pfanne und Salat. Alle Zutaten aus kontrolliert biologischem Anbau, ohne Geschmacksverstärker. Mindestens 18 Monate haltbar, ungekühlt lagerbar. Passt als Mitbringsel zu jeder Einladung.",
    vk: 14.9,
    gruppenanteil: 5.0,
    kategorie: "Küche",
    farbe: "#A4502A",
    icon: "gewuerz",
    vereinsedition: false,
    herkunft: "gemischt und abgefüllt in Bayern",
  },
  {
    id: "duftkerze",
    name: "Sojawachs-Duftkerze",
    kurzbeschreibung: "Duftkerze im Glas mit rund 35 Stunden Brenndauer.",
    beschreibung:
      "Handgegossen aus Sojawachs mit Baumwolldocht, in einem wiederverwendbaren Glas mit Deckel. Der Duft „Zedernholz & Feige“ ist dezent genug für jeden Geschmack. Rund 35 Stunden Brenndauer. Das Glas lässt sich in der Vereinsedition mit Logo bedrucken.",
    vk: 13.9,
    gruppenanteil: 5.0,
    kategorie: "Zuhause",
    farbe: "#B98B5E",
    icon: "kerze",
    vereinsedition: true,
    herkunft: "gegossen in Sachsen",
  },
  {
    id: "geschirrtuecher",
    name: "Halbleinen-Geschirrtücher, 2er-Set",
    kurzbeschreibung: "Zwei robuste Geschirrtücher aus Halbleinen, fusselfrei.",
    beschreibung:
      "Halbleinen trocknet besser als reine Baumwolle und fusselt nicht auf Gläsern. Zwei Tücher im klassischen Streifenmuster mit Aufhänger. Werden mit jeder Wäsche weicher und halten jahrelang. In der Vereinsedition mit eingewebtem Motiv erhältlich.",
    vk: 14.9,
    gruppenanteil: 5.0,
    kategorie: "Küche",
    farbe: "#4F7A5A",
    icon: "tuch",
    vereinsedition: true,
    herkunft: "gewebt in Oberfranken",
  },
  {
    id: "seife-set",
    name: "Handgemachte Seife, 3er-Set",
    kurzbeschreibung: "Drei kaltgerührte Seifen mit milden Düften.",
    beschreibung:
      "Kaltgerührt aus pflanzlichen Ölen, ohne Palmöl und ohne Mikroplastik. Drei Sorten: Lavendel, Hafermilch und Zitronengras. Einzeln in Papier verpackt, im Set mit Banderole. Mindestens 24 Monate haltbar.",
    vk: 11.9,
    gruppenanteil: 5.0,
    kategorie: "Bad",
    farbe: "#8E6FA8",
    icon: "seife",
    vereinsedition: false,
    herkunft: "handgemacht in Niedersachsen",
  },
  {
    id: "honig",
    name: "Regionaler Honig, 2 Gläser",
    kurzbeschreibung: "Blütenhonig und Waldhonig von Imkereien aus der Region.",
    beschreibung:
      "Zwei Gläser à 250 g: ein cremiger Blütenhonig und ein kräftiger Waldhonig. Direkt von kleinen Imkereien, nicht gemischt mit Importware. Honig ist praktisch unbegrenzt haltbar. Ein Klassiker, der bei Großeltern fast immer funktioniert.",
    vk: 13.9,
    gruppenanteil: 5.0,
    kategorie: "Küche",
    farbe: "#D08C1C",
    icon: "honig",
    vereinsedition: false,
    herkunft: "abgefüllt in Baden-Württemberg",
  },
  {
    id: "schokolade",
    name: "Schokoladentafeln fair, 3er-Set",
    kurzbeschreibung: "Drei faire Tafeln: Vollmilch, Zartbitter, Haselnuss.",
    beschreibung:
      "Kakao aus fairem Handel, verarbeitet in einer kleinen Manufaktur. Drei Tafeln à 80 g in Vollmilch, Zartbitter 70 % und Vollmilch-Haselnuss. Mindestens 12 Monate haltbar. Leicht zu verkaufen, weil fast jeder zugreift.",
    vk: 11.9,
    gruppenanteil: 5.0,
    kategorie: "Küche",
    farbe: "#6B3E2E",
    icon: "schokolade",
    vereinsedition: false,
    herkunft: "hergestellt in Nordrhein-Westfalen",
  },
  {
    id: "trinkflasche",
    name: "Edelstahl-Trinkflasche 0,5 l",
    kurzbeschreibung: "Doppelwandige Flasche, hält 12 h kalt oder 6 h warm.",
    beschreibung:
      "Doppelwandig isoliert, auslaufsicher und spülmaschinengeeignet (ohne Deckel). Passt in jede Seitentasche am Rucksack. Das höherpreisige Produkt im Sortiment – deshalb bleiben hier 7,00 € bei der Gruppe. In der Vereinsedition mit gelasertem Logo.",
    vk: 19.9,
    gruppenanteil: 7.0,
    kategorie: "Unterwegs",
    farbe: "#2E5E6E",
    icon: "flasche",
    vereinsedition: true,
    herkunft: "veredelt in Thüringen",
  },
  {
    id: "grusskarten",
    name: "Grußkarten-Set, 8 Stück",
    kurzbeschreibung: "Acht illustrierte Klappkarten mit Umschlägen.",
    beschreibung:
      "Acht Klappkarten mit vier Motiven, gedruckt auf Recyclingpapier, jeweils mit Umschlag. Für Geburtstage, Danke und einfach so. Der günstigste Einstieg im Sortiment – gut für Leute, die „nur eine Kleinigkeit“ nehmen wollen. In der Vereinsedition mit eigenem Motiv.",
    vk: 9.9,
    gruppenanteil: 4.0,
    kategorie: "Papeterie",
    farbe: "#C45A4A",
    icon: "karten",
    vereinsedition: true,
    herkunft: "gedruckt in Hamburg",
  },
];

export const KATEGORIEN: Kategorie[] = ["Textil", "Küche", "Zuhause", "Bad", "Unterwegs", "Papeterie"];

const PRODUKT_INDEX = new Map(PRODUKTE.map((p) => [p.id, p]));

export function getProdukt(id: string): Produkt | undefined {
  return PRODUKT_INDEX.get(id);
}
