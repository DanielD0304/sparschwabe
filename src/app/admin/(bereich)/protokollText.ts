// Lesbarer Text zu Protokolleinträgen – für die Seite „Protokoll“ und die Detailseite einer Aktion.
import { type AdminRolle, type ProtokollEintrag, ROLLE_LABEL } from "@/data/admin";
import { type AktionStatus, NOTIZ_TYP_LABEL, type NotizTyp, ZAHLUNGS_ART_LABEL, type ZahlungsArt } from "@/data/types";
import { ANFRAGE_ART_LABEL, ANFRAGE_STATUS_LABEL, type AnfrageArt, type AnfrageStatus } from "@/lib/anfragen";
import { STATUS_LABEL } from "@/lib/berechnungen";
import { datum, euro } from "@/lib/utils";

// Kurzer, lesbarer Text zu den Details eines Eintrags; Unbekanntes als JSON.
export function detailText(e: ProtokollEintrag): string {
  const d = e.details as Record<string, unknown>;
  const wechsel = (v: unknown, label: (x: unknown) => string = String) => {
    const w = v as { von: unknown; nach: unknown };
    return `${label(w.von)} → ${label(w.nach)}`;
  };
  switch (e.aktion) {
    case "status_geaendert":
      return wechsel(d, (x) => STATUS_LABEL[x as AktionStatus] ?? String(x));
    case "bestellschluss_verlaengert":
      return `${wechsel(d, (x) => datum(String(x)))} (+${d.tage} Tage)`;
    case "liefertermin_gesetzt":
      return wechsel(d, (x) => (x ? datum(`${x}T12:00:00Z`) : "offen"));
    case "ansprechpartner_gesetzt":
      return d.name ? String(d.name) : "niemand";
    case "lieferadresse_gesetzt":
      return d.vorher ? "geändert" : "eingetragen"; // die Adresse selbst steht nicht im Protokoll (Löschkonzept)
    case "rechnungsempfaenger_gesetzt":
      return d.empfaenger ? "abweichender Empfänger" : "Gruppe und Lieferadresse"; // Name und Anschrift nicht im Protokoll (Löschkonzept)
    case "rechnung_erstellt":
    case "rechnung_entwurf_verworfen":
      return typeof d.betrag === "number" ? euro(d.betrag) : "";
    case "rechnung_gestellt":
    case "rechnung_versendet":
      return [d.nummer, typeof d.betrag === "number" ? euro(d.betrag) : null].filter(Boolean).join(" · ");
    case "rechnung_storniert":
      return `${d.nummer} → Storno ${d.stornoNummer}`;
    case "zahlung_vermerkt":
    case "zahlung_geloescht":
      return `${euro(Number(d.betrag))} · ${ZAHLUNGS_ART_LABEL[d.art as ZahlungsArt] ?? d.art} · ${datum(`${d.datum}T12:00:00Z`)}`;
    case "praemie_ausgezahlt":
      return `${euro(Number(d.betrag))} · ${ZAHLUNGS_ART_LABEL[d.art as ZahlungsArt] ?? d.art} · ${datum(`${d.datum}T12:00:00Z`)}`;
    case "praemie_auszahlung_zurueckgenommen":
      return euro(Number(d.betrag));
    case "anfrage_bearbeitet": {
      const teile = [ANFRAGE_ART_LABEL[d.art as AnfrageArt] ?? String(d.art ?? "")];
      if (d.status) teile.push(wechsel(d.status, (x) => ANFRAGE_STATUS_LABEL[x as AnfrageStatus] ?? String(x)));
      if ("wiedervorlage" in d) teile.push(d.wiedervorlage ? `Wiedervorlage ${datum(`${d.wiedervorlage}T12:00:00Z`)}` : "Wiedervorlage entfernt");
      if (d.notiz) teile.push("Notiz geändert");
      return teile.join(" · ");
    }
    case "notiz_angelegt":
      return NOTIZ_TYP_LABEL[d.typ as NotizTyp] ?? String(d.typ ?? "");
    case "nutzer_angelegt":
      return `${d.name} (${ROLLE_LABEL[d.rolle as AdminRolle] ?? d.rolle})`;
    case "nutzer_geaendert": {
      const teile = [String(d.name)];
      if (d.rolle) teile.push(`Rolle ${wechsel(d.rolle, (x) => ROLLE_LABEL[x as AdminRolle] ?? String(x))}`);
      if (d.aktiv) teile.push((d.aktiv as { nach: boolean }).nach ? "aktiviert" : "deaktiviert");
      if (typeof d.name === "object" && d.name) teile[0] = `Name ${wechsel(d.name)}`;
      return teile.join(" · ");
    }
    case "kampagne_gespeichert":
    case "kampagne_geloescht":
      return String(d.name ?? "");
    case "kampagne_umgeschaltet":
      return `${d.name} ${d.aktiv ? "aktiviert" : "pausiert"}`;
    case "sitzungen_beendet":
      return `${d.beendet} Sitzung(en)`;
    case "bestellungen_aufgeraeumt":
      return `${d.geloescht} gelöscht`;
    case "angemeldet":
    case "demo_zurueckgesetzt":
      return "";
    default:
      return Object.keys(d).length ? Object.entries(d).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join(", ") : "";
  }
}
