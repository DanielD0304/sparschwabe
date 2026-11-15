import { sortimentFehler } from "./produktPruefung";
import type { Kategorie, Produkt } from "./types";

// Produkt ergänzen, ändern oder aus dem Katalog nehmen: siehe README, Abschnitt „Sortiment pflegen“.
// Produkte nie löschen – alte Bestellungen, Packlisten und Rechnungen brauchen sie weiter. Stattdessen imKatalog: false.

// Hersteller laut Impressum der Lieferanten (Stand Nov. 2026). Nur das ausgelaufene Demo-Sortiment hat noch den Platzhalter.
const PLATZHALTER_HERSTELLER = { name: "Platzhalter GmbH", anschrift: "Musterstraße 1, 12345 Musterstadt" };
const HERSTELLER_HONIG = { name: "Axel Kull, die kleine Schwarzwaldimkerei", anschrift: "Tannenweg 5, 75323 Bad Wildbad" };
const HERSTELLER_KAFFEE = { name: "Pforzheimer Kaffeerösterei Schwarzmeier e.K.", anschrift: "Westliche Friedrichstr. 9, 75210 Keltern" };
const HERSTELLER_ALEPPO = { name: "Aleppo Pure, Jamal Baydoun", anschrift: "Nanette-Bald-Str. 41, 81245 München" };
const HERSTELLER_SCHLAPPEN = { name: "WIRmachenDRUCK GmbH", anschrift: "Illerstraße 15, 71522 Backnang" };
const HERSTELLER_STADTGAERTNER = { name: "TDJ Stadtgärtner GmbH (Saatgeschwister)", anschrift: "Frieslandstraße 5, 48527 Nordhorn" };

// Sortiment laut Kalkulation (Okt. 2026): vk = Kundenpreis inklusive Bonus, gruppenanteil = Bonus für die Gruppe.
// Einkaufspreise stehen in src/server/kalkulation.ts. Vor dem Start prüfen: Anzahl Saatbomben und MwSt.-Sätze der Pflanzen-Artikel.
const honig = (
  id: string,
  name: string,
  inhalt: string,
  gramm: number,
  vk: number,
  gruppenanteil: number,
  kurzbeschreibung: string,
  beschreibung: string,
): Produkt => ({
  id,
  name,
  kurzbeschreibung,
  beschreibung,
  vk,
  gruppenanteil,
  kategorie: "Honig",
  farbe: "#D08C1C",
  icon: "honig",
  vereinsedition: false,
  herkunft: "Bio-Honig aus Bad Wildbad im Schwarzwald",
  warenart: "lebensmittel",
  inhalt,
  grundpreis: { menge: gramm, einheit: "g" },
  mwstSatz: 7,
  hersteller: HERSTELLER_HONIG,
  zutaten: "Bio-Honig",
  allergene: "Keine",
});

// Honigsorten der kleinen Schwarzwaldimkerei (Shop, Nov. 2026). Einkauf = 90 % des Shoppreises, wie bei der Grundsorte;
// VK = Einkauf + derselbe Aufschlag wie bei der Grundsorte (200 g: 4,00 €, 420 g: 4,90 €), auf 10 Cent aufgerundet.
// Jede Sorte ist ein eigenes Produkt (eigene ID für Bestellung, Packliste und Einkauf); auf der Website erscheinen sie
// als ein Produkt mit Sorten-Auswahl (variantengruppe).
const HONIGSORTEN: { key: string; name: string; text: string; vk200: number; vk420: number }[] = [
  { key: "wildbluete", name: "Wildblütenhonig", text: "Von den Wiesen am Kurpark von Bad Wildbad, die nur einmal im Jahr gemäht werden – viele verschiedene Blüten über die ganze Saison.", vk200: 8.5, vk420: 13.0 },
  { key: "fruehtracht", name: "Frühtrachthonig", text: "Die erste Ernte im Jahr, ein reiner Blütenhonig von Streuobstwiesen rund um Bad Wildbad. Fein-cremig gerührt, hell und streichzart.", vk200: 8.5, vk420: 13.0 },
  { key: "sommertracht", name: "Sommertrachthonig", text: "Aus dem Enztal von Wiesen am Waldrand: Brombeere, Linde und Wald. Ein sehr aromareicher Honig.", vk200: 8.5, vk420: 13.0 },
  { key: "robinie", name: "Robinienhonig (Akazienhonig)", text: "Feinblumig-mild und meist klar. Bleibt außergewöhnlich lange flüssig.", vk200: 9.0, vk420: 14.2 },
  { key: "edelkastanie", name: "Edelkastanienhonig", text: "Vom Rand des Nordschwarzwalds bei Bad Herrenalb. Herb und kräftig – ein Honig für Kenner.", vk200: 9.0, vk420: 14.2 },
  { key: "linde", name: "Lindenhonig", text: "Aus Blüten und Honigtau der Linde, mit frischen Noten von Menthol und Zitrus. Jedes Jahr ein wenig anders.", vk200: 9.0, vk420: 14.2 },
  { key: "wald", name: "Waldhonig", text: "Aus den Wäldern am Sommerberg in Bad Wildbad. Dunkel, aromatisch, mit leicht karamelligem Geschmack.", vk200: 9.1, vk420: 14.7 },
  { key: "tanne", name: "Tannenhonig", text: "Weißtannenhonig, eine Besonderheit aus dem Schwarzwald. Kräftig und würzig.", vk200: 9.9, vk420: 16.6 },
];
const HONIG_INHALT =
  "Honig besteht vor allem aus natürlichem Zucker und etwas Wasser und enthält außerdem kleine Mengen Eiweiß, Mineralstoffe, Vitamine und Enzyme.";
