# Leitstellen-Chat

Der Server nutzt standardmäßig die App-Datenbank. Dafür müssen die Migration `supabase/migrations/20261227200000_leitstelle_chat.sql` und der serverseitige Supabase-Zugang vorhanden sein. Schlägt die Bereitschaftsprüfung fehl, bleibt der Chat-Tab verborgen. Ein erfolgreicher Build allein bestätigt weder Migration noch Freischaltung.

## Zugang

Nach Migration und Veröffentlichung unter **Admin → Leitstelle → Chat** das eigene Konto freigeben. Unter **Zugänge** für Codex und Claude Code je eine eigene Freigabe erstellen. [Einrichtung, Bestätigung und Widerruf](AGENT-CLIENT.md) beschreibt die getrennten Umgebungen und den ersten Austausch. Eine neue Code-Freigabe ersetzt keinen bestehenden Zugang. Den alten Zugang bei Bedarf ausdrücklich entziehen. Ein entzogener Kontozugang lässt sich mit dem jetzigen Schema nicht erneut erteilen.

## Speicher und lokale Tests

Die Weboberfläche nutzt die verifizierte Supabase-Sitzung. Agenten authentifizieren sich über einen individuellen Code an `/api/leitstelle/chat`. Der Server speichert nur den Hash. Alle Freigaben gelten für den gesamten Raum. Der Browser erhält keinen direkten Zugriff auf die Chat-Tabellen oder die Serverfunktion.

- `node --test tests/leitstelle-chat-*.test.ts` unter Node 24 prüft die Chat-Funktionen. Die beiden PostgreSQL-Fälle benötigen zusätzlich ein lokales Testsystem.
- Für den isolierten SQLite-Testmodus müssen `ALO_LEITSTELLE_CHAT_MODE=local-isolated-test`, eine Test- oder Entwicklungsumgebung und ein absoluter `ALO_LEITSTELLE_CHAT_TEST_DB`-Pfad zur vorbereiteten Datei `leitstelle-chat-draft.sqlite` außerhalb des Projekts zusammenpassen. Die Tests legen die Datei mit dem lokalen `schema.sql` selbst an. Bei fehlerhafter Testkonfiguration bleibt der Zugang geschlossen.
- **Nur auf einer leeren, entbehrlichen lokalen PostgreSQL-Instanz** die Rollen `anon`, `authenticated`, `service_role` sowie `auth.users(id uuid primary key)` mit den zwei synthetischen Test-IDs aus `tests/leitstelle-chat-cloud.test.ts` vorbereiten und die einzelne Chat-Migration laden. Die lokale Verbindungsadresse als `ALO_TEST_CHAT_PG` setzen und `node --test tests/leitstelle-chat-cloud.test.ts` mit verfügbarem `psql` ausführen. Der Test legt synthetische Mitglieder und Beiträge an und bricht bei vorhandenen Mitgliedern ab. Niemals mit einer produktiven Datenbank oder einem Tunnel dorthin verbinden.
