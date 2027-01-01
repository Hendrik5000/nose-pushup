# Alo News

**Bereich:** Alo-App-Bibliothek und eigene Route `/news`. Designquelle: `DESIGN.md`, `docs/design/ALO-UI-PRACTICE.md`; bestehender `AppPageHeader`, semantische Theme-Tokens und Alo-Dock. Kein eigener Dock-Pin, damit die erlaubten Konto-/Datenbank-IDs nicht verändert werden.

## Datenquellen und Grenzen

- Bestehende, bereits im aktuellen Konto bestätigte Postfach-Einträge des Typs `feature_release` werden als offizielle Mitteilungen angezeigt. Die vorhandene Postfach-Admin-Funktion bleibt unverändert. Keine Privatnachrichten, Anrufer, Freunde, Senderbilder oder andere Aktivitäten in der News-Ansicht. Kein zusätzliches DB-Lesen, kein Markieren als gelesen, kein Versand, kein neuer Anbieter.
- Ausgewähltes, im Code gepflegtes Archiv auf Basis tatsächlicher gemergter PRs. Zeitpunkt ist der Merge in main (Berliner Datum), nicht pauschal das Veröffentlichungsdatum. Quellen verlinken auf die öffentlichen GitHub-PRs: #1029, #1033, #1034, #1035, #1036, #1040, #1041, #1042. Die letzte im Archiv belegte Zeit ist 01.01.2027 00:01:11 UTC.
- Neue offizielle Mitteilungen erscheinen durch den bereits vorhandenen Postfach-Mechanismus. Neue Code-Archiv-Einträge müssen mit belegtem Merge in `src/lib/alo-news.ts` ergänzt werden. Es gibt keinen automatischen GitHub-Livefeed.
- Die Saison-Seite ist direkt verlinkt; Der gemergte Event-PR #1042 ist im Code-Archiv belegt; sein Merge-Zeitpunkt ist keine Live-Veröffentlichung. Keine Veränderung an Saison-, Belohnungs- oder Event-Logik.
- Suche und Filter bleiben in Komponenten-Zustand; keine Speicherung, keine externe Suche oder KI-Anfrage. Keine API-Schlüssel, Nutzerdaten oder Produktionsmigration.
- Mira-Recherche: ein ausdrücklich ausgewählter kostenloser OpenRouter-Zugang, keine automatische Umstellung von Gemini. Öffentliche Themen werden erst durch den Klick an die bestehende Websuche gesendet. Bis zu drei validierte HTTPS-Quellen werden gelesen; falls nur echte Suchauszüge verfügbar sind, werden sie entsprechend markiert. Genau eine Mira-Anfrage mit Thema, nummerierten öffentlichen Auszügen und Anweisung, diese ausschließlich als Belege zu behandeln. Strenge Ausgabevalidierung, echte Quelllinks aus Suchergebnissen, keine erfundenen Links. Artikel bleiben lokal in der aktuellen Ansicht, kein Versand oder Speichern. Abbruch und Kontowechsel stoppen weitere Arbeit; schon abgeschickte Anfrage kann nicht zurückgenommen werden.

## Abnahme

`tests/alo-news.test.ts`: Datenisolierung, Ablehnung nicht bestätigter/fremder Einträge, keine ausgelesenen Referenzen oder Senderdaten, Quellen, Berliner Datumswechsel und Filter. `tests/browser/alo-news.spec.ts`: synthetisches Konto, Library-Einstieg, echte Ansicht, Filter, Quell- und Saisonlinks, leere Treffer, 320/390 px und keine Postfach-Schreibzugriffe. Bestehende Desktop- und Accessibility-Suites prüfen die neue Seite. Vollständige GitHub-CI und echte Geräte-/Live-Abnahme bleiben bis zum bestätigten Ergebnis getrennt.

`tests/alo-news-research.test.ts` und zusätzlicher Browser-Test: öffentliche Quellen, echte Stufen, Auswahl Free ohne Google-Fallback, keine privaten Themen/URLs, ungültige Quell-IDs verworfen, Abbruch und Kontowechsel ohne Modellanfrage.

## Artikel-Aktionen

Fertige Mira-Artikel lassen sich ausdrücklich kopieren oder als kontogebundene Kopie in Alo-Notizen (Schnellablage) sichern. Die Kopie enthält den KI-Hinweis, Artikeltext, nummerierte echte Quellenlinks und Auszugsart; keine rohen Quellenauszüge. Ein je Artikel stabiler Request-ID verhindert Doppelspeicherung. Aktuelles Konto und Konto-Epoche müssen übereinstimmen, auch nach erneutem Login ins gleiche Konto. Kein automatischer Schreibzugriff; Cloud-Synchronisierung folgt ausschließlich der bestehenden Workspace-Einstellung. Tests: `tests/alo-news-article-actions.test.ts` und erweiterter Browser-Ablauf mit Clipboard, explizitem Speichern und Wiederholung ohne Duplikate.

## Design-Abgleich mit der Übungsbibliothek

Die bisherige News-Ansicht wiederholte Einleitung, Navigation und Funktionsbeschreibung in mehreren gerahmten Blöcken. Die Übungsbibliothek priorisiert stattdessen eine starke primäre Aktion und schnell erfassbare Karten. News übernimmt dieses Prinzip, ohne Übungsillustrationen zu kopieren: ein eigener kompakter Mira-Recherche-Hero mit farbiger redaktioneller Symbolkomposition, deutlich sichtbarer Aktion, expliziter Free-Auswahl und zuklappbaren Datenschutzdetails; Saison/Postfach stehen gleichwertig in einer kurzen Reihe. Datum, Kategorie, Titel und Quellstatus sind im Feed direkt sichtbar, Details erst auf Wunsch. Die sekundäre Archivsuche/Kategorien öffnen sich über einen kompakten Filter-Button (auch per Tastatur); so konkurrieren keine zwei Suchfelder auf dem Startbildschirm. Der öffentliche Web-/Mira-Free-Hinweis ist im Datenschutz-Disclosure sichtbar. Der Quellenstatus bleibt ausdrücklich Code-Merge statt Live-Nachweis. Verhalten, Datenquellen, Kontotrennung, Modellwahl und Speicher-Aktionen bleiben erhalten. Browser-Abnahme misst die Position der primären Aktion und des ersten Updates bei 320/390 px in Hell/Dunkel, überprüft die Shortcut-Reihe, Details und bestehende Zugriffstests; reduzierte Bewegung wird respektiert.