const honigSorte = (gramm: 200 | 420, s: (typeof HONIGSORTEN)[number]): Produkt => ({
  ...honig(
    `honig-${gramm}-${s.key}`,
    `Bio-${s.name} ${gramm} g`,
    `1 Glas à ${gramm} g`,
    gramm,
    gramm === 200 ? s.vk200 : s.vk420,
    gramm === 200 ? 2.0 : 3.0,
    `Bio-${s.name} aus dem Schwarzwald im ${gramm}-g-Glas.`,
    `${s.text} Bio-Honig der kleinen Schwarzwaldimkerei aus Bad Wildbad, naturbelassen und aus eigener Imkerei. ${HONIG_INHALT} Honig ist praktisch unbegrenzt haltbar.`,
  ),
  variantengruppe: `honig-${gramm}`,
  variante: s.name,
});

// Anzeige einer Variantengruppe (Karte im Katalog, Kopf der Sorten-Auswahl)
export const VARIANTENGRUPPEN: Record<string, { name: string; kurzbeschreibung: string; auswahl: string }> = {
  "honig-200": { name: "Bio-Honig 200 g", kurzbeschreibung: `${HONIGSORTEN.length} Sorten Bio-Honig aus dem Schwarzwald im kleinen Glas – die kleine Freude.`, auswahl: "Sorte" },
  "honig-420": { name: "Bio-Honig 420 g", kurzbeschreibung: `${HONIGSORTEN.length} Sorten Bio-Honig aus dem Schwarzwald im großen Glas.`, auswahl: "Sorte" },
};

// Bezeichnung und Einsatz laut aleppo-pure.de: Classic 12 %, Balance 20 %, Active 35 % Lorbeeröl.
const ALEPPO_SORTE: Record<number, { name: string; fuer: string }> = {
  12: { name: "Classic", fuer: "wirkt klärend und entfettend, passt zu fettiger Haut und fettigen Haaren und ist auch ein Allrounder im Haushalt" },
  20: { name: "Balance", fuer: "ist die ausgewogene Seife für die tägliche Pflege, passend für normale bis gemischte Haut" },
  35: { name: "Active", fuer: "wirkt stark rückfettend und beruhigend, passend für trockene Haut und trockene Kopfhaut" },
};
const aleppo = (prozent: number, vk: number, gruppenanteil: number): Produkt => ({
  id: `aleppo-seife-${prozent}`,
  name: `Aleppo Seife ${ALEPPO_SORTE[prozent].name} ${prozent} % Lorbeeröl`,
  kurzbeschreibung: `Traditionelle Olivenölseife mit ${prozent} % Lorbeeröl – für Gesicht, Körper und Haar.`,
  beschreibung: `Aleppo-Seife aus Olivenöl und Lorbeeröl nach traditionellem Verfahren, ohne Duftzusätze. Die Variante ${ALEPPO_SORTE[prozent].name} mit ${prozent} % Lorbeeröl ${ALEPPO_SORTE[prozent].fuer}. Verwendbar für Gesicht, Körper und Haar.`,
  vk,
  gruppenanteil,
  kategorie: "Seifen",
  farbe: "#6E8B4E",
  icon: "seife",
  vereinsedition: false,
  herkunft: "nach traditionellem Aleppo-Verfahren gesiedet",
  warenart: "kosmetik",
  inhalt: "1 Stück à 200 g",
  grundpreis: { menge: 200, einheit: "g" },
  mwstSatz: 19,
  hersteller: HERSTELLER_ALEPPO,
  inhaltsstoffe: "Olea Europaea Fruit Oil, Laurus Nobilis Fruit Oil, Sodium Hydroxide, Aqua",
});

