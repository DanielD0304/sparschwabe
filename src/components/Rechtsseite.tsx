import { RechtstextInhalt } from "@/lib/markdown";
import { ladeRechtstext, type RechtstextName } from "@/server/rechtstexte";
import { Card, Container, Seitenkopf } from "./ui/misc";

// Rechtsseite aus src/content/recht/<name>.md. Enthält der Text noch „[Platzhalter …]“, steht oben ein Hinweis –
// der verschwindet von selbst, sobald der endgültige Text eingesetzt ist.
export function Rechtsseite({ name }: { name: RechtstextName }) {
  const text = ladeRechtstext(name);
  return (
    <>
      <Seitenkopf eyebrow="Rechtliches" titel={text.titel} />
      <Container className="max-w-3xl py-12 text-[17px] leading-relaxed">
        {text.hatPlatzhalter && (
          <Card className="mb-10 border-2 border-dashed border-primary/40 bg-warning-soft">
            <p className="font-bold">Entwurf – noch kein geprüfter Rechtstext.</p>
            <p className="mt-1 text-[15px]">Markierte Stellen [Platzhalter …] werden vor dem Start ersetzt.</p>
          </Card>
        )}
        <RechtstextInhalt bloecke={text.bloecke} />
        {text.stand && <p className="mt-12 text-sm text-ink-muted">Stand: {text.stand}</p>}
      </Container>
    </>
  );
}
