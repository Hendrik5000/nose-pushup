import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { calendarDate } from "./alo-calendar";
import { scopedStorageKey } from "../integrations/supabase/backendScope";

export type ExerciseUnit = "reps" | "seconds";
export const TRAINING_MUSCLES = [
  "Ganzkörper",
  "Brust",
  "Rücken",
  "Schultern",
  "Arme",
  "Rumpf",
  "Beine",
  "Mobilität",
  "Sonstiges",
] as const;
export type TrainingMuscle = (typeof TRAINING_MUSCLES)[number];
export type PersonalExercise = {
  id: string;
  name: string;
  unit: ExerciseUnit;
  muscle: TrainingMuscle;
};
export type RoutineMove = { exerciseId: string; name: string; unit: ExerciseUnit; target: number };
export type PersonalRoutine = {
  id: string;
  name: string;
  rounds: number;
  restSeconds: number;
  moves: RoutineMove[];
};
export type PersonalTraining = { exercises: PersonalExercise[]; routines: PersonalRoutine[] };
export const STANDARD_TRAINING_MOVES: readonly PersonalExercise[] = [
  { id: "pushup", name: "Liegestütze", unit: "reps", muscle: "Brust" },
  { id: "squat", name: "Kniebeugen", unit: "reps", muscle: "Beine" },
  { id: "situp", name: "Sit-Ups", unit: "reps", muscle: "Rumpf" },
  { id: "plank", name: "Plank", unit: "seconds", muscle: "Rumpf" },
  { id: "burpee", name: "Burpees", unit: "reps", muscle: "Ganzkörper" },
];
export const personalTrainingKey = (userId: string) =>
  scopedStorageKey("alo-personal-training", userId);
const validText = (x: unknown, max: number): x is string =>
  typeof x === "string" &&
  x.trim().length > 0 &&
  x.trim().length <= max &&
  !([...x].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) || /[<>]/.test(x));
const record = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === "object" && !Array.isArray(x);
const unit = (x: unknown): x is ExerciseUnit => x === "reps" || x === "seconds";
const integer = (x: unknown, min: number, max: number): x is number =>
  typeof x === "number" && Number.isInteger(x) && x >= min && x <= max;

function validExercise(x: unknown): x is PersonalExercise {
  return (
    record(x) &&
    typeof x.id === "string" &&
    /^personal:[a-z0-9-]+$/.test(x.id) &&
    validText(x.name, 80) &&
    unit(x.unit) &&
    TRAINING_MUSCLES.includes(x.muscle as TrainingMuscle)
  );
}
function validMove(x: unknown): x is RoutineMove {
  return (
    record(x) &&
    validText(x.exerciseId, 100) &&
    validText(x.name, 80) &&
    unit(x.unit) &&
    integer(x.target, 1, x.unit === "seconds" ? 300 : 100)
  );
}
export function validRoutine(x: unknown): x is PersonalRoutine {
  return (
    record(x) &&
    typeof x.id === "string" &&
    /^routine:[a-z0-9-]+$/.test(x.id) &&
    validText(x.name, 80) &&
    integer(x.rounds, 1, 10) &&
    integer(x.restSeconds, 0, 600) &&
    Array.isArray(x.moves) &&
    x.moves.length >= 1 &&
    x.moves.length <= 6 &&
    x.moves.every(validMove)
  );
}
function validateStore(x: unknown): x is PersonalTraining {
  return (
    record(x) &&
    Array.isArray(x.exercises) &&
    x.exercises.length <= 100 &&
    x.exercises.every(validExercise) &&
    new Set(x.exercises.map((e) => e.id)).size === x.exercises.length &&
    Array.isArray(x.routines) &&
    x.routines.length <= 100 &&
    x.routines.every(validRoutine) &&
    new Set(x.routines.map((r) => r.id)).size === x.routines.length
  );
}
function assertOwner(userId: string, epoch: number) {
  if (!userId || getAloOwner() !== userId || getAloOwnerEpoch() !== epoch)
    throw Error("Konto gewechselt.");
}
export function readPersonalTraining(userId: string, epoch: number): PersonalTraining {
  assertOwner(userId, epoch);
  const raw: unknown = JSON.parse(
    window.localStorage.getItem(personalTrainingKey(userId)) ?? '{"exercises":[],"routines":[]}',
  );
  if (!validateStore(raw)) throw Error("Eigene Trainingsdaten nicht lesbar.");
  return raw;
}
function updatePersonalTraining(
  userId: string,
  epoch: number,
  fn: (current: PersonalTraining) => PersonalTraining,
) {
  const next = fn(readPersonalTraining(userId, epoch));
  if (!validateStore(next)) throw Error("Trainingseingabe ungültig oder Speicherlimit erreicht.");
  window.localStorage.setItem(personalTrainingKey(userId), JSON.stringify(next));
  window.dispatchEvent(new Event("alo-personal-training-changed"));
  return next;
}
export function addPersonalExercise(
  userId: string,
  epoch: number,
  draft: Omit<PersonalExercise, "id">,
) {
  return updatePersonalTraining(userId, epoch, (current) => {
    const name = draft.name.trim();
    if (
      [...STANDARD_TRAINING_MOVES, ...current.exercises].some(
        (e) => e.name.toLowerCase() === name.toLowerCase(),
      )
    )
      throw Error("Übungname bereits vorhanden.");
    return {
      ...current,
      exercises: [...current.exercises, { ...draft, name, id: "personal:" + crypto.randomUUID() }],
    };
  });
}
export function removePersonalExercise(userId: string, epoch: number, id: string) {
  return updatePersonalTraining(userId, epoch, (current) => ({
    ...current,
    exercises: current.exercises.filter((x) => x.id !== id),
  }));
}
export function savePersonalRoutine(
  userId: string,
  epoch: number,
  draft: Omit<PersonalRoutine, "id">,
  expected?: PersonalRoutine,
) {
  return updatePersonalTraining(userId, epoch, (current) => {
    if (expected) {
      const existing = current.routines.find((r) => r.id === expected.id);
      if (!existing || JSON.stringify(existing) !== JSON.stringify(expected))
        throw Error("Plan wurde geändert.");
    }
    const available = [...STANDARD_TRAINING_MOVES, ...current.exercises];
    // Current IDs and units must match; snapshots of old plans stay readable.
    for (const move of draft.moves)
      if (
        !available.some(
          (ex) => ex.id === move.exerciseId && ex.unit === move.unit && ex.name === move.name,
        )
      )
        throw Error("Übung nicht verfügbar.");
    const normalized = {
      ...draft,
      name: draft.name.trim(),
      id: expected?.id ?? "routine:" + crypto.randomUUID(),
    };
    return {
      ...current,
      routines: [...current.routines.filter((r) => r.id !== normalized.id), normalized],
    };
  });
}
export function removePersonalRoutine(userId: string, epoch: number, id: string) {
  return updatePersonalTraining(userId, epoch, (current) => ({
    ...current,
    routines: current.routines.filter((x) => x.id !== id),
  }));
}

