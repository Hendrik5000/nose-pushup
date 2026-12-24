# Archivierter Testentwurf: PR #527

Dieser Ordner ist ein **inaktives Archiv** des bisherigen Testentwurfs (Draft opt-in account storage for Mira provider keys). Die ursprüngliche Fassung bleibt in der Git-Historie des PRs (Commit `73d3f6098d2c6f22d0bb6d36c87697b364e83b5d`) erhalten. Die archivierten Dateien enden bewusst auf `.txt`; sie sind keine Migrationen, keine laufenden Tests und keine eingebundenen Komponenten.

## Sicherheitsgrenze

- Kein Produktiv-Schema, keine Berechtigungen, keine Kontodaten und keine App-Funktion werden in diesem PR aktiviert.
- Die notwendige Abnahme im vorhandenen isolierten Lovable-Testentwurf und eine gesonderte Freigabe zur Produktion bleiben offen.
- Alle bisherigen Test- und Freigabehinweise in den Originaldateien bleiben relevant. Nicht gegen die Produktivdatenbank ausführen.

## Archivierte Quellpfade

- `docs/mira-account-vault-release-checklist.md` → `docs/mira-account-vault-release-checklist.md.txt`
- `docs/security/keyring-role-fixture.mjs` → `docs/security/keyring-role-fixture.mjs.txt`
- `docs/security/mira-keyring-boundary.md` → `docs/security/mira-keyring-boundary.md.txt`
- `supabase/tests/mira_account_keyring.sql` → `supabase/tests/mira_account_keyring.sql.txt`
- `tests/mira-account-vault.test.ts` → `tests/mira-account-vault.test.ts.txt`

## Nicht in die Hauptversion übernommen

- `src/components/AiProviderSettings.tsx` — nur in der ursprünglichen PR-Historie.
- `src/components/mira/SuperAiPage.tsx` — nur in der ursprünglichen PR-Historie.
- `src/integrations/supabase/types.ts` — nur in der ursprünglichen PR-Historie.
- `src/lib/ai-providers.ts` — nur in der ursprünglichen PR-Historie.
- `src/lib/mira-account-identity.ts` — nur in der ursprünglichen PR-Historie.
- `src/lib/mira-account-keys.functions.ts` — nur in der ursprünglichen PR-Historie.
- `src/lib/mira-account-keys.server.ts` — nur in der ursprünglichen PR-Historie.
- `src/lib/super-ai.functions.ts` — nur in der ursprünglichen PR-Historie.
- `supabase/migrations/20261220002500_mira_account_keyring.sql` — nur in der ursprünglichen PR-Historie.
