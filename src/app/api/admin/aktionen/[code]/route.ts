// Status einer Aktion ändern, z. B. nach Lieferung und Abrechnung auf „abgeschlossen“.
import type { AktionStatus } from "@/data/types";
import { fehler, istAdmin, jsonBody, ok, sicher } from "@/server/http";
import { Ablehnung, statusSetzen } from "@/server/repo";

export const runtime = "nodejs";

const ERLAUBT: AktionStatus[] = ["laufend", "abgeschlossen"];

export async function PATCH(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    if (!(await istAdmin())) return fehler(401, "Bitte anmelden.");
    const { code } = await params;
    const { status } = await jsonBody(req);
    if (!ERLAUBT.includes(status as AktionStatus)) throw new Ablehnung(400, "Ungültiger Status.");
    await statusSetzen(code, status as AktionStatus);
    return ok({ ok: true });
  });
}