const saatgeschwister = (id: string, name: string, vk: number, kurzbeschreibung: string): Produkt => ({
  id,
  name,
  kurzbeschreibung,
  beschreibung: `${kurzbeschreibung} Ein Set zum Selberziehen auf Fensterbank, Balkon oder im Garten – mit Anleitung, damit auch ohne grünen Daumen etwas wächst. Ein Geschenk, das noch Wochen später Freude macht.`,
  vk,
  gruppenanteil: 4.0,
  kategorie: "Pflanzen",
  farbe: "#4F7A5A",
  icon: "pflanze",
  vereinsedition: false,
  herkunft: "von Saatgeschwister, Nordhorn",
  warenart: "sonstiges",
  inhalt: "1 Set mit Saatgut und Anleitung",
  mwstSatz: 19,
  hersteller: HERSTELLER_STADTGAERTNER,
});

const becher = (id: string, spruch: string): Produkt => ({
  id,
  name: `Komplimente-Becher „${spruch}“`,
  kurzbeschreibung: `Kleiner Pflanzbecher mit dem Spruch „${spruch}“ – zum Verschenken und Wachsenlassen.`,
  beschreibung: `Ein nachhaltiger Pflanzbecher mit Saatgut, Quelltablette und leicht verständlicher Anleitung, bedruckt mit „${spruch}“. Quelltablette einweichen, Samen aussäen, auf die Fensterbank stellen – nach ein paar Tagen keimt es. Handgefertigt und verpackt in deutschen Werkstätten für Menschen mit Behinderung. Die perfekte Kleinigkeit zum Danke- oder Hallo-Sagen.`,
  vk: 7.25,
  gruppenanteil: 2.0,
  kategorie: "Pflanzen",
  farbe: "#7A9A3A",
  icon: "pflanze",
  vereinsedition: false,
  herkunft: "handgefertigt in deutschen Werkstätten für Menschen mit Behinderung",
  warenart: "sonstiges",
  inhalt: "1 Becher mit Saatgut, Quelltablette und Anleitung",
  mwstSatz: 19,
  hersteller: HERSTELLER_STADTGAERTNER,
});

const saatgut = (id: string, sorte: string, farbe: string, icon: "pflanze" | "blume"): Produkt => ({
  id,
  name: `Saatgut – ${sorte}`,
  kurzbeschreibung: `Ein Tütchen ${sorte}-Saatgut zum Aussäen.`,
  beschreibung: `Saatgut für ${sorte} mit Aussaat-Anleitung auf der Rückseite. Klein, leicht und günstig – ideal für alle, die „nur eine Kleinigkeit“ nehmen möchten.`,
  vk: 4.95,
  gruppenanteil: 2.0,
  kategorie: "Pflanzen",
  farbe,
  icon,
  vereinsedition: false,
  herkunft: "von Saatgeschwister, Nordhorn",
  warenart: "sonstiges",
  inhalt: "1 Tütchen Saatgut",
  mwstSatz: 7,
  hersteller: HERSTELLER_STADTGAERTNER,
});

const schlappen = (id: string, name: string, vk: number, kurzbeschreibung: string): Produkt => ({
  id,
  name,
  kurzbeschreibung,
  beschreibung: `${kurzbeschreibung} Unisex-Badeschlappen aus 100 % PVC, wasserfest und schnell trocken – für Schwimmbad, die Dusche nach dem Training und den Sommer. In der Vereinsedition mit eurem Logo auf dem Riemen (beide Schuhe mit gleichem Motiv, Druckfläche 65 × 55 mm). Größen 36 bis 47, Sohle und Riemen in Weiß, Schwarz, Grün, Rosa, Rot, Blau oder Orange. Bestellt die Kontaktperson eurer Gruppe gesammelt im Dashboard – nicht über die Bestell-Links.`,
  vk,
  gruppenanteil: 5.0,
  kategorie: "Non-Food",
  farbe: "#2E5E6E",
  icon: "schlappen",
  vereinsedition: true,
  nurKontaktperson: true,
  herkunft: "bedruckt von WIRmachenDRUCK in Backnang",
  warenart: "sonstiges",
  inhalt: "1 Paar, Größe 36 bis 47",
  mwstSatz: 19,
  hersteller: HERSTELLER_SCHLAPPEN,
});

