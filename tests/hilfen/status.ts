// Aktion in Tests regulär bis „abgeschlossen“ bringen: Bestellschluss in die Vergangenheit, dann alle Schritte
// entlang der erlaubten Übergänge (Paket 10) – wie das Team es im internen Bereich täte.
import { and, eq, isNull } from "drizzle-orm";
import type { AktionStatus } from "@/data/types";
import { db } from "@/server/db";
import { statusSetzen } from "@/server/repo";
import { aktionen } from "@/server/schema";

export const TEST_ADRESSE = { strasse: "Hauptstraße 1", zusatz: "", plz: "70173", ort: "Stuttgart" };

export async function bestellschlussErreichen(code: string) {
  const d = await db();
  await d.update(aktionen).set({ endDatum: new Date(Date.now() - 60_000) }).where(eq(aktionen.code, code.toUpperCase()));
}

// Ohne Lieferadresse geht es nicht zu „eingekauft“ (Paket 11) – fehlt sie, setzt der Helfer eine Testadresse.
export async function lieferadresseSicherstellen(code: string) {
  const d = await db();
  await d.update(aktionen).set({ lieferadresse: TEST_ADRESSE }).where(and(eq(aktionen.code, code.toUpperCase()), isNull(aktionen.lieferadresse)));
}

export async function bisStatus(code: string, ziel: AktionStatus) {
  await bestellschlussErreichen(code);
  await lieferadresseSicherstellen(code);
  for (const s of ["eingekauft", "geliefert", "bezahlt", "abgeschlossen"] as const) {
    await statusSetzen(code, s);
    if (s === ziel) return;
  }
}

export const abschliessen = (code: string) => bisStatus(code, "abgeschlossen");
