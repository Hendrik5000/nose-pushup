# Archivierter Testentwurf: PR #654

Dieser Ordner ist ein **inaktives Archiv** des bisherigen Testentwurfs (Security-Entwurf: Profil- und Belohnungsfelder absichern). Die ursprüngliche Fassung bleibt in der Git-Historie des PRs (Commit `a14482f9ce07548b12e4e00f21cd42bec3fba6e4`) erhalten. Die archivierten Dateien enden bewusst auf `.txt`; sie sind keine Migrationen, keine laufenden Tests und keine eingebundenen Komponenten.

## Sicherheitsgrenze

- Kein Produktiv-Schema, keine Berechtigungen, keine Kontodaten und keine App-Funktion werden in diesem PR aktiviert.
- Die notwendige Abnahme im vorhandenen isolierten Lovable-Testentwurf und eine gesonderte Freigabe zur Produktion bleiben offen.
- Alle bisherigen Test- und Freigabehinweise in den Originaldateien bleiben relevant. Nicht gegen die Produktivdatenbank ausführen.

## Archivierte Quellpfade

- `docs/security/achievement-award-once/README.md` → `docs/security/achievement-award-once/README.md.txt`
- `docs/security/achievement-award-once/achievement_once_candidate.sql` → `docs/security/achievement-award-once/achievement_once_candidate.sql.txt`
- `docs/security/achievement-award-once/original.sql` → `docs/security/achievement-award-once/original.sql.txt`
- `docs/security/achievement-award-once/test.mjs` → `docs/security/achievement-award-once/test.mjs.txt`
- `docs/security/battle-join-readback/README.md` → `docs/security/battle-join-readback/README.md.txt`
- `docs/security/battle-join-readback/battle.functions.patch` → `docs/security/battle-join-readback/battle.functions.patch.txt`
- `docs/security/battle-join-readback/fixture/auth.ts` → `docs/security/battle-join-readback/fixture/auth.ts.txt`
- `docs/security/battle-join-readback/fixture/db.ts` → `docs/security/battle-join-readback/fixture/db.ts.txt`
- `docs/security/battle-join-readback/fixture/run.mjs` → `docs/security/battle-join-readback/fixture/run.mjs.txt`
- `docs/security/battle-join-readback/fixture/server.ts` → `docs/security/battle-join-readback/fixture/server.ts.txt`
- `docs/security/battle-trigger-dedup/README.md` → `docs/security/battle-trigger-dedup/README.md.txt`
- `docs/security/battle-trigger-dedup/aug-canonical.sql` → `docs/security/battle-trigger-dedup/aug-canonical.sql.txt`
- `docs/security/battle-trigger-dedup/aug-drop.sql` → `docs/security/battle-trigger-dedup/aug-drop.sql.txt`
- `docs/security/battle-trigger-dedup/candidate.sql` → `docs/security/battle-trigger-dedup/candidate.sql.txt`
- `docs/security/battle-trigger-dedup/july.sql` → `docs/security/battle-trigger-dedup/july.sql.txt`
- `docs/security/battle-trigger-dedup/original.sql` → `docs/security/battle-trigger-dedup/original.sql.txt`
- `docs/security/battle-trigger-dedup/test.mjs` → `docs/security/battle-trigger-dedup/test.mjs.txt`
- `docs/security/challenge-day-integrity/README.md` → `docs/security/challenge-day-integrity/README.md.txt`
- `docs/security/challenge-day-integrity/challenge_days_candidate.sql` → `docs/security/challenge-day-integrity/challenge_days_candidate.sql.txt`
- `docs/security/challenge-day-integrity/original.sql` → `docs/security/challenge-day-integrity/original.sql.txt`
- `docs/security/challenge-day-integrity/test.mjs` → `docs/security/challenge-day-integrity/test.mjs.txt`
- `docs/security/derived-stats-guard/README.md` → `docs/security/derived-stats-guard/README.md.txt`
- `docs/security/derived-stats-guard/derived_stats_candidate.sql` → `docs/security/derived-stats-guard/derived_stats_candidate.sql.txt`
- `docs/security/derived-stats-guard/test.mjs` → `docs/security/derived-stats-guard/test.mjs.txt`
- `docs/security/profile-reward-boundary/20261222111000_profile_reward_boundary.sql` → `docs/security/profile-reward-boundary/20261222111000_profile_reward_boundary.sql.txt`
- `docs/security/profile-reward-boundary/README.md` → `docs/security/profile-reward-boundary/README.md.txt`
- `docs/security/profile-reward-boundary/test.mjs` → `docs/security/profile-reward-boundary/test.mjs.txt`
- `docs/security/verified-competition-ui/README.md` → `docs/security/verified-competition-ui/README.md.txt`
- `docs/security/verified-competition-ui/fixture/alo-rank-compact.css` → `docs/security/verified-competition-ui/fixture/alo-rank-compact.css.txt`
- `docs/security/verified-competition-ui/fixture/alo-season-compact.css` → `docs/security/verified-competition-ui/fixture/alo-season-compact.css.txt`
- `docs/security/verified-competition-ui/fixture/browser.cjs` → `docs/security/verified-competition-ui/fixture/browser.cjs.txt`
- `docs/security/verified-competition-ui/fixture/home.tsx` → `docs/security/verified-competition-ui/fixture/home.tsx.txt`
- `docs/security/verified-competition-ui/fixture/mock.ts` → `docs/security/verified-competition-ui/fixture/mock.ts.txt`
- `docs/security/verified-competition-ui/fixture/router.ts` → `docs/security/verified-competition-ui/fixture/router.ts.txt`
- `docs/security/verified-competition-ui/fixture/share.tsx` → `docs/security/verified-competition-ui/fixture/share.tsx.txt`
- `docs/security/verified-competition-ui/leaderboard.patch` → `docs/security/verified-competition-ui/leaderboard.patch.txt`
- `docs/security/verified-competition-ui/season.patch` → `docs/security/verified-competition-ui/season.patch.txt`
- `docs/security/verified-competition/README.md` → `docs/security/verified-competition/README.md.txt`
- `docs/security/verified-competition/actual.sql` → `docs/security/verified-competition/actual.sql.txt`
- `docs/security/verified-competition/test.mjs` → `docs/security/verified-competition/test.mjs.txt`
- `docs/security/verified-competition/verified_competition_candidate.sql` → `docs/security/verified-competition/verified_competition_candidate.sql.txt`
- `docs/security/verified-competition/workout-source.sql` → `docs/security/verified-competition/workout-source.sql.txt`
- `docs/security/verified-season-gate/README.md` → `docs/security/verified-season-gate/README.md.txt`
- `docs/security/verified-season-gate/RECORDED-EVIDENCE.md` → `docs/security/verified-season-gate/RECORDED-EVIDENCE.md.txt`
- `docs/security/verified-season-gate/recorded_evidence_candidate.sql` → `docs/security/verified-season-gate/recorded_evidence_candidate.sql.txt`
- `docs/security/verified-season-gate/recorded_evidence_test.mjs` → `docs/security/verified-season-gate/recorded_evidence_test.mjs.txt`
- `docs/security/verified-season-gate/season_reward_candidate.sql` → `docs/security/verified-season-gate/season_reward_candidate.sql.txt`
- `docs/security/verified-season-gate/test.mjs` → `docs/security/verified-season-gate/test.mjs.txt`
- `docs/security/workout-trigger-dedup/README.md` → `docs/security/workout-trigger-dedup/README.md.txt`
- `docs/security/workout-trigger-dedup/test.mjs` → `docs/security/workout-trigger-dedup/test.mjs.txt`
- `docs/security/workout-trigger-dedup/trigger_dedup_candidate.sql` → `docs/security/workout-trigger-dedup/trigger_dedup_candidate.sql.txt`

## Nicht in die Hauptversion übernommen

- Keine aktiven Produktionspfade im ursprünglichen Entwurf.
