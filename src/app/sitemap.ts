import type { MetadataRoute } from "next";
import { KATALOG } from "@/data/produkte";
import { SITE_URL } from "@/lib/seo";

// Nur öffentliche, inhaltlich relevante Seiten. Dashboards, Sammel-Links und Admin bleiben draußen.
export default function sitemap(): MetadataRoute.Sitemap {
  const jetzt = new Date();
  const seiten: [string, number, MetadataRoute.Sitemap[number]["changeFrequency"]][] = [
    ["/", 1, "weekly"],
    ["/so-funktioniert-es", 0.9, "monthly"],
    ["/rechner", 0.9, "monthly"],
    ["/produkte", 0.8, "weekly"],
    ["/fuer-vereine", 0.8, "monthly"],
    ["/fuer-schulklassen", 0.8, "monthly"],
    ["/aktion-starten", 0.7, "monthly"],
    ["/faq", 0.6, "monthly"],
    ["/empfehlen", 0.5, "monthly"],
    ["/ueber-uns", 0.4, "yearly"],
    ["/kontakt", 0.4, "yearly"],
    ["/partner", 0.3, "yearly"],
  ];
  return [
    ...seiten.map(([pfad, priority, changeFrequency]) => ({ url: `${SITE_URL}${pfad}`, lastModified: jetzt, changeFrequency, priority })),
    ...KATALOG.map((p) => ({ url: `${SITE_URL}/produkte/${p.id}`, lastModified: jetzt, changeFrequency: "monthly" as const, priority: 0.6 })),
  ];
}
