// Paket 14: Start-Assistent (Checkliste), Textvorlagen, Bestellzettel und QR-Code zum Sammel-Link.
import jsQR from "jsqr";
import { describe, expect, it } from "vitest";
import { KATALOG, PRODUKTE } from "@/data/produkte";
import { START_SCHRITTE } from "@/data/types";
import { auswahlListe } from "@/components/ProduktAuswahl";
import { qrMatrix } from "@/lib/qr";
import { startAssistentZeigen, startCheckliste } from "@/lib/startAssistent";
import { datum } from "@/lib/utils";
import { anteilSchnitt, anteilSchnittText, anteilText, briefText, bestellzettelProdukte, elternbrief, emailVorlage, gruppenLinkUrl, quoteText, whatsappVorlage } from "@/lib/vorlagen";
import { aktion, bestellung } from "../hilfen/daten";

const TAG = 86_400_000;

describe("startCheckliste", () => {
  const leer = aktion({ teilnehmer: [], lieferadresse: null, startHaken: {} });

  it("listet alle Schritte; neue Aktion hat nichts erledigt", () => {
    const c = startCheckliste(leer, []);
    expect(c.schritte.map((s) => s.id)).toEqual([...START_SCHRITTE]);
    expect(c.erledigt).toBe(0);
    expect(c.gesamt).toBe(5);
    expect(c.aenderbar).toBe(false);
    // von Hand abhakbar sind nur Team, Mitmachen-Link und Sammel-Link
    expect(c.schritte.filter((s) => s.abhakbar).map((s) => s.id)).toEqual(["team", "mitmachen", "sammellink"]);
  });

  it("übernimmt gespeicherte Haken, ignoriert Haken für automatische Schritte", () => {
    const c = startCheckliste({ ...leer, startHaken: { team: "2026-10-01T10:00:00.000Z", ersteBestellung: "2026-10-01T10:00:00.000Z" } }, [], true);
    expect(c.schritte.find((s) => s.id === "team")).toMatchObject({ erledigt: true, automatisch: false, abhakbar: true });
    expect(c.schritte.find((s) => s.id === "ersteBestellung")).toMatchObject({ erledigt: false, abhakbar: false });
    expect(c.erledigt).toBe(1);
    expect(c.aenderbar).toBe(true);
  });

  it("hakt Schritte aus den Daten selbst ab – nur mit bestätigten Bestellungen", () => {
    const a = aktion({ lieferadresse: { strasse: "Weg 1", zusatz: "", plz: "70173", ort: "Stuttgart" }, startHaken: {} });
    const unbestaetigt = bestellung([{ produktId: "honig-200-wildbluete", menge: 1 }], { status: "unbestaetigt" });
    let c = startCheckliste(a, [unbestaetigt]);
    expect(c.schritte.filter((s) => s.erledigt).map((s) => s.id)).toEqual(["mitmachen", "lieferadresse"]);

    const haustuer = bestellung([{ produktId: "honig-200-wildbluete", menge: 1 }], { quelle: "haustuer", teilnehmerId: "t_anna" });
    c = startCheckliste(a, [unbestaetigt, haustuer]);
    expect(c.schritte.find((s) => s.id === "ersteBestellung")?.erledigt).toBe(true);
    expect(c.schritte.find((s) => s.id === "sammellink")?.erledigt).toBe(false); // Haustür zählt nicht

    const sammel = bestellung([{ produktId: "honig-200-wildbluete", menge: 1 }], { quelle: "sammellink", teilnehmerId: "t_anna" });
    c = startCheckliste(a, [haustuer, sammel]);
    expect(c.schritte.find((s) => s.id === "sammellink")).toMatchObject({ erledigt: true, automatisch: true, abhakbar: false });
    expect(c.erledigt).toBe(4); // nur „Team informieren“ fehlt
  });

  it("wird angezeigt, solange die Aktion jung ist oder etwas fehlt – nur bis zum Bestellschluss", () => {
    const jetzt = Date.now();
    const jung = aktion({ startDatum: new Date(jetzt - 2 * TAG).toISOString(), endDatum: new Date(jetzt + 19 * TAG).toISOString() });
    const alt = aktion({ startDatum: new Date(jetzt - 10 * TAG).toISOString(), endDatum: new Date(jetzt + 11 * TAG).toISOString() });
    const voll = { schritte: [], erledigt: 5, gesamt: 5, aenderbar: true };
    const offen = { ...voll, erledigt: 3 };
    expect(startAssistentZeigen(jung, voll, jetzt)).toBe(true);
    expect(startAssistentZeigen(alt, offen, jetzt)).toBe(true);
    expect(startAssistentZeigen(alt, voll, jetzt)).toBe(false);
    // vor dem Start (Vorbereitung) ebenfalls
    expect(startAssistentZeigen(aktion({ startDatum: new Date(jetzt + TAG).toISOString(), endDatum: new Date(jetzt + 22 * TAG).toISOString() }), voll, jetzt)).toBe(true);
    // nach Bestellschluss oder storniert nie
    expect(startAssistentZeigen(aktion({ startDatum: new Date(jetzt - 22 * TAG).toISOString(), endDatum: new Date(jetzt - TAG).toISOString() }), offen, jetzt)).toBe(false);
    expect(startAssistentZeigen({ ...jung, status: "storniert" }, offen, jetzt)).toBe(false);
  });
});

