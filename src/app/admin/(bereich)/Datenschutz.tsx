"use client";

// Löschkonzept im internen Bereich: Löschfrist sofort anwenden, Auskunft und Löschung auf Anfrage (Paket 08).
import { Download, Search, ShieldCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Feld, Input } from "@/components/ui/form";
import { Card } from "@/components/ui/misc";
import { Hinweis } from "@/components/ui/hinweis";
import { dateiHerunterladen } from "@/lib/csv";
import { apiSenden } from "@/lib/useApi";
import { datumZeit } from "@/lib/utils";
import { ANFRAGE_ART_LABEL, type AnfrageArt } from "@/lib/anfragen";
import type { Auskunft, AuskunftLoeschErgebnis, LoeschErgebnis } from "@/server/loeschen";

const mehrzahl = (n: number, eins: string, viele: string) => `${n} ${n === 1 ? eins : viele}`;

// Löschen (Löschfrist, Löschung auf Anfrage) nur mit Rolle admin; Auskunft dürfen alle.
export function Datenschutz({ fristTage, onGeaendert, darfLoeschen }: { fristTage: number; onGeaendert: () => void; darfLoeschen: boolean }) {
  return (
    <Card className="mt-6">
      <h2 className="flex items-center gap-2 text-xl font-bold"><ShieldCheck className="size-5 text-money" aria-hidden /> Datenschutz</h2>
      <Loeschfrist fristTage={fristTage} onGeaendert={onGeaendert} darfLoeschen={darfLoeschen} />
      <AuskunftSuche onGeaendert={onGeaendert} darfLoeschen={darfLoeschen} />
    </Card>
  );
}

function Loeschfrist({ fristTage, onGeaendert, darfLoeschen }: { fristTage: number; onGeaendert: () => void; darfLoeschen: boolean }) {
  const [meldung, setMeldung] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const ausfuehren = async () => {
    setLaeuft(true);
    try {
      const e = await apiSenden<LoeschErgebnis>("/api/admin/loeschen", "POST");
      setMeldung(
        `Erledigt: ${mehrzahl(e.aktionen, "Aktion", "Aktionen")} und ${mehrzahl(e.werbende, "werbende Person", "werbende Personen")} anonymisiert, ${mehrzahl(e.kontaktanfragen, "Kontaktanfrage", "Kontaktanfragen")} und ${mehrzahl(e.verfalleneBestellungen, "verfallene Bestellung", "verfallene Bestellungen")} gelöscht.`,
      );
      onGeaendert();
    } catch (e) {
      setMeldung(e instanceof Error ? e.message : "Das hat nicht geklappt.");
    }
    setLaeuft(false);
  };
  return (
    <div className="mt-4" aria-live="polite">
      <p className="text-fliess text-ink-muted">
        {fristTage} Tage nach „Abschließen“ oder „Stornieren“ werden Kontaktdaten, Namen und E-Mail-Adressen der Bestellenden anonymisiert und Teilnehmende in
        „Teilnehmer 1…n“ umbenannt. Mengen und Beträge bleiben. Anfragen werden {fristTage} Tage nach der letzten Bearbeitung gelöscht, werbende Personen ohne offene Prämie anonymisiert. Das läuft täglich
        automatisch (Cron){darfLoeschen && "; hier lässt es sich sofort auslösen"}.
      </p>
      {darfLoeschen && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={ausfuehren} disabled={laeuft}><Trash2 /> Löschfrist jetzt anwenden</Button>
          {meldung && <span className="text-sm font-semibold text-money">{meldung}</span>}
        </div>
      )}
    </div>
  );
}

