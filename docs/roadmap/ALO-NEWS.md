# Alo News

**Bereich:** Alo-App-Bibliothek und eigene Route `/news`. Designquelle: `DESIGN.md`, `docs/design/ALO-UI-PRACTICE.md`; bestehender `AppPageHeader`, semantische Theme-Tokens und Alo-Dock. Kein eigener Dock-Pin, damit die erlaubten Konto-/Datenbank-IDs nicht verändert werden.

## Datenquellen und Grenzen

- Bestehende, bereits im aktuellen Konto bestätigte Postfach-Einträge des Typs `feature_release` werden als offizielle Mitteilungen angezeigt. Die vorhandene Postfach-Admin-Funktion bleibt unverändert. Keine Privatnachrichten, Anrufer, Freunde, Senderbilder oder andere Aktivitäten in der News-Ansicht. Kein zusätzliches DB-Lesen, kein Markieren als gelesen, kein Versand, kein neuer Anbieter.
- Ausgewähltes, im Code gepflegtes Archiv auf Basis tatsächlicher gemergter PRs. Zeitpunkt ist der Merge in main (Berliner Datum), nicht pauschal das Veröffentlichungsdatum. Quellen verlinken auf die öffentlichen GitHub-PRs: #1029, #1033, #1034, #1035, #1036, #1040, #1041. Die letzte im Archiv belegte Zeit ist 31.12.2026 23:34:04 UTC.
- Neue offizielle Mitteilungen erscheinen durch den bereits vorhandenen Postfach-Mechanismus. Neue Code-Archiv-Einträge müssen mit belegtem Merge in `src/lib/alo-news.ts` ergänzt werden. Es gibt keinen automatischen GitHub-Livefeed.
- Die Saison-Seite ist direkt verlinkt; neue noch offene Event-PRs werden nicht als verfügbar behauptet. Keine Veränderung an Saison-, Belohnungs- oder Event-Logik.
- Suche und Filter bleiben in Komponenten-Zustand; keine Speicherung, keine externe Suche oder KI-Anfrage. Keine API-Schlüssel, Nutzerdaten oder Produktionsmigration.

## Abnahme

`tests/alo-news.test.ts`: Datenisolierung, Ablehnung nicht bestätigter/fremder Einträge, keine ausgelesenen Referenzen oder Senderdaten, Quellen, Berliner Datumswechsel und Filter. `tests/browser/alo-news.spec.ts`: synthetisches Konto, Library-Einstieg, echte Ansicht, Filter, Quell- und Saisonlinks, leere Treffer, 320/390 px und keine Postfach-Schreibzugriffe. Bestehende Desktop- und Accessibility-Suites prüfen die neue Seite. Vollständige GitHub-CI und echte Geräte-/Live-Abnahme bleiben bis zum bestätigten Ergebnis getrennt.
