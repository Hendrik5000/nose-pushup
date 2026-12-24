# Verified season rewards — test draft, not a migration

2026-12-22: Lovable's scan showed one remaining critical finding group. It included directly awarding season points and coins from client-authored workout rows. The old trigger in `supabase/migrations/20260919121113_e14f13bb-3036-4b24-b9ac-9afa32bdaec7.sql` derives rewards directly from the reported count.

This draft separates a personal exercise log from competitive season settlement. Do not copy it into the active migration directory or execute it on the production database. It complements the profile and derived-stats guards in PR #654, but does not resolve every XP/challenge/achievement path in the scanner.

- Normal users retain their own workout logging. Inserting a workout does not automatically award season points or coins.
- The settlement function runs as the explicitly authorized service role, not with caller-provided identity. It checks the stored workout owner/count and active season.
- Receipt IDs and workout IDs are unique in a private, RLS-enabled ledger. A repeated request or a deleted/recreated log cannot reuse the same receipt. Coin and score writes are atomic.
- Existing balances and historical scores are not erased or retrospectively certified.
- Required before activation: implement/verify a server-only receipt issuer that independently validates sensor/provider evidence, authenticates ownership and time, and uses a stable evidence ID. A client count, client camera claim, or service role proxy of it is **not** independent verification. Never expose the server credential. Without this issuer, new season rewards would be unavailable to everyone. Define the visible distinction between personal/unverified workouts and competitive rankings, and choose a fair policy for historical balances. Verify actual database privileges/functions/triggers and run two-account tests in the already authorized isolated draft. Separate approval is required for changing the live database.
- Remaining critical paths: workout XP and achievement issuance from self-reported runs and challenges; handle separately, preserving personal progress. Club privacy and existing #651 are separate. No live security claim.

## Test

`node docs/security/verified-season-gate/test.mjs` with `@electric-sql/pglite` available, or use `ALO_SEASON_SOURCE_FILE` for the fetched original migration in a local fixture. No network or real user records. The test applies the actual season SQL against synthetic minimal tables, then the candidate, and checks role denial, ordinary logging without competitive reward, verified count mismatch, one successful reward, replay including log deletion/recreation, and another user's balance. It passed locally. This is not a test of the actual Lovable database or real evidence validation.

References: [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security), [database functions](https://supabase.com/docs/guides/database/functions).
