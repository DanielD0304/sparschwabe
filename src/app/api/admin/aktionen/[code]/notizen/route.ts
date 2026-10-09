// Notiz zu einer Aktion anlegen (Paket 10, Rolle team). Nur intern sichtbar; im Protokoll steht nur der Typ, nicht der Text.
import { protokollieren } from "@/server/adminKonten";
import { adminPruefen, jsonBody, ok, sicher } from "@/server/http";
import { notizAnlegen } from "@/server/repo";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    const nutzer = await adminPruefen("team");
    const { code } = await params;
    const b = await jsonBody(req);
    const notiz = await notizAnlegen(code, nutzer, b.typ, typeof b.text === "string" ? b.text : "");
    await protokollieren(nutzer, "notiz_angelegt", { aktionCode: code, datensatz: notiz.id, details: { typ: notiz.typ } });
    return ok({ notiz }, 201);
  });
}
