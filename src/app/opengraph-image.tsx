import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { BRAND, CLAIM } from "@/lib/brand";
import { anteilText } from "@/lib/vorlagen";

// Vorschaubild für WhatsApp, Facebook, LinkedIn & Co. (1200×630), lokal generiert.
export const alt = `${BRAND} – ${CLAIM}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OgBild() {
  // Logo aus public/ einbetten (wird beim Build gerendert, keine externe Anfrage)
  const schwein = await readFile(path.join(process.cwd(), "public", "marke", "sparschwabe-schwein.png"));
  const schweinSrc = `data:image/png;base64,${schwein.toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#fffcf8", padding: 72 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <img src={schweinSrc} width={96} height={96} alt="" />
          <div style={{ fontSize: 44, fontWeight: 800, color: "#1f1a17" }}>{BRAND}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 84, fontWeight: 800, color: "#1f1a17", lineHeight: 1.05 }}>{CLAIM}</div>
          <div style={{ fontSize: 34, color: "#5c524b", marginTop: 24 }}>Für Vereine, Schulklassen und Abijahrgänge</div>
        </div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 16 }}>
          <div style={{ fontSize: 64, fontWeight: 800, color: "#16613f" }}>{anteilText()}</div>
          <div style={{ fontSize: 32, color: "#5c524b" }}>pro Artikel für eure Kasse</div>
        </div>
      </div>
    ),
    size,
  );
}
