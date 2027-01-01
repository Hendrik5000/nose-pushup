# Native Alo-Event-Kalender

Kandidat auf Main `f95b83af68a11c285a51b7b04edae012f5fa136a`.

- In Alo News ist die native Kalenderansicht direkt unter der Postfach-Aktion erreichbar: aktives Event, Berliner Datumsbereich, vor Mitternacht der echte Neujahrs-Countdown, sonst nächster Termin. Der aufklappbare Kalender zeigt bis zu sieben tatsächlich bevorstehende Einträge.
- Jahresfenster, Ostersonntag, Zeitzone, Sommerzeit und Countdown kommen aus dem byteidentischen Web-Modul `src/lib/season-events.ts` (generiert durch `expo/sync-web.cjs`). Keine eigene zweite Terminliste oder Datumsinterpretation.
- Timer läuft nur bei sichtbarer App, aktualisiert an der nächsten relevanten Grenze und beim Vordergrundwechsel. Beim Unmount/Background entfernt; veraltete Timer können keine neue Arbeit beginnen. Fehlende Berliner Kalenderzeit wird als nicht verfügbar angezeigt.
- Kalenderansicht bleibt ausdrücklich **nur lesend**: keine Event-Spiele, Serien, Belohnungen, XP, Münzen oder neue Datenbankeinträge. Kein KI- oder Netzwerkaufruf. Native Event-Aktivitäten und deren Kontosynchronisierung sind separat zu portieren.
- Native Theme und kompakte Web-ähnliche Karte verwenden bestehende Texte, Farben und Bedienprinzipien. Trotz JSX-Fixture bleibt echte Abnahme auf 320/390 dp, Dark/Light, TalkBack, Foreground/Background und Hermes-Intl auf einem Android-Gerät offen.

Automatische Prüfungen: `node sync-web.cjs --write; node sync-web.cjs`, `node season-calendar-check.mjs`, `node season-render-check.cjs` und vorhandene Native-Suite. Keine Änderungen an App-Index, Bibliothek, Dock oder Emulator-/Paketprüfung.
