import { redirect } from "next/navigation";
import { schluesselFuerAlteId } from "@/server/repo";
import { SammelLink } from "./SammelLink";

export const dynamic = "force-dynamic";

// Alte persönliche Links (?t=<Teilnehmer-ID>, vor Paket 06) einmalig auf den Link mit Schlüssel umleiten,
// solange die Aktion läuft. Alles andere zeigt direkt die Bestellseite.
export default async function SammelLinkSeite({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ code }, { t }] = await Promise.all([params, searchParams]);
  if (typeof t === "string" && t.length <= 100) {
    const schluessel = await schluesselFuerAlteId(code, t);
    if (schluessel) redirect(`/s/${encodeURIComponent(code)}?t=${encodeURIComponent(schluessel)}`);
  }
  return <SammelLink />;
}
