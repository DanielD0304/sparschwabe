# Paket 17 · Designsystem, Barrierefreiheit, Ladezeit, Produktfotos

Phase 3 · deckt WE-01, WE-04, WE-05, SO-04 ab · nach den Phase-2-Paketen

## Ziel

Die Website wirkt wie aus einem Guss, ist für alle bedienbar und lädt auf dem Handy schnell. Das ist der letzte Schritt zur Produktionsreife.

## Anforderungen

1. Designsystem dokumentieren und vereinheitlichen: Farben, Schrift, Abstände, Radien als Tokens (Tailwind-Theme), Komponenten in `src/components/ui/` vollständig (Button, Formularfelder, Karte, Tabelle, Hinweis, Dialog, Badge). Einheitliche Zustände für Laden, leer und Fehler (`zustaende.tsx`) auf allen Seiten.
2. Durchgang durch alle Seiten: gleiche Abstände, Überschriften, Buttons; keine Einzelstile. Kurze Doku `docs/design.md`.
3. Barrierefreiheit nach WCAG 2.1 AA für Bestellweg, Mitmachen, Anlegen und Dashboard: Kontraste, Fokus sichtbar, Tastaturbedienung, Formular-Labels und Fehlermeldungen mit `aria`, Zielbalken und Diagramme mit Textalternative. Prüfung mit axe (automatisiert im Test, z. B. `@axe-core/playwright` oder `vitest-axe`).
4. Ladezeit: Sammel-Link mobil unter 2 Sekunden bis zur Bedienbarkeit. Bilder über `next/image`, Schriften lokal (bereits `@fontsource`), Client-JavaScript der Sammel-Link-Seite minimieren. Lighthouse-Werte im README festhalten.
5. Produktfotos: `ProduktBild` zeigt die Bilder aus `produkt.bilder` (Paket 07) mit Galerie auf der Produktseite; Fallback bleibt das SVG-Icon. Bildformat und -größe im README beschreiben, damit echte Fotos einfach ergänzt werden können.

## Abnahme

- axe meldet auf den genannten Seiten keine schweren Verstöße.
- Lighthouse mobil für den Sammel-Link: Performance und Barrierefreiheit jeweils mindestens 90.
- Ein Produkt ohne Fotos sieht weiterhin vollständig aus.
