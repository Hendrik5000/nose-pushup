/** Running and strength in turns: eight times a run and a station, timed one after the other. */
export const RACES = {
  gym: {
    label: "Mit Geräten",
    run: "1 km Lauf",
    stations: [
      "Ski-Ergometer, 1000 m",
      "Schlitten schieben, 50 m",
      "Schlitten ziehen, 50 m",
      "Burpee-Weitsprünge, 80 m",
      "Rudern, 1000 m",
      "Kettlebells tragen, 200 m",
      "Ausfallschritte mit Sandsack, 100 m",
      "Wandbälle, 100 Stück",
    ],
  },
  home: {
    label: "Ohne Geräte",
    run: "400 m Lauf",
    stations: [
      "20 Burpees",
      "40 Ausfallschritte",
      "30 Liegestütze",
      "50 Kniebeugen",
      "60 Bergsteiger",
      "40 Sit-Ups",
      "60 Sekunden Plank",
      "30 Strecksprünge",
    ],
  },
} as const;
export type RaceKind = keyof typeof RACES;
export const isRaceKind = (value: unknown): value is RaceKind =>
  typeof value === "string" && Object.hasOwn(RACES, value);

/** Run, station, run, station and so on. */
export const raceParts = (kind: RaceKind): string[] =>
  RACES[kind].stations.flatMap((station) => [RACES[kind].run, station]);
export const RACE_PARTS = 16;

/** `marks` are the milliseconds from the start at which each part was finished. */
export type RaceRun = { kind: RaceKind; startedAt: number; marks: number[] };

export function isRaceMarks(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length <= RACE_PARTS &&
    value.every(
      (mark, index) =>
        typeof mark === "number" &&
        Number.isFinite(mark) &&
        mark >= (index ? value[index - 1] : 0) &&
        mark <= 86_400_000,
    )
  );
}

export function parseRaceRun(raw: string | null, now = Date.now()): RaceRun | null {
  try {
    const run = JSON.parse(raw ?? "null") as RaceRun | null;
    return run &&
      isRaceKind(run.kind) &&
      typeof run.startedAt === "number" &&
      run.startedAt <= now &&
      now - run.startedAt < 86_400_000 &&
      isRaceMarks(run.marks)
      ? { kind: run.kind, startedAt: run.startedAt, marks: run.marks }
      : null;
  } catch {
    return null;
  }
}

/** How long each finished part took. */
export const raceSplits = (marks: readonly number[]): number[] =>
  marks.map((mark, index) => mark - (index ? marks[index - 1] : 0));

export function raceSums(marks: readonly number[]): { run: number; station: number } {
  const sums = { run: 0, station: 0 };
  raceSplits(marks).forEach((split, index) => (sums[index % 2 ? "station" : "run"] += split));
  return sums;
}

export function raceClock(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const [hours, minutes] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60];
  const rest = String(seconds % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}
