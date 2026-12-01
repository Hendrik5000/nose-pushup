/**
 * Alo 1.216 + 1.217: Gewichtsziel-Tracker und Push-Up-Test-Protokoll
 * (beides gerätelokal, ehrlich: keine Schätzwerte, keine Prognosen).
 */

// ——— Gewichtsziel (Alo 1.216) ———

export type WeightGoal = {
  targetKg: number;
  direction: "down" | "up";
  startKg: number | null;
  setAt: string; // ISO
};

export function clampKg(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.max(20, Math.min(400, Math.round(n * 10) / 10));
}

export function setWeightGoal(
  current: WeightGoal | null,
  targetKg: number,
  direction: "down" | "up",
  startKg: number | null,
  now: Date = new Date()
): WeightGoal | string {
  const target = clampKg(targetKg);
  if (target === null) return "Ungültiges Zielgewicht";
  const start = startKg === null ? null : clampKg(startKg);
  if (start === null && startKg !== null) return "Ungültiges Ausgangsgewicht";
  if (start !== null && start === target) return "Ausgangs- und Zielgewicht sind identisch";
  return { targetKg: target, direction, startKg: start, setAt: now.toISOString() };
}

export function clearWeightGoal(): null {
  return null;
}

/**
 * Fortschritt: nur mit echten Messwerten; Startwert ist optional - ohne Start
 * wird nur der Abstand zum Ziel berichtet, keine Prozentangabe erfunden.
 */
export function weightGoalProgress(
  goal: WeightGoal,
  latestKg: number
): { doneKg: number | null; remainingKg: number; reached: boolean } | string {
  const latest = clampKg(latestKg);
  if (latest === null) return "Ungültiges Gewicht";
  const remainingKg = Math.round(Math.abs(latest - goal.targetKg) * 10) / 10;
  const reached =
    goal.direction === "down" ? latest <= goal.targetKg : latest >= goal.targetKg;
  let doneKg: number | null = null;
  if (goal.startKg !== null) {
    const total = Math.abs(goal.startKg - goal.targetKg);
    const done = Math.abs(goal.startKg - latest);
    doneKg = Math.round(Math.max(0, Math.min(done, total)) * 10) / 10;
  }
  return { doneKg, remainingKg, reached };
}

export function formatWeightGoalLine(goal: WeightGoal, latestKg: number): string | null {
  const progress = weightGoalProgress(goal, latestKg);
  if (typeof progress === "string") return null;
  const dir = goal.direction === "down" ? "abnehmen" : "zunehmen";
  if (progress.reached) return `Ziel erreicht (${goal.targetKg} kg, ${dir}).`;
  const startText = progress.doneKg !== null ? `${progress.doneKg} kg geschafft, ` : "";
  return `Ziel ${goal.targetKg} kg · ${startText}noch ${progress.remainingKg} kg.`;
}

// ——— Push-Up-Test-Protokoll (Alo 1.217) ———

export type RepTest = {
  id: string;
  date: string; // YYYY-MM-DD
  maxReps: number; // 1 - 2000
  note: string; // max. 120 Zeichen
};

export const MAX_REPS_LIMIT = 2000;
export const MAX_TEST_NOTE = 120;

export function clampMaxReps(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1) return null;
  return Math.min(MAX_REPS_LIMIT, n);
}

export function addRepTest(
  tests: readonly RepTest[],
  date: string,
  maxReps: number,
  note: string,
  id: string
): RepTest[] | string {
  const reps = clampMaxReps(maxReps);
  if (reps === null) return "Ungültige Wiederholungszahl";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "Ungültiges Datum";
  if (tests.some((t) => t.date === date)) return "Für dieses Datum gibt es schon einen Test";
  const trimmed = note.trim().slice(0, MAX_TEST_NOTE);
  const next: RepTest[] = [...tests, { id, date, maxReps: reps, note: trimmed }];
  return next.sort((a, b) => a.date.localeCompare(b.date));
}

export function removeRepTest(tests: readonly RepTest[], id: string): RepTest[] {
  return tests.filter((t) => t.id !== id);
}

export type RepTestProgress = {
  best: RepTest | null;
  latest: RepTest | null;
  deltaLatestVsBest: number | null;
  count: number;
};

export function repTestProgress(tests: readonly RepTest[]): RepTestProgress {
  if (tests.length === 0) {
    return { best: null, latest: null, deltaLatestVsBest: null, count: 0 };
  }
  const sorted = [...tests].sort((a, b) => a.date.localeCompare(b.date));
  const best = sorted.reduce((acc, t) => (t.maxReps > acc.maxReps ? t : acc), sorted[0]);
  const latest = sorted[sorted.length - 1];
  return {
    best,
    latest,
    deltaLatestVsBest: latest.id === best.id ? 0 : latest.maxReps - best.maxReps,
    count: sorted.length,
  };
}

export function formatRepTestLine(tests: readonly RepTest[]): string | null {
  const p = repTestProgress(tests);
  if (!p.latest) return null;
  const bestText = p.latest.id === p.best?.id ? "Neuer Bestwert!" : `Bestwert: ${p.best?.maxReps}`;
  const delta =
    p.deltaLatestVsBest === null || p.deltaLatestVsBest === 0
      ? ""
      : p.deltaLatestVsBest > 0
        ? ` (+${p.deltaLatestVsBest} vs. Bestwert)`
        : ` (${p.deltaLatestVsBest} vs. Bestwert)`;
  return `Letzter Test (${p.latest.date}): ${p.latest.maxReps} Wdh. · ${bestText}${delta}`;
}
