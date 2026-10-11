# Designsystem

Kurzer Leitfaden, damit jede Seite gleich aussieht und für alle bedienbar bleibt. Tokens stehen in
`src/app/globals.css` (Tailwind-Theme `@theme`), Bausteine in `src/components/ui/`.

## Grundsätze

- **Keine Einzelstile.** Farben, Radien und Schriftgrößen nur über Tokens. Kein `bg-[#…]`, kein `rounded-[…]` in Seiten.
  Fehlt etwas, erst ein Token in `globals.css` anlegen (mit Kontrastangabe), dann benutzen.
- **Erst Baustein, dann Seite.** Buttons, Felder, Karten, Tabellen, Hinweise, Dialoge und Zustände kommen aus
  `src/components/ui/`. Seiten setzen nur Abstände und Raster.
- **Du-Form, kurz, deutsch.** Fehlermeldungen sagen, was zu tun ist („Bitte gib deinen Namen an.“), nie technische Details.

## Tokens

| Gruppe | Tokens (Tailwind-Klasse) | Verwendung |
|---|---|---|
| Fläche | `background`, `surface`, `sand`, `sand-dark`, `line` | Seitenhintergrund, Karten, ruhige Flächen, Trennlinien |
| Text | `ink`, `ink-muted` (7,4 : 1) | Fließtext, Nebentext |
| Primär | `primary` (5,4 : 1 mit Weiß), `primary-hover`, `primary-soft`, `primary-auf-dunkel` | Buttons, Links, Fokus, Akzent auf dunklen Flächen |
| Geld | `money` (6,9 : 1), `money-hover`, `money-soft`, `money-auf-dunkel` | **nur** Beträge für die Gruppe und Erfolg |
| Status | `danger`, `danger-hover`, `danger-soft`, `warning` (7,6 : 1 auf `warning-soft`), `warning-soft` | Fehler, Warnungen |
| Kampagnenweg | `gold`, `gold-dunkel`, `gold-text`, `gold-soft`, `gold-flaeche`, `silber`, `bronze`, `spur-{kasse,service,erlebnis}[-text,-soft]` | Ziel, Plätze, Spuren (Farben wie im Finanzplan) |
| Sonstiges | `whatsapp`, `whatsapp-hover`, `chat`, `chat-eigen`, `staging` | Teilen-Button, Chat-Mockup, Staging-Band |
| Schrift | `font-sans` (Inter), `font-display` (Bricolage Grotesque) | Fließtext / Überschriften und große Zahlen |
| Schriftgröße | `text-mini` (11 px), `text-sm`, `text-fliess` (15 px), `text-base`, `text-lesen` (17 px), `text-lg` … | `text-fliess` für Text in Karten, Listen, Formularen; `text-lesen` für längere Lesetexte; `text-mini` nur in dichten Rastern (Kampagnenweg) |
| Radius | `rounded-feld` (12 px), `rounded-card` (20 px), `rounded-full` | Felder, Hinweise, kleine Flächen / Karten / Buttons, Chips |

Regeln für Farbe: Text auf Flächen erreicht mindestens 4,5 : 1. Farbige Flächen ohne Text (Symbole, Balken) dürfen
heller sein, tragen dann aber nie allein eine Information (immer Text oder `aria-label` dazu).

Schriften kommen lokal aus `@fontsource-variable/*` über `next/font/local` (`src/app/schriften.ts`): nur Zeichensatz
„latin“, mit größenangepasster Ersatzschrift, damit beim Laden nichts springt.

## Abstände und Raster

- Seitenbreite über `Container` (`max-w-6xl`, Rand `px-4 sm:px-6`); Handy-Seiten (Sammel-Link, Mitmachen) `max-w-2xl`.
- Abschnitte: `Abschnitt` (`py-14 sm:py-20`), Seitenkopf: `Seitenkopf`.
- In Karten: `p-5 sm:p-6`; zwischen Blöcken `mt-4`/`mt-6`; Formularfelder `space-y-4`.
- Überschriften: `h1` `text-4xl sm:text-5xl` (Seitenkopf) bzw. `text-3xl` (Formularseiten), `h2` `text-xl`–`text-3xl`,
  immer in Reihenfolge (kein Sprung von `h1` zu `h3`).

## Bausteine (`src/components/ui/`)

