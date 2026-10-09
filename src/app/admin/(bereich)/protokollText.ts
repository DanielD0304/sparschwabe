// Lesbarer Text zu Protokolleinträgen – für die Seite „Protokoll“ und die Detailseite einer Aktion.
import { type AdminRolle, type ProtokollEintrag, ROLLE_LABEL } from "@/data/admin";
import { type AktionStatus, NOTIZ_TYP_LABEL, type NotizTyp } from "@/data/types";
import { STATUS_LABEL } from "@/lib/berechnungen";
import { datum } from "@/lib/utils";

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
