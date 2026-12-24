import type { AloBody } from "./alo-store";

export type TaskWait = "manual" | string | null;

export function taskWait(body: AloBody): TaskWait {
  const value = body.waitUntil;
  if (value === "manual") return value;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
    ? value
    : null;
}

export function isTaskWaiting(body: AloBody, today: string): boolean {
  const wait = taskWait(body);
  return !body.done && wait !== null && (wait === "manual" || wait > today);
}

export function patchTaskWait(
  body: AloBody,
  expected: TaskWait,
  next: TaskWait,
  today: string,
): AloBody | null {
  if (
    body.done ||
    taskWait(body) !== expected ||
    (next !== null &&
      (taskWait({ waitUntil: next }) !== next || (next !== "manual" && next <= today)))
  )
    return null;
  if (next === null) {
    const { waitUntil: _removed, ...rest } = body;
    return rest;
  }
  return { ...body, waitUntil: next };
}
