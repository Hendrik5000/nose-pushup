# ALO-101 / ALO-157 · ausdrückliche Freigabe zur Freundesübersicht (inaktiv)

This draft depends on the reviewed inactive social schema in docs/security/alo-2027/draft.sql.
It is not a production migration and must not be activated before the required approvals.

A workout being shared in the activity feed does not grant permission to aggregate it in a
friend profile or comparison. The owner must actively choose “Diese Aktivität zusätzlich in
der Trainingsübersicht meiner bestätigten Freunde anzeigen”. The new choice defaults to false;
changing the audience resets it, deleting/unsharing the activity removes it. No bulk migration,
automatic historic consent, use of profile share_activity, or use of names as identity.

The server returns only counts of positive, recorded training sessions from explicitly permitted
workouts for the viewer and their currently accepted, unblocked friends. Repetitions and seconds are never summed together. Club-only activities
are never included. Registered accounts only; no direct table grants. Results are UTC 1/7/30
calendar days, with workouts after current time excluded. No row means not shared, not zero
activity; results over 200 accounts must be shown as incomplete rather than ranked. Own full
training history is a distinct private view. Values are self-recorded training, not verified
competition points; no XP, prize, historical activity or reward writes.

UI controls require the separate authenticated friend_activity_summary_ready() capability.
Until this inactive draft is approved and deployed, extra controls stay hidden; the ordinary
activity feed and own training views are unchanged. Explicit per-activity controls require
confirmed readback, revocation and account-switch protection. Isolated PostgreSQL tests only;
actual device pairing and production security review remain open.
