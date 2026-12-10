import { readdirSync, readFileSync, rmSync } from "node:fs";
import { expect, type APIRequestContext, type Page, test } from "@playwright/test";
import { getProdukt } from "@/data/produkte";
import { type BotFormular, MINDEST_DAUER } from "@/lib/botSchutz";
import { euro } from "@/lib/utils";

// #38: Kernablauf einmal durchgehend im Browser – Aktion anlegen, mitmachen, online bestellen und bestätigen, Haustür-Bestellung,
// Dashboard-Zahlen, dann im internen Bereich bis zur gestellten Rechnung. Die Sollwerte rechnet der Test selbst aus den
// Katalogpreisen (nicht mit src/lib/berechnungen.ts), damit eine falsche Summe irgendwo auf dem Weg auffällt.
// Mails kommen aus postausgang/ (der Testserver hat kein SMTP), Bestellschluss über die Testhilfe in scripts/e2e-server.mjs.

const STEUERUNG = `http://127.0.0.1:${Number(process.env.E2E_PORT ?? 3210) + 1}`;
const ADMIN = "team@example.org"; // ADMIN_ERSTE_EMAIL des Testservers

const HONIG = getProdukt("honig-200-wildbluete")!;
const SEIFE = getProdukt("aleppo-seife-12")!;
const ONLINE = 2; // × Honig über den persönlichen Link
const HAUSTUER = 3; // × Seife an der Haustür
// Knöpfe der Produktauswahl: Sorten heißen „Gruppe, Sorte“, alle anderen wie das Produkt
const HONIG_MEHR = /Bio-Honig 200 g, Wildblütenhonig: eins mehr/;
const SEIFE_MEHR = new RegExp(`^${SEIFE.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}: eins mehr`);

// Von Hand: Die Gruppe behält je Artikel den Gruppenanteil, an uns geht je Artikel (Preis − Anteil), auf Cent gerundet.
const centGenau = (n: number) => Math.round(n * 100) / 100;
const SOLL = {
  artikel: ONLINE + HAUSTUER,
  umsatz: centGenau(ONLINE * HONIG.vk + HAUSTUER * SEIFE.vk),
  gruppenanteil: centGenau(ONLINE * HONIG.gruppenanteil + HAUSTUER * SEIFE.gruppenanteil),
  rechnung: centGenau(ONLINE * centGenau(HONIG.vk - HONIG.gruppenanteil) + HAUSTUER * centGenau(SEIFE.vk - SEIFE.gruppenanteil)),
};

const postausgang = () => {
  try {
    return new Set(readdirSync("postausgang"));
  } catch {
    return new Set<string>();
  }
};
const mailsVorher = postausgang();
test.afterAll(() => {
  for (const datei of postausgang()) if (!mailsVorher.has(datei)) rmSync(`postausgang/${datei}`, { force: true });
});

