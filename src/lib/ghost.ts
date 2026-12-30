import { scopedStorageKey } from "@/integrations/supabase/backendScope";

/** One's own best set, repetition by repetition: `marks` are milliseconds from its start. */
export type Ghost = { date: string; marks: number[] };
const MAX_MARKS = 1000;
const key = (owner: string, exercise: string) =>
  `${scopedStorageKey("alo-ghost-v1", owner)}:${exercise}`;

export const isGhost = (value: unknown): value is Ghost => {
  const ghost = value as Partial<Ghost> | null;
  return (
    !!ghost &&
    typeof ghost === "object" &&
    typeof ghost.date === "string" &&
    Array.isArray(ghost.marks) &&
    ghost.marks.length > 0 &&
    ghost.marks.length <= MAX_MARKS &&
    ghost.marks.every(
      (mark, index, all) =>
        Number.isFinite(mark) && mark >= 0 && (index === 0 || mark >= all[index - 1]),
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
  if (count <= marks.length) return marks.slice(0, count);
  const last = marks.at(-1) ?? 0;
  const next = [...marks];
  while (next.length < Math.min(count, MAX_MARKS)) next.push(Math.max(last, Math.round(elapsed)));
  return next;
}

/** How far the ghost is at this moment, between two repetitions as well. */
export function ghostAt(ghost: Ghost, elapsed: number): number {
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
