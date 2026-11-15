import { readdirSync, readFileSync, rmSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

// Paket 17: WCAG 2.1 AA mit axe auf Bestellweg (Sammel-Link, Bestellung bestätigen/ändern), Mitmachen, Anlegen und Dashboard.
// Abnahme: keine schweren Verstöße (axe-Einstufung „serious“ und „critical“). Leichtere Funde werden nur ausgegeben.

type Anlage = { code: string; token: string; schluessel: string; bestellToken: string };
let anlage: Anlage;

const postausgang = () => {
  try {
    return new Set(readdirSync("postausgang"));
  } catch {
    return new Set<string>();
  }
};
// Mails der Test-Aktion wieder entfernen (der Server wird unter Windows hart beendet und räumt selbst nicht auf)
const mailsVorher = postausgang();
test.afterAll(() => {
  for (const datei of postausgang()) if (!mailsVorher.has(datei)) rmSync(`postausgang/${datei}`, { force: true });
});

const SCHWER = new Set(["serious", "critical"]);

async function pruefeAxe(page: Page, wo: string) {
  const ergebnis = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const schwer = ergebnis.violations.filter((v) => SCHWER.has(v.impact ?? ""));
  const leicht = ergebnis.violations.filter((v) => !SCHWER.has(v.impact ?? ""));
  if (leicht.length) console.log(`${wo}: leichtere Hinweise – ${leicht.map((v) => v.id).join(", ")}`);
  const bericht = schwer.map((v) => `${v.id} (${v.impact}): ${v.help}\n    ${v.nodes.map((n) => n.target.join(" ")).slice(0, 5).join("\n    ")}`);
  expect(bericht, `${wo}: schwere axe-Verstöße`).toEqual([]);
}

// Bestätigungslink aus der Mail im postausgang/ (ohne SMTP schreibt der Server jede Mail als .eml dorthin)
function bestellTokenAusMail(vorher: Set<string>): string | null {
  const neu = readdirSync("postausgang").filter((d) => !vorher.has(d) && d.endsWith("_bestellung_bestaetigen.eml"));
  for (const datei of neu) {
    const roh = readFileSync(`postausgang/${datei}`, "utf8").replace(/=\r?\n/g, "");
    const treffer = roh.match(/\/bestellung\/([A-Za-z0-9_-]{16,})/);
    if (treffer) return treffer[1];
  }
  return null;
}

test.beforeAll(async ({ request }) => {
  const senden = async <T>(pfad: string, body: unknown): Promise<T> => {
    const res = await request.post(pfad, { data: body });
    expect(res.ok(), `${pfad}: ${res.status()} ${await res.text()}`).toBeTruthy();
    return res.json();
  };
  const { code, token } = await senden<{ code: string; token: string }>("/api/aktionen", {
    gruppenname: "TSV Barrierefrei",
    typ: "verein",
    plz: "70173",
    projekt: "Neue Trikots",
    zielbetrag: 800,
    teilnehmerGeplant: 12,
    startDatum: new Date().toISOString(),
    kontakt: { name: "Kim Prüfer", email: "kim@example.org", telefon: "0711 123456" },
    volljaehrig: true,
    webseite: "",
    dauerMs: 60_000,
  });
  const { teilnehmer } = await senden<{ teilnehmer: { schluessel: string } }>(`/api/s/${code}/teilnehmer`, { name: "Ben M.", webseite: "", dauerMs: 60_000 });
  const vorher = postausgang();
  await senden(`/api/s/${code}/bestellungen`, {
    teilnehmer: teilnehmer.schluessel,
    name: "Erika Muster",
    email: "erika@example.org",
    positionen: [{ produktId: "honig-200-wildbluete", menge: 2 }],
    webseite: "",
    dauerMs: 60_000,
  });
  let bestellToken: string | null = null;
  for (let i = 0; i < 20 && !bestellToken; i++) {
    bestellToken = bestellTokenAusMail(vorher);
    if (!bestellToken) await new Promise((r) => setTimeout(r, 250));
  }
  expect(bestellToken, "Bestätigungsmail im postausgang/").toBeTruthy();
  anlage = { code, token, schluessel: teilnehmer.schluessel, bestellToken: bestellToken! };
});

test("Sammel-Link: Auswahl, Formular mit Fehlern", async ({ page }) => {
  await page.goto(`/s/${anlage.code}?t=${anlage.schluessel}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("TSV Barrierefrei");
  await pruefeAxe(page, "Sammel-Link Auswahl");

  await page.getByRole("button", { name: /Bio-Honig 200 g, Wildblütenhonig: eins mehr/ }).first().click();
  await page.getByRole("button", { name: "Weiter" }).click();
  await expect(page.getByRole("heading", { name: "Fast geschafft" })).toBeVisible();
  await pruefeAxe(page, "Sammel-Link Formular");

  // Absenden ohne Angaben: Fehlermeldungen hängen per aria-describedby am Feld
  await page.getByRole("button", { name: /bestellen|Bestellung/i }).last().click();
  const name = page.getByLabel("Dein Name");
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toHaveAccessibleDescription(/Namen/);
  await pruefeAxe(page, "Sammel-Link Formularfehler");
});

test("Sammel-Link: Bestellung absenden und Bestätigungsseite", async ({ page }, info) => {
  test.skip(info.project.name !== "handy", "eine Bestellung reicht");
  await page.goto(`/s/${anlage.code}?t=${anlage.schluessel}`);
  await page.getByRole("button", { name: /Guatemala.*: eins mehr/ }).first().click();
  await page.getByRole("button", { name: "Weiter" }).click();
  await page.getByLabel("Dein Name").fill("Max Tester");
  await page.getByLabel("Deine E-Mail").fill("max@example.org");
  await page.waitForTimeout(3_200); // Bot-Schutz: Sammel-Link-Formular frühestens nach 3 Sekunden
  await page.getByRole("button", { name: /bestellen|Bestellung/i }).last().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("noch ein Klick");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await pruefeAxe(page, "Sammel-Link Bestätigung");
});

test("Sammel-Link: Inhalt kommt schon mit dem HTML (ohne Nachladen)", async ({ request }, info) => {
  test.skip(info.project.name !== "desktop", "einmal reicht");
  const html = await (await request.get(`/s/${anlage.code}?t=${anlage.schluessel}`)).text();
  expect(html).toContain("TSV Barrierefrei sammelt für Neue Trikots");
  expect(html).toContain("eins mehr");
  expect(html).toMatch(/<title>TSV Barrierefrei sammelt für Neue Trikots/);
  // ohne persönlichen Link: keine Produktauswahl, nur der Hinweis
  const ohne = await (await request.get(`/s/${anlage.code}`)).text();
  expect(ohne).toContain("Bestellen geht nur über einen persönlichen Bestell-Link");
  expect(ohne).not.toContain("eins mehr");
  const fehlt = await (await request.get("/s/GIBTESNICHT")).text();
  expect(fehlt).toContain("Diesen Bestell-Link gibt es nicht");
});

test("Sammel-Link: per Tastatur bedienbar", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Tastatur nur am Desktop");
  await page.goto(`/s/${anlage.code}?t=${anlage.schluessel}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // Mit Tab bis zum ersten „eins mehr“-Knopf, dann mit Enter auswählen
  let gefunden = false;
  for (let i = 0; i < 40 && !gefunden; i++) {
    await page.keyboard.press("Tab");
    gefunden = await page.evaluate(() => /eins mehr/.test(document.activeElement?.getAttribute("aria-label") ?? ""));
  }
  expect(gefunden, "„eins mehr“ per Tab erreichbar").toBe(true);
  // Fokus ist sichtbar (Umriss aus globals.css)
  const umriss = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
  expect(umriss).not.toBe("none");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Weiter" })).toBeVisible();
});

test("Bestellung bestätigen und ändern", async ({ page }) => {
  await page.goto(`/bestellung/${anlage.bestellToken}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await pruefeAxe(page, "Bestellung bestätigen");
  const bestaetigen = page.getByRole("button", { name: /bestätigen/i });
  if (await bestaetigen.count()) {
    await bestaetigen.first().click();
    await expect(page.getByRole("button", { name: /ändern/i }).first()).toBeVisible();
  }
  await pruefeAxe(page, "Bestellung bestätigt");
});

test("Mitmachen", async ({ page }) => {
  await page.goto(`/mitmachen/${anlage.code}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await pruefeAxe(page, "Mitmachen");
});

test("Aktion anlegen: erster Schritt und Fehler", async ({ page }) => {
  await page.goto("/aktion-starten");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await pruefeAxe(page, "Aktion anlegen");
  await page.getByRole("button", { name: "Weiter" }).first().click();
  await pruefeAxe(page, "Aktion anlegen mit Fehlern");
});

test("Dashboard: alle Bereiche", async ({ page }) => {
  await page.goto(`/aktion/${anlage.code}?k=${encodeURIComponent(anlage.token)}`);
  const tabs = page.getByRole("tab");
  await expect(tabs.first()).toBeVisible();
  await pruefeAxe(page, "Dashboard Übersicht");
  for (const name of await tabs.allInnerTexts()) {
    await page.getByRole("tab", { name: name.trim() }).click();
    await expect(page.getByRole("tab", { name: name.trim() })).toHaveAttribute("aria-selected", "true");
    await pruefeAxe(page, `Dashboard ${name.trim()}`);
  }
  // Haustür-Erfassung (Formular im Dashboard)
  await page.getByRole("tab", { name: "Übersicht" }).click();
  const haustuer = page.getByRole("button", { name: "Bestellung eintragen" }).first();
  if (await haustuer.count()) {
    await haustuer.click();
    await pruefeAxe(page, "Dashboard Haustür-Erfassung");
  }
});

test("Empfehlen: Seite und Formularfehler", async ({ page }) => {
  await page.goto("/empfehlen");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await pruefeAxe(page, "Empfehlen");
  await page.getByRole("button", { name: "Code per Mail bekommen" }).click();
  const name = page.getByLabel("Vor- und Nachname");
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await pruefeAxe(page, "Empfehlen mit Fehlern");
});

test("Kontakt: Rückruf und Musterpaket", async ({ page }) => {
  await page.goto("/kontakt?art=rueckruf");
  await expect(page.getByLabel("Telefon")).toBeVisible();
  await pruefeAxe(page, "Kontakt Rückruf");
  await page.getByRole("radio", { name: /Musterpaket anfordern/ }).check();
  await page.getByRole("button", { name: "Musterpaket anfordern" }).click();
  await expect(page.getByLabel("Straße und Hausnummer")).toHaveAttribute("aria-invalid", "true");
  await pruefeAxe(page, "Kontakt Musterpaket mit Fehlern");
});

test("Für Hersteller & Partner", async ({ page }) => {
  await page.goto("/partner");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.getByRole("radio", { name: /Produkt für unser Sortiment/ }).check();
  await pruefeAxe(page, "Partner");
});

test("Produktseite mit Galerie oder Symbolbild", async ({ page }) => {
  await page.goto("/produkte/honig");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await pruefeAxe(page, "Produktseite");
});
