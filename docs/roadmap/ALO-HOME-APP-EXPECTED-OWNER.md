# Kontowechsel-Schutz für Home und Marketplace

Der bestehende App-Abgleich ist jetzt einmal im regulär angemeldeten Layout verankert und lädt im Hintergrund, auch wenn Alo wie vorgesehen standardmäßig Mira öffnet. Home und Marketplace lösen nur Ereignisse aus und verwenden dieselbe Statusanzeige. Der App-Abgleich speichert nur eigene App-Namen und die Version/Aktivierung selbst veröffentlichter Apps, nicht Berechtigungen, Hintergründe oder Spielstände. Bereits bestehende Zeilen und die CAS-Revisionslogik bleiben erhalten.

- Der neue RPC nimmt die erwartete Konto-ID explizit entgegen und vergleicht sie im selben Datenbankaufruf mit `auth.uid()`. Gästekonten und unberechtigte Nutzer bleiben ausgeschlossen.
- Der bisherige RPC bleibt während der Veröffentlichung kompatibel, ist aber jetzt ein Invoker. Die privilegierte Funktion liegt in einem nicht öffentlichen Schema mit leerem `search_path` und unveränderten App-Eigentums-/Adminprüfungen.
- Ein Konto-Epoch schützt den laufenden Browser-Abgleich auch bei A → B → A. Nach jeder Schreibantwort wird die Identität erneut geprüft, bevor lokale Bestätigungen oder Ereignisse übernommen werden.
- Die Migration ändert keine bestehenden Datensätze, Tabellenrechte oder RLS-Policies. Isolierte PGlite-Tests prüfen Konto-A/B, Gast, Anonym, direkten Schreibzugriff, CAS, Fremd-App, Versionsvalidierung und alte Clients.

Bis zum Release gelten die Tests als lokale, synthetische Nachweise. Ein realer Gerätewechsel ist separat zu prüfen.