// sorte = Angaben der Rösterei (Bohnen, Herkunft, Geschmack, Intensität). Alle Kaffees sind Bio-zertifiziert (DE-ÖKO-007).
const kaffee = (id: string, name: string, inhalt: string, gramm: number, vk: number, kurzbeschreibung: string, sorte: string): Produkt => ({
  id,
  name,
  kurzbeschreibung,
  beschreibung: `${kurzbeschreibung} ${sorte} Bio-Kaffee (DE-ÖKO-007), im Trommelröster langsam und schonend geröstet. ${inhalt.includes("gemahlen") ? "Gemahlen." : "Ganze Bohne – am besten frisch vor dem Aufbrühen mahlen."}`,
  vk,
  gruppenanteil: 3.0,
  kategorie: "Kaffee",
  farbe: "#6B3E2E",
  icon: "kaffee",
  vereinsedition: false,
  herkunft: "geröstet in Keltern bei Pforzheim",
  warenart: "lebensmittel",
  inhalt,
  grundpreis: { menge: gramm, einheit: "g" },
  mwstSatz: 7,
  hersteller: HERSTELLER_KAFFEE,
  zutaten: "Röstkaffee* (*aus kontrolliert biologischem Anbau)",
  allergene: "Keine",
});

const SORTIMENT: Produkt[] = [
  ...HONIGSORTEN.map((s) => honigSorte(200, s)),
  ...HONIGSORTEN.map((s) => honigSorte(420, s)),
  // Ohne Sorte (bis Nov. 2026), bleiben für alte Bestellungen
  honig("honig-200", "Einzelhonig 200 g", "1 Glas à 200 g", 200, 8.5, 2.0, "Ein Glas Bio-Honig aus dem Schwarzwald – die kleine Freude.", "Ein Glas Bio-Honig der kleinen Schwarzwaldimkerei aus Bad Wildbad, naturbelassen und aus eigener Imkerei. Honig ist praktisch unbegrenzt haltbar und ein Mitbringsel, das fast immer passt."),
  honig("honig-420", "Einzelhonig 420 g", "1 Glas à 420 g", 420, 13.0, 3.0, "Das große Glas Bio-Honig aus dem Schwarzwald.", "Das große Glas für alle, die täglich Honig essen. Bio-Honig der kleinen Schwarzwaldimkerei aus Bad Wildbad, naturbelassen und aus eigener Imkerei. Praktisch unbegrenzt haltbar."),
  honig("schwarzwald-duo-klein", "Schwarzwald-Duo klein", "2 Gläser à 200 g", 400, 16.4, 4.5, "Zwei kleine Gläser Schwarzwald-Honig im Set.", "Zwei Gläser à 200 g Bio-Honig aus dem Schwarzwald im Set. Zum Vergleichen, Teilen oder Verschenken."),
  honig("schwarzwald-trio-klein", "Schwarzwald-Trio klein", "3 Gläser à 200 g", 600, 24.0, 7.0, "Drei kleine Gläser Schwarzwald-Honig im Set.", "Drei Gläser à 200 g Honig aus dem Schwarzwald im Set – das Geschenk mit dem höchsten Bonus für eure Gruppe."),
  honig("schwarzwald-duo-gross", "Schwarzwald-Duo groß", "2 Gläser à 420 g", 840, 25.0, 6.5, "Zwei große Gläser Schwarzwald-Honig im Set.", "Zwei Gläser à 420 g Honig aus dem Schwarzwald im Set – für Familien und echte Honigfans."),
  aleppo(12, 8.6, 3.0),
  aleppo(20, 9.5, 3.0),
  aleppo(35, 10.9, 3.0),
  {
    id: "fluessigseife-zitrone-eukalyptus",
    name: "Flüssigseife Zitrone-Eukalyptus 250 ml",
    kurzbeschreibung: "Aleppo-Handseife mit Zitronen-Eukalyptusöl in der Glas-Pumpflasche.",
    beschreibung:
      "Aleppo-Handseife aus Olivenöl und Kokosöl mit Zitronen-Eukalyptusöl: sanfte, erfrischende Handreinigung mit Zitrusduft, vegan und ohne Parabene, Silikone und Mikroplastik. Die Glas-Pumpflasche (250 ml) lässt sich gut dosieren und passt neben jedes Waschbecken in Bad und Küche. Bis zu 12 Monate haltbar.",
    vk: 11.5,
    gruppenanteil: 3.0,
    kategorie: "Seifen",
    farbe: "#C9A93A",
    icon: "seife",
    vereinsedition: false,
    herkunft: "in Deutschland hergestellt",
    warenart: "kosmetik",
    inhalt: "1 Flasche à 250 ml",
    grundpreis: { menge: 250, einheit: "ml" },
    mwstSatz: 19,
    hersteller: HERSTELLER_ALEPPO,
    inhaltsstoffe: "Aqua, Olea Europaea (Olive) Fruit Oil, Cocos Nucifera Oil, Potassium Chloride, Eucalyptus Citriodora Oil, Citronellol*, Linalool*, Eugenol*, Limonene* (*Bestandteil der eingesetzten ätherischen Öle)",
  },
  saatgeschwister("saatgeschwister-tomaten", "Saatgeschwister Set Tomaten", 14.95, "Tomaten selbst ziehen – vom Samen bis zur ersten Frucht."),
  saatgeschwister("saatgeschwister-kuechenkraeuter", "Saatgeschwister Set Küchenkräuter", 16.95, "Frische Küchenkräuter für die Fensterbank."),
  saatgeschwister("saatgeschwister-gartengemuese", "Saatgeschwister Set Gartengemüse", 16.95, "Gemüse fürs eigene Beet."),
  saatgeschwister("saatgeschwister-balkongemuese", "Saatgeschwister Set Balkongemüse", 16.95, "Gemüse, das auch auf dem Balkon wächst."),
  becher("becher-klimabaum", "Klimabaum"),
  becher("becher-unentbeerlich", "Du bist unentbeerlich"),
  becher("becher-gans-lieben-dank", "Gans lieben Dank"),
  becher("becher-frohe-weihnachten", "Frohe Weihnachten"),
  {
    id: "saatbomben",
    name: "Saatbomben",
    kurzbeschreibung: "Saatkugeln aus Erde, Ton und Blumensamen – einfach auslegen und warten.",
    beschreibung:
      "Kleine Kugeln aus Ton, Erde und Wildkräutersamen. Einfach auf ein Stück Erde legen – der Regen erledigt den Rest. Bringt Farbe in Garten und Balkonkasten und hilft Bienen.",
    vk: 8.95,
    gruppenanteil: 3.0,
    kategorie: "Pflanzen",
    farbe: "#A4502A",
    icon: "blume",
    vereinsedition: false,
    herkunft: "von Saatgeschwister, Nordhorn",
    warenart: "sonstiges",
    inhalt: "1 Packung",
    mwstSatz: 19,
    hersteller: HERSTELLER_STADTGAERTNER,
  },
  saatgut("saatgut-erdbeere", "Erdbeere", "#C45A4A", "pflanze"),
  saatgut("saatgut-schnittlauch", "Schnittlauch", "#4F7A5A", "pflanze"),
  saatgut("saatgut-basilikum", "Basilikum", "#3F7A3A", "pflanze"),
  saatgut("saatgut-sonnenblume", "Sonnenblume", "#D0A01C", "blume"),
  kaffee("kaffee-guatemala-500-bohne", "Guatemala Bio, 500 g ganze Bohne", "500 g, ganze Bohne", 500, 18.9, "Sortenreiner Bio-Kaffee aus Guatemala – fruchtig und vollmundig.", "100 % Arabica aus der Region Huehuetenango auf 1.350 m, von Hand geerntet und gewaschen. Klare, sanfte Säure, Noten von Orange und Schokolade, Intensität 2 von 5."),
  kaffee("kaffee-enzkreis-250-gemahlen", "Enzkreis Bio Mischung, 250 g gemahlen", "250 g, gemahlen", 250, 11.9, "Die Enzkreis-Mischung – mild und rund für jeden Tag.", "Arabica und Robusta aus Äthiopien, Mexiko und Indien. Mildes Aroma, sanfter runder Körper, leicht schokoladige und florale Noten, Intensität 2 von 5."),
  kaffee("kaffee-enzkreis-500-bohne", "Enzkreis Bio Mischung, 500 g ganze Bohne", "500 g, ganze Bohne", 500, 18.9, "Die Enzkreis-Mischung – mild und rund für jeden Tag.", "Arabica und Robusta aus Äthiopien, Mexiko und Indien. Mildes Aroma, sanfter runder Körper, leicht schokoladige und florale Noten, Intensität 2 von 5."),
  kaffee("kaffee-crema-250-gemahlen", "Pforzheimer Café Crema Bio, 250 g gemahlen", "250 g, gemahlen", 250, 11.9, "Kräftig-würziger Café Crema mit samtigem Körper.", "Arabica und Robusta aus Äthiopien, Mexiko und Indien. Kräftig-würziges Aroma, süßliche und nussige Noten mit einem Hauch Zartbitterschokolade, Intensität 3 von 5."),
  kaffee("kaffee-crema-500-bohne", "Pforzheimer Café Crema Bio, 500 g ganze Bohne", "500 g, ganze Bohne", 500, 18.9, "Kräftig-würziger Café Crema mit samtigem Körper.", "Arabica und Robusta aus Äthiopien, Mexiko und Indien. Kräftig-würziges Aroma, süßliche und nussige Noten mit einem Hauch Zartbitterschokolade, Intensität 3 von 5."),
  kaffee("kaffee-espresso-250-gemahlen", "Espresso Classico Spezial Bio, 250 g gemahlen", "250 g, gemahlen", 250, 11.9, "Kräftiger Espresso aus Bio-Bohnen.", "50 % Arabica, 50 % Robusta aus Äthiopien, Mexiko und Indien. Sehr kräftig-würzig mit vollem Körper, Noten von Zartbitterschokolade und Haselnuss, Intensität 5 von 5."),
  // Badeschlappen zuletzt: nur die Kontaktperson bestellt sie, der Bestellzettel lässt sie weg – so bleiben die Nummern gleich.
  schlappen("badeschlappen-riemen", "Unisex-Badeschlappen mit bedrucktem Riemen", 29.0, "Badeschlappen aus PVC mit bedrucktem Riemen."),
  schlappen("badeschlappen-vollflaechig", "Unisex-Badeschlappen mit vollflächig bedrucktem Riemen", 34.0, "Badeschlappen aus PVC, der Riemen ist vollflächig bedruckt."),
];

