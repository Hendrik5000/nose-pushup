import type { AloBody, AloRecord } from "./alo-store";

export const MAX_TASK_ESTIMATE_MINUTES = 1440;

export function taskEstimateMinutes(body: AloBody): number | null {
  const value = body.estimateMinutes;
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= MAX_TASK_ESTIMATE_MINUTES
    ? value
    : null;
}

export function parseTaskEstimate(input: string): number | null | undefined {
  const value = input.trim();
  if (!value) return null;
  if (!/^[0-9]{1,4}$/.test(value)) return undefined;
  const minutes = Number(value);
  return minutes >= 1 && minutes <= MAX_TASK_ESTIMATE_MINUTES ? minutes : undefined;
}

/** Patch just the estimate, retaining due date, reminder and checklist. */
export function patchTaskEstimate(
  body: AloBody,
  expected: number | null,
  estimate: number | null,
): AloBody | null {
  if (
    taskEstimateMinutes(body) !== expected ||
    (estimate !== null &&
      (typeof estimate !== "number" || taskEstimateMinutes({ estimateMinutes: estimate }) === null))
  )
    return null;
  if (estimate === null) {
    const { estimateMinutes: _removed, ...rest } = body;
    return rest;
  }
  return { ...body, estimateMinutes: estimate };
}

export function matchesTaskTime(task: AloRecord, budget: number | null): boolean {
  if (budget === null) return true;
  if (!Number.isInteger(budget) || budget <= 0 || task.body.done || task.deleted) return false;
  const minutes = taskEstimateMinutes(task.body);
  return minutes !== null && minutes <= budget;
}
