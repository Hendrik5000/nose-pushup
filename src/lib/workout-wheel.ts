export type WheelLevel = "easy" | "middle" | "hard";
export const WHEEL_LEVELS = [
  ["easy", "Leicht"],
  ["middle", "Mittel"],
  ["hard", "Schwer"],
] as const satisfies readonly (readonly [WheelLevel, string])[];

export type WheelField = {
  exercise: string;
  name: string;
  sets: number;
  reps: number;
  rest: number;
  unit: "reps" | "seconds";
};

/** What each field asks for at the middle level; the rest is scaled from it. */
const FIELDS: readonly (Omit<WheelField, "reps"> & { base: number })[] = [
  { exercise: "pushup", name: "Liegestütze", sets: 3, base: 12, rest: 60, unit: "reps" },
  { exercise: "squat", name: "Kniebeugen", sets: 3, base: 18, rest: 60, unit: "reps" },
  { exercise: "plank", name: "Plank", sets: 3, base: 40, rest: 45, unit: "seconds" },
  { exercise: "situp", name: "Sit-Ups", sets: 3, base: 15, rest: 45, unit: "reps" },
  { exercise: "burpee", name: "Burpees", sets: 3, base: 8, rest: 75, unit: "reps" },
  { exercise: "pushup", name: "Fünf Sätze", sets: 5, base: 7, rest: 40, unit: "reps" },
  { exercise: "squat", name: "Beine brennen", sets: 2, base: 30, rest: 75, unit: "reps" },
  { exercise: "plank", name: "Lange halten", sets: 1, base: 75, rest: 60, unit: "seconds" },
];
const FACTOR: Record<WheelLevel, number> = { easy: 0.6, middle: 1, hard: 1.5 };

/** A set stays at about two thirds of the best one, so that nobody is asked for the impossible. */
export function wheelFields(level: WheelLevel, bests: Record<string, number>): WheelField[] {
  return FIELDS.map(({ base, ...field }) => {
    const rawBest = bests[field.exercise];
    const best = Number.isFinite(rawBest) && rawBest >= 1 ? Math.floor(rawBest) : 0;
    const middle = best > 0 ? Math.min(base * 2.5, best * (field.sets > 3 ? 0.4 : 0.6)) : base;
    const step = field.unit === "seconds" ? 5 : 1;
    const suggested = Math.max(
      field.unit === "seconds" ? 10 : 3,
      Math.round((middle * FACTOR[level]) / step) * step,
    );
    const reps = best > 0 ? Math.min(best, suggested) : suggested;
    return { ...field, reps };
  });
}

/** The level a best number of push-ups speaks for. */
export const wheelLevelFor = (pushups: number | undefined): WheelLevel =>
  !pushups || pushups < 12 ? "easy" : pushups < 35 ? "middle" : "hard";

/** Turns on from where the wheel stands and ends with the middle of `index` under the pointer. */
export function wheelTurn(from: number, index: number, count: number, rounds = 5): number {
  const target = 360 - ((index + 0.5) * 360) / count;
  const rest = (((target - from) % 360) + 360) % 360;
  return from + rounds * 360 + rest;
}
export const fieldText = (field: WheelField) =>
  `${field.sets} × ${field.reps} ${field.unit === "seconds" ? "Sekunden" : "Wiederholungen"}`;