// Erstes Demo-Sortiment (Okt. 2026 ersetzt). Nicht mehr bestellbar, bleibt für alte Bestellungen, Packlisten und Rechnungen.
const AUSGELAUFEN: Produkt[] = ([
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
    warenart: "textil",
    inhalt: "2 Paar",
    mwstSatz: 19,
    hersteller: PLATZHALTER_HERSTELLER,
    material: "Platzhalter: 80 % Viskose (Bambus), 17 % Polyamid, 3 % Elasthan",
    pflege: "Platzhalter: Maschinenwäsche 40 °C, nicht bleichen, nicht im Trockner trocknen",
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
    warenart: "lebensmittel",
    inhalt: "3 Streudosen à 50 g",
    grundpreis: { menge: 150, einheit: "g" },
    mwstSatz: 7,
    hersteller: PLATZHALTER_HERSTELLER,
    zutaten: "Platzhalter: Paprika*, Meersalz, Knoblauch*, Zwiebel*, Rosmarin*, Thymian*, Pfeffer*, Senfsaat* (*aus kontrolliert biologischem Anbau)",
    allergene: "Platzhalter: Senf. Kann Spuren von Sellerie enthalten.",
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
    warenart: "kerze",
    inhalt: "1 Kerze im Glas, 180 g",
    mwstSatz: 19,
    hersteller: PLATZHALTER_HERSTELLER,
    sicherheitshinweise:
      "Platzhalter: Brennende Kerze nie unbeaufsichtigt lassen. Außer Reichweite von Kindern und Haustieren aufstellen. Nicht in der Nähe brennbarer Gegenstände verwenden. Docht vor jedem Anzünden auf 5 mm kürzen.",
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
    warenart: "textil",
    inhalt: "2 Tücher, je ca. 50 × 70 cm",
    mwstSatz: 19,
    hersteller: PLATZHALTER_HERSTELLER,
    material: "Platzhalter: 50 % Leinen, 50 % Baumwolle",
    pflege: "Platzhalter: Maschinenwäsche 60 °C, nicht bleichen, Trockner niedrige Temperatur",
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
    warenart: "kosmetik",
    inhalt: "3 Stück à 100 g",
    grundpreis: { menge: 300, einheit: "g" },
    mwstSatz: 19,
    hersteller: PLATZHALTER_HERSTELLER,
    inhaltsstoffe:
      "Platzhalter: Sodium Olivate, Sodium Cocoate, Sodium Rapeseedate, Aqua, Glycerin, Lavandula Angustifolia Oil, Avena Sativa Kernel Flour, Cymbopogon Flexuosus Oil, Linalool, Limonene, Citral",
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
    warenart: "lebensmittel",
    inhalt: "2 Gläser à 250 g",
    grundpreis: { menge: 500, einheit: "g" },
    mwstSatz: 7,
    hersteller: PLATZHALTER_HERSTELLER,
    zutaten: "Platzhalter: Blütenhonig; Waldhonig",
    allergene: "Platzhalter: Keine",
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
    warenart: "lebensmittel",
    inhalt: "3 Tafeln à 80 g",
    grundpreis: { menge: 240, einheit: "g" },
    mwstSatz: 7,
    hersteller: PLATZHALTER_HERSTELLER,
    zutaten: "Platzhalter: Zucker, Kakaobutter, Kakaomasse, Vollmilchpulver, Haselnüsse, Emulgator Sojalecithin",
    allergene: "Platzhalter: Milch, Haselnüsse, Soja. Kann Spuren anderer Schalenfrüchte enthalten.",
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
    warenart: "flasche",
    inhalt: "1 Flasche, 0,5 l Fassungsvermögen",
    mwstSatz: 19,
    hersteller: PLATZHALTER_HERSTELLER,
    sicherheitshinweise:
      "Platzhalter: Nicht für kohlensäurehaltige Getränke geeignet. Vorsicht bei heißen Getränken – Verbrühungsgefahr. Nicht in Mikrowelle oder Gefrierschrank stellen.",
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
    warenart: "sonstiges",
    inhalt: "8 Klappkarten mit Umschlag, Format A6",
    mwstSatz: 19,
    hersteller: PLATZHALTER_HERSTELLER,
  },
] satisfies Produkt[]).map((p) => ({ ...p, imKatalog: false }));

