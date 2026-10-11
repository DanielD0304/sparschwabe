import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, Container, Seitenkopf } from "@/components/ui/misc";
import { Fehlerzustand, Leerzustand } from "@/components/ui/zustaende";
import { PRAEMIE_STATUS_LABEL } from "@/data/types";
import { EMPFEHLUNG_MIN_ARTIKEL, EMPFEHLUNG_PRAEMIE } from "@/lib/brand";
import { NICHT_INDEXIEREN, SITE_URL } from "@/lib/seo";
import { datum, euro, euroGanz } from "@/lib/utils";
import { type EmpfehlungStand, ladeWerbendeStatus } from "@/server/empfehlungen";

// Statuslink aus der Mail an die werbende Person – privat, nicht in Suchmaschinen und ohne Referrer an andere Seiten.
export const metadata: Metadata = { title: "Deine Empfehlungen", robots: NICHT_INDEXIEREN, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

const STAND_TEXT: Record<EmpfehlungStand, { text: string; ton: "primary" | "neutral" | "danger" }> = {
  laeuft: { text: "Aktion läuft", ton: "primary" },
  abgeschlossen: { text: "Abgeschlossen", ton: "neutral" },
  abgesagt: { text: "Abgesagt", ton: "danger" },
};

export default async function EmpfehlungStatusSeite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const status = await ladeWerbendeStatus(token);
  if (!status) {
    return (
      <Container className="max-w-2xl py-12">
        <Fehlerzustand titel="Diesen Link kennen wir nicht" text="Bitte öffne den Link aus deiner Mail vollständig. Du kannst dich auch einfach erneut anmelden – dann schicken wir dir den Link noch einmal." />
        <p className="mt-4"><Link href="/empfehlen" className="font-semibold text-primary hover:underline">Zum Empfehlungsprogramm</Link></p>
      </Container>
    );
  }
  const link = `${SITE_URL}/aktion-starten?empfehlung=${encodeURIComponent(status.code)}`;
  return (
    <>
      <Seitenkopf eyebrow="Deine Empfehlungen" titel={`Hallo ${status.name}`} intro={`Für jede abgeschlossene Aktion mit mindestens ${EMPFEHLUNG_MIN_ARTIKEL} Artikeln bekommst du ${euroGanz(EMPFEHLUNG_PRAEMIE)}.`} />
      <Container className="max-w-3xl space-y-8 py-10">
        <Card>
          <p className="text-sm font-semibold text-ink-muted">Dein Empfehlungscode</p>
          <p className="tabular mt-1 font-display text-3xl font-extrabold">{status.code}</p>
          <p className="mt-3 text-sm text-ink-muted">Link zum Weitergeben:</p>
          <p className="break-all font-semibold">{link}</p>
        </Card>

        <section aria-labelledby="geworben-titel">
          <h2 id="geworben-titel" className="text-2xl font-bold">Geworbene Gruppen</h2>
          {status.aktionen.length === 0 ? (
            <Leerzustand className="mt-3" titel="Noch keine" text="Sobald eine Gruppe mit deinem Code eine Aktion anlegt, siehst du sie hier." />
          ) : (
            <ul className="mt-3 divide-y divide-line rounded-card border border-line bg-surface">
              {status.aktionen.map((a, i) => (
                <li key={i} className="flex flex-wrap items-center justify-between gap-2 p-4">
                  <span className="font-semibold">{a.gruppenname}</span>
                  <span className="flex flex-wrap items-center gap-2">
                    <Badge ton={STAND_TEXT[a.stand].ton}>{STAND_TEXT[a.stand].text}</Badge>
                    {a.praemie ? (
                      <Badge ton={a.praemie.status === "ausgezahlt" ? "money" : "warning"}>
                        {euro(a.praemie.betrag)} · {PRAEMIE_STATUS_LABEL[a.praemie.status]}
                        {a.praemie.ausgezahltAm && ` am ${datum(`${a.praemie.ausgezahltAm}T12:00:00Z`)}`}
                      </Badge>
                    ) : (
                      a.stand === "abgeschlossen" && <span className="text-sm text-ink-muted">keine Prämie</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <p className="text-sm text-ink-muted">
          Fragen zu einer Prämie? Antworte einfach auf unsere Mail. <Link href="/empfehlen#bedingungen" className="font-semibold text-primary hover:underline">Teilnahmebedingungen</Link>
        </p>
      </Container>
    </>
  );
}
