# Verified competition UI — isolated test proposal only

Complements the standalone verified-competition database proposal. The two patches are NOT active application routes; do not merge, apply or deploy them until the existing isolated draft has been tested with a genuine independent event source and the actual generated Supabase client types. Keep personal workout logging, XP, streaks and historical balances intact. In no case should old personal profile metrics or self-entered season points become verified competition results.

- Season: verified standings query only `verified_season_scores` (current active season, points descending and user ID ascending for deterministic ties, 50 rows). Own verified score is queried separately, so a player outside the top 50 is not shown as unranked/zero. Guest cannot receive a fabricated #1 rank or share a ranking. The former own season points remain available in a collapsed, explicitly unverified section; no public query of historical standings. The existing reward shop and balance remain separate. No claim that every workout creates new coins.
- General leaderboard: same verified season table and sorting; global or accepted-friend scope only. Public profile lookup includes display name/avatar only, not mutable XP/streak/best/wins. No fallback on verified-source failure. Empty, inactive, unavailable and guest are distinct states.
- This proposal does not assert verified club points, battle wins or achievements. Those need independent review. Authentication lifecycle/account-switch behavior, actual row ownership and server privileges must be checked in the isolated draft; existing app-wide session guard is not represented by the browser fixture.

## Reproducible local browser fixture

Original route blobs at base c980ddfedb4e38b1105e915670f4ee19f16bf8c0:
- season: 9acc864dfccc80ac1d910dbed229deed5e6cb3ac
- leaderboard: c3015aadb6de309ef282d9c5c57f01da38189a7a

Extract the two routes from that exact commit into original/ and make copies in a temporary working tree as src/routes/_authenticated/season.tsx and leaderboard.tsx. Apply each .patch with patch -p1 there; copy the resulting .tsx files into candidate/. Run fixture/browser.cjs from fixture/ with the workspace test dependencies named in the file (esbuild, React, Playwright and headless Chromium; paths can be adjusted to installed local versions). The fixture uses exact candidate route components and original compact CSS plus a minimal utility CSS shell. Route, home link, share output and the Supabase client are local stubs. It does not contact any real account, database, network API or production app.

Passed at 320, 390, 1024 px: old own 3100 Elite points remain distinct from 20 Bronze verified points; old other-user records and previous-season data absent; current-season deterministic ties; separate own result outside top 50; accepted friends filtering; no legacy fallback when verification query fails; empty/no active season; guest cannot see a rank; no horizontal overflow or uncaught browser errors. Local screenshot evidence only. Full app build and real two-account / concurrent settlement tests have NOT run.

No new access grants, no network provider, no production data, no paid resources, and no new test environment. Existing Lovable isolated draft remains the next acceptance gate. The database and UI proposals do not establish independent evidence authenticity.
