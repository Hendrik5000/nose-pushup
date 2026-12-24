import type { AloBody, AloRecord } from "./alo-store";

export type TaskPriority = "high" | "normal" | "low";
export function taskPriority(body: AloBody): TaskPriority | "unknown" {
  const value = body.taskPriority;
  if (value === undefined) return "normal";
  return value === "high" || value === "normal" || value === "low" ? value : "unknown";
}

export function taskPriorityLabel(body: AloBody): string {
  switch (taskPriority(body)) {
    case "high":
      return "Hoch";
    case "normal":
      return "Normal";
    case "low":
      return "Niedrig";
    default:
      return "Unbekannt";
  }
}

export function taskPriorityFingerprint(body: AloBody): string {
  return JSON.stringify(body.taskPriority) ?? "undefined";
}

export function patchTaskPriority(
  body: AloBody,
  expected: string,
  value: TaskPriority,
): AloBody | null {
  if (
    body.done ||
    taskPriorityFingerprint(body) !== expected ||
    (value !== "high" && value !== "normal" && value !== "low")
  )
    return null;
  if (value === "normal") {
    const { taskPriority: _removed, ...rest } = body;
    return rest;
  }
  return { ...body, taskPriority: value };
}

export function compareTaskPriorities(a: AloRecord, b: AloRecord): number {
  const rank = (body: AloBody) => {
    const value = taskPriority(body);
    return value === "high" ? 0 : value === "low" ? 2 : 1;
  };
  return rank(a.body) - rank(b.body);
}
