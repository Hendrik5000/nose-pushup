import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import type { AgentAccess } from "./definitions";

/** Tasks that come up again. Alo says when one is due; only a click ever starts it. */
export const RHYTHMS = { never: "Bei Bedarf", day: "Jeden Tag", week: "Jede Woche" } as const;
export type Rhythm = keyof typeof RHYTHMS;
export type SavedTask = { id: string; task: string; rhythm: Rhythm; lastDay: string };
export const MAX_SAVED_TASKS = 12;

const tasksKey = (userId: string) => scopedStorageKey("alo-mira-agent-tasks", userId);
const accessKey = (userId: string) => scopedStorageKey("alo-mira-agent-access", userId);

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

export function readSavedTasks(userId: string): SavedTask[] {
  const saved = read(tasksKey(userId));
  if (!Array.isArray(saved)) return [];
  return saved
    .filter(
      (entry): entry is SavedTask =>
        entry &&
        typeof entry.id === "string" &&
        typeof entry.task === "string" &&
        typeof entry.lastDay === "string" &&
        Object.hasOwn(RHYTHMS, entry.rhythm),
    )
    .slice(0, MAX_SAVED_TASKS);
}

/** False when this device cannot keep it. */
export function writeSavedTasks(userId: string, tasks: SavedTask[]): boolean {
  try {
    localStorage.setItem(tasksKey(userId), JSON.stringify(tasks.slice(0, MAX_SAVED_TASKS)));
    return true;
  } catch {
    return false;
  }
}

/** `day` as YYYY-MM-DD in local time. */
export function isDue({ rhythm, lastDay }: SavedTask, day: string): boolean {
  if (rhythm === "never" || lastDay === day) return false;
  if (rhythm === "day" || !lastDay) return true;
  return (Date.parse(day) - Date.parse(lastDay)) / 86_400_000 >= 7;
}

/** The web is open at first, personal data only after a choice. */
export function readAccess(userId: string): AgentAccess {
  const saved = read(accessKey(userId)) as Partial<AgentAccess> | null;
  return { web: saved?.web !== false, data: saved?.data === true };
}
export function writeAccess(userId: string, access: AgentAccess): void {
  try {
    localStorage.setItem(accessKey(userId), JSON.stringify(access));
  } catch {
    // Only a convenience for the next visit.
  }
}

const stepsKey = (userId: string) => scopedStorageKey("alo-mira-agent-steps", userId);

/** The most requests one task may use; null while nobody chose. */
export function readAgentSteps(userId: string): number | null {
  const saved = read(stepsKey(userId));
  return typeof saved === "number" ? saved : null;
}
export function writeAgentSteps(userId: string, steps: number): void {
  try {
    localStorage.setItem(stepsKey(userId), JSON.stringify(steps));
  } catch {
    // Only a convenience for the next visit.
  }
}
