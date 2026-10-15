// Admin-Schutz: Ohne Sitzung geht es zur Anmeldung – relativ, damit es auch hinter einem Proxy funktioniert,
// der die Anfrage als localhost:3000 weiterreicht (Tailscale Funnel, Caddy, Coolify).
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/db", () => import("../hilfen/testDb"));

const { middleware } = await import("@/middleware");

describe("middleware", () => {
  it("leitet ohne Sitzung relativ zur Anmeldung weiter, auch wenn der Proxy localhost meldet", async () => {
    const res = await middleware(new NextRequest("https://localhost:3000/admin/aktionen?status=offen"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("/admin/login?weiter=%2Fadmin%2Faktionen%3Fstatus%3Doffen");
  });

  it("lässt die Anmeldeseite selbst durch", async () => {
    const res = await middleware(new NextRequest("https://localhost:3000/admin/login"));
    expect(res.headers.get("location")).toBeNull();
  });

  it("leitet bei ungültiger Sitzung ebenfalls weiter", async () => {
    const req = new NextRequest("https://localhost:3000/admin", { headers: { cookie: "x=y" } });
    const res = await middleware(req);
    expect(res.headers.get("location")).toBe("/admin/login?weiter=%2Fadmin");
  });
});
