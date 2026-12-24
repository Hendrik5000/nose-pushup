# Mira account keyring: validated scope and release gates

Lovable’s read-only check on 2026-12-19 confirmed that Alo’s active production project is the one currently bound in the app, and that Supabase Vault is already installed. No independent staging database was found. The separate Supabase project visible through the connector must not be used by mistake.

The inspection was saved as a Lovable edit. Its preview branch had diverged from GitHub main, so this note preserves the findings without restoring unrelated environment, dependency, generated DB-type, or preview sign-in differences.

- The draft stays off by default. Existing tab-only keys keep working.
- Use an isolated, disposable database running the Vault extension. Never use real keys for tests.
- Run the database check `supabase/tests/mira_account_keyring.sql`, the provider tests and a two-account UI test. Check that unavailable storage does not break chat, no plaintext comes back to the browser, and switching accounts while a request is pending cannot save for the other account.
- Pin and reconcile the migration history with the actual production project. Obtain explicit owner approval for the one migration and feature flag; do not re-enable automatic migrations. Never apply the draft migration to the unrelated connected project.
- Keep the flag off if staging, ownership checks, access or approval are missing. No credentials or production data were changed during planning.
