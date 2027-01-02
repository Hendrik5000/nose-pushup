# Native Essen tool

The Android tool reuses the same offline `foods.ts` recognition and portion estimates as the Web tool. It supports the Web meal categories, day selection, review of recognized foods, explicit save, totals of recorded foods, deletion and undo. Unknown words block saving until edited; no fabricated values or automatic entry. Nutrient values are estimates, not targets or advice.

The local secure store is scoped to the current account and tool; serialized writes are validated and rejected at capacity without deleting prior entries. No provider, database write, new permission or XP. The Web food log, custom food values, quantity editing, weekly visualization, and image/physical-device acceptance are still open.