describe("Textvorlagen", () => {
  const a = aktion({ gruppenname: "TSV Testhausen", projekt: "Neue Trikots", zielbetrag: 800, typ: "schulklasse" });
  const url = gruppenLinkUrl("https://sparschwabe.de/", a.code);

  it("Gruppen-Link ist absolut und zeigt auf /mitmachen/CODE", () => {
    expect(url).toBe("https://sparschwabe.de/mitmachen/TEST01");
  });

  it("setzen Gruppenname, Projekt, Ziel, Bestellschluss und Link ein", () => {
    const mail = emailVorlage(a, url);
    const texte = [whatsappVorlage(a, url), `${mail.betreff}\n${mail.text}`, briefText(elternbrief(a, url), url)];
    for (const t of texte) {
      expect(t).toContain("TSV Testhausen");
      expect(t).toContain("Neue Trikots");
      expect(t).toContain(datum(a.endDatum));
      expect(t).toContain(url);
      expect(t).toMatch(/bar/);
    }
    expect(texte[0]).toMatch(/800\s€/);
    expect(texte[1]).toMatch(/800\s€/);
    expect(texte[2]).toMatch(/800\s€/);
  });

  it("Elternbrief: Anrede passend zur Gruppe, Gruß mit Kontaktperson", () => {
    expect(elternbrief(a, url).anrede).toBe("Liebe Eltern, liebe Familien,");
    expect(elternbrief({ ...a, typ: "verein" }, url).anrede).toBe("Liebe Mitglieder, liebe Familien,");
    expect(elternbrief(a, url).gruss).toEqual(["Viele Grüße", "Kim K.", "für TSV Testhausen"]);
  });

  it("Gruppenanteil aus dem Sortiment", () => {
    const werte = KATALOG.map((p) => p.gruppenanteil);
    expect(anteilText()).toContain(String(Math.min(...werte)));
    expect(anteilText([{ ...KATALOG[0], gruppenanteil: 5 }])).toMatch(/^5\s€$/);
  });

  it("Durchschnittsanteil: Mittel der Anteile und des Anteils am Preis, ohne Produkte null", () => {
    const x = { ...KATALOG[0], vk: 10, gruppenanteil: 2 };
    const y = { ...KATALOG[0], vk: 10, gruppenanteil: 4 };
    expect(anteilSchnitt([x, y]).betrag).toBeCloseTo(3);
    expect(anteilSchnitt([x, y]).quote).toBeCloseTo(0.3);
    expect(anteilSchnitt([])).toEqual({ betrag: 0, quote: 0 });
    expect(anteilSchnittText([x, y])).toMatch(/^im Schnitt rund 3,00\s€, etwa 30 % des Verkaufspreises$/);
  });

  it("Anteil am Preis in Worten", () => {
    expect(quoteText(0.25)).toBe("ein Viertel");
    expect(quoteText(0.238)).toBe("ein Viertel");
    expect(quoteText(0.34)).toBe("ein Drittel");
    expect(quoteText(0.29)).toBe("29 %");
  });
});

describe("Bestellzettel", () => {
  it("enthält automatisch jedes Produkt mit imKatalog außer nurKontaktperson – in der Reihenfolge der Haustür-Erfassung", () => {
    const zettel = bestellzettelProdukte();
    expect(zettel.map((p) => p.id)).toEqual(PRODUKTE.filter((p) => p.imKatalog !== false && !p.nurKontaktperson).map((p) => p.id));
    expect(zettel.map((p) => p.id)).toEqual(auswahlListe(undefined, true).map((p) => p.id));
    expect(auswahlListe(undefined, false).slice(0, zettel.length).map((p) => p.id)).toEqual(zettel.map((p) => p.id)); // gleiche Nummern im Dashboard
    expect(zettel.map((p) => p.nr)).toEqual(zettel.map((_, i) => i + 1));
  });

  it("lässt Produkte außerhalb des Katalogs weg und zeigt Preis und Grundpreis", () => {
    const ausgelaufen = { ...PRODUKTE[1], id: "alt", imKatalog: false };
    const liste = bestellzettelProdukte([...KATALOG, ausgelaufen].filter((p) => p.imKatalog !== false));
    expect(liste.some((p) => p.id === "alt")).toBe(false);
    const honig = bestellzettelProdukte().find((p) => p.id === "honig-200-wildbluete")!;
    expect(honig.preis).toBe(PRODUKTE.find((p) => p.id === "honig-200-wildbluete")!.vk);
    expect(honig.grundpreis).toMatch(/€ \/ kg/);
  });
});

describe("QR-Code", () => {
  // Matrix in ein Graustufenbild (RGBA) mit Ruhezone umrechnen und mit jsQR wieder lesen
  function lesen(text: string): string | undefined {
    const m = qrMatrix(text);
    const zelle = 4;
    const rand = 4;
    const n = (m.length + 2 * rand) * zelle;
    const pixel = new Uint8ClampedArray(n * n * 4).fill(255);
    m.forEach((zeile, r) =>
      zeile.forEach((dunkel, c) => {
        if (!dunkel) return;
        for (let y = 0; y < zelle; y++)
          for (let x = 0; x < zelle; x++) {
            const i = (((r + rand) * zelle + y) * n + (c + rand) * zelle + x) * 4;
            pixel[i] = pixel[i + 1] = pixel[i + 2] = 0;
          }
      }),
    );
    return jsQR(pixel, n, n)?.data;
  }

  it("führt auf den Gruppen-Link der Aktion", () => {
    const url = gruppenLinkUrl("https://sparschwabe.de", "TSV7K2");
    expect(lesen(url)).toBe("https://sparschwabe.de/mitmachen/TSV7K2");
    expect(lesen(gruppenLinkUrl("http://localhost:3000", "abc123"))).toBe("http://localhost:3000/mitmachen/ABC123");
  });
});