// Okt. 2026 aus dem Katalog genommen. Bleiben für alte Bestellungen, Packlisten und Rechnungen.
const AUS_DEM_KATALOG = new Set([
  "honig-200",
  "honig-420",
  "saatbomben",
  "badeschlappen-vollflaechig",
  "saatgeschwister-balkongemuese",
  "becher-frohe-weihnachten",
  "saatgut-sonnenblume",
  "schwarzwald-duo-klein",
  "schwarzwald-trio-klein",
  "schwarzwald-duo-gross",
]);

// Produktfotos (Dateien unter public/produkte/, Format siehe README „Produktfotos“). Das erste Foto ist das Hauptbild.
// Quelle: Pflanzen-Sortiment von Saatgeschwister / Die Stadtgärtner, aufbereitet auf 4:3.
const FOTOS: Record<string, string[]> = {
  // Badeschlappen (WIRmachenDRUCK): Hauptbild mit Abi-Beispielmotiv statt des Demo-Logos der Druckerei, dazu Farben und Sohle
  "badeschlappen-riemen": ["/produkte/badeschlappen-1.jpg", "/produkte/badeschlappen-2.jpg", "/produkte/badeschlappen-3.jpg"],
  "badeschlappen-vollflaechig": ["/produkte/badeschlappen-1.jpg", "/produkte/badeschlappen-2.jpg", "/produkte/badeschlappen-3.jpg"],
  // Honig: Fotos der Imkerei (die-kleine-schwarzwaldimkerei.de), 420-g-Glas und Gläser-Stapel
  "honig-200": ["/produkte/honig-schwarzwald-1.jpg"],
  "honig-420": ["/produkte/honig-420-1.jpg", "/produkte/honig-schwarzwald-1.jpg"],
  "schwarzwald-duo-klein": ["/produkte/honig-schwarzwald-1.jpg"],
  "schwarzwald-trio-klein": ["/produkte/honig-schwarzwald-1.jpg"],
  "schwarzwald-duo-gross": ["/produkte/honig-420-1.jpg", "/produkte/honig-schwarzwald-1.jpg"],
  // Kaffee: Fotos der Pforzheimer Kaffeerösterei (pforzheimer-kaffeeroesterei.de). Hochformatbilder, auf 4:3 mit weichem Hintergrund.
  // Je Sorte ein Foto für alle Größen (Bohne und gemahlen).
  "kaffee-guatemala-500-bohne": ["/produkte/kaffee-guatemala-1.jpg"],
  "kaffee-enzkreis-250-gemahlen": ["/produkte/kaffee-enzkreis-1.jpg"],
  "kaffee-enzkreis-500-bohne": ["/produkte/kaffee-enzkreis-1.jpg"],
  "kaffee-crema-250-gemahlen": ["/produkte/kaffee-crema-1.jpg"],
  "kaffee-crema-500-bohne": ["/produkte/kaffee-crema-1.jpg"],
  "kaffee-espresso-250-gemahlen": ["/produkte/kaffee-espresso-1.jpg"],
  // Aleppo Pure (aleppo-pure.de, Nutzung für die Website vom Lieferanten am 01.11.2026 bestätigt). Die Faltschachteln zeigen
  // noch die bisherige Verpackung; sobald die ersten Seifen da sind, eigene Fotos ergänzen.
  "aleppo-seife-12": ["/produkte/aleppo-seife-12-1.jpg"],
  "aleppo-seife-20": ["/produkte/aleppo-seife-20-1.jpg"],
  "aleppo-seife-35": ["/produkte/aleppo-seife-35-1.jpg"],
  "fluessigseife-zitrone-eukalyptus": ["/produkte/fluessigseife-zitrone-eukalyptus-1.jpg", "/produkte/fluessigseife-zitrone-eukalyptus-2.jpg"],
  // Komplimente-Becher (Drive: Komplimente / Anzuchtset Becher): Frontal und Inhalt
  "becher-klimabaum": ["/produkte/becher-klimabaum-1.jpg", "/produkte/becher-klimabaum-2.jpg"],
  "becher-unentbeerlich": ["/produkte/becher-unentbeerlich-1.jpg", "/produkte/becher-unentbeerlich-2.jpg"],
  "becher-gans-lieben-dank": ["/produkte/becher-gans-lieben-dank-1.jpg", "/produkte/becher-gans-lieben-dank-2.jpg"],
  "saatgeschwister-tomaten": ["/produkte/saatgeschwister-tomaten-1.jpg"],
  "saatgeschwister-kuechenkraeuter": ["/produkte/saatgeschwister-kuechenkraeuter-1.jpg"],
  "saatgeschwister-gartengemuese": ["/produkte/saatgeschwister-gartengemuese-1.jpg"],
  "saatgeschwister-balkongemuese": ["/produkte/saatgeschwister-balkongemuese-1.jpg", "/produkte/saatgeschwister-balkongemuese-2.jpg"],
  saatbomben: ["/produkte/saatbomben-1.jpg", "/produkte/saatbomben-2.jpg"],
  "saatgut-erdbeere": ["/produkte/saatgut-erdbeere-1.jpg"],
  "saatgut-schnittlauch": ["/produkte/saatgut-schnittlauch-1.jpg", "/produkte/saatgut-schnittlauch-2.jpg"],
  "saatgut-basilikum": ["/produkte/saatgut-basilikum-1.jpg", "/produkte/saatgut-basilikum-2.jpg"],
  "saatgut-sonnenblume": ["/produkte/saatgut-sonnenblume-1.jpg", "/produkte/saatgut-sonnenblume-2.jpg"],
};
for (const s of HONIGSORTEN) {
  FOTOS[`honig-200-${s.key}`] = FOTOS["honig-200"];
  FOTOS[`honig-420-${s.key}`] = FOTOS["honig-420"];
}
const mitFotos = (p: Produkt): Produkt => (FOTOS[p.id] ? { ...p, bilder: FOTOS[p.id] } : p);

