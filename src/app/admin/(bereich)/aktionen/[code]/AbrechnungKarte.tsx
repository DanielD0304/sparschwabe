"use client";

import { FileText, Mail, Receipt, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { BestaetigungsDialog } from "@/components/ui/dialog";
import { Tabelle } from "@/components/ui/tabelle";
import { Feld, Input, Select } from "@/components/ui/form";
import { Badge, Card } from "@/components/ui/misc";
import { Leerzustand } from "@/components/ui/zustaende";
import { Hinweis } from "@/components/ui/hinweis";
import type { AdminAktionDaten } from "@/data/api";
import type { RechnungKurz } from "@/data/rechnung";
import { type AktionStatus, type Rechnungsempfaenger, ZAHLUNGS_ART_LABEL, ZAHLUNGS_ARTEN, type ZahlungsArt } from "@/data/types";
import { berlinTag } from "@/lib/berechnungen";
import { LEERE_ADRESSE } from "@/lib/lieferadresse";
import { empfaengerZeilen, rechnungsempfaengerFuer, rechnungsempfaengerPruefen } from "@/lib/rechnungsempfaenger";
import { apiSenden } from "@/lib/useApi";
import { cn, datum, datumZeit, euro, zahl } from "@/lib/utils";

const tag = (t: string) => datum(`${t}T12:00:00Z`);
const RECHNUNG_AB: AktionStatus[] = ["geliefert", "bezahlt", "abgeschlossen"];
const STATUS_RECHNUNG: Record<RechnungKurz["status"], { text: string; ton: "warning" | "money" | "neutral" }> = {
  entwurf: { text: "Entwurf", ton: "warning" },
  gestellt: { text: "Gestellt", ton: "money" },
  storniert: { text: "Storniert", ton: "neutral" },
};

type Methode = "POST" | "PATCH" | "DELETE";

// Rechnung und Zahlungseingang einer Aktion (Paket 12). Alle Beträge kommen vom Server (daten.abrechnung).
export function AbrechnungKarte({
  daten,
  status,
  gesperrt,
  neuLaden,
  statusSetzen,
}: {
  daten: AdminAktionDaten;
  status: AktionStatus;
  gesperrt: boolean;
  neuLaden: () => Promise<unknown>;
  statusSetzen: (nach: AktionStatus) => Promise<boolean>;
}) {
  const { aktion, abrechnung, rechnungen, zahlungen } = daten;
  const { berechnung: b, stand } = abrechnung;
  const [vorschlag, setVorschlag] = useState(false);
  const [hinweis, meldung] = useState<{ text: string; ok: boolean } | null>(null);
  const [frage, setFrage] = useState<string | null>(null); // ID der Rechnung, die storniert werden soll
  const [loeschen, setLoeschen] = useState<(typeof zahlungen)[number] | null>(null); // Zahlung, die gelöscht werden soll
  useEffect(() => {
    if (status !== "geliefert") setVorschlag(false);
  }, [status]);

  const basis = `/api/admin/aktionen/${aktion.code}`;
  // Eine Änderung senden, Meldung zeigen, neu laden. Ergebnis: Antwort oder null bei Fehler.
  const senden = async <T,>(url: string, method: Methode, body: unknown, erfolg: string): Promise<T | null> => {
    meldung(null);
    try {
      const antwort = await apiSenden<T>(url, method, body);
      meldung({ text: erfolg, ok: true });
      await neuLaden();
      return antwort;
    } catch (e) {
      meldung({ text: e instanceof Error ? e.message : "Das hat nicht geklappt.", ok: false });
      return null;
    }
  };

  const offeneRechnung = rechnungen.find((r) => r.art === "rechnung" && r.status !== "storniert");
  const darfErstellen = !gesperrt && RECHNUNG_AB.includes(status) && offeneRechnung?.status !== "gestellt";
  const pdf = (r: RechnungKurz) => `/api/aktionen/${aktion.code}/rechnungen/${r.id}`;

  return (
    <Card className="mt-6">
      <h2 className="flex items-center gap-2 text-xl font-bold"><Receipt className="size-5" aria-hidden /> Rechnung & Zahlungen</h2>
      <p className="text-sm text-ink-muted">Bezahlt wird bar oder per Überweisung außerhalb der Website. Hier stellst du die Rechnung und vermerkst Zahlungseingänge.</p>

      {daten.rechnungKonfigFehler.length > 0 && (
        <Hinweis ton="warnung" symbol className="mt-3">
          Für vollständige Rechnungen fehlt in der Konfiguration noch: {daten.rechnungKonfigFehler.join(", ")}.
        </Hinweis>
      )}

      {hinweis && (
        <p role={hinweis.ok ? "status" : "alert"} className={cn("mt-3 rounded-feld p-3 text-sm font-medium", hinweis.ok ? "bg-money-soft text-money" : "bg-danger-soft text-danger")}>
          {hinweis.text}
        </p>
      )}

      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Wert label={abrechnung.vorlaeufig ? "Betrag (vorläufig)" : `Rechnung ${abrechnung.rechnung?.nummer}`} wert={euro(stand.betrag)} />
        <Wert label="Bezahlt" wert={stand.bezahlt > 0 ? euro(stand.bezahlt) : "–"} />
        <Wert label="Offen" wert={euro(stand.offen)} ton={stand.ueberfaellig ? "danger" : stand.offen === 0 && !abrechnung.vorlaeufig ? "money" : undefined} />
        <Wert label="Fällig" wert={abrechnung.faelligAm ? tag(abrechnung.faelligAm) : "–"} unter={stand.ueberfaellig ? "überfällig" : undefined} />
      </dl>

      <details className="mt-4">
        <summary className="cursor-pointer text-sm font-semibold text-primary">Berechnung ansehen ({zahl(b.artikel)} Artikel)</summary>
        <div className="mt-3">
          <Tabelle beschriftung="Positionen der Rechnung" className="min-w-[34rem] text-sm" ohneRahmen>
            <thead className="border-b border-line text-ink-muted">
              <tr>
                <th scope="col" className="py-1.5 pr-2">Artikel</th>
                <th scope="col" className="py-1.5 pr-2 text-right">Menge</th>
                <th scope="col" className="py-1.5 pr-2 text-right">VK − Anteil</th>
                <th scope="col" className="py-1.5 pr-2 text-right">USt</th>
                <th scope="col" className="py-1.5 text-right">Betrag</th>
              </tr>
            </thead>
            <tbody>
              {b.positionen.map((p) => (
                <tr key={`${p.produktId}-${p.vk}-${p.gruppenanteil}`} className="border-b border-line/60">
                  <td className="py-1.5 pr-2">{p.name}</td>
                  <td className="tabular py-1.5 pr-2 text-right">{zahl(p.menge)}</td>
                  <td className="tabular py-1.5 pr-2 text-right">{euro(p.vk)} − {euro(p.gruppenanteil)} = {euro(p.einzelpreis)}</td>
                  <td className="tabular py-1.5 pr-2 text-right">{b.kleinunternehmer ? "–" : `${p.mwstSatz} %`}</td>
                  <td className="tabular py-1.5 text-right">{euro(p.betrag)}</td>
                </tr>
              ))}
            </tbody>
          </Tabelle>
          <dl className="ml-auto mt-2 max-w-sm space-y-1 text-sm">
            {b.steuern.map((s) => (
              <div key={s.satz} className="flex justify-between gap-4 text-ink-muted"><dt>Netto {s.satz} % · USt {euro(s.steuer)}</dt><dd className="tabular">{euro(s.netto)}</dd></div>
            ))}
            <div className="flex justify-between gap-4 font-semibold"><dt>Gesamt brutto</dt><dd className="tabular">{euro(b.summeBrutto)}</dd></div>
            {b.gutschriften.map((g) => (
              <div key={g.titel} className="flex justify-between gap-4"><dt>{g.titel}</dt><dd className="tabular">−{euro(g.betrag)}</dd></div>
            ))}
            <div className="flex justify-between gap-4 border-t border-line pt-1 font-bold"><dt>Zu zahlen</dt><dd className="tabular">{euro(b.rechnungsbetrag)}</dd></div>
          </dl>
          {b.kleinunternehmer && <p className="mt-2 text-sm text-ink-muted">Kleinunternehmerregelung: keine Umsatzsteuer ausgewiesen.</p>}
        </div>
      </details>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="rechnungen-titel">
          <h3 id="rechnungen-titel" className="font-bold">Rechnungen</h3>
          {rechnungen.length === 0 ? (
            <p className="mt-2 text-sm text-ink-muted">Noch keine Rechnung. {RECHNUNG_AB.includes(status) ? "" : "Erstellen geht ab Status „Geliefert“."}</p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {rechnungen.map((r) => (
                <li key={r.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="tabular">{r.nummer ?? "Noch ohne Nummer"}</strong>
                    {r.art === "storno" && <Badge>Storno zu {r.stornoVonNummer}</Badge>}
                    <Badge ton={STATUS_RECHNUNG[r.status].ton}>{STATUS_RECHNUNG[r.status].text}</Badge>
                    <span className="tabular ml-auto font-semibold">{euro(r.betrag)}</span>
                  </div>
                  <p className="text-sm text-ink-muted">
                    {r.datum ? `vom ${tag(r.datum)}` : `berechnet ${datumZeit(r.erstellt)}`} · Leistung {tag(r.leistungsdatum)}
                    {r.faelligAm && r.art === "rechnung" && ` · fällig ${tag(r.faelligAm)}`}
                    {r.versendetAm && ` · per Mail ${datumZeit(r.versendetAm)}`}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button asChild size="sm" variant="secondary">
                      <a href={pdf(r)} target="_blank" rel="noreferrer"><FileText /> PDF</a>
                    </Button>
                    {!gesperrt && r.status === "entwurf" && (
                      <>
                        <Button size="sm" onClick={() => senden(`${basis}/rechnungen/${r.id}`, "POST", { aktion: "stellen" }, "Rechnung gestellt. Sie lässt sich jetzt nicht mehr ändern.")}>
                          Rechnung stellen
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => senden(`${basis}/rechnungen/${r.id}`, "DELETE", undefined, "Entwurf verworfen.")}>Verwerfen</Button>
                      </>
                    )}
                    {!gesperrt && r.status === "gestellt" && aktion.kontakt.email && (
                      <Button size="sm" variant="secondary" onClick={() => senden(`${basis}/rechnungen/${r.id}`, "POST", { aktion: "senden" }, `${r.art === "storno" ? "Stornorechnung" : "Rechnung"} an ${aktion.kontakt.email} gesendet.`)}>
                        <Mail /> {r.versendetAm ? "Erneut senden" : "Per Mail senden"}
                      </Button>
                    )}
                    {!gesperrt && r.status === "gestellt" && r.art === "rechnung" && frage !== r.id && (
                      <Button size="sm" variant="ghost" className="text-danger" onClick={() => setFrage(r.id)}>Stornieren</Button>
                    )}
                  </div>
                  {frage === r.id && (
                    <div className="mt-2 rounded-feld border border-line bg-sand/40 p-3">
                      <p className="text-sm font-semibold">Rechnung {r.nummer} stornieren? Es entsteht eine Stornorechnung mit eigener Nummer; danach kannst du eine neue Rechnung erstellen.</p>
                      <div className="mt-2 flex gap-2">
                        <Button size="sm" variant="danger" onClick={async () => { setFrage(null); await senden(`${basis}/rechnungen/${r.id}`, "POST", { aktion: "stornieren" }, "Rechnung storniert, Stornorechnung erstellt."); }}>
                          Ja, stornieren
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setFrage(null)}>Abbrechen</Button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {darfErstellen && (
            <Button className="mt-3" variant={offeneRechnung ? "secondary" : "primary"} onClick={() => senden(`${basis}/rechnungen`, "POST", undefined, offeneRechnung ? "Entwurf neu berechnet." : "Rechnungsentwurf erstellt. Bitte prüfen und dann stellen.")}>
              {offeneRechnung ? "Entwurf neu berechnen" : "Rechnungsentwurf erstellen"}
            </Button>
          )}
          {!aktion.liefertermin && RECHNUNG_AB.includes(status) && <p className="mt-2 text-sm text-danger">Für die Rechnung fehlt noch der Liefertermin (Leistungsdatum).</p>}

          <Empfaenger daten={daten} gesperrt={gesperrt || status === "storniert"} senden={senden} />
        </section>

        <section aria-labelledby="zahlungen-titel">
          <h3 id="zahlungen-titel" className="font-bold">Zahlungseingänge</h3>
          {zahlungen.length === 0 ? (
            <Leerzustand className="mt-2" titel="Noch keine Zahlung vermerkt" />
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {zahlungen.map((z) => (
                <li key={z.id} className="flex items-start gap-3 py-2.5 text-fliess">
                  <div className="flex-1">
                    <p><strong className="tabular">{euro(z.betrag)}</strong> · {ZAHLUNGS_ART_LABEL[z.art]} · <span className="tabular">{tag(z.datum)}</span></p>
                    <p className="text-sm text-ink-muted">{z.notiz && <>{z.notiz} · </>}vermerkt von {z.erfasstVon}</p>
                  </div>
                  {!gesperrt && (
                    <button
                      type="button"
                      className="rounded-full p-1.5 text-ink-muted hover:bg-danger-soft hover:text-danger"
                      aria-label={`Zahlung über ${euro(z.betrag)} vom ${tag(z.datum)} löschen`}
                      onClick={() => setLoeschen(z)}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <BestaetigungsDialog
            offen={!!loeschen}
            titel="Zahlung löschen?"
            text={loeschen && <>Die Zahlung über <strong className="tabular">{euro(loeschen.betrag)}</strong> vom {tag(loeschen.datum)} wird entfernt. Das lässt sich nicht rückgängig machen.</>}
            bestaetigen="Zahlung löschen"
            gefaehrlich
            onAbbrechen={() => setLoeschen(null)}
            onBestaetigen={() => {
              if (loeschen) senden(`${basis}/zahlungen/${loeschen.id}`, "DELETE", undefined, "Zahlung gelöscht.");
              setLoeschen(null);
            }}
          />
          {vorschlag && status === "geliefert" && (
            <div role="status" className="mt-3 rounded-feld border border-money/30 bg-money-soft p-3">
              <p className="text-sm font-semibold">Der Rechnungsbetrag ist bezahlt. Aktion auf „Bezahlt“ setzen?</p>
              <div className="mt-2 flex gap-2">
                <Button size="sm" variant="money" onClick={async () => { meldung(null); if (await statusSetzen("bezahlt")) setVorschlag(false); }}>Ja, als bezahlt markieren</Button>
                <Button size="sm" variant="ghost" onClick={() => setVorschlag(false)}>Später</Button>
              </div>
            </div>
          )}
          {!gesperrt && status !== "storniert" && (
            <ZahlungFormular
              vorschlag={stand.offen}
              onSpeichern={async (z) => {
                const antwort = await senden<{ vorschlagBezahlt: boolean }>(`${basis}/zahlungen`, "POST", z, `Zahlung über ${euro(Number(z.betrag.replace(",", ".")))} vermerkt.`);
                if (antwort?.vorschlagBezahlt) setVorschlag(true);
                return !!antwort;
              }}
            />
          )}
        </section>
      </div>
    </Card>
  );
}

function Wert({ label, wert, unter, ton }: { label: string; wert: string; unter?: string; ton?: "danger" | "money" }) {
  return (
    <div className="rounded-feld bg-sand/50 p-3">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className={cn("tabular mt-0.5 font-display text-xl font-bold", ton === "danger" && "text-danger", ton === "money" && "text-money")}>{wert}</dd>
      {unter && <dd className="text-sm font-semibold text-danger">{unter}</dd>}
    </div>
  );
}

type ZahlungEntwurf = { betrag: string; datum: string; art: ZahlungsArt; notiz: string };

function ZahlungFormular({ vorschlag, onSpeichern }: { vorschlag: number; onSpeichern: (z: ZahlungEntwurf) => Promise<boolean> }) {
  const leer = (): ZahlungEntwurf => ({ betrag: vorschlag > 0 ? vorschlag.toFixed(2).replace(".", ",") : "", datum: berlinTag(), art: "ueberweisung", notiz: "" });
  const [z, setZ] = useState<ZahlungEntwurf>(leer);
  const [laeuft, setLaeuft] = useState(false);
  useEffect(() => setZ((alt) => ({ ...alt, betrag: vorschlag > 0 ? vorschlag.toFixed(2).replace(".", ",") : "" })), [vorschlag]);
  return (
    <form
      className="mt-4 grid gap-3 rounded-feld border border-line p-3 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setLaeuft(true);
        if (await onSpeichern(z)) setZ(leer());
        setLaeuft(false);
      }}
    >
      <p className="font-semibold sm:col-span-2">Zahlung vermerken</p>
      <Feld id="zahlung-betrag" label="Betrag in €">
        <Input inputMode="decimal" value={z.betrag} onChange={(e) => setZ({ ...z, betrag: e.target.value.replace(/[^\d,.]/g, "") })} required />
      </Feld>
      <Feld id="zahlung-datum" label="Eingegangen am">
        <Input type="date" value={z.datum} max={berlinTag()} onChange={(e) => setZ({ ...z, datum: e.target.value })} required />
      </Feld>
      <Feld id="zahlung-art" label="Art">
        <Select value={z.art} onChange={(e) => setZ({ ...z, art: e.target.value as ZahlungsArt })}>
          {ZAHLUNGS_ARTEN.map((a) => <option key={a} value={a}>{ZAHLUNGS_ART_LABEL[a]}</option>)}
        </Select>
      </Feld>
      <Feld id="zahlung-notiz" label="Notiz" optional>
        <Input value={z.notiz} maxLength={500} onChange={(e) => setZ({ ...z, notiz: e.target.value })} placeholder="z. B. Teilzahlung, bar bei Lieferung" />
      </Feld>
      <div className="sm:col-span-2">
        <Button type="submit" variant="money" disabled={laeuft || !z.betrag}>Zahlung vermerken</Button>
      </div>
    </form>
  );
}

// Rechnungsempfänger: ohne Angabe Gruppe, Kontaktperson und Lieferadresse. Wirkt nur auf künftige Rechnungen.
function Empfaenger({
  daten,
  gesperrt,
  senden,
}: {
  daten: AdminAktionDaten;
  gesperrt: boolean;
  senden: (url: string, method: Methode, body: unknown, erfolg: string) => Promise<unknown>;
}) {
  const { aktion } = daten;
  const aktuell = rechnungsempfaengerFuer(aktion);
  const vorlage = (): Rechnungsempfaenger => aktion.rechnungsempfaenger ?? { name: aktion.gruppenname, ansprechperson: aktion.kontakt.name, adresse: aktion.lieferadresse ?? LEERE_ADRESSE };
  const [e, setE] = useState<Rechnungsempfaenger>(vorlage);
  const [fehler, setFehler] = useState<string | null>(null);
  const gespeichert = JSON.stringify(aktion.rechnungsempfaenger ?? null);
  // Nur bei echter Änderung übernehmen (wie im Lieferadressen-Formular)
  useEffect(() => setE(vorlage()), [gespeichert]);
  const patch = (body: unknown, erfolg: string) =>
    senden(`/api/admin/aktionen/${aktion.code}`, "PATCH", body, erfolg);
  const setAdresse = (k: keyof Rechnungsempfaenger["adresse"], v: string) => setE({ ...e, adresse: { ...e.adresse, [k]: v } });

  return (
    <div className="mt-6 rounded-feld bg-sand/50 p-3">
      <p className="text-sm font-semibold text-ink-muted">Rechnung an{aktion.rechnungsempfaenger ? "" : " (Gruppe, Kontaktperson, Lieferadresse)"}</p>
      {aktuell ? empfaengerZeilen(aktuell).map((z) => <p key={z} className="text-fliess">{z}</p>) : <p className="text-fliess font-semibold text-danger">Anschrift fehlt – bitte Lieferadresse oder Rechnungsempfänger eintragen.</p>}
      {!gesperrt && (
        <details className="mt-2">
          <summary className="cursor-pointer text-sm font-semibold text-primary">Abweichenden Rechnungsempfänger eintragen</summary>
          <form
            className="mt-3 grid gap-3 sm:grid-cols-[8rem_1fr]"
            noValidate
            onSubmit={async (ev) => {
              ev.preventDefault();
              const geprueft = rechnungsempfaengerPruefen(e);
              if (geprueft.fehler || !geprueft.empfaenger) return setFehler(geprueft.fehler ?? "Bitte Name und Anschrift angeben.");
              setFehler(null);
              await patch({ rechnungsempfaenger: geprueft.empfaenger }, "Rechnungsempfänger gespeichert. Gilt für künftige Rechnungen.");
            }}
          >
            <div className="sm:col-span-2">
              <Feld id="re-name" label="Gruppe bzw. Verein" fehler={fehler ?? undefined}>
                <Input value={e.name} maxLength={160} onChange={(x) => setE({ ...e, name: x.target.value })} />
              </Feld>
            </div>
            <div className="sm:col-span-2">
              <Feld id="re-person" label="Ansprechperson" optional hinweis="z. B. Kassenwart:in">
                <Input value={e.ansprechperson} maxLength={120} onChange={(x) => setE({ ...e, ansprechperson: x.target.value })} />
              </Feld>
            </div>
            <div className="sm:col-span-2">
              <Feld id="re-strasse" label="Straße und Hausnummer">
                <Input value={e.adresse.strasse} maxLength={120} onChange={(x) => setAdresse("strasse", x.target.value)} />
              </Feld>
            </div>
            <div className="sm:col-span-2">
              <Feld id="re-zusatz" label="Adresszusatz" optional>
                <Input value={e.adresse.zusatz} maxLength={120} onChange={(x) => setAdresse("zusatz", x.target.value)} />
              </Feld>
            </div>
            <Feld id="re-plz" label="PLZ">
              <Input value={e.adresse.plz} inputMode="numeric" onChange={(x) => setAdresse("plz", x.target.value.replace(/\D/g, "").slice(0, 5))} />
            </Feld>
            <Feld id="re-ort" label="Ort">
              <Input value={e.adresse.ort} maxLength={80} onChange={(x) => setAdresse("ort", x.target.value)} />
            </Feld>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button type="submit" variant="secondary">Rechnungsempfänger speichern</Button>
              {aktion.rechnungsempfaenger && (
                <Button type="button" variant="ghost" onClick={() => patch({ rechnungsempfaenger: null }, "Rechnung geht wieder an Gruppe, Kontaktperson und Lieferadresse.")}>
                  Zurücksetzen
                </Button>
              )}
            </div>
          </form>
        </details>
      )}
    </div>
  );
}
