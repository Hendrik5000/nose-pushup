/** The profile columns the database keeps about a run of training days. */
export type StreakColumns = {
  current_streak?: number | null;
  last_workout_date?: string | null;
  streak_freezes?: number | null;
  streak_freeze_week?: string | null;
};

export const STREAK_COLUMNS =
  "current_streak, last_workout_date, streak_freezes, streak_freeze_week";

export type LiveStreak = {
  /** Days in a row that would continue with a training today; 0 once the run is broken. */
  days: number;
  trainedToday: boolean;
  /** Yesterday was missed, and a stored protection bridges it if there is a training today. */
  bridged: boolean;
  /** Protections left in the account. */
  freezes: number;
};

const DAY_MS = 86_400_000;

/**
 * The database only rewrites the stored streak when the next workout is saved, so the number stays
 * at its old height during a break. This applies the same rule (UTC days, one protection per week
 * for exactly one missed day) to today.
 */
export function liveStreak(
  profile: StreakColumns | null | undefined,
  now: Date = new Date(),
): LiveStreak {
  const stored = Math.max(0, Math.floor(profile?.current_streak ?? 0));
  const freezes = Math.max(0, Math.floor(profile?.streak_freezes ?? 0));
  const last = profile?.last_workout_date ? Date.parse(profile.last_workout_date) : Number.NaN;
  const ended: LiveStreak = { days: 0, trainedToday: false, bridged: false, freezes };
  if (!Number.isFinite(last)) return ended;

  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const missed = Math.round((today - last) / DAY_MS) - 1;
  if (missed < 0) return { days: stored, trainedToday: true, bridged: false, freezes };
  if (missed === 0) return { ...ended, days: stored };

  const monday = today - ((now.getUTCDay() + 6) % 7) * DAY_MS;
  const usedThisWeek =
    !!profile?.streak_freeze_week && Date.parse(profile.streak_freeze_week) >= monday;
  return missed === 1 && freezes > 0 && !usedThisWeek
    ? { ...ended, days: stored, bridged: true }
    : ended;
}