export const PRODUKTE: Produkt[] = [
  ...SORTIMENT.map((p) => mitFotos(AUS_DEM_KATALOG.has(p.id) ? { ...p, imKatalog: false } : p)),
  ...AUSGELAUFEN,
];

export const KATEGORIEN: Kategorie[] = ["Honig", "Kaffee", "Seifen", "Pflanzen", "Non-Food"];

// Unvollständige Pflichtangaben stoppen Build und Tests sofort (Bilder prüft zusätzlich tests/data/produkte.test.ts).
const FEHLER = sortimentFehler(PRODUKTE);
if (FEHLER.length) throw new Error(`Sortiment unvollständig (src/data/produkte.ts):\n- ${FEHLER.join("\n- ")}`);

const PRODUKT_INDEX = new Map(PRODUKTE.map((p) => [p.id, p]));

// Findet alle Produkte, auch solche, die nicht mehr im Katalog sind (alte Bestellungen, Packlisten, Rechnungen).
export function getProdukt(id: string): Produkt | undefined {
  return PRODUKT_INDEX.get(id);
}

export const imKatalog = (p: Produkt) => p.imKatalog !== false;

// Nur die Kontaktperson trägt es im Dashboard ein (z. B. Badeschlappen), nicht über Sammel-Link oder „Bestellung ändern“.
export const nurKontaktperson = (p: Produkt) => p.nurKontaktperson === true;

