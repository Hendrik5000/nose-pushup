import type { AloBody } from "./alo-store";
import { calendarDate } from "./alo-calendar";
import { isTaskWaiting } from "./alo-task-wait";

export const TASK_GROUPS = {
  today: "Heute",
  soon: "Bald",
  later: "Später",
  waiting: "Wartend",
  done: "Erledigt",
} as const;
export type TaskGroup = keyof typeof TASK_GROUPS;
const ORDER = Object.keys(TASK_GROUPS) as TaskGroup[];

/** The local day a task is due. Dues are stored as a day or as a moment. */
export function taskDay(body: AloBody): string | null {
  const { due } = body;
  if (typeof due !== "string" || !due) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(due)) return due;
  const moment = new Date(due);
  return Number.isFinite(moment.getTime()) ? calendarDate(moment) : null;
}
/** Late tasks belong to today. "Bald" is the coming week; the rest can wait. */
export function taskGroup(body: AloBody, today: string): TaskGroup {
  if (body.done) return "done";
  if (isTaskWaiting(body, today)) return "waiting";
  const day = taskDay(body);
  if (!day) return "later";
  if (day <= today) return "today";
  const week = new Date(`${today}T12:00:00`);
  week.setDate(week.getDate() + 7);
  return day <= calendarDate(week) ? "soon" : "later";
}
export const compareTaskGroups = (a: AloBody, b: AloBody, today: string) =>
  ORDER.indexOf(taskGroup(a, today)) - ORDER.indexOf(taskGroup(b, today));
