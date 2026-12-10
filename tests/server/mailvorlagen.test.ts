// TE-08: alle Mailvorlagen nutzen das gemeinsame Layout (Rahmen, Kopf, Fuß mit Impressum/Datenschutz), maskieren
// Eingaben im HTML und haben eine Textfassung mit denselben Links.
import { describe, expect, it } from "vitest";
import type { Kontaktanfrage } from "@/data/types";
import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/seo";
import * as vorlagen from "@/server/mailvorlagen";
import { hinweisEinfuegen, type Mail, mailInhalt } from "@/server/mailLayout";
import { aktion, bestellung } from "../hilfen/daten";

const BOESE = `<script>alert("x")</script>`;
const a = aktion({ gruppenname: `Abi ${BOESE}`, kontakt: { name: `Kim ${BOESE}`, email: "kim@example.org", telefon: "0711 1" }, liefertermin: "2026-11-20" });
const b = bestellung([{ produktId: "honig-200-wildbluete", menge: 2 }], { besteller: { name: `Oma ${BOESE}`, email: "erna@example.org" }, teilnehmerId: "t_ben" });
const anfrage: Kontaktanfrage = {
  id: "k_1", art: "partner", name: `Hanna ${BOESE}`, email: "hanna@example.org", gruppe: "", nachricht: `Honig ${BOESE}`,
  daten: { firma: "Imkerei", angebot: "produkt", kategorie: "Küche", pflichtangaben: "ja" },
  datum: new Date().toISOString(), status: "neu", wiedervorlage: null, notiz: "", bearbeitetAm: null, bearbeitetVonName: null,
};
const ansprech = { name: "Tom Team", telefon: "0711 999", email: "tom@team.example.org" };
const pdf = { dateiname: "r.pdf", inhalt: new Uint8Array([1]) };

// Jede exportierte Vorlage einmal – kommt eine neue dazu, muss sie hier ergänzt werden (siehe Test unten).
const ALLE: Record<string, () => Mail> = {
  bestellMail: () => vorlagen.bestellMail(a, b),
  bestaetigungsMail: () => vorlagen.bestaetigungsMail(a, b, "tok_bestaetigen_123456789"),
  bestellungGeaendertMail: () => vorlagen.bestellungGeaendertMail(a, b, "tok_bestaetigen_123456789"),
  bestellAenderungTeamMail: () => vorlagen.bestellAenderungTeamMail(a, b, [{ produktId: "honig-200-wildbluete", menge: 1 }], "geaendert", "kontaktperson"),
  aktionAngelegtMail: () => vorlagen.aktionAngelegtMail(a, "verwaltung123"),
  lieferadresseErinnerungMail: () => vorlagen.lieferadresseErinnerungMail(a, "verwaltung123"),
  verwaltungslinkMail: () => vorlagen.verwaltungslinkMail(a, "verwaltung123"),
  neueAktionTeamMail: () => vorlagen.neueAktionTeamMail(a),
  adminAnmeldeMail: () => vorlagen.adminAnmeldeMail({ name: `Tina ${BOESE}`, email: "tina@team.example.org" }, "schluessel"),
  testMail: () => vorlagen.testMail("tina@team.example.org"),
  kontaktMail: () => vorlagen.kontaktMail({ name: `Kim ${BOESE}`, email: "kim@example.org", gruppe: "", nachricht: `Frage ${BOESE}` }),
  anfrageTeamMail: () => vorlagen.anfrageTeamMail(anfrage),
  aktionAblaufMail: () => vorlagen.aktionAblaufMail(a, "verwaltung123", { art: "liefertermin", vorher: null }, ansprech),
  rechnungMail: () => vorlagen.rechnungMail(a, "verwaltung123", { art: "rechnung", nummer: "SW-2026-0001", betrag: 120, faelligAm: "2026-12-01", bank: { inhaber: BRAND, iban: "DE00123456781234567890" } }, pdf, ansprech),
  werbendeAnmeldungMail: () => vorlagen.werbendeAnmeldungMail({ name: `Wera ${BOESE}`, email: "wera@example.org", code: "E-ABCDEF" }, "status_token_1234567890"),
  praemieVerdientMail: () => vorlagen.praemieVerdientMail(a, { betrag: 50, werbende: { name: "Wera", email: "wera@example.org", statusToken: "status_token_1234567890" } }),
  praemieTeamMail: () => vorlagen.praemieTeamMail(a, { betrag: 50, werbende: { name: "Wera", email: "wera@example.org" } }),
};

