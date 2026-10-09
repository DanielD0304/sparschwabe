// Rechnung als PDF (Paket 12). Kontaktperson über den Verwaltungslink (?k=…): nur gestellte Rechnungen und Stornorechnungen.
// Interner Bereich (Admin-Sitzung, alle Rollen): auch Entwürfe. „?download=1“ lädt herunter statt anzuzeigen.
import { aktuellerAdmin, darfVerwalten, fehler, sicher } from "@/server/http";
import { rechnungDateiname, rechnungPdf } from "@/server/rechnungPdf";
import { ladeRechnung } from "@/server/rechnungen";
import { ladeAktion } from "@/server/repo";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ code: string; id: string }> }) {
  return sicher(async () => {
    const { code, id } = await params;
    const url = new URL(req.url);
    // Gleiche Antwort für „gibt es nicht“ und „kein Zugriff“
    const keinZugriff = () => fehler(404, "Rechnung nicht gefunden oder Verwaltungslink ungültig.");
    const geladen = await ladeAktion(code);
    if (!geladen || !(await darfVerwalten(url.searchParams.get("k"), geladen.token, "lesen"))) return keinZugriff();
    const r = await ladeRechnung(code, id);
    if (!r || (r.status === "entwurf" && !(await aktuellerAdmin()))) return keinZugriff();
    const pdf = await rechnungPdf(r);
    return new Response(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${url.searchParams.get("download") === "1" ? "attachment" : "inline"}; filename="${rechnungDateiname(r)}"`,
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex",
      },
    });
  });
}