| Baustein | Datei | Hinweise |
|---|---|---|
| `Button` | `button.tsx` | Varianten `primary`, `secondary`, `ghost`, `money`, `whatsapp`, `link`, `danger`; Größen `sm`, `md` (44 px), `lg`, `icon`. Mit `asChild` als Link. Nur-Symbol-Buttons brauchen `aria-label`. |
| `Feld`, `Input`, `Textarea`, `Select`, `Label` | `form.tsx` | `Feld` verbindet Label, Hinweis und Fehler automatisch (`id`, `aria-invalid`, `aria-describedby`). Fehler erscheinen unter dem Feld und werden vorgelesen. |
| `Checkbox`, `Slider` | `slider.tsx` | Radix; `Slider` braucht `label`. |
| `Card`, `Badge`, `Container`, `Eyebrow`, `Abschnitt`, `Seitenkopf` | `misc.tsx` | `Badge` mit `ton` (`neutral`, `primary`, `money`, `warning`, `danger`). |
| `Tabelle` | `tabelle.tsx` | Rahmen mit waagerechtem Scrollen; per Tab erreichbar und mit `beschriftung` als Bereichsname und unsichtbarer Tabellenüberschrift. Spaltenköpfe mit `scope="col"`, Zeilenköpfe mit `scope="row"`. |
| `Hinweis` | `hinweis.tsx` | `ton` = `info`, `erfolg` (wird als Status vorgelesen), `warnung`, `fehler` (wird sofort vorgelesen); optional `symbol`. |
| `Dialog`, `BestaetigungsDialog` | `dialog.tsx` | Auf `<dialog>`: Fokus bleibt im Dialog, Esc schließt, Fokus kehrt zurück. Statt `window.confirm` immer `BestaetigungsDialog`. |
| `Ladezustand`, `Leerzustand`, `Fehlerzustand`, `Skeleton` | `zustaende.tsx` | Die drei Zustände jeder Seite, siehe unten. |

## Zustände: Laden, leer, Fehler

Jede Seite, die Daten lädt, zeigt genau diese drei Zustände – nichts Selbstgebautes:

- **Laden:** `<Ladezustand zeilen={…} />` (Platzhalterflächen, „Wird geladen …“ für Screenreader).
- **Leer:** `<Leerzustand titel="Noch keine Bestellungen" text="…" aktion={…} />` – sagt, was als Nächstes zu tun ist.
- **Fehler:** `<Fehlerzustand titel="…" text={fehler.text} aktion={<Button onClick={neuLaden}>Erneut versuchen</Button>} />`.
  Unerwartete Fehler beim Rendern fängt `src/app/error.tsx` mit demselben Baustein ab.
- Fehler nach dem Absenden eines Formulars: `<Hinweis ton="fehler">` direkt über dem Absende-Button.

## Barrierefreiheit (WCAG 2.1 AA)

- **Fokus sichtbar:** globaler Umriss in `globals.css` (`:focus-visible`, 3 px `primary`). Nie `outline-none` ohne Ersatz.
- **Tastatur:** alles mit Tab erreichbar und mit Enter/Leertaste bedienbar; keine `div` mit `onClick`. Nach
  Schrittwechseln (Sammel-Link, Anlegen) springt der Fokus auf die neue Überschrift (`tabIndex={-1}`).
- **Formulare:** jedes Feld über `Feld` mit sichtbarem Label; Pflicht-Prüfung im Client und auf dem Server; Fehlermeldung
  per `aria-describedby` am Feld.
- **Zielbalken und Diagramme:** `Fortschritt` ist eine `progressbar` mit `aria-valuetext`; Diagramme im Dashboard haben
  daneben Zahlen bzw. eine Tabelle als Textalternative. Farbe trägt nie allein Bedeutung.
- **Bilder:** Produktfotos mit Produktname als `alt` („…, Foto 2 von 3“), Symbolbilder als `role="img"` mit
  `aria-label`, reine Deko mit `alt=""` bzw. `aria-hidden`.
- **Bewegung:** `prefers-reduced-motion` schaltet Animationen ab (`globals.css`).
- **Prüfung:** `npm run test:e2e` prüft Sammel-Link, Bestellung, Mitmachen, Anlegen und alle Dashboard-Bereiche mit axe
  (`tests/e2e/barrierefreiheit.spec.ts`); schwere Verstöße lassen den Test scheitern.

## Ladezeit

- Seiten für das Handy (Sammel-Link) bekommen ihre Daten vom Server mit (`useApi` mit `start`), ohne Suspense-Grenze um
  den Inhalt – sonst erscheint er erst nach dem JavaScript.
- Bilder nur über `next/image` (`ProduktBild` mit passendem `sizes`), Animationen über `transform`, nicht über Breite/Höhe.
- Teile, die erst später gebraucht werden, mit `next/dynamic` nachladen (z. B. `SammelLinkBox` nach dem Bestellen).
- Zahlen und Daten über `euro`, `zahl`, `datum` aus `src/lib/utils.ts` formatieren (ohne `Intl` beim Laden).
