# Roadmap (Stand 16.11.2026)

Die Tickets stehen als Issues im Repository (#37–#66), sortiert nach Meilenstein (M0–M3) und Priorität (Labels `P0`–`P2`).
Diese Datei erklärt, **warum** die Reihenfolge so ist. Die Pakete 01–18 unter `docs/pakete/` sind erledigt bzw. in diese
Roadmap übernommen.

## Ziel

**Eine Gruppe soll eine Aktion starten, ohne überzeugt werden zu müssen – und jede Aktion soll uns Geld und die nächste
Gruppe bringen.** Daraus folgen drei Messgrößen:

| Messgröße | Woran man sie sieht | Richtwert |
|---|---|---|
| Deckungsbeitrag je Aktion | `/admin/kennzahlen` (#39) | ≥ 250 € bei 200 Artikeln |
| Artikel je teilnehmender Person | `/admin/kennzahlen` | ≥ 6 |
| Neue Aktionen je abgeschlossener Aktion | Empfehlung + Wiederholung (#52, #53) | ≥ 0,5 |

## Befund

Technisch ist das Projekt in gutem Zustand: saubere Trennung von Berechnung (`src/lib/berechnungen.ts`) und Daten
(`src/server/repo.ts`), viele Tests, CI mit Barrierefreiheit und Backup-Probe, Löschkonzept, Rechnung nach § 14 UStG.
Die größten Risiken liegen nicht im Code, sondern in den Zahlen und im Ablauf:

1. **Die Marge trägt nicht.** Geplant waren Ø 2,70 € Deckungsbeitrag je Stück; mit dem echten Sortiment und den
   Einkaufspreisen aus `src/server/kalkulation.ts` sind es rund 1 €. Eine Aktion mit 200 Artikeln bringt nach Packen und
   Betreuung etwa 60–120 € – vor Kampagnenweg-Bonus und Empfehlungsprämie (je 50 €). → #39, #40, #41
2. **Preise sind nicht eingefroren.** Eine Preisänderung in `produkte.ts` ändert rückwirkend alle offenen Aktionen. Das
   blockiert jede Korrektur aus Punkt 1. → #37
3. **Die Website verspricht mehr, als das Sortiment hält** (Vergleich „2–5 € gegen 4 € bei anderen“, Texte mit 5 €,
   alte Sammel-Link-Erklärung). → #42
4. **Die ganze Arbeit liegt bei der Kontaktperson.** Sie tippt jede Haustür-Bestellung ein, Teilnehmende sehen nichts
   von ihrem eigenen Erfolg, nach dem Start kommt von uns kaum ein Impuls. → #46, #47, #44
5. **Online-Bestellungen gehen still verloren**, wenn die Bestätigungsmail nicht geklickt wird. → #45, #48
6. **Keine Wachstumsschleife.** Hunderte Käufer je Aktion sehen kein Angebot für die eigene Gruppe, und nach 90 Tagen
   sind die Kontaktdaten zufriedener Gruppen gelöscht. → #52, #53
7. **Kapital und Betrieb.** Wir kaufen vor und warten auf Geld ohne Erinnerung; Produktion läuft auf einem Raspberry Pi
   zu Hause. → #59, #64

## Reihenfolge

**M0 Fundament (zuerst, vor jedem Marketing-Euro)**
#37 Preise einfrieren → #38 Kernablauf-Test → #39 Marge sichtbar → **#40 Entscheidung Preise/Einkauf (Daniel)** →
#41 Belohnungen an Marge koppeln → #42 Aussagen korrigieren → #43 Trichter messen

**M1 Mitmachen ohne Reibung**
#44 Impuls-Mails · #45 unbestätigte Bestellungen retten · #46 „Mein Stand“ → #47 Teilnehmende tragen selbst ein →
#48 Teilnehmende bestätigen · #49 WhatsApp-Vorschau · #50 Bestellseite · #51 Anlegen kürzer

**M2 Wachstumsschleifen**
#52 Empfehlung in jeder Tüte · #53 Wiederholung nächstes Jahr · #54 Dankeseite · #55 Infoblatt-PDF ·
#56 Anlassseiten · #57 echte Referenzen · #58 Vormerken

**M3 Betrieb skaliert**
#59 GiroCode + Zahlungserinnerung · #60 Bestellschluss sonntags · #61 Einkauf je Lieferant · #62 Team-Mails bündeln ·
#63 Etiketten-PDF · #64 Umzug vom Pi · #65 Admin seitenweise · #66 Co-Leitung

Innerhalb eines Meilensteins zuerst `P0`. Tickets mit Label `entscheidung` brauchen Daniel, bevor Code entsteht.

## Was ich bewusst nicht machen würde

- **Keine Online-Zahlung, kein Shop für Einzelversand, keine Produktverwaltung im Admin** – passt zu den Grundsätzen und
  hält den Betrieb klein. Der GiroCode (#59) ist die einzige Zahlungshilfe.
- **Kein großes Sortiment.** Wenige Produkte mit gutem Deckungsbeitrag verkaufen sich leichter und packen sich schneller.
- **Keine Konten für Teilnehmende.** „Mein Stand“ arbeitet mit privatem Link, wie der Verwaltungslink.
- **Keine Werbung in Mails an Bestellende** ohne Einwilligung; Empfehlung läuft über Tüte und Webseiten.

## Arbeitsweise für die Umsetzung (Claude Opus)

Je Ticket ein Branch und ein Pull Request, Prompt:

```
Lies CLAUDE.md und docs/roadmap.md. Setze Issue #<nr> um (gh issue view <nr>).
Plane zuerst kurz, welche Dateien du änderst, dann setze um, prüfe gegen die Definition of Done
und die Akzeptanzkriterien im Issue. Öffne einen PR mit „Closes #<nr>“.
```

Bei Unklarheiten im Ticket: im Issue kommentieren statt raten. Zahlen (Preise, Prämien, Annahmen) stehen immer als
Konstante an einer Stelle, damit Daniel sie nach #40 ohne Codeänderung an mehreren Stellen anpassen kann.
