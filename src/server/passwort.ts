// Passwort der Kontaktperson (Anmeldung mit Aktionscode). Gespeichert wird nur ein scrypt-Hash mit eigenem Salz:
// „scrypt$<N>$<Salz base64url>$<Hash base64url>“. Node bringt scrypt mit – keine zusätzliche Abhängigkeit.
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export const PASSWORT_MIN = 8;
const N = 16384;
const LAENGE = 32;

const ableiten = (passwort: string, salz: Buffer, n: number) =>
  new Promise<Buffer>((ok, fehler) => scrypt(passwort.normalize("NFC"), salz, LAENGE, { N: n, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? fehler(e) : ok(k))));

export async function passwortHashen(passwort: string): Promise<string> {
  const salz = randomBytes(16);
  const hash = await ableiten(passwort, salz, N);
  return `scrypt$${N}$${salz.toString("base64url")}$${hash.toString("base64url")}`;
}

export async function passwortPruefen(passwort: string, gespeichert: string | null | undefined): Promise<boolean> {
  const [art, n, salz, hash] = (gespeichert ?? "").split("$");
  if (art !== "scrypt" || !n || !salz || !hash) {
    // Gleich viel Rechenzeit wie ein echter Vergleich: verrät nicht, ob es für den Code ein Passwort gibt
    await ableiten(passwort, randomBytes(16), N);
    return false;
  }
  const soll = Buffer.from(hash, "base64url");
  const ist = await ableiten(passwort, Buffer.from(salz, "base64url"), Number(n));
  return ist.length === soll.length && timingSafeEqual(ist, soll);
}

// Zu schwache Passwörter abweisen – null heißt: in Ordnung.
export function passwortFehler(passwort: string): string | null {
  if (passwort.length < PASSWORT_MIN) return `Bitte mindestens ${PASSWORT_MIN} Zeichen.`;
  if (passwort.length > 200) return "Das Passwort ist zu lang.";
  if (/^(.)\1+$/.test(passwort) || /^(12345678|passwort|password)/i.test(passwort)) return "Dieses Passwort ist zu leicht zu erraten.";
  return null;
}
