// Status einer Aktion ändern, z. B. nach Lieferung und Abrechnung auf „abgeschlossen“. Rolle team.
import type { AktionStatus } from "@/data/types";
import { protokollieren } from "@/server/adminKonten";
import { adminPruefen, jsonBody, ok, sicher } from "@/server/http";
import { Ablehnung, statusSetzen } from "@/server/repo";

export const runtime = "nodejs";

const ERLAUBT: AktionStatus[] = ["laufend", "abgeschlossen"];

export async function PATCH(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    const nutzer = await adminPruefen("team");
    const { code } = await params;
    const { status } = await jsonBody(req);
    if (!ERLAUBT.includes(status as AktionStatus)) throw new Ablehnung(400, "Ungültiger Status.");
    const vorher = await statusSetzen(code, status as AktionStatus);
    if (vorher !== status) await protokollieren(nutzer, "status_geaendert", { aktionCode: code, details: { von: vorher, nach: status } });
    return ok({ ok: true });
  });
}
