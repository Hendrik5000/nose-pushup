import { calendarDate, readCalendar, type CalendarEntry } from "./alo-calendar";
import { readAloList } from "./alo-lists";
import { getAloOwner, getAloOwnerEpoch, readRecords, type AloRecord } from "./alo-store";
import { taskReminderTime } from "./alo-task-reminder";
import { isTaskWaiting } from "./alo-task-wait";
import { daysUntil } from "./countdown";
import {
  readDashboardTaskViews,
  saveDashboardTaskChanges,
  type DashboardTaskView,
} from "./dashboard-workspace-tasks";
import type { IslandItem } from "./island";
import { ISLAND_CHANGED } from "./island-events";
import { readTimetable, timetableDayIndex, type TimetableEntry } from "./timetable";
import { offerUndo } from "./undo";

/** So long before it begins, something of today comes to the island by itself. */
export const SOON = 30 * 60_000;
const today = { workspace: "today" } as const;

function attempt<T>(read: () => T, otherwise: T): T {
  try {
    return read();
  } catch {
    return otherwise;
  }
}

type DayEvent = { id: string; title: string; from: number; to: number | null; room: string };
const at = (day: string, time: string) => new Date(`${day}T${time}:00`).getTime();
const clockTime = (moment: number) =>
  new Date(moment).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });

/** Lessons and appointments of this day that are not over yet, the next one first. */
export function dayEvents(
  timetable: readonly TimetableEntry[],
  calendar: readonly CalendarEntry[],
  now: number,
): DayEvent[] {
  const day = calendarDate(new Date(now));
  const weekday = timetableDayIndex(new Date(now));
  return [
    ...timetable
      .filter((entry) => entry.day === weekday)
      .map(({ id, title, start, end, room }) => ({
        id: `lesson-${id}`,
        title,
        from: at(day, start),
        to: at(day, end),
        room,
      })),
    ...calendar
      .filter(({ date }) => date === day)
      .map(({ id, title, time }) => ({
        id: `event-${id}`,
        title,
        from: at(day, time),
        to: null,
        room: "",
      })),
  ]
    .filter(({ from, to }) => (to ?? from) > now)
    .sort((a, b) => a.from - b.from);
}

const readEvents = (userId: string, now: number) =>
  dayEvents(
    attempt(() => readTimetable(window.localStorage, userId), []),
    attempt(() => readCalendar(userId), []),
    now,
  );

function eventItem({ id, title, from, to, room }: DayEvent, now: number): IslandItem {
  const place = room && `, Raum\u00a0${room.replace(/^raum\s+/i, "")}`;
  const on = from <= now;
  return {
    id,
    kind: "event",
    label: title,
    detail:
      (on
        ? `Bis ${clockTime(to!)} Uhr`
        : to
          ? `${clockTime(from)} bis ${clockTime(to)} Uhr`
          : `Um ${clockTime(from)} Uhr`) + place,
    // Hours ahead, the time of day says more than a running clock.
    ...(on
      ? { clock: { at: to!, down: true, all: to! - from } }
      : from - now <= SOON
        ? { clock: { at: from, down: true, all: SOON } }
        : {}),
    go: today,
  };
}

/** What begins within half an hour, is going on, or is due then. */
export function readSoon(userId: string, now: number): IslandItem[] {
  if (!userId || getAloOwner() !== userId) return [];
  const day = calendarDate(new Date(now));
  const events = readEvents(userId, now)
    .filter(({ from }) => from - now <= SOON)
    .map((event) => eventItem(event, now));
  const tasks = attempt(() => readRecords(userId), []).flatMap((row) => {
    if (row.kind !== "task" || row.deleted || row.body.done || isTaskWaiting(row.body, day))
      return [];
    // A day alone is no moment that one could count down to.
    if (!String(row.body.notificationReminder ?? row.body.due ?? "").includes("T")) return [];
    const moment = taskReminderTime(row.body);
    if (moment === null || moment <= now || moment - now > SOON) return [];
    return [
      {
        id: `task-workspace:${row.id}`,
        kind: "task" as const,
        taskStamp: row.conflict ? undefined : JSON.stringify(row),
        label: String(row.body.title ?? "").trim() || "Aufgabe ohne Titel",
        detail: `Um ${clockTime(moment)} Uhr`,
        clock: { at: moment, down: true, all: SOON },
        go: today,
      },
    ];
  });
  return [...events, ...tasks];
}

/** Open tasks that are due today or late; what waits for something is left alone. */
export function dueTasks(
  views: readonly DashboardTaskView[],
  records: readonly AloRecord[],
  day: string,
): DashboardTaskView[] {
  const waits = new Set(
    records.filter(({ body }) => isTaskWaiting(body, day)).map(({ id }) => `workspace:${id}`),
  );
  return views
    .filter(({ id, done, due }) => !done && due && due <= day && !waits.has(id))
    .sort((a, b) => a.due!.localeCompare(b.due!));
}

