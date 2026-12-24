# Private club league — isolated test draft

Lovable reported that private club participation and weekly activity can be seen by any signed-in user. The existing `club_league()` is a SECURITY DEFINER aggregate over every club, without checking visibility or membership. The original `is_club_member(club,user)` function also accepts arbitrary user IDs while authenticated callers have EXECUTE.

This proposal defaults every existing/new club to private. Only real owner opt-in plus individual member opt-in can make a club's consenting aggregate appear in the global league. Require at least three consenting members; never return invite codes, non-consenting members' counts, or individual global scores. Individual consent is column-scoped and guarded by ownership RLS. Revocation immediately excludes that person's contribution and suppresses small clubs. The existing private club week statistics remain available to current members. Membership RPC callers can check only themselves.

**Not an active migration.** Before activation, implement clear privacy switches in the club settings: the owner chooses whether to publish a club's name, goal and consenting aggregate, and each user separately chooses whether to contribute weekly exercise totals. Default off; visibly distinguish private club stats from the public league. Don't infer consent from existing friend-sharing settings or automatically opt in current clubs. Test in the approved isolated Lovable draft, confirm actual current schema and all membership RPC callers, and get separate approval for production. The threshold reduces small-group disclosure, but aggregate activity is still not anonymous and public sums can change when consent changes; explain this plainly. The independent workout-reward trust issue remains separate.

Local test uses the real clubs SQL from the repository with synthetic accounts, including the later owner-only insert restriction. It demonstrates the previous leak, then verifies private defaults, arbitrary-membership probe denial, current members' own private stats, owner plus three consenting-member threshold, exclusion of a fourth non-consenting member, inability to update another member or elevate role, revocation, and anonymous RPC denial. No live records or real membership data were used.

Run with `@electric-sql/pglite` available:
`node docs/security/club-league-privacy/test.mjs`

Reference: [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security).
