// Schutz für den internen Bereich: signiertes Session-Cookie (HMAC-SHA256).
// Läuft mit Web Crypto, damit es sowohl in der Middleware als auch in Route-Handlern funktioniert.

export const ADMIN_COOKIE = "admin_sitzung";
export const SITZUNG_STUNDEN = 8;

function geheimnis(): string | null {
  // ADMIN_SECRET ist optional; ohne wird das Passwort selbst als Schlüssel genutzt.
  const s = process.env.ADMIN_SECRET || process.env.ADMIN_PASSWORT;
  return s && s.length >= 8 ? s : null;
}

export function adminKonfiguriert(): boolean {
  return !!process.env.ADMIN_PASSWORT && process.env.ADMIN_PASSWORT.length >= 8;
}

async function hmac(text: string, schluessel: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(schluessel), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(text));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

function gleich(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function erzeugeSitzung(): Promise<{ wert: string; ablauf: Date } | null> {
  const s = geheimnis();
  if (!s) return null;
  const ablauf = new Date(Date.now() + SITZUNG_STUNDEN * 3_600_000);
  const nutzlast = String(ablauf.getTime());
  return { wert: `${nutzlast}.${await hmac(nutzlast, s)}`, ablauf };
}

export async function sitzungGueltig(wert: string | undefined): Promise<boolean> {
  const s = geheimnis();
  if (!s || !wert) return false;
  const [nutzlast, sig] = wert.split(".");
  if (!nutzlast || !sig || !/^\d+$/.test(nutzlast)) return false;
  if (Number(nutzlast) < Date.now()) return false;
  return gleich(sig, await hmac(nutzlast, s));
}

// Vergleicht über HMAC-Digests, damit die Laufzeit nicht von der Passwortlänge abhängt.
export async function passwortKorrekt(eingabe: string): Promise<boolean> {
  const soll = process.env.ADMIN_PASSWORT;
  if (!soll || soll.length < 8) return false;
  const schluessel = "passwortvergleich";
  return gleich(await hmac(eingabe, schluessel), await hmac(soll, schluessel));
}
