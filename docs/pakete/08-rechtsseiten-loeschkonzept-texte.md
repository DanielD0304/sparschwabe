# Paket 08 · Rechtsseiten, Löschkonzept, Texte und Betriebsmodus

Phase 1 · deckt RE-01, RE-02, RE-04, WE-02, WE-03 ab · setzt Paket 03 voraus

## Ziel

Die Website ist inhaltlich auf den echten Ablauf eingestellt, hat alle Rechtsseiten als pflegbare Struktur, löscht personenbezogene Daten automatisch und zeigt im Betrieb keine Prototyp-Elemente.

## Anforderungen

1. Rechtsseiten als echte Seiten statt `Platzhalterseite`: Impressum, Datenschutzerklärung, Nutzungsbedingungen für Gruppen, Hinweise für Bestellende. Inhalte als Markdown- oder MDX-Dateien unter `src/content/recht/`, damit Juristentexte ohne Code-Änderung eingesetzt werden können. Vorerst mit klar markierten Platzhaltertexten und Gliederung.
2. Footer verlinkt alle vier Seiten; Bestellweg und Anlegen verlinken die jeweils relevanten.
3. Löschkonzept:
   - Konfigurierbare Frist `LOESCHFRIST_TAGE` (Umgebungsvariable, Standard 90) nach Status „abgeschlossen“.
   - Danach werden Bestellerdaten (Name, E-Mail) anonymisiert, Teilnehmernamen durch „Teilnehmer 1…n“ ersetzt, Kontaktdaten der Aktion gelöscht. Mengen und Beträge bleiben für Statistik und Rechnung erhalten.
   - Ausführung über eine geschützte Route, die ein Cron des Hosters aufruft (Vercel Cron oder Coolify), plus manueller Button im Admin.
   - Kontaktanfragen nach derselben Frist löschen.
4. Auskunft und Löschung auf Anfrage (Admin): Suche nach E-Mail-Adresse über alle Tabellen, Export der gefundenen Daten als JSON, Löschen bzw. Anonymisieren mit einem Klick.
5. Texte an den Ablauf anpassen: FAQ (`src/data/faq.ts`), „So funktioniert es“, Zielgruppenseiten, Rechner, Mails. Kernaussagen: Lieferung an die Kontaktperson, Bezahlung bar oder per Überweisung an Sparschwabe, keine Online-Zahlung. Den Claim in `brand.ts` nicht eigenmächtig ändern, aber als offene Frage in der Zusammenfassung erwähnen.
6. Betriebsmodus: Bei `NEXT_PUBLIC_PROTOTYP=false` und `DEMO_DATEN=false` keine Prototyp-Hinweise, keine Demo-Aktionen auf der Startseite, kein Demo-Reset, keine vorhersehbaren Demo-Tokens. Test, der das prüft.

## Abnahme

- Test: Aktion älter als Löschfrist wird anonymisiert, Beträge bleiben gleich.
- Kein Vorkommen von „Platzhalter“ oder „Prototyp“ im ausgelieferten HTML bei Betriebsmodus, außer in den Rechtstexten selbst.
