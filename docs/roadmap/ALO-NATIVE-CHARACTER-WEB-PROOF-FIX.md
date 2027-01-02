# Charakter: reale Web-Abfrage im Vergleich

Run #32 hat die tatsächlichen acht nativen App-Flächen einschließlich Charakter
vollständig erfasst; Android hat die vier synthetischen Kontofakten/Quellwerte
im geöffneten Charakter-Werkzeug bestätigt. Die Web-Seite hat das Charakterbild
ebenfalls erfasst, die vollständige Abnahme scheiterte aber an einem
Playwright-Locator: Der in `has` übergebene Locator enthielt den äußeren
Dialog erneut und konnte deshalb das verschachtelte `details` nie treffen.

Die Korrektur nutzt einen relativ zum jeweiligen `details` ausgewerteten
Summary-Locator mit eindeutigem Treffer und überprüft das tatsächlich geöffnete
Element. Jeder Zähler und seine Punkte müssen jetzt sichtbar in genau demselben
`dl > div` stehen. Keine Erwartung/Quelle wird entfernt, kein Fixturewert
verändert. Kein reales Konto, Provider, Produktionszugriff oder Schreibtest.
Eine erneute tatsächliche Web-/Android-Abnahme bleibt erforderlich.
Die vollständige TypeScript-Fixture ist lokal syntaktisch validiert. Der lokale
Chromium-Start war mangels installiertem Browser-Binary nicht möglich; die
wirkliche Locator-/Funktionsabnahme erfolgt im vorhandenen GitHub-Emulator-/Web-Lauf.
