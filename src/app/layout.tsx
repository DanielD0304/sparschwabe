import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/bricolage-grotesque";
import "./globals.css";
import { PrototypHinweis } from "@/components/SiteChrome";
import { BRAND, PROTOTYP } from "@/lib/brand";
import { INDEXIERUNG, SITE_URL, STANDARD_BESCHREIBUNG, STARTSEITE_TITEL } from "@/lib/seo";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: STARTSEITE_TITEL, template: `%s · ${BRAND}` },
  description: STANDARD_BESCHREIBUNG,
  applicationName: BRAND,
  openGraph: { type: "website", locale: "de_DE", siteName: BRAND, title: STARTSEITE_TITEL, description: STANDARD_BESCHREIBUNG, url: "/" },
  twitter: { card: "summary_large_image", title: STARTSEITE_TITEL, description: STANDARD_BESCHREIBUNG },
  // Gesperrt, bis NEXT_PUBLIC_INDEXIERUNG=true gesetzt ist (siehe src/lib/seo.ts).
  robots: INDEXIERUNG
    ? { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large" } }
    : { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#fffcf8" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body className="flex min-h-dvh flex-col antialiased">
        <a
          href="#inhalt"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2 focus:text-white"
        >
          Zum Inhalt springen
        </a>
        <div className="flex flex-1 flex-col">{children}</div>
        {PROTOTYP && <PrototypHinweis />}
      </body>
    </html>
  );
}
