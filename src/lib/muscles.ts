import { exerciseFamily } from "./exercise-tone";
import type { HistoryWorkout } from "./workout-history";

export const MUSCLES = {
  chest: "Brust",
  shoulders: "Schultern",
  arms: "Arme",
  core: "Bauch",
  back: "Rücken",
  glutes: "Gesäß",
  thighs: "Oberschenkel",
  calves: "Waden",
} as const;
export type MuscleId = keyof typeof MUSCLES;
export const MUSCLE_IDS = Object.keys(MUSCLES) as MuscleId[];

/** What an exercise mainly works on. Skills of a path share the muscles of that path. */
const WORKED: Record<string, readonly MuscleId[]> = {
  pushup: ["chest", "arms", "shoulders"],
  situp: ["core"],
  squat: ["thighs", "glutes"],
  plank: ["core", "shoulders"],
  burpee: ["thighs", "chest", "shoulders", "core", "calves"],
  planche: ["shoulders", "chest", "core", "arms"],
  front_lever: ["back", "core", "arms"],
  handstand: ["shoulders", "arms", "core"],
};
export const musclesOf = (exerciseId: string): readonly MuscleId[] =>
  WORKED[exerciseFamily(exerciseId)] ?? [];

/** The exercise Alo suggests for a muscle, from those it can count. */
export const EXERCISE_FOR: Record<MuscleId, string> = {
  chest: "pushup",
  shoulders: "plank",
  arms: "pushup",
  core: "situp",
  back: "cali_dead_hang",
  glutes: "squat",
  thighs: "squat",
  calves: "burpee",
};

const DAY = 86_400_000;
const dayOf = (time: number) => {
  const date = new Date(time);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY;
};

export type MuscleState = {
  /** Calendar days since the last training, null when there was none. */
  days: number | null;
  /** Trainings of the last seven days. */
  week: number;
  /** 1 on the day of the training, fading to 0 within a week. */
  heat: number;
};

export function muscleStates(
  rows: readonly HistoryWorkout[],
  now = new Date(),
): Record<MuscleId, MuscleState> {
  const today = dayOf(now.getTime());
  const states = Object.fromEntries(
    MUSCLE_IDS.map((id) => [id, { days: null, week: 0, heat: 0 }]),
  ) as unknown as Record<MuscleId, MuscleState>;
  for (const row of rows) {
    const time = Date.parse(row.created_at);
    if (!Number.isFinite(time) || !(row.count > 0)) continue;
    const days = today - dayOf(time);
    if (days < 0) continue;
    for (const id of musclesOf(row.exercise_id)) {
      const state = states[id];
      if (state.days === null || days < state.days) state.days = days;
      if (days < 7) state.week++;
    }
  }
  for (const id of MUSCLE_IDS) {
    const { days } = states[id];
    states[id].heat = days === null ? 0 : Math.max(0, 1 - days / 7);
  }
  return states;
}

export const agoText = (days: number | null) =>
  days === null
    ? "noch nicht trainiert"
    : days === 0
      ? "heute trainiert"
      : days === 1
        ? "gestern trainiert"
        : `vor ${days} Tagen trainiert`;
