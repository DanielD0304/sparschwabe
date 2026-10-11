// Ersatz für next/headers in Tests: ein Cookie-Speicher für die Admin-Sitzung.
// Einbinden mit: vi.mock("next/headers", () => import("../hilfen/adminSitzung"));
// alsNutzer("team") legt ein echtes Konto mit Sitzung in der Test-Datenbank an und setzt das Cookie.
import type { AdminRolle } from "@/data/admin";
import { ADMIN_COOKIE } from "@/lib/adminAuth";
import { nutzerAnlegen, sitzungErzeugen } from "@/server/adminKonten";

let sitzung: string | undefined;

export const sitzungSetzen = (wert: string | undefined) => {
  sitzung = wert;
};

export async function cookies() {
  return { get: (name: string) => (name === ADMIN_COOKIE && sitzung ? { name, value: sitzung } : undefined) };
}

// Anfrage-Kopfzeilen (sicher() liest daraus die Anfrage-ID) – in Tests leer.
export async function headers() {
  return new Headers();
}

let nr = 0;

export async function alsNutzer(rolle: AdminRolle, name = `Test ${rolle} ${++nr}`) {
  const nutzer = await nutzerAnlegen({ name, email: `${rolle}${++nr}@team.example.org`, rolle });
  const { wert } = await sitzungErzeugen(nutzer.id);
  sitzungSetzen(wert);
  return { nutzer, sitzung: wert };
}
