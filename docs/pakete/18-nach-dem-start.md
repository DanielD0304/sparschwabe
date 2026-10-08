# Paket 18 · Soll-Features nach dem Start

Diese Features blockieren die Produktionsreife nicht. Jeder Punkt ist klein genug für einen eigenen Prompt; vorher die Muss-Pakete 01–17 abschließen.

| ID | Feature | Hinweise |
| --- | --- | --- |
| SO-05 | Vereinsedition als geführte Anfrage: Logo hochladen, Menge ab 100, Wunschtermin | Anfrage landet als Notiz/Lead im Admin (Paket 10), kein Bestellprozess |
| DA-07 | Erinnerungen an die Kontaktperson zur Halbzeit und 3 Tage vor Bestellschluss, mit fertigem Text zum Weiterleiten | Cron wie beim Löschkonzept (Paket 08) |
| DA-08 | Co-Leitung: zweite verwaltende Person mit eigenem Verwaltungslink | Tokens je Person, Protokoll wer was geändert hat |
| DA-09 | Abschlussbericht mit erreichtem Betrag und Dankeskarte zum Teilen | Bild per `opengraph-image`-Technik erzeugen |
| DA-10 | Dashboard als App installierbar (PWA) | Manifest, Icons, Offline-Hinweis |
| AD-08 | Suche, Filter und seitenweises Laden im Admin | `ladeAlles()` ablösen |
| AD-09 | Anfragen aus Kontakt- und Rückrufformular mit Status und Wiedervorlage | baut auf Paket 09 und 10 auf |
| WE-06 | Rückrufformular und Musterpaket-Anfrage | speichert wie Kontaktanfragen |
| WE-07 | Landingpages je Anlass: Abiball, Klassenfahrt, Verein | `ZielgruppenSeite.tsx` wiederverwenden, eigene Texte und SEO |
| WE-08 | Echte Referenzen nach den ersten Aktionen | nur mit dokumentierter Einwilligung |
| WE-09 | Statistik ohne Cookie-Banner | z. B. selbst gehostet, keine personenbezogenen Daten |
| TE-08 | Mailvorlagen zentral statt verstreut in `mail.ts` | gemeinsames Layout für alle Mails |

## Prompt-Vorlage für einen einzelnen Punkt

```
Lies CLAUDE.md. Setze das Feature <ID> aus docs/pakete/18-nach-dem-start.md um:
<Zeile aus der Tabelle einfügen>
Plane zuerst kurz, welche Dateien du änderst, dann setze um und prüfe gegen die Definition of Done.
```
