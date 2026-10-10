import type { MetadataRoute } from "next";
import { INDEXIERUNG, SITE_URL } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  if (!INDEXIERUNG) {
    // Prototyp: komplett gesperrt, bis NEXT_PUBLIC_INDEXIERUNG=true gesetzt wird.
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }
  return {
    // Private Bereiche: Dashboards, Sammel-Links und Bestelllinks enthalten Gruppen- und Bestelldaten.
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/aktion/", "/s/", "/bestellung/", "/uebergabe/", "/druck/", "/api/"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
