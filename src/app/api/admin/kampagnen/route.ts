// Kampagne anlegen oder ändern (Kampagnenweg-Editor im Admin). Rolle admin.
import { SPUREN, type Kampagne } from "@/data/types";
import { protokollieren } from "@/server/adminKonten";
import { adminPruefen, jsonBody, ok, sicher, text } from "@/server/http";
import { Ablehnung, kampagneSpeichern } from "@/server/repo";

export const runtime = "nodejs";

const zahl = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : NaN);
const belohnung = (v: unknown) => {
  const b = (v ?? {}) as Record<string, unknown>;
  const r = { titel: text(b.titel, 160), kosten: zahl(b.kosten), bonusKasse: zahl(b.bonusKasse) };
  if (r.titel.length < 2 || !(r.kosten >= 0) || !(r.bonusKasse >= 0)) throw new Ablehnung(400, "Jede Belohnung braucht einen Titel und Beträge ≥ 0.");
  return r;
};

export async function POST(req: Request) {
  return sicher(async () => {
    const nutzer = await adminPruefen("admin");
    const b = await jsonBody(req);
    const stufenRoh = Array.isArray(b.stufen) ? b.stufen.slice(0, 30) : [];
    const stufen = stufenRoh.map((s: Record<string, unknown>) => {
      const o = (s.optionen ?? {}) as Record<string, unknown>;
      return {
        abArtikeln: zahl(s.abArtikeln),
        optionen: Object.fromEntries(SPUREN.map((sp) => [sp, belohnung(o[sp])])) as Kampagne["stufen"][number]["optionen"],
      };
    });
    const zielRoh = (b.ziel ?? {}) as Record<string, unknown>;
    const ziel = { abArtikeln: zahl(zielRoh.abArtikeln), ...belohnung(zielRoh) };
    const top = b.topVerkaeufer as Record<string, unknown> | null;

    const k = {
      id: text(b.id, 60) || undefined,
      name: text(b.name, 120),
      beschreibung: text(b.beschreibung, 600),
      start: text(b.start, 40),
      ende: text(b.ende, 40),
      aktiv: b.aktiv !== false,
      stufen: stufen.sort((x: { abArtikeln: number }, y: { abArtikeln: number }) => x.abArtikeln - y.abArtikeln),
      ziel,
      margeProArtikel: zahl(b.margeProArtikel),
      budgetAnteil: zahl(b.budgetAnteil),
      topVerkaeufer: top ? { betrag: zahl(top.betrag), beschreibung: text(top.beschreibung, 160) } : null,
    };
    const schwellen = k.stufen.map((s: { abArtikeln: number }) => s.abArtikeln);
    if (k.name.length < 3) throw new Ablehnung(400, "Bitte einen Namen angeben.");
    if (Number.isNaN(Date.parse(k.start)) || Number.isNaN(Date.parse(k.ende)) || k.ende < k.start) throw new Ablehnung(400, "Ungültiger Zeitraum.");
    if (!schwellen.length || schwellen.some((n: number) => !Number.isInteger(n) || n < 1) || new Set(schwellen).size !== schwellen.length) throw new Ablehnung(400, "Ungültige Stufen.");
    if (!Number.isInteger(ziel.abArtikeln) || ziel.abArtikeln <= Math.max(...schwellen)) throw new Ablehnung(400, "Das Ziel muss über der höchsten Stufe liegen.");
    if (!(k.margeProArtikel >= 0) || !(k.budgetAnteil >= 0 && k.budgetAnteil <= 1)) throw new Ablehnung(400, "Ungültige Budgetangaben.");
    if (k.topVerkaeufer && (!(k.topVerkaeufer.betrag > 0) || k.topVerkaeufer.beschreibung.length < 3)) throw new Ablehnung(400, "Platz-1-Extra unvollständig.");

    const kampagne = await kampagneSpeichern(k);
    await protokollieren(nutzer, "kampagne_gespeichert", { datensatz: kampagne.id, details: { name: kampagne.name, neu: !k.id } });
    return ok({ kampagne });
  });
}