const readDue = (userId: string, day: string) =>
  attempt(() => dueTasks(readDashboardTaskViews(userId), readRecords(userId), day), []);

export type IslandDay = { rows: IslandItem[]; events: number; tasks: number };

/** Today at a glance: a few rows, and how much there is altogether. */
export function readIslandDay(userId: string, now = Date.now()): IslandDay {
  if (!userId || getAloOwner() !== userId) return { rows: [], events: 0, tasks: 0 };
  const day = calendarDate(new Date(now));
  const events = readEvents(userId, now);
  const due = readDue(userId, day);
  const rows: IslandItem[] = events.slice(0, 3).map((event) => eventItem(event, now));
  for (const task of due.slice(0, 3))
    rows.push({
      id: `task-${task.id}`,
      kind: "task",
      taskStamp: task.conflicted ? undefined : task.stamp,
      label: task.title,
      detail:
        task.due === day
          ? "Heute fällig"
          : `Seit ${new Date(`${task.due}T12:00:00`).toLocaleDateString("de-DE", { day: "numeric", month: "long" })} fällig`,
      go: today,
    });
  const buy = attempt(() => readAloList("shopping", userId), []).filter(({ done }) => !done);
  if (buy.length)
    rows.push({
      id: "shopping",
      kind: "shopping",
      label: "Einkaufsliste",
      detail:
        buy.length > 2
          ? `${buy[0].name} und ${buy.length - 1} weitere`
          : buy.map(({ name }) => name).join(", "),
      go: { tool: "shopping" },
    });
  const [next] = attempt(() => readAloList("countdown", userId), [])
    .map((row) => ({ ...row, days: daysUntil(row.date, day) }))
    .filter(({ days }) => days >= 0)
    .sort((a, b) => a.days - b.days);
  if (next)
    rows.push({
      id: "countdown",
      kind: "countdown",
      label: next.title,
      detail: next.days === 0 ? "Ist heute" : next.days === 1 ? "Morgen" : `Noch ${next.days} Tage`,
      go: { tool: "countdown" },
    });
  return { rows, events: events.length, tasks: due.length };
}

const count = (n: number, one: string, many: string) => (n ? [`${n} ${n === 1 ? one : many}`] : []);

/** Only for those who want to see the island all the time. */
export function dayItem({ events, tasks }: IslandDay): IslandItem {
  return {
    id: "day",
    kind: "day",
    label: "Dein Tag",
    detail:
      [...count(events, "Termin", "Termine"), ...count(tasks, "Aufgabe", "Aufgaben")].join(", ") ||
      "Heute steht nichts an",
    go: { here: true },
  };
}

/** Complete the exact shown task, then return an undo bound to that saved snapshot. */
export function completeIslandTask(item: IslandItem, userId: string, epoch: number): () => void {
  if (!userId || getAloOwner() !== userId || getAloOwnerEpoch() !== epoch)
    throw Error("Konto gewechselt.");
  if (item.kind !== "task" || !item.id.startsWith("task-") || !item.taskStamp)
    throw Error("Diese Aufgabe kann hier nicht erledigt werden.");
  const task = item.id.slice("task-".length);
  const view = readDashboardTaskViews(userId).find((row) => row.id === task);
  if (!view || view.done || view.conflicted || view.stamp !== item.taskStamp)
    throw Error("Die Aufgabe hat sich inzwischen geändert.");
  const doneAt = new Date().toISOString();
  saveDashboardTaskChanges(userId, epoch, [view], [{ ...view, done: true, doneAt }]);
  const saved = readDashboardTaskViews(userId).find((row) => row.id === task);
  if (!saved || !saved.done || saved.doneAt !== doneAt || saved.conflicted)
    throw Error("Gespeicherten Aufgabenstand bitte prüfen.");
  return () => {
    // The existing writer compares the full stamp against the live record. Never
    // use a freshly read version: a later completion/edit belongs to the user.
    saveDashboardTaskChanges(
      userId,
      epoch,
      [saved],
      [{ ...saved, done: false, doneAt: undefined }],
    );
    window.dispatchEvent(new Event(ISLAND_CHANGED));
  };
}

/** Ticks off exactly this task and can take it back. */
export function finishTask(item: IslandItem, userId: string, epoch: number) {
  const undo = completeIslandTask(item, userId, epoch);
  window.dispatchEvent(new Event(ISLAND_CHANGED));
  offerUndo(`${item.label} erledigt`, undo);
}
