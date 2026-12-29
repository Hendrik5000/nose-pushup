# Sicherheitsabgleich (ALO-197) – Stand 28.12.2026

**Umfang:** Quelltext, Migrationen und isolierte Tests in einer lokalen PostgreSQL-Testdatenbank (PGlite). Keine Abfrage der echten Datenbank, kein Penetrationstest, keine Live-Prüfung. „Im Code belegt“ heißt daher nicht „live wirksam“: Ob eine Migration produktiv angewendet ist, wurde nicht geprüft.

**Wichtigste Lücke:** Die Roadmap nennt 14 Einzelfunde aus dem Lovable-Sicherheitsscan. Ihre Texte liegen nicht im Repository. Sie konnten deshalb **nicht** einzeln zugeordnet werden, und ALO-197 bleibt offen. Benötigt wird der Export der 14 Funde aus Lovable (Hendrik).

## Befunde

| Nr. | Befund | Status | Nachweis | Verantwortlich |
|---|---|---|---|---|
| 1 | Seitenspeicher: Eine langsame Antwort aus einer beendeten Anmeldung landete nach dem Kontowechsel im neuen Speicher. Lesen durch ein fremdes Konto war nicht möglich, weil die Konto-ID im Schlüssel steht. | Behoben in PR #915 | `src/lib/page-memory.ts` (`pageKeeper`), `src/lib/cached-read.ts`, `tests/page-memory.test.ts`, `tests/cached-read.test.ts` | PR #915 |
| 2 | **Plank-XP ohne Obergrenze:** ein selbst gespeicherter Eintrag kann beliebig viele XP geben. | **Offen**, Entwurf liegt bereit, nicht aktiviert | `docs/security/plank-xp-limit/`, `tests/plank-xp-limit.test.ts` | Freigabe: Hendrik |
| 3 | Persönliche Trainings sind Selbstauskunft: bis 1.000 Wiederholungen je Eintrag, beliebig viele Einträge, 10 XP je Wiederholung. Die Rangliste nach XP ist damit beeinflussbar. | **Offen**, Produktentscheidung | `supabase/migrations/20260705070946_…sql`, `20260801154145_…sql` (Policy) | Hendrik |
| 4 | Saisonpunkte, Battles, Profile und Erfolge: Schreibrechte und Wertung (PR #897). | Migration isoliert bestanden; Anwendung in Produktion nicht geprüft | `tests/reward-boundaries.test.ts` | Freigabe: Hendrik |
| 5 | Dart-Bonus (PR #902): nur Admin, 20 XP, einmal in 24 Stunden. | Isoliert bestanden, Regel unverändert | `tests/darts-xp-claim.test.ts` | dokumentierte Admin-Ausnahme |
| 6 | Dateien im Chat (`chat-uploads`): Lesen nur im eigenen Ordner oder als Mitglied der Unterhaltung. Bilder aus offenen Räumen sind für alle Angemeldeten lesbar. | Im Code belegt, offene Räume so gewollt | `supabase/migrations/20261030110000_nexus_friend_chat_images.sql` | – |
| 7 | Umleitungen beim KI-Anbieter könnten Schlüssel weitergeben. | Im Code gesperrt | `src/lib/ai-provider-fetch.ts` | – |
| 8 | Eigene Anbieter-Adresse als Weg ins interne Netz (SSRF). | Im Code gesperrt: Server nimmt nur OpenRouter und Google mit festen Adressen an | `src/lib/super-ai.functions.ts` | – |
| 9 | Serverabruf fremder Webseiten durch Mira. | Im Code begrenzt: feste Liste von Adressen, nur HTTPS, keine Umleitung, Größen- und Zeitgrenze | `src/lib/browser-agent.server.ts`, `tests/browser-agent.server.test.ts` | – |
| 10 | Anfragegrenze für Mira (20 je Minute) zählt nur im Arbeitsspeicher eines Serverprozesses. Bei mehreren Prozessen ist die wirkliche Grenze höher. Verbraucht wird der Schlüssel des Nutzers. | **Offen**, gering | `src/lib/super-ai.functions.ts` (`checkUserRateLimit`) | Folgeaufgabe |
| 11 | KI-Schlüssel, Uhr- und Health-Zustand auf geteilten Geräten. | Im Code belegt: wird bei Abmeldung und Kontowechsel gelöscht; KI-Schlüssel liegen nur im Arbeitsspeicher | `src/lib/sensitive-storage.ts`, `src/routes/__root.tsx`, `tests/ai-provider-catalog.test.ts` | – |
| 12 | Serverfunktionen ohne Anmeldung. | Geprüft: nur öffentliches Profil (freigegebene Felder) und Fehlerbericht (feste Felder, begrenzt) | `src/lib/public-profile.functions.ts`, `src/lib/error-reporting.server.ts` | – |
| 13 | Tabellen ohne Zeilenschutz (RLS). | Keine gefunden: für jede in den Migrationen angelegte Tabelle steht eine Aktivierung im Code | Suche über `supabase/migrations/` | – |
| 14 | Bekannte Lücken in ausgelieferten Abhängigkeiten. | Keine am 28.12.2026 | `npm audit --omit=dev`: 0 | – |

Die Nummern sind eine eigene Zählung und entsprechen nicht den 14 Lovable-Funden.

## Nebenbefund ohne Sicherheitsfolge

Das MCP-Werkzeug `log_workout` rät bei Plank zu `count: 0`; die Datenbankregel verlangt `count > 0`. Solche Einträge werden abgelehnt.

## Nächste Schritte

1. Lovable-Funde exportieren und jeder Zeile zuordnen.
2. Entscheidung über Nr. 2 und 3.
3. Nach der Freigabe prüfen, welche Migrationen produktiv angewendet sind.
