import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const EURO = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const EURO_GANZ = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const ZAHL = new Intl.NumberFormat("de-DE");
const DATUM = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
const DATUM_ZEIT = new Intl.DateTimeFormat("de-DE", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export const euro = (n: number) => EURO.format(n);
export const euroGanz = (n: number) => EURO_GANZ.format(n);
export const zahl = (n: number) => ZAHL.format(n);
export const datum = (iso: string) => DATUM.format(new Date(iso));
export const datumZeit = (iso: string) => DATUM_ZEIT.format(new Date(iso));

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
