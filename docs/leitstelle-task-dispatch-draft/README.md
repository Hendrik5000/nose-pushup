# Leitstelle: isolierter Auftrags-Entwurf

Dieser Entwurf ist nicht Teil des laufenden Alo-Servers. Er führt keine Produktionsmigration aus, erstellt keine echten Agentenzugänge und sendet nichts. Die Tests verwenden neu angelegte temporäre SQLite-Dateien und zwei getrennte Verbindungen.

- Der bestätigte Eigentümer gibt einen Auftrag bewusst frei. Eine eindeutige Auftrags-ID gehört pro Eigentümer genau einem Agenten. Gleiche Wiederholung ist idempotent; geänderter Inhalt oder ein anderer Empfänger kollidieren.
- Die atomare Annahme liefert Auftragsinhalt nur beim ersten erfolgreichen Übergang. Wiederholungen und konkurrierende Annahmen dürfen keine zweite Ausführung auslösen.
- Nur der passende Agent mit derselben Annahmekennung kann abschließen. Ein erneuter identischer Ergebnisnachweis ist idempotent; anderslautende Ergebnisse überschreiben nicht.
- Der Eigentümer kann einen noch nicht angenommenen Auftrag bewusst stornieren. Angenommene Aufträge werden nicht automatisch abgebrochen oder neu zugewiesen.
- Ein widerrufener Grant sperrt weitere Agentenoperationen. Annahme ohne Abschluss bleibt sichtbar und muss bewusst untersucht werden; kein stilles Requeueing.
- Vor Integration: vorhandene Studio-Mail-Authentifizierung und Grant-Prüfung serverseitig wiederverwenden, Speicher/Transaktionsverhalten auf der tatsächlichen Laufzeit prüfen, ausdrückliche Freigabe und sichere Statusanzeige bauen. Echte Verbindung erst nach erfolgreichem autorisiertem Handshake. Kein automatischer Zugriff auf andere Geräte, Konten oder private Daten. Kein Freitextfilter ersetzt die nötige Empfänger-/Inhaltsprüfung.

Lokaler Test: `node --test queue.test.mjs`.
