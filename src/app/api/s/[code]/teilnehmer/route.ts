// Mitmachen-Link: Teilnehmende tragen sich mit Vorname und Initial ein und bekommen ihren persönlichen Bestell-Link.
// Der Name wird hier auf „Vorname N.“ gekürzt (Minderjährige, Datensparsamkeit). Antwort ohne Teilnehmer-ID.
import { randomBytes } from "node:crypto";
import type { MitmachenAntwort } from "@/data/api";
import { kurzName } from "@/lib/utils";
import { begrenzt, botPruefung, fehler, jsonBody, ok, sicher, text } from "@/server/http";
import { Ablehnung, teilnehmerEintragen } from "@/server/repo";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    if (await begrenzt(req, "mitmachen", 20, 10 * 60_000)) return fehler(429, "Zu viele Anmeldungen in kurzer Zeit. Bitte später noch einmal versuchen.");
    const { code } = await params;
    const b = await jsonBody(req);
    const name = kurzName(text(b.name, 60));
    if (!name || name.length < 2) throw new Ablehnung(400, "Bitte gib deinen Vornamen und den ersten Buchstaben deines Nachnamens ein, z. B. „Lena M.“.");
    // still ablehnen
    if (botPruefung(b, "mitmachen")) return ok<MitmachenAntwort>({ teilnehmer: { name, schluessel: randomBytes(18).toString("base64url") } }, 201);
    const t = await teilnehmerEintragen(code, name);
    return ok<MitmachenAntwort>({ teilnehmer: { name: t.name, schluessel: t.schluessel } }, 201);
  });
}
