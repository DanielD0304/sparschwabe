// Kampagne pausieren/aktivieren (PATCH) oder löschen (DELETE). Rolle admin.
import { protokollieren } from "@/server/adminKonten";
import { adminPruefen, ok, sicher } from "@/server/http";
import { Ablehnung, kampagneLoeschen, kampagneUmschalten } from "@/server/repo";

export const runtime = "nodejs";

export async function PATCH(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return sicher(async () => {
    const nutzer = await adminPruefen("admin");
    const { id } = await params;
    const k = await kampagneUmschalten(id);
    if (!k) throw new Ablehnung(404, "Diese Kampagne gibt es nicht.");
    await protokollieren(nutzer, "kampagne_umgeschaltet", { datensatz: id, details: k });
    return ok({ ok: true });
  });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return sicher(async () => {
    const nutzer = await adminPruefen("admin");
    const { id } = await params;
    const k = await kampagneLoeschen(id);
    if (k) await protokollieren(nutzer, "kampagne_geloescht", { datensatz: id, details: k });
    return ok({ ok: true });
  });
}
