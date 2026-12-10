// Paket 07: Ein Produkt mit imKatalog: false ist nicht mehr bestellbar,
// bleibt aber in bestehenden Bestellungen lesbar und wird weiter berechnet.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getProdukt, istBestellbar } from "@/data/produkte";
import { aktionKennzahlen, bestellWerte } from "@/lib/berechnungen";
import {
  Ablehnung,
  aktionAnlegen,
  bestellungAendern,
  bestellungBestaetigen,
  bestellungSpeichern,
  bestellungVerwaltenAendern,
  ladeAktion,
  ladeBestellungen,
  type NeueAktionDaten,
} from "@/server/repo";
import { TAG_MS } from "../hilfen/daten";
import { person } from "../hilfen/person";

vi.mock("@/server/db", () => import("../hilfen/testDb"));
vi.mock("@/server/mail", async (original) => ({ ...(await original<typeof import("@/server/mail")>()), sendeMailSicher: vi.fn(async () => "versendet") }));

const AUSGELAUFEN = "kaffee-enzkreis-250-gemahlen";
const besteller = { name: "Opa Kurt", email: "kurt@example.org" };

const neueAktion = (): NeueAktionDaten => ({
  gruppenname: "TSV Sortiment",
  typ: "verein",
  plz: "70173",
  projekt: "Neue Netze",
  zielbetrag: 500,
  teilnehmerGeplant: 10,
  startDatum: new Date(Date.now() - TAG_MS),
  kontakt: { name: "Kim K.", email: "kim@example.org", telefon: "" },
  volljaehrigBestaetigtAm: new Date(),
  schulleitungBestaetigtAm: null,
});

async function ablehnung(p: Promise<unknown>, status: number) {
  const fehler = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(fehler).toBeInstanceOf(Ablehnung);
  expect((fehler as Ablehnung).status).toBe(status);
  return fehler as Ablehnung;
}

let code = "";
let token = "";
let bestellId = "";
let teilnehmerId = "";

beforeAll(async () => {
  vi.stubEnv("DEMO_DATEN", "false");
  // Bestellung entsteht, solange die Schokolade noch im Katalog ist …
  const { aktion } = await aktionAnlegen(neueAktion());
  code = aktion.code;
  teilnehmerId = (await person(code)).id;
  const b = await bestellungSpeichern({
    code,
    teilnehmerId,
    besteller,
    positionen: [{ produktId: AUSGELAUFEN, menge: 2 }, { produktId: "honig-200-wildbluete", menge: 1 }],
    quelle: "sammellink",
  });
  await bestellungBestaetigen(b.zugriffsToken);
  token = b.zugriffsToken;
  bestellId = b.bestellung.id;
  // … danach wird sie aus dem Katalog genommen.
  getProdukt(AUSGELAUFEN)!.imKatalog = false;
});

afterAll(() => {
  getProdukt(AUSGELAUFEN)!.imKatalog = undefined;
});

describe("Produkt außerhalb des Katalogs", () => {
  it("ist nicht mehr bestellbar, wird aber weiter gefunden", async () => {
    expect(istBestellbar(AUSGELAUFEN)).toBe(false);
    expect(getProdukt(AUSGELAUFEN)?.name).toBeTruthy();
    const f = await ablehnung(
      bestellungSpeichern({ code, teilnehmerId, besteller, positionen: [{ produktId: AUSGELAUFEN, menge: 1 }], quelle: "sammellink" }),
      400,
    );
    expect(f.message).toContain("nicht mehr im Sortiment");
  });

  it("alte Bestellungen werden weiter angezeigt und berechnet", async () => {
    const { aktion } = (await ladeAktion(code))!;
    const bestellungen = await ladeBestellungen(code);
    const b = bestellungen.find((x) => x.id === bestellId)!;
    const schoko = getProdukt(AUSGELAUFEN)!;
    const honig = getProdukt("honig-200-wildbluete")!;
    expect(bestellWerte(b).umsatz).toBeCloseTo(2 * schoko.vk + honig.vk, 2);
    const k = aktionKennzahlen(aktion, bestellungen);
    expect(k.proProdukt.find((p) => p.produkt.id === AUSGELAUFEN)?.menge).toBe(2);
    expect(k.gruppenanteil).toBeCloseTo(2 * schoko.gruppenanteil + honig.gruppenanteil, 2);
  });

  it("Bestellende dürfen die Menge behalten oder senken, aber nicht erhöhen", async () => {
    await ablehnung(bestellungAendern(token, [{ produktId: AUSGELAUFEN, menge: 3 }, { produktId: "honig-200-wildbluete", menge: 1 }]), 400);
    const behalten = await bestellungAendern(token, [{ produktId: AUSGELAUFEN, menge: 2 }, { produktId: "honig-200-wildbluete", menge: 4 }]);
    expect(behalten.bestellung.positionen).toContainEqual(expect.objectContaining({ produktId: AUSGELAUFEN, menge: 2 }));
    const gesenkt = await bestellungAendern(token, [{ produktId: AUSGELAUFEN, menge: 1 }, { produktId: "honig-200-wildbluete", menge: 4 }]);
    expect(gesenkt.bestellung.positionen).toContainEqual(expect.objectContaining({ produktId: AUSGELAUFEN, menge: 1 }));
  });

  it("gilt genauso für die Kontaktperson im Dashboard", async () => {
    await ablehnung(bestellungVerwaltenAendern(code, bestellId, { positionen: [{ produktId: AUSGELAUFEN, menge: 2 }], teilnehmerId }), 400);
    const r = await bestellungVerwaltenAendern(code, bestellId, { positionen: [{ produktId: "honig-200-wildbluete", menge: 2 }], teilnehmerId });
    expect(r.bestellung.positionen).toMatchObject([{ produktId: "honig-200-wildbluete", menge: 2 }]);
  });
});
