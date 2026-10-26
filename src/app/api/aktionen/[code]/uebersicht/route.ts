// Aktionsübersicht als PDF (alles zur Aktion zum Prüfen und Ablegen). Kontaktperson über den Verwaltungslink (?k=…),
// interner Bereich über die Admin-Sitzung. „?download=1“ lädt herunter statt anzuzeigen.
import { aktionPdf, aktionPdfDateiname } from "@/server/aktionPdf";
import { darfVerwalten, fehler, sicher } from "@/server/http";
import { abrechnungBerechnen, ladeRechnungen, ladeZahlungen } from "@/server/rechnungen";
import { ladeAktion, ladeBestellungen, ladeKampagnen } from "@/server/repo";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    const { code } = await params;
    const url = new URL(req.url);
    const geladen = await ladeAktion(code);
    // Gleiche Antwort für „gibt es nicht“ und „kein Zugriff“
    if (!geladen || !(await darfVerwalten(url.searchParams.get("k"), geladen.token, "lesen"))) {
      return fehler(404, "Aktion nicht gefunden oder Verwaltungslink ungültig.");
    }
    const [bestellungen, kampagnen, rechnungen, zahlungen] = await Promise.all([ladeBestellungen(code), ladeKampagnen(), ladeRechnungen(code), ladeZahlungen(code)]);
    const pdf = await aktionPdf(geladen.aktion, bestellungen, abrechnungBerechnen(geladen.aktion, bestellungen, kampagnen, rechnungen, zahlungen));
    return new Response(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${url.searchParams.get("download") === "1" ? "attachment" : "inline"}; filename="${aktionPdfDateiname(geladen.aktion)}"`,
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex",
      },
    });
  });
}
