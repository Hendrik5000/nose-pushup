# Security- & Datenschutz-Audit (Alo 1.233, Phase 9)

Statischer Code-Audit des Repository-Stands (`main`, Alo 1.233). Umfang:
Quelltext-Analyse, **kein Penetrationstest, keine Live-Prüfung** — das bleibt
offen und wird hier bewusst nicht behauptet.

## 1. Befunde im Code (verifiziert per Suche über `src/`)

- **Kein `eval`, kein `new Function`:** 0 Treffer im Produktionscode.
- **Kein rohes `innerHTML`:** 0 Treffer. Einziges `dangerouslySetInnerHTML`:
  `src/components/ui/chart.tsx` (shadcn/radix Chart-Primitiv) — injiziert eine
  statische CSS-Zeichenkette für Chart-Tooltips, keine Nutzerdaten.
- **Externe Links:** alle `window.open`-Aufrufe nutzen
  `"noopener,noreferrer"` (`src/lib/nexus.ts`, `src/lib/health-connect.ts`).
- **Keine hartkodierten Secrets:** Service-Role-Key ausschließlich serverseitig
  über `process.env.SUPABASE_SERVICE_ROLE_KEY`
  (`src/integrations/supabase/client.server.ts`); kein `sk-or-`/`sbp_`-Token im
  Code oder in Committed-Env-Dateien.
- **BYOK (OpenRouter):** API-Schlüssel liegen seit Alo 1.206/PR #206 nur noch
  flüchtig im Tab-Arbeitsspeicher, nicht mehr in `localStorage`/
  `sessionStorage`; persistierte Alt-Kopien werden beim Start entfernt.
  Verbleibende Grenze (dokumentiert): aktive Seitenskripte können den Key
  während des offenen Tabs lesen.
- **Supabase-Zugriffe:** RLS wird als autoritativ behandelt; kontobezogene
  Queries filtern auf die eigene `user_id`/`id` (Stichprobe über die häufigsten
  Tabellen: profiles, workouts, daily_stats, health_entries, runs,
  user_achievements). Der Konto-Datenexport (Alo 1.233) liest ausschließlich
  eigene Zeilen und lädt nichts hoch.
- **Sensible Aktionen:** zentrale Erkennung über `src/lib/alo-permissions.ts`
  (9 Kategorien) mit Bestätigungspflicht, inkl. Mira-Computer-Use-Guard (PR #189).
- **Bilder:** `loading="lazy"`/`decoding="async"`-Hygiene sitewide (Alo 1.198,
  Test verankert).
- **Barrierefreiheit als Datenschutz-freundliche Basis:** keine Tracker- oder
  Analytics-Scripte im Quelltext gefunden; `lang="de"`, ehrliche Fehlerzustände.

## 2. Bekannte, bewusst offene Punkte

- **Kein Penetrationstest, keine Abhängigkeits-CVE-Prüfung in CI**
  (`npm audit` läuft nicht als Pflichtcheck). Empfehlung für die
  Datenbankphase: `npm audit` als gelegentliche manuelle Prüfung.
- **Datenschutz-Prüfung auf Prozess-Ebene** (AVV, Löschfristen, Server-Logs
  bei Vercel/Supabase) ist außerhalb des Codes und bleibt Owner-Thema.
- **Geräte-/Sitzungsverwaltung** (aktive Sitzungen anzeigen/beenden) braucht
  Auth-/DB-Funktionen und ist der Datenbankphase zugeordnet.
- **friend_app_shares-Migration** ist noch nicht live ausgeführt; das Teilen
  von Apps zwischen Freunden ist daher im Produkt noch nicht freigegeben.

## 3. Verankerung

- Regressions-Tests zu Encoding, A11y, Bild-Hygiene, Routen, Berechtigungen und
  Query-Hygiene laufen in der Testsuite (1243+ Tests). Dieser Audit ist ein
  Punkt-in-time-Bericht (2026-12-01) und sollte bei sicherheitsrelevanten
  Änderungen fortgeschrieben werden.
