// Passwort für die Anmeldung mit Aktionscode festlegen (POST) oder entfernen (DELETE).
// Nur über den Verwaltungslink selbst (k), nicht über eine Admin-Sitzung: Das Passwort ist Sache der Kontaktperson.
import { fehler, jsonBody, ok, sicher, text, verwaltungslinkGueltig } from "@/server/http";
import { aktionPasswortSetzen, ladeAktion } from "@/server/repo";

export const runtime = "nodejs";

async function zugriff(code: string, k: string) {
  const geladen = await ladeAktion(code);
  return geladen && verwaltungslinkGueltig(k, geladen.token) ? geladen : null;
}

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    const { code } = await params;
    const b = await jsonBody(req);
    if (!(await zugriff(code, text(b.k, 100)))) return fehler(404, "Aktion nicht gefunden oder Verwaltungslink ungültig.");
    await aktionPasswortSetzen(code, typeof b.passwort === "string" ? b.passwort : "");
    return ok({ passwortGesetzt: true });
  });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    const { code } = await params;
    const b = await jsonBody(req);
    if (!(await zugriff(code, text(b.k, 100)))) return fehler(404, "Aktion nicht gefunden oder Verwaltungslink ungültig.");
    await aktionPasswortSetzen(code, null);
    return ok({ passwortGesetzt: false });
  });
}
