# Native workout: actual start and completion window

Android exercise export must use a real interval, not the database insertion
date minus an estimated duration. The native workout now records its first
actual start event and its actual last-set completion in the existing private
local draft. Manual and automatic completion use the same guarded transition.

- Pauses, rest and resumed drafts preserve a valid real start. The wall
  interval includes pauses and is displayed separately from the training
  duration on completion.
- Legacy drafts without a trusted start are not backfilled. Reversed clocks,
  invalid/replaced sessions, future ends and ongoing spans over 24 hours
  are rejected; changing repetitions after completion never moves its end.
- No new production database field, Health Connect permission or write.
  A later explicit export may consume the validated complete interval only;
  older drafts without it cannot be exported with inferred timestamps.

Synthetic exact helper/session/counting tests verify manual and actual
automatic completion paths, paused draft restoration and invalid intervals.
Full Android/Web CI and an actual device exercise test remain separate.
