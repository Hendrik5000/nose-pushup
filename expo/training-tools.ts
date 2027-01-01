/** Sums for the training tools. Estimates are named as such where they are shown. */

const step = (kg: number, by = 2.5) => Math.round(kg / by) * by;

/** Epley's estimate. Beyond twelve repetitions it says little, so it is not offered. */
export function oneRepMax(kg: number, reps: number): number | null {
  if (!(kg > 0 && kg <= 1000) || !Number.isInteger(reps) || reps < 1 || reps > 12) return null;
  return reps === 1 ? kg : kg * (1 + reps / 30);
}
/** What the estimate means for sets with more repetitions. */
export const loadsFor = (max: number, repetitions: readonly number[] = [1, 3, 5, 8, 10, 12]) =>
  repetitions.map((reps) => ({ reps, kg: step(reps === 1 ? max : max / (1 + reps / 30)) }));

/** From how many to how many repetitions a set should have. */
export const REP_RANGES = {
  strength: { label: "Kraft, 3 bis 6", from: 3, to: 6 },
  build: { label: "Aufbau, 6 bis 10", from: 6, to: 10 },
  endure: { label: "Ausdauer, 8 bis 12", from: 8, to: 12 },
} as const;
export type RepRange = keyof typeof REP_RANGES;
/** First more repetitions, then more weight: the top of the range earns the next step. */
export function nextSet(
  last: { kg: number; reps: number },
  range: RepRange,
): { kg: number; reps: number; why: "weight" | "reps" | "lighter" } {
  const { from, to } = REP_RANGES[range];
  if (last.reps >= to) return { kg: last.kg + 2.5, reps: from, why: "weight" };
  if (last.reps < from)
    return { kg: Math.max(1, step(last.kg * 0.95) || 1), reps: from, why: "lighter" };
  return { kg: last.kg, reps: last.reps + 1, why: "reps" };
}

export const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25] as const;
/** Plates for one side, the heaviest first. `rest` is what these plates cannot make. */
export function platesFor(
  target: number,
  bar: number,
  available: readonly number[] = PLATES,
): { side: number[]; total: number; rest: number } | null {
  if (!(target >= bar) || bar < 0 || target > 1000) return null;
  let open = Math.round(((target - bar) / 2) * 100);
  const side: number[] = [];
  for (const plate of [...available].sort((a, b) => b - a))
    while (Math.round(plate * 100) <= open) {
      side.push(plate);
      open -= Math.round(plate * 100);
    }
  const total = bar + 2 * side.reduce((sum, plate) => sum + plate, 0);
  return { side, total, rest: Math.round((target - total) * 100) / 100 };
}
/** Lighter sets before the working weight. */
export function rampFor(kg: number, bar: number): { kg: number; reps: number }[] {
  if (kg <= bar) return [];
  const sets = [
    { kg: bar, reps: 10 },
    { kg: step(kg * 0.5), reps: 5 },
    { kg: step(kg * 0.7), reps: 3 },
    { kg: step(kg * 0.85), reps: 2 },
  ];
  return sets.filter(
    (set, index) => set.kg >= bar && set.kg < kg && (index === 0 || set.kg > sets[index - 1].kg),
  );
}

