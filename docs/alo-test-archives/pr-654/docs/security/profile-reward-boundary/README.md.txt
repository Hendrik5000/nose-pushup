# Profile reward boundary (draft, not a deployment migration)

The repository currently has an own-row profile insertion policy. Direct INSERT permissions must be limited to signup/profile fields. The existing reward guard checks `current_user`, but its SECURITY DEFINER mode makes the check ineffective for ordinary client statements. The candidate switches it to invoker rights and retains trusted reward functions' owner rights.

The included PGlite 0.6.4 fixture passes own-profile signup, rejects a different account and explicit initial coins, rejects client mutations of reward columns, and preserves a trusted reward function. The fixture is synthetic; it does not assert the deployed schema or apply a migration. Run from this directory with PGlite installed separately; never connect the fixture to real user data.

Before enabling: inspect exact existing column privileges and trigger definitions in the existing isolated Lovable test environment, test guest and account signup, profile update/avatar, and existing server reward flows. Then obtain separate production database approval and generate a migration through approved tooling. No production or test database changes are made by this documentation draft.

This does NOT fix fabricated self-reported workout or battle results creating season points/coins/Elo. Preserve personal workouts and historical records; separate competitive scores/rewards from user-entered stats until a trustworthy evidence/settlement route is defined. Never label client-side claimed sensor counts as verified proof. A change to whether ordinary workouts award competitive points is a product choice and needs a tested transition, not an unexplained reset.

References: https://supabase.com/docs/guides/database/postgres/row-level-security and https://www.postgresql.org/docs/current/sql-grant.html.
