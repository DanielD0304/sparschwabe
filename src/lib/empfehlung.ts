// Regeln des Empfehlungsprogramms (Werbeprämie) – geteilt zwischen Server und Client, ohne Datenbank.
import type { Aktion, AktionTyp } from "@/data/types";
import { EMPFEHLUNG_MIN_ARTIKEL, EMPFEHLUNG_PRAEMIE, EMPFEHLUNG_TYPEN } from "./brand";

// Empfehlungscodes: „E-“ und sechs Zeichen ohne verwechselbare Buchstaben/Ziffern, z. B. „E-K7M2QX“.
export const EMPFEHLUNG_CODE = /^E-[A-HJ-NP-Z2-9]{6}$/;
export const codeNormalisieren = (roh: unknown) => (typeof roh === "string" ? roh.trim().toUpperCase().replace(/^E(?!-)/, "E-") : "");

export const empfehlungGilt = (typ: AktionTyp | "") => !!typ && EMPFEHLUNG_TYPEN.includes(typ);

// Warum es für eine abgeschlossene Aktion keine Prämie gibt – null heißt: Prämie entsteht.
export function praemieHindernis(
  aktion: Pick<Aktion, "typ" | "kontakt" | "werbendeId">,
  werbende: { email: string; anonymisiertAm: string | null } | null,
  artikel: number,
): string | null {
  if (!aktion.werbendeId || !werbende) return "ohne Empfehlung";
  if (werbende.anonymisiertAm || !werbende.email) return "werbende Person gelöscht";
  if (!empfehlungGilt(aktion.typ)) return "Gruppentyp nicht im Programm";
  if (werbende.email.trim().toLowerCase() === aktion.kontakt.email.trim().toLowerCase()) return "Selbstempfehlung";
  if (artikel < EMPFEHLUNG_MIN_ARTIKEL) return `weniger als ${EMPFEHLUNG_MIN_ARTIKEL} Artikel`;
  return null;
}

export const praemieBetrag = () => EMPFEHLUNG_PRAEMIE;