export type TrainingHistoryRow = {
  id: string;
  created_at: string;
  exercise_id: string;
  count: number;
};
function validHistory(rows: readonly TrainingHistoryRow[], exerciseId: string, now: Date) {
  const seen = new Set<string>();
  return rows.filter((row) => {
    if (
      !row ||
      row.exercise_id !== exerciseId ||
      typeof row.id !== "string" ||
      !row.id ||
      seen.has(row.id) ||
      typeof row.created_at !== "string" ||
      !Number.isFinite(Date.parse(row.created_at)) ||
      Date.parse(row.created_at) > now.getTime() ||
      !integer(row.count, 0, 1_000_000)
    )
      return false;
    seen.add(row.id);
    return true;
  });
}
function dateOffset(date: Date, days: number) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return calendarDate(d);
}
export function compareCompletedTrainingWeeks(
  rows: readonly TrainingHistoryRow[],
  exerciseId: string,
  measure: ExerciseUnit | null,
  now = new Date(),
) {
  const monday = new Date(now);
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const currentStart = dateOffset(monday, -7),
    priorStart = dateOffset(monday, -14),
    currentEnd = dateOffset(monday, 0);
  const valid = validHistory(rows, exerciseId, now);
  const summarize = (start: string, end: string) => {
    const matches = valid.filter((r) => {
      const day = calendarDate(new Date(r.created_at));
      return day >= start && day < end;
    });
    return {
      start,
      end: dateOffset(new Date(end + "T12:00:00"), -1),
      sessions: matches.length,
      total: matches.length
        ? measure
          ? matches.reduce((n, r) => n + r.count, 0)
          : matches.length
        : null,
    };
  };
  return {
    current: summarize(currentStart, currentEnd),
    previous: summarize(priorStart, currentStart),
    unit: measure ?? ("sessions" as const),
  };
}
export function personalTrainingSuggestion(
  rows: readonly TrainingHistoryRow[],
  exerciseId: string,
  measure: ExerciseUnit | null,
  goal: number,
  now = new Date(),
) {
  if (!measure || !integer(goal, 1, 1_000_000)) return null;
  const recent = validHistory(rows, exerciseId, now)
    .filter((r) => r.count > 0)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .slice(0, 3);
  if (recent.length < 2) return null;
  const smallest = Math.min(...recent.map((r) => r.count));
  const achieved = recent.some((r) => r.count >= goal);
  return {
    recentCounts: recent.map((r) => r.count),
    goal,
    goalReachedInRecent: achieved,
    suggestion: achieved ? null : Math.min(goal, smallest, measure === "seconds" ? 20 : 10),
    unit: measure,
  };
}
export function routineStep(routine: PersonalRoutine, completed: number) {
  const total = routine.moves.length * routine.rounds;
  if (completed >= total) return null;
  return {
    round: Math.floor(completed / routine.moves.length) + 1,
    move: routine.moves[completed % routine.moves.length],
    total,
    restAfter: (completed + 1) % routine.moves.length === 0 && completed + 1 < total,
  };
}

