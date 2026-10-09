// Aktion in Tests regulär bis „abgeschlossen“ bringen: Bestellschluss in die Vergangenheit, dann alle Schritte
// entlang der erlaubten Übergänge (Paket 10) – wie das Team es im internen Bereich täte.
import { eq } from "drizzle-orm";
import type { AktionStatus } from "@/data/types";
import { db } from "@/server/db";
import { statusSetzen } from "@/server/repo";
import { aktionen } from "@/server/schema";

export async function bestellschlussErreichen(code: string) {
  const d = await db();
  await d.update(aktionen).set({ endDatum: new Date(Date.now() - 60_000) }).where(eq(aktionen.code, code.toUpperCase()));
}

export async function bisStatus(code: string, ziel: AktionStatus) {
  await bestellschlussErreichen(code);
  for (const s of ["eingekauft", "geliefert", "bezahlt", "abgeschlossen"] as const) {
    await statusSetzen(code, s);
    if (s === ziel) return;
  }
}

export const abschliessen = (code: string) => bisStatus(code, "abgeschlossen");
