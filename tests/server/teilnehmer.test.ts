// Datenbankregeln für Teilnehmende: eindeutiger Name je Aktion und Höchstzahl, auch bei gleichzeitigen Anmeldungen.
import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { db } from "@/server/db";
import { aktionAnlegen, ladeAktion, teilnehmerEintragen, type NeueAktionDaten } from "@/server/repo";
import { teilnehmer } from "@/server/schema";
import { TAG_MS } from "../hilfen/daten";

vi.mock("@/server/db", () => import("../hilfen/testDb"));

beforeAll(() => {
  vi.stubEnv("DEMO_DATEN", "false");
});

const neueAktion = (): NeueAktionDaten => ({
  gruppenname: "TSV Gleichzeitig",
  typ: "verein",
  plz: "70173",
  projekt: "Neue Bälle",
  zielbetrag: 500,
  teilnehmerGeplant: 20,
  startDatum: new Date(Date.now() - TAG_MS),
  kontakt: { name: "Kim K.", email: "kim@example.org", telefon: "0711 123456" },
  volljaehrigBestaetigtAm: new Date(),
  schulleitungBestaetigtAm: null,
});

describe("teilnehmerEintragen", () => {
  it("zwei gleichzeitige Anmeldungen mit gleichem Namen erzeugen nur einen Teilnehmer", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const [a, b] = await Promise.all([teilnehmerEintragen(aktion.code, "Lena H."), teilnehmerEintragen(aktion.code, "lena h.")]);

    expect(a.id).toBe(b.id);
    expect((await ladeAktion(aktion.code))!.aktion.teilnehmer).toHaveLength(1);
  });

  it("viele gleichzeitige Anmeldungen überschreiten die Höchstzahl nicht", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const namen = Array.from({ length: 305 }, (_, i) => `Person ${i}`);
    const ergebnisse = await Promise.allSettled(namen.map((n) => teilnehmerEintragen(aktion.code, n)));

    expect(ergebnisse.filter((e) => e.status === "fulfilled")).toHaveLength(300);
    expect(ergebnisse.filter((e) => e.status === "rejected")).toHaveLength(5);
    expect((await ladeAktion(aktion.code))!.aktion.teilnehmer).toHaveLength(300);
  });

  it("die Datenbank selbst lehnt einen doppelten Namen (andere Schreibweise) ab", async () => {
    const { aktion } = await aktionAnlegen(neueAktion());
    const d = await db();
    await d.insert(teilnehmer).values({ id: "t_eins", schluessel: "s_t_eins", aktionCode: aktion.code, name: "Ben M." });
    await expect(d.insert(teilnehmer).values({ id: "t_zwei", schluessel: "s_t_zwei", aktionCode: aktion.code, name: "BEN M." })).rejects.toThrow();
    // in einer anderen Aktion ist derselbe Name erlaubt
    const { aktion: andere } = await aktionAnlegen(neueAktion());
    await d.insert(teilnehmer).values({ id: "t_drei", schluessel: "s_t_drei", aktionCode: andere.code, name: "Ben M." });
    const [{ n }] = (await d.execute(sql`select count(*)::int as n from teilnehmer where lower(name) = 'ben m.'`)).rows as { n: number }[];
    expect(n).toBe(2);
  });
});
