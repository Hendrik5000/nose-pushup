# Alo News: versionierter Konto-Dock-Kandidat

**Status: vorbereitet, Frontend-Auslieferung hart deaktiviert. Keine produktive Ausführung oder Aktivierung.**

Der alte Präferenzschlüssel `dock-layout` akzeptiert eine feste Liste von App-IDs. Alte Clients verwerfen bei einer neuen ID in diesem _bekannten_ Schlüssel die gesamte Liste der Konto-Präferenzen. Deswegen keine Änderung am alten Validator oder an bestehenden Zeilen.

Die additive SQL-Datei [news-dock-v2.sql](./news-dock-v2.sql) ist bewusst nur unter `docs/security/supabase-cutover/` abgelegt, **nicht** unter `supabase/migrations/`. Sie erlaubt den neuen Schlüssel `dock-layout-news-v2` mit derselben strikten Struktur und begrenzten bekannten App-IDs plus `news`. Die bestehende Tabelle, RLS, Revisionstrigger und CAS-RPC werden unverändert verwendet. Ältere Clients überspringen den unbekannten Schlüssel und arbeiten weiter mit ihrem alten Dock. Es gibt keine automatische Kopie, keine Datenänderung und keine Rechteerweiterung. Gegen den bisherigen Constraint v11 aus `20261231093600_account_preferences_code_repository.sql` bleibt jede vorhandene Schlüsselvalidierung unverändert; nur der neue Schlüssel wird ergänzt.

## Gestaffelte Aktivierung (noch offen)

1. SQL getrennt begutachten und erst nach ausdrücklicher Freigabe auf Alo 2027 anwenden. Vor einer tatsächlichen Migration müssen alle inzwischen hinzugekommenen Präferenz-Constraints erneut abgeglichen werden. Nachweis der wirklichen Constraint-/RPC-/RLS-Semantik mit synthetischen Konten, ohne produktive Nutzerdaten zu verändern.
2. `NEWS_DOCK_V2_ENABLED` in `src/lib/news-dock-account-sync.ts` steht fest auf `false`. Solange die Freigabe aussteht, gibt es keine V2-Abfragen oder Änderungen; im separaten gerätelokalen News-Dock wird die fehlende Verfügbarkeit angezeigt. Erst eine getrennt freigegebene Änderung darf den Schalter aktivieren.
3. Der vorbereitete Client prüft bei einer ausdrücklichen Leseaktion Konto, Owner-Epoch, Backend und den versionierten Server-Validator. Die drei Anordnungen (dieses Gerät, bisheriges Konto-Dock, neues Konto-Dock) bleiben getrennt. Der erste Upload, spätere Änderungen und der Import aufs Gerät benötigen je eine ausdrückliche Bestätigung.
4. Versionierte Änderungen verwenden ausschließlich den vorhandenen CAS-RPC mit der zuletzt beobachteten V2-Revision. Der Geräteimport prüft die ausgewählte Revision erneut; unbestätigte, konkurrierende und kontoübergreifende Änderungen brechen ab. Das ältere Cloud-Dock bleibt erhalten. Eine separate lokale News-Anordnung wird nur durch ausdrücklich bestätigten Geräteimport ersetzt.
5. Erst nach Multi-Geräte-/Altclient-/Kontowechsel-Test die lokale Einschränkung im Dock-Editor gezielt entfernen. Keine automatische Rücksetzung oder stille Synchronisation.

Die PGlite-Prüfung lädt alle vorhandenen nummerierten Konto-Präferenzmigrationen und führt die separat abgelegte SQL-Datei ausschließlich in der synthetischen Datenbank aus. Sie deckt vorherige Zeilen, Legacy- und neue Allowlist, alte Client-Lesekompatibilität, unabhängige Revisionen, stale CAS, fremde Konten, Gast-/Anon-Zugriff und ungültige Inhalte ab. Die Controller-Tests decken außerdem die deaktivierte Funktion, fehlende Migration, kontogebundene Lese-/Schreibgrenzen und den ausdrücklich bestätigten Geräteimport ab. Das ersetzt keine produktive Abnahme.
