"use client";

import { Check, Copy, FileText, Mail, MessageCircle, Newspaper, Printer, ScrollText, Table2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useKopieren } from "@/components/SammelLinkBox";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";
import type { Aktion } from "@/data/types";
import { briefText, DRUCK_VORLAGEN, druckPfad, elternbrief, emailVorlage, gruppenLinkUrl, whatsappVorlage, type DruckVorlage } from "@/lib/vorlagen";

// Textvorlagen zum Teilen und Druckmaterial (Paket 14). Alle Texte mit Gruppenname, Projekt, Ziel, Bestellschluss und Gruppen-Link.
export function Materialien({ aktion, token }: { aktion: Aktion; token: string | null }) {
  const [herkunft, setHerkunft] = useState("");
  useEffect(() => setHerkunft(window.location.origin), []);
  const url = gruppenLinkUrl(herkunft, aktion.code);
  const whatsapp = whatsappVorlage(aktion, url);
  const mail = emailVorlage(aktion, url);
  const brief = briefText(elternbrief(aktion, url), url);
  const briefTitel = aktion.typ === "verein" ? "Infobrief" : "Elternbrief";

  return (
    <div className="space-y-10">
      <section aria-labelledby="texte-titel">
        <h2 id="texte-titel" className="text-xl font-bold">Texte zum Teilen</h2>
        <p className="mt-1 text-fliess text-ink-muted">Fertig ausgefüllt mit eurem Gruppen-Link, über den sich jede:r den eigenen Bestell-Link holt. Kopieren, nach Wunsch anpassen und verschicken.</p>
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <TextVorlage titel="WhatsApp" icon={MessageCircle} text={whatsapp}>
            <Button asChild variant="whatsapp" size="sm">
              <a href={`https://wa.me/?text=${encodeURIComponent(whatsapp)}`} target="_blank" rel="noopener noreferrer"><MessageCircle /> Per WhatsApp teilen</a>
            </Button>
          </TextVorlage>
          <TextVorlage titel="E-Mail" icon={Mail} text={`Betreff: ${mail.betreff}\n\n${mail.text}`} kopierText={mail.text}>
            <Button asChild variant="secondary" size="sm">
              <a href={`mailto:?subject=${encodeURIComponent(mail.betreff)}&body=${encodeURIComponent(mail.text)}`}><Mail /> Im Mailprogramm öffnen</a>
            </Button>
          </TextVorlage>
          <TextVorlage titel={briefTitel} icon={ScrollText} text={brief}>
            <Button asChild variant="secondary" size="sm">
              <a href={druckPfad(aktion.code, "elternbrief", token)} target="_blank" rel="noopener"><Printer /> Als Brief drucken</a>
            </Button>
          </TextVorlage>
        </div>
      </section>

      <section aria-labelledby="druck-titel">
        <h2 id="druck-titel" className="text-xl font-bold">Zum Ausdrucken</h2>
        <p className="mt-1 text-fliess text-ink-muted">Mit QR-Code zu eurem Gruppen-Link und Bestellschluss. Sieht auch in Schwarz-Weiß gut aus.</p>
        <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {DRUCK_VORLAGEN.map((v) => (
            <li key={v.id}>
              <DruckKarte vorlage={v} code={aktion.code} token={token} briefTitel={briefTitel} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function TextVorlage({ titel, icon: Icon, text, kopierText, children }: { titel: string; icon: typeof Mail; text: string; kopierText?: string; children: React.ReactNode }) {
  const { status, kopieren } = useKopieren();
  const id = `vorlage-${titel.toLowerCase()}`;
  return (
    <Card className="flex flex-col">
      <h3 id={id} className="flex items-center gap-2 font-bold"><Icon className="size-5 text-primary" aria-hidden /> {titel}</h3>
      <textarea
        readOnly
        aria-labelledby={id}
        value={text}
        rows={9}
        onFocus={(e) => e.currentTarget.select()}
        className="mt-3 w-full flex-1 resize-y rounded-feld border border-line bg-sand/40 p-3 text-sm leading-relaxed"
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={() => kopieren(kopierText ?? text)} aria-live="polite">
          {status === "ok" ? <><Check /> Kopiert</> : status === "fehler" ? <>Bitte manuell kopieren</> : <><Copy /> Kopieren</>}
        </Button>
        {children}
      </div>
    </Card>
  );
}

const DRUCK_TEXT: Record<DruckVorlage["id"], { text: string; icon: typeof Mail }> = {
  elternbrief: { text: "Brief mit allen Infos, QR-Code und Zielbalken. Zum Mitgeben oder Aushängen.", icon: FileText },
  flyer: { text: "Kleiner Handzettel zum Verteilen – einzeln auf A5 oder zwei auf einem A4-Blatt.", icon: Newspaper },
  plakat: { text: "Für Schwarzes Brett, Vereinsheim oder Schaufenster. Mit Zielbalken zum Ausmalen.", icon: ScrollText },
  bestellzettel: { text: "Für die Haustür: alle Produkte mit Preisen, Spalten wie in der Haustür-Erfassung.", icon: Table2 },
};

function DruckKarte({ vorlage, code, token, briefTitel }: { vorlage: DruckVorlage; code: string; token: string | null; briefTitel: string }) {
  const t = DRUCK_TEXT[vorlage.id];
  return (
    <Card className="flex h-full flex-col">
      <h3 className="flex items-center gap-2 font-bold"><t.icon className="size-5 text-primary" aria-hidden /> {vorlage.id === "elternbrief" ? briefTitel : vorlage.titel}</h3>
      <p className="mt-1 flex-1 text-sm text-ink-muted">{t.text}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {vorlage.formate.map((f) => (
          <Button key={f.id} asChild variant="secondary" size="sm">
            <a href={druckPfad(code, vorlage.id, token, f.id)} target="_blank" rel="noopener"><Printer /> {f.label}</a>
          </Button>
        ))}
      </div>
    </Card>
  );
}