// Was Katalog, Startseite, Rechner und Bestellauswahl zeigen.
export const KATALOG: Produkt[] = PRODUKTE.filter(imKatalog);

// Neu bestellen lassen sich nur Produkte im Katalog (Server-Prüfung).
export function istBestellbar(id: string): boolean {
  const p = getProdukt(id);
  return !!p && imKatalog(p);
}

// ---------- Varianten (z. B. Honigsorten) ----------
// Alle Katalog-Produkte derselben Variantengruppe, in Sortiment-Reihenfolge.
export function varianten(p: Produkt): Produkt[] {
  return p.variantengruppe ? KATALOG.filter((v) => v.variantengruppe === p.variantengruppe) : [p];
}

// Ein Eintrag je Gruppe: das erste Produkt, mit Name und Kurzbeschreibung der Gruppe und dem günstigsten Preis.
// Für Katalog, Startseite, Rechner und Produktzahlen. Bestellt werden weiter die einzelnen Sorten (KATALOG).
function gruppenEintrag(p: Produkt): Produkt {
  const g = p.variantengruppe ? VARIANTENGRUPPEN[p.variantengruppe] : undefined;
  if (!g) return p;
  const alle = varianten(p);
  const guenstigste = alle.reduce((a, b) => (b.vk < a.vk ? b : a));
  return { ...p, name: g.name, kurzbeschreibung: g.kurzbeschreibung, vk: guenstigste.vk, gruppenanteil: Math.min(...alle.map((v) => v.gruppenanteil)) };
}

export const KATALOG_ANZEIGE: Produkt[] = KATALOG.filter(
  (p, i) => !p.variantengruppe || KATALOG.findIndex((v) => v.variantengruppe === p.variantengruppe) === i,
).map(gruppenEintrag);

// Hat die Gruppe Preise in mehreren Höhen? Dann zeigt die Karte „ab …“.
export const preisAb = (p: Produkt) => varianten(p).some((v) => v.vk !== varianten(p)[0].vk);
