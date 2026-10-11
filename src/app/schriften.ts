import localFont from "next/font/local";

// Schriften lokal aus den @fontsource-Paketen (kein Abruf bei Google). next/font erzeugt dazu eine größenangepasste
// Ersatzschrift (Arial mit angepassten Maßen): Der Text erscheint sofort und springt beim Austausch nicht.
// Bewusst ohne Vorladen – vorgeladene Schriften halten in Chrome das erste Bild auf (Ladezeit, Paket 17).
// Nur der Zeichensatz „latin“: enthält Umlaute, ß, „“, – und €.
export const inter = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  weight: "100 900",
  display: "swap",
  preload: false,
  variable: "--schrift-inter",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

export const bricolage = localFont({
  src: "../../node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2",
  weight: "200 800",
  display: "swap",
  preload: false,
  variable: "--schrift-bricolage",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});
