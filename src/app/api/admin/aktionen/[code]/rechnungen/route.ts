// Rechnungsentwurf erstellen bzw. mit dem aktuellen Stand neu berechnen (Paket 12, Rolle team). Erst ab Status „geliefert“.
import { protokollieren } from "@/server/adminKonten";
import { adminPruefen, ok, sicher } from "@/server/http";
import { kurz, rechnungEntwurf } from "@/server/rechnungen";

export const runtime = "nodejs";

export async function POST(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    const nutzer = await adminPruefen("team");
    const { code } = await params;
    const { rechnung, neu } = await rechnungEntwurf(code);
    await protokollieren(nutzer, "rechnung_erstellt", { aktionCode: code, datensatz: rechnung.id, details: { betrag: rechnung.betrag, neu } });
    return ok({ rechnung: kurz(rechnung) }, neu ? 201 : 200);
  });
}
