import { defineConfig, devices } from "@playwright/test";

// Browser-Tests (Paket 17): Barrierefreiheit mit axe auf Bestellweg, Mitmachen, Anlegen und Dashboard.
// Startet einen Produktions-Build gegen eine Wegwerf-Datenbank (scripts/e2e-server.mjs). Aufruf: npm run test:e2e
const PORT = Number(process.env.E2E_PORT ?? 3210);

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/*.spec.ts",
  timeout: 60_000,
  workers: 1,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: `http://127.0.0.1:${PORT}`, locale: "de-DE", timezoneId: "Europe/Berlin" },
  projects: [
    { name: "handy", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: `node scripts/e2e-server.mjs ${PORT}${process.env.E2E_OHNE_BUILD ? " --ohne-build" : ""}`,
    url: `http://127.0.0.1:${PORT}/robots.txt`,
    timeout: 10 * 60_000,
    reuseExistingServer: !process.env.CI,
    stdout: "ignore",
    stderr: "pipe",
  },
});
