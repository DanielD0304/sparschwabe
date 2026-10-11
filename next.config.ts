import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Eigener Build-Ordner für die Betriebsmodus-Prüfung (scripts/betriebsmodus-pruefen.mjs), sonst .next
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Datenbanktreiber nicht bündeln (PGlite bringt eigene WASM-Dateien mit)
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // Grundlegende Sicherheits-Header für alle Seiten
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // Staging (Paket 16): nie indexieren, auch nicht Dateien und API-Antworten
          ...(process.env.UMGEBUNG?.trim().toLowerCase() === "staging" ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] : []),
        ],
      },
    ];
  },
};

export default nextConfig;
