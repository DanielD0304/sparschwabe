"use client";

import { Check, LogOut, UserPlus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Feld, Input, Select } from "@/components/ui/form";
import { Badge, Card } from "@/components/ui/misc";
import { Fehlerzustand, Ladezustand } from "@/components/ui/zustaende";
import { ADMIN_ROLLEN, type AdminRolle, ROLLE_LABEL, type TeamDaten } from "@/data/admin";
import { apiSenden, useApi } from "@/lib/useApi";
import { datum } from "@/lib/utils";
import { useAdminNutzer, useDarf } from "../AdminNutzer";

const ROLLE_TEXT: Record<AdminRolle, string> = {
  admin: "alles, auch Team, Kampagnen und Löschen",
  team: "Aktionen, Zahlungen, Notizen bearbeiten",
  nur_lesen: "sieht alles, ändert nichts",
};

export default function TeamPage() {
  const { daten, fehler, laedt, neuLaden } = useApi<TeamDaten>("/api/admin/team");
  const ich = useAdminNutzer();
  const darfVerwalten = useDarf("admin");
  const [meldung, setMeldung] = useState<{ text: string; ok: boolean } | null>(null);

  const ausfuehren = async (fn: () => Promise<unknown>, erfolg: string) => {
    setMeldung(null);
    try {
      await fn();
      setMeldung({ text: erfolg, ok: true });
      await neuLaden();
      return true;
    } catch (e) {
      setMeldung({ text: e instanceof Error ? e.message : "Das hat nicht geklappt.", ok: false });
      return false;
    }
  };

  if (!daten) {
    if (laedt) return <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6"><Ladezustand zeilen={4} /></div>;
    return <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6"><Fehlerzustand titel="Team konnte nicht geladen werden" text={fehler?.text} /></div>;
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="text-3xl font-bold sm:text-4xl">Team</h1>
      <p className="mt-1 max-w-2xl text-ink-muted">
        Jede Person meldet sich mit eigenem Konto an – per Link an ihre E-Mail-Adresse, ohne Passwort. Konten werden nicht gelöscht, nur deaktiviert,
        damit das Protokoll jeder Person zugeordnet bleibt. Name, Telefon und E-Mail sieht die Kontaktperson einer Aktion, wenn die Person dort
        Ansprechpartner ist.
      </p>

      {meldung && (
        <p role={meldung.ok ? "status" : "alert"} className={`mt-6 rounded-xl p-3 text-sm font-medium ${meldung.ok ? "bg-money-soft text-money" : "bg-danger-soft text-danger"}`}>
          {meldung.text}
        </p>
      )}

      {darfVerwalten && <NeuesKonto onAnlegen={(n) => ausfuehren(() => apiSenden("/api/admin/team", "POST", n), `${n.name} ist angelegt und kann sich jetzt unter /admin/login anmelden.`)} />}

      <div className="mt-6 overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full min-w-[56rem] text-left text-[15px]">
          <caption className="sr-only">Konten des internen Bereichs</caption>
          <thead className="border-b border-line bg-sand/60 text-sm">
            <tr>
              <th scope="col" className="p-3">Name</th>
              <th scope="col" className="p-3">Telefon</th>
              <th scope="col" className="p-3">Rolle</th>
              <th scope="col" className="p-3">Status</th>
              <th scope="col" className="p-3 text-right">Sitzungen</th>
              {darfVerwalten && <th scope="col" className="p-3"><span className="sr-only">Aktionen</span></th>}
            </tr>
          </thead>
          <tbody>
            {daten.nutzer.map((n) => (
              <tr key={n.id} className="border-b border-line last:border-0">
                <td className="p-3">
                  <span className="font-semibold">{n.name}</span>
                  {n.id === ich.id && <span className="text-ink-muted"> (du)</span>}
                  <div className="text-sm text-ink-muted">{n.email} · seit {datum(n.erstellt)}</div>
                </td>
                <td className="p-3">
                  {darfVerwalten ? (
                    <TelefonFeld
                      name={n.name}
                      wert={n.telefon}
                      onSpeichern={(telefon) => ausfuehren(() => apiSenden(`/api/admin/team/${n.id}`, "PATCH", { telefon }), `Telefonnummer von ${n.name} gespeichert.`)}
                    />
                  ) : (
                    n.telefon || <span className="text-ink-muted">–</span>
                  )}
                </td>
                <td className="p-3">
                  {darfVerwalten ? (
                    <Select
                      aria-label={`Rolle von ${n.name}`}
                      className="h-10 w-36 text-sm"
                      value={n.rolle}
                      onChange={(e) => {
                        const rolle = e.target.value as AdminRolle;
                        ausfuehren(() => apiSenden(`/api/admin/team/${n.id}`, "PATCH", { rolle }), `${n.name} hat jetzt die Rolle „${ROLLE_LABEL[rolle]}“.`);
                      }}
                    >
                      {ADMIN_ROLLEN.map((r) => <option key={r} value={r}>{ROLLE_LABEL[r]}</option>)}
                    </Select>
                  ) : (
                    ROLLE_LABEL[n.rolle]
                  )}
                </td>
                <td className="p-3"><Badge ton={n.aktiv ? "money" : "neutral"}>{n.aktiv ? "aktiv" : "deaktiviert"}</Badge></td>
                <td className="tabular p-3 text-right">{n.sitzungen}</td>
                {darfVerwalten && (
                  <td className="p-3">
                    <div className="flex flex-wrap justify-end gap-1">
                      {n.sitzungen > 0 && (
                        <Button size="sm" variant="ghost" onClick={() => ausfuehren(() => apiSenden(`/api/admin/team/${n.id}/sitzungen`, "DELETE"), `Alle Sitzungen von ${n.name} sind beendet.`)}>
                          <LogOut /> Abmelden
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant={n.aktiv ? "secondary" : "ghost"}
                        onClick={() => ausfuehren(() => apiSenden(`/api/admin/team/${n.id}`, "PATCH", { aktiv: !n.aktiv }), n.aktiv ? `${n.name} ist deaktiviert und abgemeldet.` : `${n.name} ist wieder aktiv.`)}
                      >
                        {n.aktiv ? "Deaktivieren" : "Aktivieren"}
                      </Button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dl className="mt-6 grid gap-2 text-sm sm:grid-cols-3">
        {ADMIN_ROLLEN.map((r) => (
          <div key={r} className="rounded-xl border border-line p-3">
            <dt className="font-semibold">{ROLLE_LABEL[r]}</dt>
            <dd className="text-ink-muted">{ROLLE_TEXT[r]}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

// Telefonnummer direkt in der Tabelle ändern; gespeichert wird nur bei Änderung.
function TelefonFeld({ name, wert, onSpeichern }: { name: string; wert: string; onSpeichern: (telefon: string) => Promise<boolean> }) {
  const [telefon, setTelefon] = useState(wert);
  const geaendert = telefon.trim() !== wert;
  return (
    <form
      className="flex gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (geaendert) onSpeichern(telefon.trim());
      }}
    >
      <Input type="tel" aria-label={`Telefon von ${name}`} className="h-10 w-40 text-sm" value={telefon} onChange={(e) => setTelefon(e.target.value)} maxLength={40} />
      {geaendert && <Button type="submit" size="sm" variant="secondary" aria-label={`Telefon von ${name} speichern`}><Check /></Button>}
    </form>
  );
}

function NeuesKonto({ onAnlegen }: { onAnlegen: (n: { name: string; email: string; telefon: string; rolle: AdminRolle }) => Promise<boolean> }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [telefon, setTelefon] = useState("");
  const [rolle, setRolle] = useState<AdminRolle>("team");
  const [laeuft, setLaeuft] = useState(false);

  const absenden = async (e: React.FormEvent) => {
    e.preventDefault();
    setLaeuft(true);
    if (await onAnlegen({ name: name.trim(), email: email.trim(), telefon: telefon.trim(), rolle })) {
      setName("");
      setEmail("");
      setTelefon("");
      setRolle("team");
    }
    setLaeuft(false);
  };

  return (
    <Card className="mt-6">
      <h2 className="text-xl font-bold">Teammitglied anlegen</h2>
      <form onSubmit={absenden} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1.4fr_10rem_10rem_auto] lg:items-end">
        <Feld id="neu-name" label="Name">
          <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" required minLength={2} />
        </Feld>
        <Feld id="neu-email" label="E-Mail-Adresse">
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" required />
        </Feld>
        <Feld id="neu-telefon" label="Telefon (optional)">
          <Input type="tel" value={telefon} onChange={(e) => setTelefon(e.target.value)} autoComplete="off" maxLength={40} />
        </Feld>
        <Feld id="neu-rolle" label="Rolle">
          <Select value={rolle} onChange={(e) => setRolle(e.target.value as AdminRolle)}>
            {ADMIN_ROLLEN.map((r) => <option key={r} value={r}>{ROLLE_LABEL[r]}</option>)}
          </Select>
        </Feld>
        <Button type="submit" disabled={laeuft} className="h-12"><UserPlus /> Anlegen</Button>
      </form>
    </Card>
  );
}
