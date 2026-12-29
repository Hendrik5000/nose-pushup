/** Everything of today in one order: lessons, appointments, countdowns and tasks. */
export type DayKind = "lesson" | "appointment" | "training" | "free" | "task" | "countdown";
export type DayItem = {
  id: string;
  kind: DayKind;
  title: string;
  note?: string;
  /** "HH:MM"; without one it belongs to the day as a whole. */
  time?: string;
  end?: string;
  /** Only things that were ticked off or are long over. */
  over: boolean;
  /** Runs right now. */
  now: boolean;
};
export type DaySources = {
  lessons: readonly { id: string; start: string; end: string; title: string; room?: string }[];
  appointments: readonly { id: string; time: string; title: string; category?: string }[];
  countdowns: readonly { id: string; title: string }[];
  tasks: readonly { id: string; title: string; late: boolean; time?: string }[];
};

const KIND: Record<string, DayKind> = { training: "training", "free-time": "free" };

/** `clock` is the local "HH:MM". Appointments have no end and count for one hour. */
export function dayLine(sources: DaySources, clock: string): DayItem[] {
  const timed: DayItem[] = [
    ...sources.lessons.map((one) => ({
      id: `lesson-${one.id}`,
      kind: "lesson" as const,
      title: one.title,
      note: one.room || undefined,
      time: one.start,
      end: one.end,
      over: one.end <= clock,
      now: one.start <= clock && clock < one.end,
    })),
    ...sources.appointments.map((one) => {
      const end = hourLater(one.time);
      return {
        id: `appointment-${one.id}`,
        kind: KIND[one.category ?? ""] ?? ("appointment" as const),
        title: one.title,
        time: one.time,
        over: end <= clock,
        now: one.time <= clock && clock < end,
      };
    }),
    ...sources.tasks
      .filter((one) => one.time)
      .map((one) => ({
        id: `task-${one.id}`,
        kind: "task" as const,
        title: one.title,
        note: one.time! <= clock ? "Jetzt fällig" : "Fällig",
        time: one.time,
        over: false,
        now: false,
      })),
  ].sort((a, b) => a.time!.localeCompare(b.time!) || a.title.localeCompare(b.title, "de"));
  const whole: DayItem[] = [
    ...sources.countdowns.map((one) => ({
      id: `countdown-${one.id}`,
      kind: "countdown" as const,
      title: one.title,
      note: "Heute ist es so weit",
      over: false,
      now: false,
    })),
    ...sources.tasks
      .filter((one) => !one.time)
      .map((one) => ({
        id: `task-${one.id}`,
        kind: "task" as const,
        title: one.title,
        note: one.late ? "Überfällig" : undefined,
        over: false,
        now: false,
      })),
  ];
  return [...timed, ...whole];
}

function hourLater(time: string): string {
  const hour = Number(time.slice(0, 2)) + 1;
  // The last hour of the day ends with it; "24:00" sorts behind every clock.
  return hour > 23 ? "24:00" : `${String(hour).padStart(2, "0")}${time.slice(2)}`;
}

/** The first thing with a time that still comes. */
export const nextUp = (items: readonly DayItem[]) =>
  items.find((one) => one.time && !one.over && !one.now && one.note !== "Jetzt fällig") ?? null;

/** "in 25 Minuten", "in 2 Stunden 5 Minuten". */
export function untilTime(time: string, clock: string): string {
  const minutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
  const left = Math.max(0, minutes(time) - minutes(clock));
  const hours = Math.floor(left / 60);
  const rest = left % 60;
  const parts = [
    hours && `${hours} ${hours === 1 ? "Stunde" : "Stunden"}`,
    (rest || !hours) && `${rest} ${rest === 1 ? "Minute" : "Minuten"}`,
  ].filter(Boolean);
  return `in ${parts.join(" ")}`;
}
