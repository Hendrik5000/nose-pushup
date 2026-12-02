# Deployment, Migrationen und Rollback (Alo 1.233, Phase 9)

Dokumentiert den tatsächlichen Deploy- und Migrationsstand. Diese Datei beschreibt
nur verifizierbare Fakten aus dem Repository — keine versprochene Live-Abnahme.

## 1. Hosting und Deployment

- **Plattform:** Vercel, konfiguriert über `vercel.json`
  (`buildCommand: npm run build`, `installCommand: npm ci --no-audit --no-fund`).
- **Projekte:** `nose-pushup` und `nose-pushup-c7wl` (Preview). Beide laufen im
  Vercel-Free-Plan; das Tageslimit (`api-deployments-free-per-day`) hat in der
  Vergangenheit mehrfach zu abgelehnten Deploys geführt (siehe Notion-Chronik 19.11.2026).
- **Auto-Deploy:** pausiert. Die Live-Veröffentlichung unter alo-web.lovable.app
  erfolgt **manuell durch den Owner**. CI (Lint & Build, Android Agent Build,
  Vercel Preview) läuft automatisch je Push/PR.
- **PWA-Header:** `vercel.json` setzt `Cache-Control: no-cache, no-store,
  must-revalidate` für `/sw.js` und den korrekten Content-Type für
  `/manifest.webmanifest` — ein Rollback der App muss daher auch den
  Service-Worker-Cache berücksichtigen (Nutzer müssen ggf. einmal neu laden;
  Recovery bei veralteten Route-Chunks existiert seit PR #205).

## 2. Datenbank-Migrationen (Supabase)

- **Ort im Repo:** `supabase/migrations/` (67 SQL-Dateien, Stand Alo 1.233;
  Benennung `<timestamp>_<slug>.sql`).
- **Ausführung:** manuell durch den Owner (Supabase-Dashboard/CLI). Der
  automatische „Supabase Preview“-CI-Check ist optional und überspringt sich
  regelmäßig selbst.
- **Verbindliche Reihenfolge ab 19.11.2026:** Datenbankarbeiten sind gesperrt,
  bis alle nicht-DB-Punkte der Alo-Roadmap abgeschlossen sind — keine
  SQL-Schreibzugriffe, Migrationen, RLS-/Policy-Änderungen oder
  Schemaänderungen. Ausnahme: manuelle Ausführung bereits im Repo liegender
  Migrationen durch den Owner (z. B. `20261117150000_friend_app_shares.sql`,
  ohne die das Teilen von Apps mit Freunden live nicht funktioniert).
- **Neue Migrationen während der Sperre:** werden nicht erstellt. Das
  `friend_app_shares`-Statement liegt bereits im Repo und wartet auf die
  kontrollierte, manuelle Ausführung nach Sicherheitsprüfung.

## 3. Rollback

- **Frontend:** Vercel hält frühere Deployments vor; ein Rollback ist über
  „Deployments → Promote to Production“ des letzten als gut befundenen
  Builds möglich. Ergänzend kann der Owner jeden gemergten Commit über
  Vercel neu deployen. Es existiert **kein automatisierter Rollback-Test** —
  das Verfahren ist manuell und wird hier bewusst nicht als geprüft behauptet.
- **Datenbank:** Migrationen sind in der Regel nicht rückwärts lauffähig.
  Vor jeder manuellen Migration sollte der Owner im Supabase-Dashboard einen
  Backup-/Wiederherstellungspunkt prüfen. Automatische Wiederherstellungspunkte
  sind nicht eingerichtet und gehören in die spätere Datenbankphase.
- **Service-Worker:** Nach einem Frontend-Rollback können Nutzer noch die alte
  `sw.js` im Cache haben. Der Cache wird bei erneuter Verbindung aktualisiert;
  hartnäckige Fälle werden durch hartes Neuladen gelöst.

## 4. Ehrliche Grenzen

- Kein Staging-/Produktions-System-Trennungskonzept dokumentiert; Preview- und
  Produktionsprojekt teilen sich den Free-Plan.
- Keine automatisierten Migration-/Rollback-Tests, keine Uptime-Messung,
  keine Ladezeit-Messung in CI. Echte Geräteabnahme bleibt Owner-Arbeit.
- Diese Datei ersetzt keine Betriebsanleitung; sie dokumentiert den Stand
  zum Zeitpunkt von Alo 1.233 (2026-12-01) und muss bei Änderungen des
  Deploy-Prozesses aktualisiert werden.
