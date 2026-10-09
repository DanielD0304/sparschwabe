// Konto ändern: Name, Telefon, Rolle, aktiv/deaktiviert (Rolle admin). Deaktivieren beendet alle Sitzungen der Person.
import { nutzerAendern, protokollieren } from "@/server/adminKonten";
import { adminPruefen, jsonBody, ok, sicher, text } from "@/server/http";

export const runtime = "nodejs";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return sicher(async () => {
    const nutzer = await adminPruefen("admin");
    const { id } = await params;
    const b = await jsonBody(req);
    const { vorher, nachher } = await nutzerAendern(id, {
      name: b.name === undefined ? undefined : text(b.name, 80),
      telefon: b.telefon === undefined ? undefined : text(b.telefon, 40),
      rolle: b.rolle,
      aktiv: typeof b.aktiv === "boolean" ? b.aktiv : undefined,
    });
    // Nur was sich geändert hat, als „vorher → nachher“
    const details: Record<string, unknown> = { name: nachher.name };
    for (const feld of ["name", "telefon", "rolle", "aktiv"] as const) {
      if (vorher[feld] !== nachher[feld]) details[feld] = { von: vorher[feld], nach: nachher[feld] };
    }
    await protokollieren(nutzer, "nutzer_geaendert", { datensatz: id, details });
    return ok({ nutzer: nachher });
  });
}
