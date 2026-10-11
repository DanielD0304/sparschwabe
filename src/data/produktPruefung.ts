import type { Produkt, Warenart } from "./types";

// Pflichtangaben je Warenart (zusätzlich zu den Feldern, die jedes Produkt braucht).
type PflichtFeld = "grundpreis" | "zutaten" | "allergene" | "inhaltsstoffe" | "material" | "pflege" | "sicherheitshinweise";

export const PFLICHTFELDER: Record<Warenart, PflichtFeld[]> = {
  lebensmittel: ["grundpreis", "zutaten", "allergene"],
  kosmetik: ["grundpreis", "inhaltsstoffe"],
  textil: ["material", "pflege"],
  kerze: ["sicherheitshinweise"],
  flasche: ["sicherheitshinweise"],
  sonstiges: [],
};

const leer = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");

// Prüft ein Produkt ohne Dateisystem (läuft auch im Browser). Bilder prüft der Test in tests/data/produkte.test.ts.
export function produktFehler(p: Produkt): string[] {
  const f: string[] = [];
  const name = p.id || "(ohne ID)";
  for (const feld of ["id", "name", "kurzbeschreibung", "beschreibung", "herkunft", "inhalt"] as const) {
    if (leer(p[feld])) f.push(`${name}: „${feld}“ fehlt`);
  }
  if (leer(p.hersteller?.name) || leer(p.hersteller?.anschrift)) f.push(`${name}: Hersteller mit Name und Anschrift fehlt`);
  if (!(p.mwstSatz === 7 || p.mwstSatz === 19)) f.push(`${name}: mwstSatz muss 7 oder 19 sein`);
  if (!(Number.isFinite(p.gruppenanteil) && p.gruppenanteil > 0)) f.push(`${name}: gruppenanteil muss größer als 0 sein`);
  if (!(Number.isFinite(p.vk) && p.vk > p.gruppenanteil)) f.push(`${name}: vk muss größer als gruppenanteil sein`);
  if (!(p.warenart in PFLICHTFELDER)) {
    f.push(`${name}: unbekannte Warenart „${p.warenart}“`);
    return f;
  }
  for (const feld of PFLICHTFELDER[p.warenart]) {
    const wert = p[feld];
    const fehlt = feld === "grundpreis" ? !grundpreisGueltig(p.grundpreis) : leer(wert);
    if (fehlt) f.push(`${name}: „${feld}“ fehlt (Pflicht bei ${p.warenart})`);
  }
  for (const bild of p.bilder ?? []) {
    if (!bild.startsWith("/produkte/")) f.push(`${name}: Bild „${bild}“ muss unter /produkte/ liegen`);
    if (!/\.(jpe?g|webp|avif|png)$/i.test(bild)) f.push(`${name}: Bild „${bild}“ muss JPG, WebP, AVIF oder PNG sein`);
  }
  return f;
}

const grundpreisGueltig = (g: Produkt["grundpreis"]) =>
  !!g && ("text" in g ? !leer(g.text) : Number.isFinite(g.menge) && g.menge > 0);

export function sortimentFehler(produkte: Produkt[]): string[] {
  const f = produkte.flatMap(produktFehler);
  const gesehen = new Set<string>();
  for (const p of produkte) {
    if (gesehen.has(p.id)) f.push(`${p.id}: ID ist doppelt vergeben`);
    gesehen.add(p.id);
  }
  return f;
}
