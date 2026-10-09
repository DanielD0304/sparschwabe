// Versehentlich erfasste Zahlung entfernen (Paket 12, Rolle team). Betrag, Art und Datum bleiben im Protokoll.
import { protokollieren } from "@/server/adminKonten";
import { adminPruefen, ok, sicher } from "@/server/http";
import { zahlungLoeschen } from "@/server/rechnungen";
import { Ablehnung } from "@/server/repo";

export const runtime = "nodejs";

export async function DELETE(_req: Request, { params }: { params: Promise<{ code: string; id: string }> }) {
  return sicher(async () => {
    const nutzer = await adminPruefen("team");
    const { code, id } = await params;
    const zahlung = await zahlungLoeschen(code, id);
    if (!zahlung) throw new Ablehnung(404, "Diese Zahlung gibt es nicht.");
    await protokollieren(nutzer, "zahlung_geloescht", { aktionCode: code, datensatz: id, details: { betrag: zahlung.betrag, art: zahlung.art, datum: zahlung.datum } });
    return ok({ ok: true });
  });
}
