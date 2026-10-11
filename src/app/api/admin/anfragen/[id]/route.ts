// Anfrage bearbeiten (Rolle team): { status?, wiedervorlage?: "YYYY-MM-DD" | null, notiz? }. Ins Protokoll kommen nur
// Art, Status und Wiedervorlage – keine Namen oder Inhalte (Löschkonzept).
import { protokollieren } from "@/server/adminKonten";
import { anfrageBearbeiten } from "@/server/anfragen";
import { adminPruefen, jsonBody, ok, sicher } from "@/server/http";

export const runtime = "nodejs";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return sicher(async () => {
    const nutzer = await adminPruefen("team");
    const { id } = await params;
    const b = await jsonBody(req);
    const { anfrage, vorher } = await anfrageBearbeiten(id, b, nutzer);
    const details: Record<string, unknown> = { art: anfrage.art };
    if (vorher.status !== anfrage.status) details.status = { von: vorher.status, nach: anfrage.status };
    if (vorher.wiedervorlage !== anfrage.wiedervorlage) details.wiedervorlage = anfrage.wiedervorlage;
    if (vorher.notiz !== anfrage.notiz) details.notiz = true;
    if (Object.keys(details).length > 1) await protokollieren(nutzer, "anfrage_bearbeitet", { datensatz: anfrage.id, details });
    return ok({ anfrage });
  });
}
