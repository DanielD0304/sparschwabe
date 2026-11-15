// Paket 08: Betriebsmodus (NEXT_PUBLIC_PROTOTYP=false, DEMO_DATEN=false) – keine Prototyp-Hinweise, keine Demo-Aktionen,
// kein Demo-Reset, keine vorhersehbaren Demo-Tokens. Das ausgelieferte HTML eines echten Builds prüft zusätzlich
// scripts/betriebsmodus-pruefen.mjs (npm run pruefe:betrieb, läuft in der CI).
import { eq } from "drizzle-orm";
import { createElement, type ComponentType, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db } from "@/server/db";
import { aktionen, bestellungen, teilnehmer } from "@/server/schema";
import { alsNutzer } from "../hilfen/adminSitzung";

vi.mock("@/server/db", () => import("../hilfen/testDb"));
vi.mock("next/headers", () => import("../hilfen/adminSitzung"));
// Seiten mit next/navigation (Kopfzeile, Formulare) brauchen außerhalb von Next einen Router
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

// Vor allen Imports setzen: brand.ts liest NEXT_PUBLIC_PROTOTYP beim Laden (wie Next beim Build)
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_PROTOTYP = "false";
});

beforeAll(async () => {
  vi.stubEnv("NEXT_PUBLIC_PROTOTYP", "false");
  vi.stubEnv("DEMO_DATEN", "false");
  await alsNutzer("admin");
});
afterAll(() => {
  vi.unstubAllEnvs();
  delete process.env.NEXT_PUBLIC_PROTOTYP;
});

// Verbotene Wörter im ausgelieferten HTML (außer in den Rechtstexten selbst)
const VERBOTEN = /Prototyp|Platzhalter|Demo|Arbeitstitel|fiktiv/i;

// Fundstellen mit etwas Text drumherum (ohne Tags), damit eine fehlschlagende Prüfung sofort zeigt, wo es steht
function fundstellen(html: string): string[] {
  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  return [...text.matchAll(new RegExp(VERBOTEN.source, "gi"))].map((m) => text.slice(Math.max(0, m.index - 60), m.index + 60));
}

async function seite(modul: string, props: Record<string, unknown> = {}): Promise<string> {
  const { default: Seite } = (await import(modul)) as { default: ComponentType<Record<string, unknown>> };
  // Async Server Components (z. B. Kontakt mit ?art=) vorher auflösen – renderToStaticMarkup kann nicht warten
  if (Seite.constructor.name === "AsyncFunction") {
    const knoten = await (Seite as unknown as (p: Record<string, unknown>) => Promise<ReactElement>)({ searchParams: Promise.resolve({}), ...props });
    return renderToStaticMarkup(knoten);
  }
  return renderToStaticMarkup(createElement(Seite, props));
}

