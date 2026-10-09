// Seite „Team“: Konten auflisten (alle Rollen) und anlegen (Rolle admin).
import { protokollieren, nutzerAnlegen, teamLaden } from "@/server/adminKonten";
import { adminPruefen, EMAIL, jsonBody, ok, sicher, text } from "@/server/http";
import { Ablehnung } from "@/server/repo";

export const runtime = "nodejs";

export async function GET() {
  return sicher(async () => {
    await adminPruefen("lesen");
    return ok(await teamLaden());
  });
}

export async function POST(req: Request) {
  return sicher(async () => {
    const nutzer = await adminPruefen("admin");
    const b = await jsonBody(req);
    const email = text(b.email, 200);
    if (!EMAIL.test(email)) throw new Ablehnung(400, "Bitte eine gültige E-Mail-Adresse eingeben.");
    const neu = await nutzerAnlegen({ name: text(b.name, 80), email, telefon: text(b.telefon, 40), rolle: b.rolle });
    await protokollieren(nutzer, "nutzer_angelegt", { datensatz: neu.id, details: { name: neu.name, rolle: neu.rolle } });
    return ok({ nutzer: neu }, 201);
  });
}
