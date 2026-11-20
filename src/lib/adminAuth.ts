// Schutz für den internen Bereich (Paket 09): persönliche Konten, Anmeldung per E-Mail-Link, Sitzungen in der Datenbank.
// Das Cookie enthält nur einen Zufallsschlüssel; ob er gilt, entscheidet die Tabelle admin_sitzungen
// (src/server/adminKonten.ts). Hier nur, was Middleware, Login und Server gemeinsam brauchen.

export const ADMIN_COOKIE = "admin_sitzung";
export const SITZUNG_STUNDEN = 8;
// „Dieses Gerät merken“: so lange gilt die Sitzung ab der letzten Nutzung (höchstens einmal am Tag verlängert).
export const GERAET_MERKEN_TAGE = 30;
export const ANMELDELINK_MINUTEN = 15;

// 32 Zufallsbytes als base64url. Alles andere (z. B. Cookies aus der Zeit mit gemeinsamem Passwort) ist ungültig.
export const sitzungsFormat = (wert: string | undefined): wert is string => !!wert && /^[A-Za-z0-9_-]{43}$/.test(wert);

export const cookieOptionen = (ablauf: Date) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  expires: ablauf,
});
