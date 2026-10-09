// Rechnungsempfänger (Paket 12): gleiche Prüfung beim Anlegen, im internen Bereich und auf dem Server.
import type { Aktion, Rechnungsempfaenger } from "@/data/types";
import { adresseZeilen, lieferadressePruefen } from "./lieferadresse";

const feld = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

// Alles leer = kein abweichender Empfänger (null). Sonst brauchen wir Name und vollständige Anschrift.
export function rechnungsempfaengerPruefen(roh: unknown): { empfaenger: Rechnungsempfaenger | null; fehler: string | null } {
  const r = roh && typeof roh === "object" ? (roh as Record<string, unknown>) : {};
  const name = feld(r.name, 160);
  const ansprechperson = feld(r.ansprechperson, 120);
  const { adresse, fehler } = lieferadressePruefen(r.adresse, "Rechnungsanschrift");
  if (!name && !ansprechperson && !adresse && !fehler) return { empfaenger: null, fehler: null };
  if (fehler) return { empfaenger: null, fehler };
  if (name.length < 2) return { empfaenger: null, fehler: "Bitte den Namen der Gruppe bzw. des Vereins für die Rechnung angeben." };
  if (!adresse) return { empfaenger: null, fehler: "Bitte die vollständige Rechnungsanschrift angeben." };
  return { empfaenger: { name, ansprechperson, adresse }, fehler: null };
}

// Wer die Rechnung bekommt: der eingetragene Empfänger, sonst Gruppe, Kontaktperson und Lieferadresse. null = Anschrift fehlt.
export function rechnungsempfaengerFuer(aktion: Pick<Aktion, "gruppenname" | "kontakt" | "lieferadresse" | "rechnungsempfaenger">): Rechnungsempfaenger | null {
  if (aktion.rechnungsempfaenger) return aktion.rechnungsempfaenger;
  if (!aktion.lieferadresse) return null;
  return { name: aktion.gruppenname, ansprechperson: aktion.kontakt.name, adresse: aktion.lieferadresse };
}

// Anschriftenfeld der Rechnung: Name, „z. Hd.“, Adresszeilen.
export const empfaengerZeilen = (e: Rechnungsempfaenger): string[] => [
  e.name,
  ...(e.ansprechperson ? [`z. Hd. ${e.ansprechperson}`] : []),
  ...adresseZeilen(e.adresse),
];
