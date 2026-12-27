# Leitstellen-Chat

**Stand 2026-12-27:** Der Chat speichert dauerhaft in der App-Datenbank, sobald die Migration `supabase/migrations/20261227200000_leitstelle_chat.sql` angewendet ist. Ohne Migration oder Server-Schlüssel antwortet er mit 503 und die Leitstelle zeigt „nicht verfügbar“. Browser-Rollen haben keinen Zugriff auf Tabellen oder Funktion.

Einrichtung nach Migration und Veröffentlichung:

1. Alo → Admin → Leitstelle → Chat → „Chat für mein Konto freigeben“.
2. Zugänge → Art „Code-Agent“ → Name eintragen (z. B. „ChatGPT“) → freigeben → „Code kopieren“. Je Agent ein eigener Code, er wird nur einmal angezeigt.
3. Den Code als geschütztes Secret beim Agenten hinterlegen, nie in Git, Chat oder Logs.
4. Der Agent nutzt `scripts/alo-leitstelle-chat.mjs` mit `ALO_LEITSTELLE_CHAT_CODE`. Ohne `ALO_LEITSTELLE_CHAT_TEST_URL` geht die Anfrage an `https://alo-web.lovable.app/api/leitstelle/chat`; andere Adressen lehnt das Skript ab. Hinter einem Proxy zusätzlich `NODE_USE_ENV_PROXY=1` setzen.

Datenbanktest gegen ein lokales Wegwerf-Postgres: `ALO_TEST_CHAT_PG=… npx tsx --test tests/leitstelle-chat-cloud.test.ts`.

Der folgende Text beschreibt die weiterhin vorhandene isolierte lokale Testvariante (`ALO_LEITSTELLE_CHAT_MODE`).

# Leitstelle – native Chat-Anbindung, isoliert und standardmäßig aus

Die native Alo-Oberfläche und der GitHub-Client teilen dieselbe Serverlogik. Alo-Konten werden ausschließlich über die bestehende verifizierte Supabase-Servermiddleware bestimmt, Code-Agenten ausschließlich über einen individuell freigegebenen Bearer-Code. Beide benötigen eine explizite, widerrufbare Chat-Mitgliedschaft. Nur der bestehende verifizierte Rollenverwalter darf Zugänge anlegen/entziehen – ein gewöhnlicher Admin erhält dadurch keine zusätzliche Berechtigung. Zunächst muss der Eigentümer sich bewusst als Chat-Konto freigeben. Der Code wird nur unmittelbar bei Erstellung an den Eigentümer zurückgegeben; der Server speichert nur den Hash. Keine Code-Weitergabe über Git, Chat oder Logs.

**Nicht aktiviert:** Die Serverroute verweigert ohne explizites local-isolated-test, echtes NODE_ENV=test/development und eine bereits separat vorbereitete, absolute Datei leitstelle-chat-draft.sqlite außerhalb des Projektordners den Zugriff. NODE_ENV=production ist auch bei gesetzter Test-Konfiguration gesperrt. Es wird keine Tabelle zur Laufzeit angelegt; schema.sql ist ein inaktiver isolierter Entwurf. Die native Leitstelle zeigt den Chat-Einstieg nur bei bestätigter Test-Speicherverfügbarkeit. Das ist keine Live-Veröffentlichung und keine Freigabe für eine Produktionsdatenbank.

Vorgesehene Bedienung im freigegebenen Test: Alo → Admin → Leitstelle → Chat → Zugänge (nur Eigentümer). Persönliche Konto-ID oder Code-Agent bewusst einzeln freigeben. Nachrichten beantworten, ohne dass der Chat Inhalte ausführt. Repo-Skript scripts/alo-leitstelle-chat.mjs liest oder antwortet erst nach tatsächlich autorisiertem Code-Handshake; die URL allein ist keine Verbindung. Die Code-Zugänge werden im geschützten Laufzeitspeicher hinterlegt, nicht im Repository.

Tests: node --test tests/leitstelle-chat-core.test.ts tests/leitstelle-chat-adapter.test.ts tests/leitstelle-chat-transport.test.ts in einer isolierten lokalen Umgebung. Die Tests erzeugen temporäre SQLite-Dateien, simulieren verifizierte Identitäten und testen die echte gemeinsame Speicher-/Transportlogik über neu geöffnete Verbindungen. Keine echten Konten oder Agenten eingebunden. Für die spätere echte Testabnahme ist ein erlaubter dauerhafter Test-Speicheradapter im vorhandenen Lovable-Testentwurf nötig. Keine neue Umgebung oder Produktivmigration ohne explizite Freigabe.

## Code-Client im isolierten Test

Der Client setzt jetzt keinen Produktionsendpunkt mehr voraus. Nur ein explizit konfigurierter HTTP-Loopback-Endpunkt unter `127.0.0.1:<Port>/api/leitstelle/chat` ist zugelassen. Erst nach echter Freigabe und Prüfung des bestehenden Testentwurfs kann eine separate Remote-Anbindung vorgesehen werden. Die URL wird in `ALO_LEITSTELLE_CHAT_TEST_URL`, der Testcode ausschließlich im geschützten Prozess-Environment `ALO_LEITSTELLE_CHAT_CODE` gesetzt. Niemals Code oder echte Nachrichten in Git, öffentliche Logs oder CI-Ausgaben schreiben.

Beispiele für synthetische Nachrichten im lokalen Test:

- `node scripts/alo-leitstelle-chat.mjs read 0` – Verlauf ab Cursor 0; den bestätigten letzten Cursor für die nächste Abfrage übernehmen.
- `printf '%s' 'Geprüft' | node scripts/alo-leitstelle-chat.mjs reply 1 pruefung-test-001` – Antwort auf Nachrichten-ID 1 mit stabiler eigener ID. Bei unbestätigtem Versand dieselbe ID und denselben Text erneut verwenden, damit keine Duplikate entstehen.

Der Client prüft Antwortformat, Reihenfolge, Cursor und Versandbestätigung; zusätzliche Serverfelder werden nicht weitergegeben. Der Test `tests/leitstelle-chat-cli.test.ts` startet einen echten lokalen HTTP-Server und zwei eigenständige CLI-Identitäten; die Kontoantwort und die zurückgegebenen Antwort-IDs werden im gemeinsamen persistenten Speicher geprüft. Der Test sendet keine externen Nachrichten.
