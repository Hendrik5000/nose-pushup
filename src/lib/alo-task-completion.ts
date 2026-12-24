import type { AloBody, AloRecord } from "./alo-store";

export type CompletionFilter = "all" | "completed" | "today" | "week" | "unknown";

export function taskCompletionAt(body: AloBody): string | null {
  if (!body.done || typeof body.taskCompletedAt !== "string") return null;
  const date = new Date(body.taskCompletedAt);
  return Number.isFinite(date.getTime()) && date.toISOString() === body.taskCompletedAt
    ? body.taskCompletedAt
    : null;
}

export function taskCompletionLabel(body: AloBody): string {
  const at = taskCompletionAt(body);
  return at
    ? `Erledigt: ${new Date(at).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}`
    : "Erledigt · Datum unbekannt";
}

/** Record only an actual transition from the task checkbox, not old updatedAt or due dates. */
export function patchTaskCompletion(
  body: AloBody,
  expectedDone: boolean,
  done: boolean,
  now: number,
): AloBody | null {
  if (!!body.done !== expectedDone || done === expectedDone || !Number.isFinite(now)) return null;
  const date = new Date(now);
  if (!Number.isFinite(date.getTime())) return null;
  if (done) {
    const { waitUntil: _removed, ...rest } = body;
    return { ...rest, done: true, taskCompletedAt: date.toISOString() };
  }
  const { taskCompletedAt: _removed, ...rest } = body;
  return { ...rest, done: false };
}

export function matchesCompletionFilter(
  task: AloRecord,
  filter: CompletionFilter,
  now: number,
): boolean {
  if (task.kind !== "task" || task.deleted) return false;
  if (filter === "all") return true;
  if (!task.body.done) return false;
  if (filter === "completed") return true;
  const at = taskCompletionAt(task.body);
  if (filter === "unknown") return at === null;
  if (at === null || !Number.isFinite(now)) return false;
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  if (filter === "week") date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  const timestamp = Date.parse(at);
  return timestamp >= date.getTime() && timestamp <= now;
}
