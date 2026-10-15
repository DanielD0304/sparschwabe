// Admin-Schutz: Ohne Sitzung geht es zur Anmeldung – auf die öffentliche Adresse, auch hinter einem Proxy,
// der die Anfrage als localhost:3000 weiterreicht (Tailscale Funnel, Caddy, Coolify).
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/db", () => import("../hilfen/testDb"));

const { middleware } = await import("@/middleware");

describe("middleware", () => {
  it("leitet ohne Sitzung auf die öffentliche Adresse aus X-Forwarded-Host weiter", async () => {
    const req = new NextRequest("http://localhost:3000/admin/aktionen?status=offen", {
      headers: { "x-forwarded-host": "pi.beispiel.ts.net", "x-forwarded-proto": "https" },
    });
    const res = await middleware(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://pi.beispiel.ts.net/admin/login?weiter=%2Fadmin%2Faktionen%3Fstatus%3Doffen");
  });

  it("nimmt ohne X-Forwarded-Host die Host-Kopfzeile", async () => {
    const req = new NextRequest("http://localhost:3000/admin", { headers: { host: "www.beispiel.de", "x-forwarded-proto": "https" } });
    expect((await middleware(req)).headers.get("location")).toBe("https://www.beispiel.de/admin/login?weiter=%2Fadmin");
  });

  it("ignoriert ungültige Kopfzeilen", async () => {
    const req = new NextRequest("http://localhost:3000/admin", {
      headers: { "x-forwarded-host": "evil.de/pfad@x", host: "a b", "x-forwarded-proto": "javascript" },
    });
    expect((await middleware(req)).headers.get("location")).toBe("http://localhost:3000/admin/login?weiter=%2Fadmin");
  });

  it("lässt die Anmeldeseite selbst durch", async () => {
    const res = await middleware(new NextRequest("http://localhost:3000/admin/login"));
    expect(res.headers.get("location")).toBeNull();
  });
});