// Neueste Mail einer Art, die den Suchtext enthält (Quoted-Printable-Umbrüche entfernt). Wartet bis zu 5 Sekunden.
async function mail(art: string, enthaelt: string): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const dateien = [...postausgang()].filter((d) => !mailsVorher.has(d) && d.endsWith(`_${art}.eml`)).sort().reverse();
    for (const datei of dateien) {
      const text = readFileSync(`postausgang/${datei}`, "utf8").replace(/=\r?\n/g, "").replace(/=3D/g, "=");
      if (text.includes(enthaelt)) return text;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Keine Mail „${art}“ mit „${enthaelt}“ in postausgang/`);
}

async function json<T>(antwort: Awaited<ReturnType<APIRequestContext["get"]>>): Promise<T> {
  expect(antwort.ok(), `${antwort.url()}: ${antwort.status()} ${await antwort.text()}`).toBeTruthy();
  return (await antwort.json()) as T;
}

type Dashboard = {
  bestellungen: unknown[];
  abrechnung: { vorlaeufig: boolean; berechnung: { artikel: number; umsatzGruppe: number; gruppenanteil: number; gutschriften: unknown[] }; stand: { betrag: number } };
};
const dashboardDaten = (page: Page, code: string, token: string) =>
  page.request.get(`/api/aktionen/${code}?k=${encodeURIComponent(token)}`).then((r) => json<Dashboard>(r));

// Bot-Schutz der öffentlichen Formulare: erst nach der Mindest-Ausfüllzeit absenden (gemessen ab Öffnen der Seite)
const botPause = (page: Page, formular: BotFormular) => page.waitForTimeout(MINDEST_DAUER[formular] + 300);

test("Kernablauf: anlegen, mitmachen, bestellen, Haustür, Dashboard, Rechnung", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "der Ablauf läuft einmal");
  test.setTimeout(180_000);
  const gruppe = `TSV Kernablauf ${Date.now().toString(36)}`;

  // 1. Aktion anlegen → Dashboard, Mail an die Kontaktperson
  await page.goto("/aktion-starten");
  await page.getByLabel("Name eurer Gruppe").fill(gruppe);
  await page.getByRole("radio", { name: "Verein" }).check();
  await page.getByLabel("Postleitzahl").fill("70173");
  await page.getByLabel("Wie viele machen ungefähr mit?").fill("12");
  await page.getByRole("button", { name: "Weiter" }).click();
  await page.getByLabel("Euer Projekt").fill("Neue Trikots");
  await page.getByLabel("Zielbetrag in €").fill("500");
  await page.getByRole("button", { name: "Weiter" }).click();
  await page.getByLabel("Vor- und Nachname").fill("Kim Kontakt");
  await page.getByLabel("E-Mail").fill("kim.kernablauf@example.org");
  await page.getByLabel("Telefon").fill("0711 123456");
  await page.getByLabel("Straße und Hausnummer").fill("Hauptstraße 1");
  await page.getByLabel("PLZ", { exact: true }).fill("70173");
  await page.getByLabel("Ort", { exact: true }).fill("Stuttgart");
  await page.getByRole("button", { name: "Weiter" }).click();
  await expect(page.getByRole("heading", { name: "Alles richtig?" })).toBeVisible();
  await botPause(page, "aktion");
  await page.getByRole("button", { name: /Aktion anlegen/ }).click();
  await page.waitForURL(/\/aktion\/[A-Z0-9]+\?k=/);
  const url = new URL(page.url());
  const code = url.pathname.split("/").pop()!;
  const token = url.searchParams.get("k")!;
  await expect(page.getByRole("heading", { level: 1 })).toContainText(gruppe);
  const angelegt = await mail("aktion_angelegt", code);
  expect(angelegt).toContain(`/mitmachen/${code}`);

  // 2. Mitmachen → persönlicher Bestell-Link
  await page.goto(`/mitmachen/${code}`);
  await page.getByLabel("Dein Vorname und der erste Buchstabe deines Nachnamens").fill("Lena M.");
  await botPause(page, "mitmachen");
  await page.getByRole("button", { name: "Meinen Link erstellen" }).click();
  const link = await page.getByLabel("Dein persönlicher Link").inputValue();
  expect(link).toContain(`/s/${code}?t=`);

  // 3. Über den persönlichen Link bestellen → Bestätigungsmail → bestätigen
  await page.goto(link);
  const honigMehr = page.getByRole("button", { name: HONIG_MEHR }).first();
  for (let i = 0; i < ONLINE; i++) await honigMehr.click();
  await page.getByRole("button", { name: "Weiter" }).click();
  await page.getByLabel("Dein Name").fill("Oma Gisela");
  await page.getByLabel("Deine E-Mail").fill("gisela.kernablauf@example.org");
  await botPause(page, "sammellink");
  await page.getByRole("button", { name: /bestellen|Bestellung/i }).last().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("noch ein Klick");

  const bestaetigen = (await mail("bestellung_bestaetigen", "gisela.kernablauf@example.org")).match(/\/bestellung\/([A-Za-z0-9_-]{16,})/);
  expect(bestaetigen, "Bestätigungslink in der Mail").toBeTruthy();
  await page.goto(`/bestellung/${bestaetigen![1]}`);
  // Die Bestellung ist hier immer noch unbestätigt: auf den Knopf warten (die Seite lädt die Bestellung erst nach)
  await page.getByRole("button", { name: "Bestellung bestätigen" }).click();
  await expect(page.getByRole("button", { name: /ändern/i }).first()).toBeVisible();

  // 4. Haustür-Bestellung im Dashboard
  await page.goto(`/aktion/${code}?k=${encodeURIComponent(token)}&tab=bestellungen`);
  await page.getByRole("button", { name: "Bestellung eintragen" }).first().click();
  const haustuer = page.locator("form", { has: page.locator("#h-tn") }); // nicht der Filter „Verkauft von“ der Tabelle
  await haustuer.getByLabel("Verkauft von").selectOption({ label: "Lena M." });
  await haustuer.getByLabel("Kundin / Kunde").fill("Familie Weber");
  const seifeMehr = haustuer.getByRole("button", { name: SEIFE_MEHR });
  for (let i = 0; i < HAUSTUER; i++) await seifeMehr.click();
  await haustuer.getByRole("button", { name: "Bestellung speichern" }).click();
  await expect(page.getByText(/Gespeichert – Familie Weber/)).toBeVisible();

  // 5. Dashboard: Artikel, Umsatz und Gruppenanteil wie von Hand gerechnet – in den Daten und auf der Seite
  const vorher = await dashboardDaten(page, code, token);
  expect(vorher.bestellungen).toHaveLength(2);
  expect(vorher.abrechnung.berechnung).toMatchObject({ artikel: SOLL.artikel, umsatzGruppe: SOLL.umsatz, gruppenanteil: SOLL.gruppenanteil });
  expect(vorher.abrechnung.stand.betrag).toBe(SOLL.rechnung);
  await page.reload();
  await expect(page.getByText(euro(SOLL.gruppenanteil)).first()).toBeVisible();

  // 6. Interner Bereich: anmelden, Bestellschluss, eingekauft → geliefert, Rechnung erstellen und stellen
  const anmelden = await page.request.post("/api/admin/login", { data: { email: ADMIN } });
  expect(anmelden.ok()).toBeTruthy();
  const anmeldelink = (await mail("admin_anmeldung", ADMIN)).match(/\/admin\/login\?t=([A-Za-z0-9_%-]+)/);
  expect(anmeldelink, "Anmeldelink in der Mail").toBeTruthy();
  await json(await page.request.post("/api/admin/login/bestaetigen", { data: { t: decodeURIComponent(anmeldelink![1]) } }));

  const schluss = await page.request.post(`${STEUERUNG}/bestellschluss?code=${code}`);
  expect(schluss.status(), "Testhilfe Bestellschluss").toBe(204);
  const admin = (body: unknown) => page.request.patch(`/api/admin/aktionen/${code}`, { data: body }).then((r) => json(r));
  await admin({ status: "eingekauft" });
  const heute = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  await admin({ liefertermin: heute });
  await admin({ status: "geliefert" });

  const { rechnung: entwurf } = await json<{ rechnung: { id: string; betrag: number } }>(await page.request.post(`/api/admin/aktionen/${code}/rechnungen`));
  expect(entwurf.betrag).toBe(SOLL.rechnung);
  const { rechnung } = await json<{ rechnung: { status: string; betrag: number; nummer: string } }>(
    await page.request.post(`/api/admin/aktionen/${code}/rechnungen/${entwurf.id}`, { data: { aktion: "stellen" } }),
  );
  expect(rechnung).toMatchObject({ status: "gestellt", betrag: SOLL.rechnung });

  // Dashboard der Kontaktperson zeigt denselben Betrag wie die Rechnung
  const nachher = await dashboardDaten(page, code, token);
  expect(nachher.abrechnung).toMatchObject({ vorlaeufig: false, stand: { betrag: SOLL.rechnung } });
  expect(nachher.abrechnung.berechnung.gutschriften).toEqual([]);
  await page.goto(`/aktion/${code}?k=${encodeURIComponent(token)}`);
  await page.getByRole("tab", { name: "Übersicht" }).click();
  const zeile = page.locator("div", { has: page.getByText("Betrag an uns", { exact: true }) }).last();
  await expect(zeile).toContainText(euro(SOLL.rechnung));
  await expect(page.getByText(`Rechnung ${rechnung.nummer}`, { exact: true })).toBeVisible();
});
