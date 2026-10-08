// Kampagne pausieren/aktivieren (PATCH) oder löschen (DELETE).
import { fehler, istAdmin, ok, sicher } from "@/server/http";
import { kampagneLoeschen, kampagneUmschalten } from "@/server/repo";

export const runtime = "nodejs";

export async function PATCH(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return sicher(async () => {
    if (!(await istAdmin())) return fehler(401, "Bitte anmelden.");
    await kampagneUmschalten((await params).id);
    return ok({ ok: true });
  });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return sicher(async () => {
    if (!(await istAdmin())) return fehler(401, "Bitte anmelden.");
    await kampagneLoeschen((await params).id);
    return ok({ ok: true });
  });
}
