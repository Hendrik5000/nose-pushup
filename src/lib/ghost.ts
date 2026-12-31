import { scopedStorageKey } from "@/integrations/supabase/backendScope";

/** One's own best set, repetition by repetition: `marks` are milliseconds from its start. */
export type Ghost = { date: string; marks: number[]; workoutId?: string };
const MAX_MARKS = 1000;
const MAX_TIME = 86_400_000;
export const validWorkoutId = (id: unknown): id is string =>
  typeof id === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
const key = (owner: string, exercise: string) =>
  `${scopedStorageKey("alo-ghost-v1", owner)}:${exercise}`;

export const isGhost = (value: unknown): value is Ghost => {
  const ghost = value as Partial<Ghost> | null;
  return (
    !!ghost &&
    typeof ghost === "object" &&
    typeof ghost.date === "string" &&
    (ghost.workoutId === undefined || validWorkoutId(ghost.workoutId)) &&
    Array.isArray(ghost.marks) &&
    ghost.marks.length > 0 &&
    ghost.marks.length <= MAX_MARKS &&
    ghost.marks.every(
      (mark, index, all) =>
        Number.isInteger(mark) &&
        mark >= 0 &&
        mark <= MAX_TIME &&
        (index === 0 || mark >= all[index - 1]),
    )
  );
};

export function readGhost(owner: string, exercise: string): Ghost | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key(owner, exercise)) ?? "null");
    return isGhost(value) ? value : null;
  } catch {
    return null;
  }
}

/** More repetitions win; with the same number the quicker set. */
export const isBetterGhost = (next: Ghost, before: Ghost | null) =>
  !before ||
  next.marks.length > before.marks.length ||
  (next.marks.length === before.marks.length && next.marks.at(-1)! < before.marks.at(-1)!);

export function keepGhost(owner: string, exercise: string, next: Ghost): boolean {
  if (!isGhost(next) || !isBetterGhost(next, readGhost(owner, exercise))) return false;
  try {
    localStorage.setItem(key(owner, exercise), JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

/** The marks of a set that goes on: one more for every counted repetition, fewer after a correction. */
export function markRep(marks: readonly number[], count: number, elapsed: number): number[] {
  if (!Number.isInteger(count) || count < 0 || !Number.isFinite(elapsed)) return [...marks];
  if (count <= marks.length) return marks.slice(0, count);
  const last = marks.at(-1) ?? 0;
  const next = [...marks];
  while (next.length < Math.min(count, MAX_MARKS))
    next.push(Math.max(last, Math.min(MAX_TIME, Math.round(elapsed))));
  return next;
}

/** How far the ghost is at this moment, between two repetitions as well. */
export function ghostAt(ghost: Ghost, elapsed: number): number {
  elapsed = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
  const done = ghost.marks.filter((mark) => mark <= elapsed).length;
  if (done >= ghost.marks.length) return done;
  const from = done ? ghost.marks[done - 1] : 0;
  const span = ghost.marks[done] - from;
  return done + (span > 0 ? Math.min(0.99, (elapsed - from) / span) : 0);
}

export function ghostText(ghost: Ghost, count: number, elapsed: number): string {
  if (count > ghost.marks.length) return "Neuer Bestwert, dein Geist ist geschlagen";
  const lead = count - Math.floor(ghostAt(ghost, elapsed));
  if (lead === 0) return "Gleichauf mit deinem Geist";
  return lead > 0 ? `${lead} vor deinem Geist` : `${-lead} hinter deinem Geist`;
}

type GhostCloudClient = {
  rpc: (
    name: "alo_workout_ghost_save_for_owner" | "alo_workout_ghost_best_for_owner",
    args:
      | { p_expected_user: string; p_workout_id: string; p_marks: number[] }
      | { p_expected_user: string; p_exercise_id: string },
  ) => PromiseLike<{ data: unknown; error: unknown }>;
};

export function asGhostCloudClient(client: unknown): GhostCloudClient {
  return client as GhostCloudClient;
}

/** Only an actual saved workout ID can become a private cloud ghost. Never throws. */
export async function uploadGhost(
  client: GhostCloudClient,
  owner: string,
  value: Ghost,
  current: () => boolean,
): Promise<boolean> {
  if (!current() || !isGhost(value) || !validWorkoutId(value.workoutId) || !value.marks.at(-1))
    return false;
  try {
    const result = await client.rpc("alo_workout_ghost_save_for_owner", {
      p_expected_user: owner,
      p_workout_id: value.workoutId,
      p_marks: value.marks,
    });
    return current() && !result.error && result.data === true;
  } catch {
    return false;
  }
}

/** Cloud records are used only for the same owner + exercise + active route lease. */
export async function cloudGhost(
  client: GhostCloudClient,
  owner: string,
  exercise: string,
  current: () => boolean,
): Promise<Ghost | null | undefined> {
  if (!current()) return undefined;
  try {
    const result = await client.rpc("alo_workout_ghost_best_for_owner", {
      p_expected_user: owner,
      p_exercise_id: exercise,
    });
    if (!current() || result.error) return undefined;
    if (result.data === null) return null;
    return isGhost(result.data) &&
      validWorkoutId(result.data.workoutId) &&
      Number.isFinite(Date.parse(result.data.date))
      ? result.data
      : undefined;
  } catch {
    return undefined;
  }
}
