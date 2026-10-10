// Paket 14: Start-Assistent – Haken nur mit gültigem Verwaltungslink, Fortschritt wird gespeichert, Anzeige im Dashboard.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as dashboardGet } from "@/app/api/aktionen/[code]/route";
import { POST as startPost } from "@/app/api/aktionen/[code]/start/route";
import type { DashboardDaten } from "@/data/api";
import { aktionAnlegen, ladeAktion, startHakenSetzen, teilnehmerEintragen, type NeueAktionDaten } from "@/server/repo";
import { alsNutzer, sitzungSetzen } from "../hilfen/adminSitzung";
import { TAG_MS } from "../hilfen/daten";
import { bestellschlussErreichen } from "../hilfen/status";

vi.mock("@/server/db", () => import("../hilfen/testDb"));
vi.mock("@/server/mail", async (original) => ({ ...(await original<typeof import("@/server/mail")>()), sendeMailSicher: vi.fn(async () => "versendet") }));
vi.mock("next/headers", () => import("../hilfen/adminSitzung"));

beforeAll(() => {
  vi.stubEnv("DEMO_DATEN", "false");
});
beforeEach(() => sitzungSetzen(undefined));

let nr = 0;
const neueAktion = (): NeueAktionDaten => ({
  gruppenname: `TSV Start ${++nr}`,
  typ: "verein",
  plz: "70173",
  projekt: "Neue Tore",
  zielbetrag: 500,
  teilnehmerGeplant: 10,
  startDatum: new Date(Date.now() - TAG_MS),
  kontakt: { name: "Kim K.", email: "kim@example.org", telefon: "" },
  volljaehrigBestaetigtAm: new Date(),
  schulleitungBestaetigtAm: null,
});

const ctx = (code: string) => ({ params: Promise.resolve({ code }) });
const haken = (code: string, body: Record<string, unknown>) =>
  startPost(new Request(`http://x/api/aktionen/${code}/start`, { method: "POST", headers: { "x-forwarded-for": "10.0.0.14" }, body: JSON.stringify(body) }), ctx(code));
const dashboard = async (code: string, k?: string) =>
  (await (await dashboardGet(new Request(`http://x/api/aktionen/${code}${k ? `?k=${encodeURIComponent(k)}` : ""}`), ctx(code))).json()) as DashboardDaten;

describe("Start-Assistent", () => {
  it("speichert Haken nur mit gültigem Verwaltungslink", async () => {
    const { aktion, token } = await aktionAnlegen(neueAktion());
    const body = { schritt: "team", erledigt: true };
    expect((await haken(aktion.code, body)).status).toBe(404);
    expect((await haken(aktion.code, { ...body, k: "falsch" })).status).toBe(404);
    await alsNutzer("admin");
    expect((await haken(aktion.code, body)).status).toBe(404); // Admin-Sitzung ersetzt den Link nicht
    sitzungSetzen(undefined);
    const anders = await aktionAnlegen(neueAktion());
    expect((await haken(aktion.code, { ...body, k: anders.token })).status).toBe(404);

    const ok = await haken(aktion.code, { ...body, k: token });
    expect(ok.status).toBe(200);
    expect((await ladeAktion(aktion.code))!.aktion.startHaken?.team).toEqual(expect.any(String));
  });

  it("Fortschritt bleibt gespeichert und lässt sich zurücknehmen; Zeitpunkt bleibt beim erneuten Abhaken", async () => {
    const { aktion, token } = await aktionAnlegen(neueAktion());
    await haken(aktion.code, { k: token, schritt: "sammellink", erledigt: true });
    const erst = (await ladeAktion(aktion.code))!.aktion.startHaken!.sammellink;
    await haken(aktion.code, { k: token, schritt: "sammellink", erledigt: true });
    expect((await ladeAktion(aktion.code))!.aktion.startHaken!.sammellink).toBe(erst);

    const d = await dashboard(aktion.code, token);
    expect(d.start?.schritte.find((s) => s.id === "sammellink")?.erledigt).toBe(true);
    expect(d.start?.aenderbar).toBe(true);

    await haken(aktion.code, { k: token, schritt: "sammellink", erledigt: false });
    expect((await ladeAktion(aktion.code))!.aktion.startHaken).toEqual({});
  });

  it("lehnt ungültige und automatische Schritte ab", async () => {
    const { aktion, token } = await aktionAnlegen(neueAktion());
    expect((await haken(aktion.code, { k: token, schritt: "quatsch", erledigt: true })).status).toBe(400);
    expect((await haken(aktion.code, { k: token, schritt: "team", erledigt: "ja" })).status).toBe(400);
    expect((await haken(aktion.code, { k: token, schritt: "ersteBestellung", erledigt: true })).status).toBe(400);
    expect((await haken(aktion.code, { k: token, schritt: "lieferadresse", erledigt: true })).status).toBe(400);
  });

  it("Dashboard: automatische Schritte aus den Daten, Admin nur lesen, nach Bestellschluss weg", async () => {
    const { aktion, token } = await aktionAnlegen(neueAktion());
    await teilnehmerEintragen(aktion.code, "Anna B.");
    let d = await dashboard(aktion.code, token);
    expect(d.start?.schritte.find((s) => s.id === "mitmachen")).toMatchObject({ erledigt: true, automatisch: true });

    await alsNutzer("admin");
    d = await dashboard(aktion.code);
    expect(d.start?.aenderbar).toBe(false);
    sitzungSetzen(undefined);

    await bestellschlussErreichen(aktion.code);
    d = await dashboard(aktion.code, token);
    expect(d.start).toBeNull();
    await expect(startHakenSetzen(aktion.code, "team", true)).rejects.toMatchObject({ status: 409 });
  });
});
