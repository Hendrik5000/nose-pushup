export type Program = {
  id: string;
  title: string;
  description: string;
  weeks: number;
  level: string;
  icon: string;
};

export type ProgramDay = {
  id: string;
  program_id: string;
  day_index: number;
  focus: string;
  exercise_id: string | null;
  sets: number;
  reps: number;
  rest_s: number;
  note: string;
};

export type UserProgram = {
  id: string;
  program_id: string;
  started_on: string;
  current_day: number;
  completed_at: string | null;
};

const LEVEL_LABEL: Record<string, string> = {
  beginner: "Einsteiger",
  intermediate: "Mittelstufe",
  advanced: "Fortgeschritten",
};
export const programLevel = ({ level }: Program) => LEVEL_LABEL[level] ?? level;

const FOCUS_LABEL: Record<string, string> = {
  Rest: "Ruhetag",
  Mobility: "Mobilität",
  Test: "Maximaltest",
};
export const dayFocus = ({ focus }: ProgramDay) => FOCUS_LABEL[focus] ?? focus;

export const isRestDay = ({ sets }: ProgramDay) => sets <= 0;

/** One set in words. A plank counts seconds; no number stands for "as many as you can". */
export function setSize({ reps, exercise_id }: ProgramDay) {
  const plank = exercise_id === "plank";
  if (!reps) return { value: "max", unit: plank ? "Sekunden" : "Wiederholungen" };
  return { value: String(reps), unit: plank ? "Sekunden" : "Wiederholungen" };
}

/** "4 × 6 Wdh.", or what a day without sets is for. */
export function dayPlan(day: ProgramDay) {
  if (isRestDay(day)) return "Pause";
  if (!day.reps) return `${day.sets}\u00a0×\u00a0Maximum`;
  const unit = day.exercise_id === "plank" ? "Sek." : "Wdh.";
  return `${day.sets}\u00a0×\u00a0${day.reps}\u00a0${unit}`;
}

/** The whole plan as text, for saving and sharing. */
export const programText = (program: Program, days: ProgramDay[]) =>
  [
    program.title,
    program.description,
    ...days.map((day) =>
      `Tag ${day.day_index}: ${dayFocus(day)}, ${dayPlan(day)}${day.rest_s ? `, ${day.rest_s} s Pause` : ""}. ${day.note}`.trim(),
    ),
  ].join("\n");

/** Seconds that are really left, also after the page slept in the background. */
export const secondsLeft = (until: number, now: number) =>
  Math.max(0, Math.ceil((until - now) / 1000));
