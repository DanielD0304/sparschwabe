// Anfragen über die Website (AD-09): speichern, im internen Bereich laden und bearbeiten (Status, Wiedervorlage, Notiz).
// Arten und Prüfung der Angaben: src/lib/anfragen.ts. Gespeichert wird in der Tabelle „kontaktanfragen“.
import { desc, eq } from "drizzle-orm";
import type { Kontaktanfrage } from "@/data/types";
import { ANFRAGE_STATUS, type AnfrageEingabe, type AnfrageStatus } from "@/lib/anfragen";
import { neueId } from "@/lib/utils";
import { db } from "./db";
import { Ablehnung } from "./repo";
import { kontaktanfragen } from "./schema";

type AnfrageRow = typeof kontaktanfragen.$inferSelect;

export const zuAnfrage = (r: AnfrageRow): Kontaktanfrage => ({
  ...r,
  datum: r.datum.toISOString(),
  bearbeitetAm: r.bearbeitetAm?.toISOString() ?? null,
  bearbeitetVonName: r.bearbeitetVonName ?? null,
  wiedervorlage: r.wiedervorlage ?? null,
});

export async function anfrageSpeichern(a: AnfrageEingabe): Promise<Kontaktanfrage> {
  const d = await db();
  const [row] = await d.insert(kontaktanfragen).values({ id: neueId("k"), ...a }).returning();
  return zuAnfrage(row);
}

export async function ladeAnfragen(): Promise<Kontaktanfrage[]> {
  const d = await db();
  return (await d.select().from(kontaktanfragen).orderBy(desc(kontaktanfragen.datum))).map(zuAnfrage);
}

const NOTIZ_MAX = 2000;
const DATUM_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

export type AnfrageAenderung = { status?: unknown; wiedervorlage?: unknown; notiz?: unknown };

// Ändert nur die übergebenen Felder. „vorher“ für das Protokoll (ohne Inhalte der Anfrage).
export async function anfrageBearbeiten(id: string, aenderung: AnfrageAenderung, nutzer: { name: string }): Promise<{ anfrage: Kontaktanfrage; vorher: Kontaktanfrage }> {
  const werte: Partial<typeof kontaktanfragen.$inferInsert> = {};
  if ("status" in aenderung) {
    if (!ANFRAGE_STATUS.includes(aenderung.status as AnfrageStatus)) throw new Ablehnung(400, "Ungültiger Status.");
    werte.status = aenderung.status as AnfrageStatus;
  }
  if ("wiedervorlage" in aenderung) {
    const w = aenderung.wiedervorlage;
    if (w === null || w === "") werte.wiedervorlage = null;
    else if (typeof w === "string" && DATUM_FORMAT.test(w) && !Number.isNaN(Date.parse(`${w}T12:00:00Z`))) werte.wiedervorlage = w;
    else throw new Ablehnung(400, "Bitte ein gültiges Datum für die Wiedervorlage angeben.");
  }
  if ("notiz" in aenderung) {
    if (typeof aenderung.notiz !== "string") throw new Ablehnung(400, "Ungültige Notiz.");
    const notiz = aenderung.notiz.trim();
    if (notiz.length > NOTIZ_MAX) throw new Ablehnung(400, `Die Notiz darf höchstens ${NOTIZ_MAX} Zeichen lang sein.`);
    werte.notiz = notiz;
  }
  if (!Object.keys(werte).length) throw new Ablehnung(400, "Ungültige Anfrage.");
  const d = await db();
  return d.transaction(async (tx) => {
    const [alt] = await tx.select().from(kontaktanfragen).where(eq(kontaktanfragen.id, id)).for("update");
    if (!alt) throw new Ablehnung(404, "Diese Anfrage gibt es nicht (mehr).");
    const [row] = await tx
      .update(kontaktanfragen)
      .set({ ...werte, bearbeitetAm: new Date(), bearbeitetVonName: nutzer.name })
      .where(eq(kontaktanfragen.id, id))
      .returning();
    return { anfrage: zuAnfrage(row), vorher: zuAnfrage(alt) };
  });
}
