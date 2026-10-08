import { Card, Container, Seitenkopf } from "./ui/misc";

export function Platzhalterseite({ titel, abschnitte }: { titel: string; abschnitte: string[] }) {
  return (
    <>
      <Seitenkopf eyebrow="Platzhalter" titel={titel} />
      <Container className="max-w-3xl py-12">
        <Card className="border-2 border-dashed border-primary/40 bg-warning-soft">
          <p className="text-lg font-bold">Dies ist ein Platzhalter – kein Rechtstext.</p>
          <p className="mt-1 text-[15px]">
            Der Prototyp dient nur der internen Diskussion. Vor einem echten Start müssen diese Inhalte juristisch erstellt werden.
          </p>
        </Card>
        <h2 className="mt-10 text-xl font-bold">Hier würde später stehen:</h2>
        <ul className="mt-4 list-disc space-y-2 pl-6 text-[17px] text-ink-muted">
          {abschnitte.map((a) => <li key={a}>{a}</li>)}
        </ul>
      </Container>
    </>
  );
}