describe("Betriebsmodus: öffentliche Seiten", () => {
  it("PROTOTYP ist aus", async () => {
    const { PROTOTYP } = await import("@/lib/brand");
    expect(PROTOTYP).toBe(false);
  });

  const SEITEN: [string, string][] = [
    ["Startseite", "@/app/(site)/page"],
    ["So funktioniert's", "@/app/(site)/so-funktioniert-es/page"],
    ["FAQ", "@/app/(site)/faq/page"],
    ["Rechner", "@/app/(site)/rechner/page"],
    ["Für Vereine", "@/app/(site)/fuer-vereine/page"],
    ["Für Schulklassen", "@/app/(site)/fuer-schulklassen/page"],
    ["Über uns", "@/app/(site)/ueber-uns/page"],
    ["Kontakt", "@/app/(site)/kontakt/page"],
    ["Für Hersteller & Partner", "@/app/(site)/partner/page"],
    ["Empfehlen", "@/app/(site)/empfehlen/page"],
    ["Produkte", "@/app/(site)/produkte/page"],
    ["Aktion starten", "@/app/(site)/aktion-starten/page"],
    ["Seitenrahmen", "@/app/(site)/layout"],
  ];

  it.each(SEITEN)("%s ohne Prototyp-, Platzhalter- und Demo-Hinweise", async (_, modul) => {
    const html = await seite(modul, { children: null });
    expect(html.length).toBeGreaterThan(200);
    expect(fundstellen(html)).toEqual([]);
  });

  it("Root-Layout ohne Prototyp-Band", async () => {
    const html = await seite("@/app/layout", { children: null });
    expect(fundstellen(html)).toEqual([]);
    expect(html).not.toContain('role="note"');
  });

  it("Startseite verlinkt keine Demo-Aktion", async () => {
    const html = await seite("@/app/(site)/page");
    expect(html).not.toMatch(/href="\/s\/|href="\/aktion\//);
  });

  it("Footer verlinkt alle vier Rechtsseiten", async () => {
    const html = await seite("@/app/(site)/layout", { children: null });
    for (const pfad of ["/impressum", "/datenschutz", "/nutzungsbedingungen", "/hinweise-bestellende"]) expect(html).toContain(`href="${pfad}"`);
  });

  it("Rechtsseiten sind echte Seiten aus src/content/recht", async () => {
    for (const [modul, titel] of [
      ["@/app/(site)/impressum/page", "Impressum"],
      ["@/app/(site)/datenschutz/page", "Datenschutzerklärung"],
      ["@/app/(site)/nutzungsbedingungen/page", "Nutzungsbedingungen für Gruppen"],
      ["@/app/(site)/hinweise-bestellende/page", "Hinweise für Bestellende"],
    ]) {
      const html = await seite(modul);
      expect(html).toContain(titel);
      expect(html).toContain("<h2");
    }
  });
});

describe("Betriebsmodus: Demo-Daten", () => {
  it("legt keine Demo-Aktionen an und die Startseite bekommt keine Beispiele", async () => {
    const d = await db();
    expect(await d.select().from(aktionen)).toEqual([]);
    const { GET } = await import("@/app/api/oeffentlich/route");
    const daten = await (await GET()).json();
    expect(daten.beispiele).toEqual([]);
  });

  it("sperrt den Demo-Reset und meldet den Demo-Modus nicht", async () => {
    const { POST } = await import("@/app/api/admin/demo-reset/route");
    expect((await POST()).status).toBe(403);
    const { GET } = await import("@/app/api/admin/daten/route");
    expect((await (await GET()).json()).demo).toBe(false);
  });

  it("ersetzt vorhersehbare Demo-Schlüssel aus einem früheren Demo-Lauf", async () => {
    const d = await db();
    await d.insert(aktionen).values({
      code: "ALTDEM",
      verwaltungsToken: "demo-altdem",
      gruppenname: "Alte Demo",
      typ: "verein",
      plz: "70173",
      projekt: "Demo",
      zielbetrag: 100,
      status: "laufend",
      startDatum: new Date(),
      endDatum: new Date(Date.now() + 86_400_000),
      kontakt: { name: "Demo", email: "demo@example.org", telefon: "" },
    });
    await d.insert(teilnehmer).values({ id: "ALTDEM-t1", aktionCode: "ALTDEM", name: "Ben M.", schluessel: "vorhersehbar-aus-seed" });
    await d.insert(bestellungen).values({
      id: "ALTDEM-b1",
      aktionCode: "ALTDEM",
      besteller: { name: "X", email: "" },
      positionen: [{ produktId: "honig-200-wildbluete", menge: 1 }],
      quelle: "haustuer",
      status: "bestaetigt",
      zugriffsToken: "demo-altdem-b1",
    });

    const { seedFallsLeer } = await import("@/server/seed");
    await seedFallsLeer(d);

    const [a] = await d.select().from(aktionen).where(eq(aktionen.code, "ALTDEM"));
    const [t] = await d.select().from(teilnehmer).where(eq(teilnehmer.id, "ALTDEM-t1"));
    const [b] = await d.select().from(bestellungen).where(eq(bestellungen.id, "ALTDEM-b1"));
    expect(a.verwaltungsToken).not.toMatch(/^demo-/);
    expect(a.verwaltungsToken.length).toBeGreaterThanOrEqual(20);
    expect(t.schluessel).not.toBe("vorhersehbar-aus-seed");
    expect(b.zugriffsToken).not.toMatch(/^demo-/);
  });
});