function AuskunftSuche({ onGeaendert, darfLoeschen }: { onGeaendert: () => void; darfLoeschen: boolean }) {
  const [email, setEmail] = useState("");
  const [ergebnis, setErgebnis] = useState<Auskunft | null>(null);
  const [frage, setFrage] = useState(false);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);

  const suchen = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setFehler(null);
    setMeldung(null);
    setFrage(false);
    try {
      setErgebnis(await apiSenden<Auskunft>("/api/admin/auskunft", "POST", { email }));
    } catch (e) {
      setErgebnis(null);
      setFehler(e instanceof Error ? e.message : "Das hat nicht geklappt.");
    }
  };

  const loeschen = async () => {
    if (!ergebnis) return;
    try {
      const e = await apiSenden<AuskunftLoeschErgebnis>("/api/admin/auskunft/loeschen", "POST", { email: ergebnis.email });
      setMeldung(
        `Erledigt: ${mehrzahl(e.aktionen, "Aktion", "Aktionen")} (Kontaktdaten), ${mehrzahl(e.bestellungen, "Bestellung", "Bestellungen")}, ${mehrzahl(e.kontaktanfragen, "Kontaktanfrage", "Kontaktanfragen")} und ${mehrzahl(e.werbende, "Anmeldung", "Anmeldungen")} als werbende Person bereinigt.`,
      );
      setErgebnis(null);
      onGeaendert();
    } catch (e) {
      setFehler(e instanceof Error ? e.message : "Das hat nicht geklappt.");
    }
    setFrage(false);
  };

  const anzahl = ergebnis ? ergebnis.aktionenAlsKontaktperson.length + ergebnis.bestellungen.length + ergebnis.kontaktanfragen.length + ergebnis.werbende.length : 0;

  return (
    <div className="mt-6 border-t border-line pt-5">
      <h3 className="text-lg font-bold">Auskunft und Löschung auf Anfrage</h3>
      <form onSubmit={suchen} className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
        <Feld id="auskunft-email" label="E-Mail-Adresse der anfragenden Person" className="flex-1">
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
        </Feld>
        <Button type="submit" variant="secondary"><Search /> Suchen</Button>
      </form>
      <div aria-live="polite">
        {fehler && <Hinweis ton="fehler" className="mt-3">{fehler}</Hinweis>}
        {meldung && <p className="mt-3 text-sm font-semibold text-money">{meldung}</p>}
        {ergebnis && (
          <div className="mt-4 rounded-feld bg-sand/50 p-4 text-fliess">
            {anzahl === 0 ? (
              <p>Zu <strong>{ergebnis.email}</strong> ist nichts gespeichert.</p>
            ) : (
              <>
                <p>Zu <strong>{ergebnis.email}</strong> gespeichert:</p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {ergebnis.aktionenAlsKontaktperson.map((a) => (
                    <li key={a.code}>Kontaktperson der Aktion {a.gruppenname} ({a.code}, {a.status}){a.lieferadresse ? ", mit Lieferadresse" : ""}</li>
                  ))}
                  {ergebnis.bestellungen.map((b) => (
                    <li key={b.id}>Bestellung bei {b.gruppenname} ({b.aktionCode}) vom {datumZeit(b.datum)} als „{b.besteller.name}“, {b.status}</li>
                  ))}
                  {ergebnis.kontaktanfragen.map((k) => (
                    <li key={k.id}>Anfrage ({ANFRAGE_ART_LABEL[k.art as AnfrageArt] ?? k.art}) vom {datumZeit(k.datum)}</li>
                  ))}
                  {ergebnis.werbende.map((w) => (
                    <li key={w.code}>
                      Werbende Person im Empfehlungsprogramm ({w.code}) seit {datumZeit(w.erstellt)}
                      {w.praemien.length > 0 && `, ${w.praemien.length} Prämie(n), davon ${w.praemien.filter((p) => p.status === "offen").length} noch nicht ausgezahlt`}
                    </li>
                  ))}
                </ul>
                {ergebnis.laufendeAktionen.length > 0 && (
                  <Hinweis ton="warnung" className="mt-3">
                    <strong>Achtung:</strong> Die Person ist Kontaktperson einer noch nicht abgeschlossenen Aktion ({ergebnis.laufendeAktionen.join(", ")}).
                    Ohne Kontaktdaten können wir dort weder liefern noch abrechnen – vorher klären.
                  </Hinweis>
                )}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => dateiHerunterladen(`auskunft-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(ergebnis, null, 2), "application/json;charset=utf-8")}
                  >
                    <Download /> Als JSON herunterladen
                  </Button>
                  {!darfLoeschen ? null : frage ? (
                    <>
                      <span className="text-sm font-semibold">Alles zu dieser Adresse löschen bzw. anonymisieren? Das lässt sich nicht rückgängig machen.</span>
                      <Button size="sm" variant="danger" onClick={loeschen}>Ja, löschen</Button>
                      <Button size="sm" variant="ghost" onClick={() => setFrage(false)}>Abbrechen</Button>
                    </>
                  ) : (
                    <Button size="sm" variant="danger" onClick={() => setFrage(true)}><Trash2 /> Löschen / anonymisieren</Button>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