describe("Mailvorlagen im gemeinsamen Layout", () => {
  it("deckt alle exportierten Vorlagen ab", () => {
    const funktionen = Object.entries(vorlagen).filter(([, v]) => typeof v === "function").map(([k]) => k).sort();
    expect(funktionen).toEqual(Object.keys(ALLE).sort());
  });

  it.each(Object.entries(ALLE))("%s: Rahmen, Fuß, Textfassung und maskierte Eingaben", (_, bauen) => {
    const m = bauen();
    expect(m.betreff.length).toBeGreaterThan(5);
    expect(m.html).toMatch(/^<!doctype html>/);
    expect(m.html).toContain('lang="de"');
    expect(m.html).toContain(`>${BRAND}</td>`); // Kopf
    expect(m.html).toContain(`${SITE_URL}/impressum`);
    expect(m.html).toContain(`${SITE_URL}/datenschutz`);
    expect(m.text).toContain(`--\n${BRAND} · ${SITE_URL}`);
    expect(m.html).not.toContain("<script>");
    // Jeder Link der Textfassung steht auch im HTML (maskiert)
    for (const url of m.text.match(/https?:\/\/\S+/g) ?? []) expect(m.html).toContain(url.replace(/&/g, "&amp;"));
  });

  it("Kontaktperson: Anrede, Knopf mit Ersatz-Link und Ansprechperson", () => {
    const m = ALLE.aktionAblaufMail();
    expect(m.text).toMatch(/^Hallo Kim /);
    expect(m.text).toContain("Tom Team, Tel. 0711 999");
    const angelegt = ALLE.aktionAngelegtMail();
    expect(angelegt.html).toContain("Falls der Knopf nicht geht:");
    expect(angelegt.text).toContain("Viel Erfolg!");
  });

  it("Team-Mails ohne Anrede und Gruß", () => {
    const m = ALLE.bestellMail();
    expect(m.text).not.toMatch(/^Hallo/);
    expect(m.text).toContain("Summe (bar bei Übergabe):");
    expect(m.text.split(`--\n${BRAND}`)[0]).not.toMatch(new RegExp(`\\n${BRAND}\\n*$`));
  });
});

describe("Layout-Bausteine", () => {
  it("Tabelle, Kleingedrucktes und Vorschautext", () => {
    const { text, html } = mailInhalt({
      anrede: "Hallo Kim,",
      vorschau: "Kurz vorab",
      bausteine: [{ tabelle: [{ menge: 2, name: "Honig", summe: 17 }], summen: [{ label: "Summe", betrag: 17, fett: true }] }, { klein: "Fußnote", links: [{ text: "Mehr", href: "https://x.example/" }] }],
    });
    expect(text).toContain("  2× Honig  17,00");
    expect(text).toContain("Summe: 17,00");
    expect(text).toContain("Mehr: https://x.example/");
    expect(html).toContain("Kurz vorab");
    expect(html).toContain("font-weight:bold");
  });

  it("setzt den Staging-Hinweis direkt nach <body>", () => {
    const m = ALLE.testMail();
    const mit = hinweisEinfuegen(m, "Testumgebung");
    expect(mit.text.startsWith("Testumgebung\n\n")).toBe(true);
    expect(mit.html).toMatch(/<body[^>]*><p[^>]*>Testumgebung<\/p>/);
    expect(hinweisEinfuegen({ text: "x", html: "<p>alt</p>" }, "H").html).toMatch(/^<p[^>]*>H<\/p><p>alt<\/p>$/);
  });
});

describe("Bezahlung in bar", () => {
  const rechnung = (iban: string) =>
    vorlagen.rechnungMail(a, "verwaltung123", { art: "rechnung", nummer: "SW-2026-0001", betrag: 120, faelligAm: "2026-12-01", bank: { inhaber: BRAND, iban } }, pdf, ansprech);

  it("ohne IBAN: nur Barzahlung, keine Überweisung", () => {
    const m = rechnung("");
    expect(m.text).toContain("bar an unser Team.");
    expect(m.text).not.toContain("Überweisung");
  });

  it("mit IBAN: Überweisung als zweiter Weg mit Bankdaten", () => {
    const m = rechnung("DE00123456781234567890");
    expect(m.text).toContain("bar an unser Team oder per Überweisung");
    expect(m.text).toContain("IBAN DE00 1234 5678 1234 5678 90");
  });

  it("Mails an Kontaktperson und Werbende nennen nur Barzahlung", () => {
    const texte = [
      vorlagen.aktionAngelegtMail(a, "verwaltung123"),
      vorlagen.aktionAblaufMail(a, "verwaltung123", { art: "geliefert" }, ansprech),
      vorlagen.werbendeAnmeldungMail({ name: "Wera", email: "wera@example.org", code: "E-ABCDEF" }, "status_token_1234567890"),
      vorlagen.praemieVerdientMail(a, { betrag: 50, werbende: { name: "Wera", email: "wera@example.org", statusToken: "status_token_1234567890" } }),
    ].map((m) => m.text);
    for (const t of texte) expect(t).not.toContain("Überweisung");
  });
});
