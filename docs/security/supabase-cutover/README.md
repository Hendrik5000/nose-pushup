# Independent Supabase security rehearsal

These SQL files are **inactive candidates**, not automatic migrations. They are intended for the new independent project after a separately reviewed migration. Do not execute them against the original Lovable production backend.

- `achievement-once.sql` guards the exact inherited achievement implementation (including the existing nemesis condition), requires a non-null matching account and awards XP only if the unique achievement insert actually succeeds. It preserves current balances, conditions and existing awards.
- `rank-projection.sql` replaces the inherited security-definer profile view with a security-invoker view over a private, read-only projection of the same existing leaderboard fields. Registered users can read that projection; guests and anonymous callers cannot. Profile health and other private fields never enter it. Seed and trigger installation are atomic; writes are locked briefly and no profile data is changed.
- `original-achievement.sql` is the exact inherited function definition, retained solely as a synthetic test fixture. It must not be used as a migration.
- The isolated regression test checks preserved values, a simulated unique-insert conflict, a legitimate nemesis achievement, no cross-account/anonymous award, no guest directory, no direct projection write, corresponding profile removal, and the invoker view setting. A test fixture is not production acceptance.

## Cutover gate

Keep the original backend intact while testing against the new backend. Verify a migrated Google account retains its original database identity. Configure only basic `openid`, `email`, and `profile` scopes and verify the actual consent flow, not a Google test-mode assumption. Verify email/password login **and password recovery** using an authorized test mailbox that is not an organization-team mailbox. Supabase default SMTP restricts delivery; do not make an Alo user a project administrator to solve this. Configure authorized free mail delivery if needed.

Reconcile all changes since the initial export, including edits and deletes, before switching: accounts, workouts, rewards, chats and new attachments. Avoid parallel writes and old offline-queue replay. Lovable exports have a 24-hour limit; a fresh complete export or verified equivalent delta is needed, not just row totals. Preserve one write authority and a rollback plan that also reconciles destination writes. Do not remove the original Lovable database.

[Supabase Auth SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Google OAuth](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Lovable export and migration](https://docs.lovable.dev/introduction/support-policy)
