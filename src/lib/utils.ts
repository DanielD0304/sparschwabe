import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Eigene Tokens aus globals.css (@theme) bekannt machen: „text-fliess“, „text-lesen“, „text-mini“ sind Schriftgrößen (keine Farben),
// „rounded-card“/„rounded-feld“ sind Radien – sonst würden sie beim Zusammenführen falsch ersetzt.
const twMerge = extendTailwindMerge({
  extend: { theme: { text: ["fliess", "lesen", "mini"], radius: ["card", "feld"] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Deutsche Schreibweise ohne Intl: Intl-Formatierer laden beim Aufbau Sprachdaten – auf dem Handy rund 30 ms
// vor dem ersten Bedienen (Ladezeit Sammel-Link, Paket 17). Ergebnis wie Intl „de-DE“ (Gleichheit: tests/lib/format.test.ts);
// für Sonderfälle (NaN, ∞, sehr große Zahlen, ungültiges Datum) übernimmt Intl.
const NBSP = "\u00a0"; // wie Intl: geschütztes Leerzeichen vor dem Euro-Zeichen
const gruppiert = (ganz: string) => ganz.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const negativ = (n: number) => n < 0 || Object.is(n, -0);
// Ohne Exponentialschreibweise in String(n); alles andere (NaN, ∞, winzig, riesig) formatiert Intl
const normal = (n: number) => Number.isFinite(n) && (n === 0 || (Math.abs(n) >= 1e-6 && Math.abs(n) < 1e15));

// Rundet wie Intl: „halb weg von null“ auf der kürzesten Dezimaldarstellung (1.005 → 1,01, anders als toFixed)
function festkomma(n: number, stellen: number): string {
  const [ganzRoh, bruchRoh = ""] = String(Math.abs(n)).split(".");
  let ziffern = ganzRoh + bruchRoh.slice(0, stellen).padEnd(stellen, "0");
  if (bruchRoh.length > stellen && bruchRoh[stellen] >= "5") ziffern = (BigInt(ziffern) + 1n).toString().padStart(ziffern.length, "0");
  const ganz = ziffern.slice(0, ziffern.length - stellen) || "0";
  const bruch = ziffern.slice(ziffern.length - stellen);
  return `${negativ(n) ? "-" : ""}${gruppiert(ganz)}${stellen ? `,${bruch}` : ""}`;
}

const zwei = (z: number) => String(z).padStart(2, "0");
const intl = {
  euro: (n: number) => new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(n),
  euroGanz: (n: number) => new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n),
  zahl: (n: number) => new Intl.NumberFormat("de-DE").format(n),
  datum: (d: Date) => new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }).format(d),
};

export const euro = (n: number) => (normal(n) ? `${festkomma(n, 2)}${NBSP}€` : intl.euro(n));
export const euroGanz = (n: number) => (normal(n) ? `${festkomma(n, 0)}${NBSP}€` : intl.euroGanz(n));
// Bis zu drei Nachkommastellen, ohne Nullen am Ende
const ohneEndNullen = (t: string) => (t.includes(",") ? t.replace(/0+$/, "").replace(/,$/, "") : t);
export const zahl = (n: number) => (normal(n) ? ohneEndNullen(festkomma(n, 3)) : intl.zahl(n));
export const datum = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? intl.datum(d) : `${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}.${d.getFullYear()}`;
};
export const datumZeit = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return intl.datum(d); // wirft wie Intl („Invalid time value“)
  return `${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}., ${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
};

// Ohne 0/O, 1/I/L – lässt sich am Telefon diktieren.
const CODE_ZEICHEN = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function neuerCode(vorhandene: Set<string>, praefix = ""): string {
  for (;;) {
    let code = praefix.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3);
    while (code.length < 6) code += CODE_ZEICHEN[Math.floor(Math.random() * CODE_ZEICHEN.length)];
    if (!vorhandene.has(code)) return code;
  }
}

export function neueId(praefix: string): string {
  return `${praefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

// Teilnehmernamen (Datensparsamkeit, Minderjährige): nur Vorname und erster Buchstabe des Nachnamens, z. B. „Lena M.“.
// Aus „lena müller“ wird „Lena M.“, aus „Lena“ bleibt „Lena“. null, wenn der Vorname keiner ist (Ziffern, Zeichen, zu lang).
// Gilt beim Eintragen (Server) und für die Vorschau im Formular; öffentliche Seiten kürzen auch ältere, längere Namen damit.
const VORNAME = /^\p{L}[\p{L}\p{M}'’-]{0,29}$/u;

export function kurzName(roh: string): string | null {
  const teile = roh.trim().split(/\s+/).filter(Boolean);
  if (teile.length === 0 || !VORNAME.test(teile[0])) return null;
  const vorname = teile[0].charAt(0).toLocaleUpperCase("de-DE") + teile[0].slice(1);
  if (teile.length === 1) return vorname;
  const initial = teile[teile.length - 1].charAt(0);
  return /\p{L}/u.test(initial) ? `${vorname} ${initial.toLocaleUpperCase("de-DE")}.` : vorname;
}
