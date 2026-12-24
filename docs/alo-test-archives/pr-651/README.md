# Archivierter Testentwurf: PR #651

Dieser Ordner ist ein **inaktives Archiv** des bisherigen Testentwurfs (Security: Nexus-Zugriff nach Entfernen einer Freundschaft widerrufen). Die ursprüngliche Fassung bleibt in der Git-Historie des PRs (Commit `225ea68c454db2a180d207b3914639247fe4ce29`) erhalten. Die archivierten Dateien enden bewusst auf `.txt`; sie sind keine Migrationen, keine laufenden Tests und keine eingebundenen Komponenten.

## Sicherheitsgrenze

- Kein Produktiv-Schema, keine Berechtigungen, keine Kontodaten und keine App-Funktion werden in diesem PR aktiviert.
- Die notwendige Abnahme im vorhandenen isolierten Lovable-Testentwurf und eine gesonderte Freigabe zur Produktion bleiben offen.
- Alle bisherigen Test- und Freigabehinweise in den Originaldateien bleiben relevant. Nicht gegen die Produktivdatenbank ausführen.

## Archivierte Quellpfade

- `docs/security/nexus-fixture-helpers.sql` → `docs/security/nexus-fixture-helpers.sql.txt`
- `docs/security/nexus-policy-test.mjs` → `docs/security/nexus-policy-test.mjs.txt`
- `docs/security/nexus-revocation.md` → `docs/security/nexus-revocation.md.txt`

## Nicht in die Hauptversion übernommen

- `src/components/chat/LocalChatShell.tsx` — nur in der ursprünglichen PR-Historie.
- `src/lib/nexus-cloud.ts` — nur in der ursprünglichen PR-Historie.
- `supabase/migrations/20261222110000_nexus_revoke_stale_chat_access.sql` — nur in der ursprünglichen PR-Historie.