export function miraRoutineDraft(plan: unknown): Omit<PersonalRoutine, "id"> | null {
  if (
    !record(plan) ||
    !validText(plan.title, 80) ||
    !integer(plan.sets, 1, 10) ||
    !integer(plan.rest_s, 0, 600)
  )
    return null;
  const exercise = STANDARD_TRAINING_MOVES.find((e) => e.id === plan.exercise_id);
  if (!exercise || !integer(plan.reps, 1, exercise.unit === "seconds" ? 300 : 100)) return null;
  return {
    name: plan.title.trim(),
    rounds: plan.sets,
    restSeconds: plan.rest_s,
    moves: [
      { exerciseId: exercise.id, name: exercise.name, unit: exercise.unit, target: plan.reps },
    ],
  };
}
export function saveMiraRoutine(userId: string, epoch: number, plan: unknown) {
  const draft = miraRoutineDraft(plan);
  if (!draft) throw Error("Vorschlag nicht als lokaler Plan verfügbar.");
  const current = readPersonalTraining(userId, epoch);
  const same = current.routines.some(
    (r) =>
      r.name === draft.name &&
      r.rounds === draft.rounds &&
      r.restSeconds === draft.restSeconds &&
      JSON.stringify(r.moves) === JSON.stringify(draft.moves),
  );
  if (same) return "exists";
  savePersonalRoutine(userId, epoch, draft);
  return "saved";
}

export const routineDraftKey = (owner: string) => scopedStorageKey("alo-routine-draft-v1", owner);
export function routineDraft(x: unknown) {
  if (
    !record(x) ||
    typeof x.planName !== "string" ||
    x.planName.length > 80 ||
    !integer(x.rounds, 1, 10) ||
    !integer(x.rest, 0, 600) ||
    !integer(x.target, 1, 300) ||
    !validText(x.selected, 100) ||
    !Array.isArray(x.moves) ||
    x.moves.length > 6 ||
    !x.moves.every(validMove)
  )
    return null;
  return {
    planName: x.planName,
    rounds: x.rounds,
    rest: x.rest,
    target: x.target,
    selected: x.selected as string,
    moves: x.moves as RoutineMove[],
  };
}

export type ActiveRoutine = {
  routine: PersonalRoutine;
  completed: number;
  pauseEnd: number | null;
};
export const activeRoutineKey = (owner: string) => scopedStorageKey("alo-active-routine-v1", owner);
export function parseActiveRoutine(raw: string | null): ActiveRoutine | null {
  if (raw === null) return null;
  const x: unknown = JSON.parse(raw);
  if (
    !record(x) ||
    !validRoutine(x.routine) ||
    !integer(x.completed, 0, x.routine.rounds * x.routine.moves.length) ||
    (x.pauseEnd !== null &&
      (!Number.isSafeInteger(x.pauseEnd) || typeof x.pauseEnd !== "number" || x.pauseEnd < 0))
  )
    throw Error("Ungültiger Trainingsstand.");
  return { routine: x.routine, completed: x.completed, pauseEnd: x.pauseEnd };
}
export function storeActiveRoutine(
  owner: string,
  epoch: number,
  before: ActiveRoutine | null,
  next: ActiveRoutine | null,
) {
  if (!owner || getAloOwner() !== owner || getAloOwnerEpoch() !== epoch)
    throw Error("Konto gewechselt.");
  const key = activeRoutineKey(owner);
  if (
    JSON.stringify(parseActiveRoutine(window.localStorage.getItem(key))) !== JSON.stringify(before)
  )
    throw Error("Der Trainingsstand wurde in einem anderen Tab geändert. Bitte neu laden.");
  if (next) {
    const raw = JSON.stringify(next);
    parseActiveRoutine(raw);
    window.localStorage.setItem(key, raw);
  } else window.localStorage.removeItem(key);
}
export function printableRoutine(plan: PersonalRoutine) {
  if (!validRoutine(plan)) throw Error("Plan nicht lesbar.");
  const escape = (s: string) =>
    s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const moves = plan.moves
    .map(
      (move) =>
        '<label><input type="checkbox" autocomplete="off">' +
        escape(move.name) +
        " · " +
        move.target +
        (move.unit === "seconds" ? " s" : " Wiederholungen") +
        "</label>",
    )
    .join("");
  return (
    '<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>Alo · Training</title><style>body{background:#000;color:white;max-width:40rem;margin:auto;padding:16px;overflow-wrap:anywhere;font:18px/1.5 system-ui}label{display:flex;align-items:center;gap:12px;min-height:48px}input{width:24px;height:24px}</style><main><h1>' +
    escape(plan.name) +
    "</h1><p>Lokale Kopie · Haken nur in dieser Ansicht. Keine Speicherung, keine XP.</p>" +
    Array.from(
      { length: plan.rounds },
      (_, i) =>
        "<h2>Runde " +
        (i + 1) +
        "</h2>" +
        moves +
        (i + 1 < plan.rounds ? "<p>" + plan.restSeconds + " Sekunden Pause</p>" : ""),
    ).join("") +
    "</main></html>"
  );
}
