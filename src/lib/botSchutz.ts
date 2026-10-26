// Bot-Schutz für die öffentlichen Formulare, ohne Dienste Dritter:
// 1. Honigtopf – ein für Menschen unsichtbares Feld. Ist es ausgefüllt, war es ein Bot: Der Server tut so,
//    als wäre alles geklappt, speichert aber nichts.
// 2. Mindest-Ausfüllzeit – der Browser misst, wie lange das Formular offen war (dauerMs). Ist das unrealistisch
//    kurz oder fehlt die Angabe, lehnt der Server mit einer verständlichen Meldung ab; Menschen senden einfach erneut.
// Geteilt zwischen Server (src/server/http.ts) und Client (src/components/BotSchutz.tsx).

export const HONIGTOPF = "webseite";
export const DAUER = "dauerMs";

// Mindestzeit in Millisekunden zwischen Öffnen der Seite und Absenden.
export const MINDEST_DAUER = {
  kontakt: 3000,
  aktion: 5000, // mehrstufiges Formular
  mitmachen: 1500, // nur ein Name
  sammellink: 3000,
  verwaltungslink: 2000, // Aktionscode und E-Mail
  empfehlen: 3000, // Anmeldung als werbende Person
  rueckruf: 2500, // Name und Telefon
  musterpaket: 4000, // mit Versandadresse
  partner: 4000, // Hersteller & Partner
  anmelden: 1500, // Aktionscode und Passwort (Passwortmanager füllen schnell aus)
} as const;

export type BotFormular = keyof typeof MINDEST_DAUER;
