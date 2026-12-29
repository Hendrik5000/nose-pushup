import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import { listAlo, localDay, putAlo, readRecords, removeAlo, type AloBody } from "./alo-store";

/** All a routine can do: add an entry to one of these two places. Nothing is sent or deleted. */
export const ROUTINE_APPS = {
  task: { app: "Aufgaben", does: "Aufgabe anlegen" },
  capture: { app: "Schnellablage", does: "Notiz anlegen" },
} as const;
export type RoutineApp = keyof typeof ROUTINE_APPS;
export type RoutineStep = { app: RoutineApp; text: string };
export type RoutineRun = {
  at: string;
  day: string;
  ok: boolean;
  /** What this run added; an undone run has none left. */
  created: { id: string; body: AloBody }[];
  undone?: boolean;
};
export type Routine = {
  id: string;
  name: string;
  /** 0 is Sunday, as in `Date.getDay()`. */
  days: number[];
  steps: RoutineStep[];
  enabled: boolean;
  runs: RoutineRun[];
};
export const MAX_ROUTINES = 20;
export const MAX_ROUTINE_STEPS = 5;
const MAX_RUNS = 20;

const key = (owner: string) => scopedStorageKey("alo-routines-v1", owner);
const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const isStep = (value: unknown): value is RoutineStep =>
  isObject(value) &&
  typeof value.app === "string" &&
  Object.hasOwn(ROUTINE_APPS, value.app) &&
  typeof value.text === "string" &&
  value.text.trim().length > 0 &&
  value.text.length <= 200;
const isRun = (value: unknown): value is RoutineRun =>
  isObject(value) &&
  typeof value.at === "string" &&
  typeof value.day === "string" &&
  typeof value.ok === "boolean" &&
  Array.isArray(value.created) &&
  value.created.every((one) => isObject(one) && typeof one.id === "string" && isObject(one.body));

export function isRoutine(value: unknown): value is Routine {
  return (
    isObject(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    value.name.trim().length > 0 &&
    value.name.length <= 60 &&
    Array.isArray(value.days) &&
    value.days.length > 0 &&
    new Set(value.days).size === value.days.length &&
    value.days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6) &&
    Array.isArray(value.steps) &&
    value.steps.length > 0 &&
    value.steps.length <= MAX_ROUTINE_STEPS &&
    value.steps.every(isStep) &&
    typeof value.enabled === "boolean" &&
    Array.isArray(value.runs) &&
    value.runs.every(isRun)
  );
}

/** Throws when the stored list is damaged, so that it is never replaced by an empty one. */
export function readRoutines(owner: string): Routine[] {
  const raw = window.localStorage.getItem(key(owner));
  if (raw === null) return [];
  const list: unknown = JSON.parse(raw);
  if (!Array.isArray(list) || !list.every(isRoutine))
    throw new Error("Gespeicherte Automationen sind beschädigt.");
  return list;
}

export function saveRoutines(owner: string, routines: Routine[]) {
  if (routines.length > MAX_ROUTINES || !routines.every(isRoutine))
    throw new Error("Bitte Name, mindestens einen Tag und einen Schritt angeben.");
  window.localStorage.setItem(key(owner), JSON.stringify(routines));
}

function bodyOf(routine: Routine, step: RoutineStep): AloBody {
  const source = `Automation „${routine.name}“`;
  const title = step.text.trim();
  return step.app === "task"
    ? { title, done: false, due: "", source }
    : { title, text: "", url: "", area: "Alltag", collectionId: "", source };
}

/** Same day, same entry: a second tab or a repeated start adds nothing twice. */
const entryId = (routine: Routine, day: string, step: number) =>
  `routine:${routine.id}:${day}:${step}`;

/** Runs what is due today, each routine at most once a day. Returns the names of those that ran. */
export function runDueRoutines(owner: string, now = new Date()): string[] {
  const day = localDay(now);
  const routines = readRoutines(owner);
  const ran: string[] = [];
  const next = routines.map((routine) => {
    const done = routine.runs.some((run) => run.day === day && run.ok);
    if (!routine.enabled || done || !routine.days.includes(now.getDay())) return routine;
    const created: RoutineRun["created"] = [];
    let ok = true;
    try {
      const known = new Set(readRecords(owner).map((record) => record.id));
      routine.steps.forEach((step, index) => {
        const id = entryId(routine, day, index);
        if (known.has(id)) return;
        const body = bodyOf(routine, step);
        putAlo(step.app, body, id, owner);
        created.push({ id, body });
      });
      ran.push(routine.name);
    } catch {
      ok = false;
    }
    // A failed start is tried again; only its latest attempt stays in the list.
    const before = routine.runs.filter((run) => run.ok || run.day !== day);
    const run = { at: now.toISOString(), day, ok, created };
    return { ...routine, runs: [run, ...before].slice(0, MAX_RUNS) };
  });
  if (next.some((routine, index) => routine !== routines[index])) saveRoutines(owner, next);
  return ran;
}

/** Takes back the last run. What has been changed since then stays. Returns how many stayed. */
export function undoLastRun(owner: string, routineId: string): number {
  const routines = readRoutines(owner);
  const run = routines.find((one) => one.id === routineId)?.runs[0];
  if (!run || run.undone) return 0;
  const records = listAlo(undefined, owner);
  let kept = 0;
  for (const { id, body } of run.created) {
    const record = records.find((one) => one.id === id);
    if (!record) continue;
    if (JSON.stringify(record.body) === JSON.stringify(body)) removeAlo(id, owner);
    else kept += 1;
  }
  saveRoutines(
    owner,
    routines.map((one) =>
      one.id === routineId
        ? { ...one, runs: [{ ...run, undone: true }, ...one.runs.slice(1)] }
        : one,
    ),
  );
  return kept;
}
