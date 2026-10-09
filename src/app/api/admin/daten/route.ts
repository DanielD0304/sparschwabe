// Alle Daten für den internen Bereich. „nur_lesen“ bekommt keine Verwaltungslinks – damit ließe sich im Dashboard ändern.
import { darf } from "@/data/admin";
import type { AdminDaten } from "@/data/api";
import { adminPruefen, ok, sicher } from "@/server/http";
import { loeschfristTage } from "@/server/loeschen";
import { ladeAlles } from "@/server/repo";
import { demoAktiv } from "@/server/seed";

export const runtime = "nodejs";

export async function GET() {
  return sicher(async () => {
    const nutzer = await adminPruefen("lesen");
    const alles = await ladeAlles();
    const aktionen = darf(nutzer.rolle, "team") ? alles.aktionen : alles.aktionen.map((a) => ({ ...a, verwaltungsToken: "" }));
    return ok<AdminDaten>({ ...alles, aktionen, demo: demoAktiv(), loeschfristTage: loeschfristTage() });
  });
}
