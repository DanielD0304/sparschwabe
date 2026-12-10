import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cache } from "react";
import { ladeOeffentlicheAktion } from "@/server/oeffentlich";
import { schluesselFuerAlteId } from "@/server/repo";
import { SammelLink } from "./SammelLink";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ code: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// Metadaten und Seite teilen sich eine Abfrage je Anfrage
const laden = cache((code: string, schluessel: string | null) => ladeOeffentlicheAktion(code, schluessel));
const schluesselAus = (t: string | string[] | undefined) => (typeof t === "string" && t.length <= 100 ? t : null);

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ code }, { t }] = await Promise.all([params, searchParams]);
  const daten = await laden(code, schluesselAus(t));
  return { title: daten ? `${daten.aktion.gruppenname} sammelt für ${daten.aktion.projekt}` : "Bestellseite nicht gefunden" };
}

// Alte persönliche Links (?t=<Teilnehmer-ID>, vor Paket 06) einmalig auf den Link mit Schlüssel umleiten,
// solange die Aktion läuft. Alles andere zeigt direkt die Bestellseite.
// Paket 17: Die Daten werden hier schon geladen und mitgeliefert – der Sammel-Link ist ohne zweite Anfrage sofort bedienbar.
export default async function SammelLinkSeite({ params, searchParams }: Props) {
  const [{ code }, { t }] = await Promise.all([params, searchParams]);
  const schluessel = schluesselAus(t);
  if (schluessel) {
    const neu = await schluesselFuerAlteId(code, schluessel);
    if (neu) redirect(`/s/${encodeURIComponent(code)}?t=${encodeURIComponent(neu)}`);
  }
  const daten = await laden(code, schluessel);
  return <SammelLink code={code} schluessel={schluessel} start={daten} />;
}
