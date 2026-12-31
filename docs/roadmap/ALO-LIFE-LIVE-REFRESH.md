# Alo Life RPG: aktueller Fortschritt ohne Kontowechsel-Rennen

Life RPG, Alo Worlds und Alo Universe verwenden denselben lesenden Fortschritts-Hook. Bereits vorhandene Fähigkeiten und Belohnungen bleiben unverändert.

- Tatsächliche Änderungen im Arbeitsbereich, relevante lokale Aktivitäten, kontogebundene Speicheränderungen oder Rückkehr zur App lösen einen zusammengefassten Leseabgleich aus.
- Es gibt keine automatische Abfrage im Zeitintervall, keine neue XP-Vergabe und keine zusätzlichen Datenbank-Schreibrechte.
- Konto und Konto-Epoch werden mit jedem Ergebnis verbunden. Ein alter Antwortstand wird weder nach Konto-Wechsel A → B noch A → B → A angezeigt.
- Ein Lesevorgang gleichzeitig, höchstens ein nachgelagerter Abgleich bei parallelen Ereignissen. Die 250-ms-Verzögerung bündelt rasche lokale Änderungen.
