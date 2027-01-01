# Alo: öffentliche Seiten, Sports-Quellen und Backend-Abgleich

Prüfstand: Main 9e0aacd806efd7a7b0fe96c0ea88fd1350f8e99b. Keine Produktionsumstellung,
keine Datenbankmigration, keine Schlüsseländerung und kein kostenpflichtiger Anbieter.

## Sports

Der Browser rief TheSportsDB direkt aus `sports-store.ts` (Spielpläne, Tabellen, Wappenlisten,
Spiel-Lookup) und `football-match-statistics.ts` (Statistiken) auf. Bei einer fehlenden
CORS-Freigabe konnten die Abrufe nicht ankommen. Jetzt ruft der Client die öffentliche
Same-Origin-Serverfunktion auf. Ein Serverabruf ist keine Garantie für verfügbare Daten:
Anbieterfehler, nicht verfügbare Statistik und Gratis-Limits bleiben eindeutig sichtbar.
OpenLigaDB und die Wappen-URLs bleiben wie zuvor; keine neuen Anbieter.

Der Server verwendet ausschließlich den dokumentierten öffentlichen v1-Gratiszugang und die
bekannten Endpunkte (feste Liga-IDs, Liga-Namen, Saisonformat bzw. beschränkte Spiel-ID).
Keine vom Nutzer wählbare Ziel-URL, keine Weiterleitungen, keine Cookies oder Kontodaten,
kein Schlüssel aus dem Environment und kein Premium-Fallback. Gleichzeitige identische
Anfragen werden gebündelt. Je Serverprozess sind höchstens 24 neue Upstream-Abrufe pro Minute
und vier gleichzeitige Abrufe vorgesehen, mit maximal 64 Cache-Einträgen, 60 Sekunden
Ergebnis-Cache, kurzer Fehlerpause, einer Minute Pause bei 429, 7 Sekunden Timeout und
1 MiB Antwortlimit. Diese Grenzen sind pro Prozess, kein globaler verteilter Rate-Limiter.
Keine automatische Wiederholung. Der Browser fällt nicht auf einen direkten CORS-Abruf zurück.

Anbieter: [TheSportsDB Free Sports API](https://www.thesportsdb.com/API.php) und
[API Guide](https://www.thesportsdb.com/docs_api_guide). Der Anbieter dokumentiert
30 Abrufe pro Minute und endpunktspezifische Gratis-Limits; kein Anspruch auf einen vollständigen
Live-Spielplan. Die UI nennt deshalb fehlende bestätigte Spiele statt erfundener Ergebnisse.

## Öffentliche Einführungen

Vorher mountete StandaloneAppShell automatisch PublicIntro, das mit kurzer Wartezeit
ein FeatureIntro-Modal und eine animierte Vorschau öffnen konnte. Auf /sports, /football und
/marketplace ist die vorhandene Erklärung jetzt eine kleine freiwillige Text-Aufklappbox.
Kein automatisches Dialogfenster, kein Autofokus und kein Warte-Overlay; die App bleibt
sofort bedienbar. Bestätigung und die bestehende Einstellung für weniger Einführungen
bleiben lokal kontogebunden. Authentifizierte Feature-Intros anderer Seiten bleiben unverändert.

## Lokales Backend vs. Produktion

`src/integrations/supabase/publicBackendConfig.ts` trennt bewusst den Produktionsstand
ALO 2027 (Projekt-ID und passende URL) von lokaler Entwicklung und isoliertem CI.
`resolveAloPublicBackend` verwendet in Produktion die geprüfte öffentliche Konfiguration,
lokal die Umgebungswerte. `backendScope.ts` ergibt bei widersprüchlicher Projekt-ID/URL keinen verifizierten Storage-Scope.
Das allein bestätigt weder eine erfolgreiche noch eine verweigerte tatsächliche Anmeldung.
Ein lokaler Audit-Mismatch ist daher kein Nachweis einer falschen Produktionsdatenbank.
Für einen echten lokalen Verbindungstest müssen die zusammengehörigen lokalen Werte im
autorisierten Entwicklungsumfeld geprüft werden. Keine Änderung an der Produktionskonfiguration,
keine Zugangsdaten ausgegeben.

## Nachweise

Die Proxy-Unit-Tests prüfen die vollständige Allowlist, ungültige URLs/Parameter, Cache und
Bündelung, keine Credentials/Redirects, Rate-/429-Pause, Antwortgröße, Fehlerformate und
Timeout. Browser-Tests simulieren echte Serverfunktions-Antworten, zeigen den tatsächlich
gerenderten Spielplan, verbieten direkte TheSportsDB-JSON-Abrufe, unterscheiden unvollständige
Quellen und prüfen neue öffentliche Besuche auf Sport und Marketplace ohne Modal.