export type WarmupMove = { name: string; how: string; seconds: number };
const MOVES = {
  march: {
    name: "Auf der Stelle laufen",
    how: "Locker beginnen, Knie nach und nach höher ziehen.",
    seconds: 60,
  },
  arms: {
    name: "Arme kreisen",
    how: "Erst kleine, dann große Kreise. Nach der Hälfte die Richtung wechseln.",
    seconds: 40,
  },
  wrists: {
    name: "Handgelenke lockern",
    how: "Hände falten und in beide Richtungen kreisen.",
    seconds: 30,
  },
  scapula: {
    name: "Schulterblatt-Stütz",
    how: "Im hohen Stütz die Schulterblätter zusammenziehen und auseinanderschieben. Arme bleiben gestreckt.",
    seconds: 30,
  },
  incline: {
    name: "Liegestütze an der Wand",
    how: "Langsam und sauber, ohne müde zu werden.",
    seconds: 40,
  },
  hips: {
    name: "Hüfte kreisen",
    how: "Hände an die Hüfte, große Kreise in beide Richtungen.",
    seconds: 40,
  },
  air: {
    name: "Leichte Kniebeugen",
    how: "Halb in die Hocke, Fersen bleiben am Boden.",
    seconds: 40,
  },
  lunge: {
    name: "Ausfallschritte im Wechsel",
    how: "Großer Schritt nach vorn, Oberkörper aufrecht.",
    seconds: 40,
  },
  cat: {
    name: "Katze und Kuh",
    how: "Im Vierfüßlerstand den Rücken rund machen und wieder strecken.",
    seconds: 40,
  },
  bug: {
    name: "Käfer",
    how: "In Rückenlage gegengleich Arm und Bein strecken, der untere Rücken bleibt am Boden.",
    seconds: 40,
  },
  jack: { name: "Hampelmann", how: "In ruhigem Tempo, leise landen.", seconds: 40 },
} satisfies Record<string, WarmupMove>;
export const WARMUPS = {
  pushup: {
    name: "Liegestütze",
    moves: [MOVES.march, MOVES.arms, MOVES.wrists, MOVES.scapula, MOVES.incline],
  },
  squat: { name: "Kniebeugen", moves: [MOVES.march, MOVES.hips, MOVES.lunge, MOVES.air] },
  situp: { name: "Sit-ups", moves: [MOVES.march, MOVES.cat, MOVES.hips, MOVES.bug] },
  plank: { name: "Plank", moves: [MOVES.march, MOVES.wrists, MOVES.cat, MOVES.scapula] },
  burpee: {
    name: "Burpees",
    moves: [MOVES.jack, MOVES.arms, MOVES.wrists, MOVES.lunge, MOVES.incline],
  },
  weights: {
    name: "Gewichte",
    moves: [MOVES.march, MOVES.arms, MOVES.hips, MOVES.cat, MOVES.air],
  },
} as const satisfies Record<string, { name: string; moves: WarmupMove[] }>;
export type WarmupId = keyof typeof WARMUPS;

export const BPM = { min: 30, max: 240 } as const;
export const clampBpm = (value: number) =>
  Math.min(BPM.max, Math.max(BPM.min, Math.round(value) || BPM.min));
/** The speed of someone tapping along; long gaps start over. */
export function tapBpm(times: readonly number[]): number | null {
  const last: number[] = [];
  for (let i = times.length - 1; i > 0 && last.length < 6; i -= 1) {
    const gap = times[i] - times[i - 1];
    if (gap <= 0 || gap > 2000) break;
    last.push(gap);
  }
  if (!last.length) return null;
  return clampBpm(60_000 / (last.reduce((sum, gap) => sum + gap, 0) / last.length));
}

export type SleepTrainingDay = { date: string; sleepHours: number | null; reps: number };
/** Days with training, split by the night before. Null until both sides have enough days. */
export function sleepAndTraining(days: readonly SleepTrainingDay[], border = 7, least = 3) {
  const trained = days.filter((day) => day.sleepHours !== null && day.reps > 0);
  const average = (rows: typeof trained) =>
    rows.reduce((sum, row) => sum + row.reps, 0) / rows.length;
  const long = trained.filter((day) => day.sleepHours! >= border);
  const short = trained.filter((day) => day.sleepHours! < border);
  if (long.length < least || short.length < least)
    return { ready: false as const, long: long.length, short: short.length, least };
  return {
    ready: true as const,
    long: { days: long.length, reps: Math.round(average(long)) },
    short: { days: short.length, reps: Math.round(average(short)) },
  };
}
