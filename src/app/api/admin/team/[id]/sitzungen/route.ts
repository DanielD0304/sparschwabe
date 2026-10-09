// Alle Sitzungen einer Person beenden (z. B. Gerät verloren). Rolle admin. Anmelden per Mail-Link bleibt möglich.
import { protokollieren, sitzungenBeenden } from "@/server/adminKonten";
import { adminPruefen, ok, sicher } from "@/server/http";

export const runtime = "nodejs";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return sicher(async () => {
    const nutzer = await adminPruefen("admin");
    const { id } = await params;
    const beendet = await sitzungenBeenden(id);
    await protokollieren(nutzer, "sitzungen_beendet", { datensatz: id, details: { beendet } });
    return ok({ beendet });
  });
}
