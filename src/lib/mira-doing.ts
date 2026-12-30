/** Writes what a card proposes, and remembers just enough to take it back. Only a click calls it. */
import {
  alarmDays,
  localAlarmDateKey,
  readAlarmSettings,
  readSavedAlarmSettings,
  saveAlarmSettings,
  type AlarmSettings,
} from "./alarm";
import {
  addAloRows,
  readAloList,
  removeAloRows,
  type AloListName,
  type AloLists,
} from "./alo-lists";
import { addFlashcards, deleteFlashcard, readFlashcards } from "./alo-personal-tools";
import { calendarDate, deleteCalendarEntry, readCalendar, saveCalendarEntry } from "./alo-calendar";
import { readRoutines, saveRoutines, type Routine } from "./alo-routines";
import { getAloOwner, getAloOwnerEpoch, listAlo, removeAlo, type AloRecord } from "./alo-store";
import {
  clearMood,
  getMood,
  getWaterMl,
  setMood,
  setWaterMl,
  today,
  type MoodLevel,
} from "./extra-features";
import { readLocal, writeLocal } from "./local-store";
import { saveMiraReminder } from "./mira-reminder";
import {
  saveMiraActionEntry,
  validateMiraActionCard,
  type MiraActionCard,
  type MiraHealthActionCard,
  type MiraSavableCard,
} from "./mira-action-cards";
import { dateKeyOffset, setSleepLogEntry, type LogStore, type SleepLogEntry } from "./sleep-log";

type Alarm = Pick<AlarmSettings, "enabled" | "time" | "days">;
/** No copies of texts: a changed entry is recognised by its mark. */
export type MiraStep =
  | { kind: "record"; id: string; mark: string }
  | { kind: "calendar"; id: string; mark: string }
  | { kind: "water"; day: string; ml: number }
  | { kind: "sleep"; day: string; before: SleepLogEntry | null; after: SleepLogEntry }
  | { kind: "mood"; day: string; before: MoodLevel | null; after: MoodLevel }
  | { kind: "alarm"; before: Alarm | null; after: Alarm }
  | { kind: "routine"; id: string; mark: string }
  | { kind: "rows"; list: AloListName; marks: [id: string, mark: string][] }
  | { kind: "cards"; ids: string[] };

export const MIRA_HEALTH_EVENT = "alo-mira-health";

function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (!value || typeof value !== "object") return value;
  return Object.entries(value)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([key, one]) => [key, sorted(one)]);
}
function mark(value: unknown): string {
  let hash = 0x811c9dc5;
  for (const char of JSON.stringify(sorted(value)) ?? "")
    hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193);
  return (hash >>> 0).toString(36);
}
const same = (a: unknown, b: unknown) => mark(a) === mark(b);
const alarmOf = ({ enabled, time, ...rest }: Alarm): Alarm => {
  const days = alarmDays(rest);
  return days.length < 7 ? { enabled, time, days } : { enabled, time };
};
/** A time that has already passed today first rings tomorrow. */
function fresh(alarm: Alarm, now = new Date()): AlarmSettings {
  const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return alarm.time <= time ? { ...alarm, lastTriggeredFor: localAlarmDateKey(now) } : { ...alarm };
}
const changed = () => {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(MIRA_HEALTH_EVENT));
};

function requireOwner(userId: string, epoch = getAloOwnerEpoch()) {
  if (!userId || getAloOwner() !== userId || epoch !== getAloOwnerEpoch())
    throw new Error("Bitte zuerst anmelden oder den Vorschlag erneut öffnen.");
}

function saveSleep(day: string, entry: SleepLogEntry | null) {
  const store = { ...readLocal<LogStore>("sleep-log", {}) };
  if (entry) store[day] = entry;
  else delete store[day];
  if (!writeLocal("sleep-log", store)) throw new Error("Schlaf wurde nicht gespeichert.");
}

function logHealth(card: MiraHealthActionCard, done: MiraStep[]) {
  if (card.waterMl) {
    const day = today();
    const target = getWaterMl(day) + card.waterMl;
    if (setWaterMl(target, day) !== target) throw new Error("Wasser wurde nicht gespeichert.");
    done.push({ kind: "water", day, ml: card.waterMl });
  }
  if (card.sleepHours !== undefined || card.sleepQuality !== undefined) {
    const day = dateKeyOffset(0);
    const store = readLocal<LogStore>("sleep-log", {});
    const before = store[day] ?? null;
    const after = setSleepLogEntry(store, day, card.sleepHours ?? null, card.sleepQuality ?? null)[
      day
    ];
    saveSleep(day, after);
    done.push({ kind: "sleep", day, before, after });
  }
  if (card.mood) {
    const day = today();
    const before = getMood(day);
    if (!setMood(card.mood, day)) throw new Error("Stimmung wurde nicht gespeichert.");
    done.push({ kind: "mood", day, before, after: card.mood });
  }
  changed();
}

const recordStep = (record: AloRecord): MiraStep => ({
  kind: "record",
  id: record.id,
  mark: mark(record.body),
});

function addRows<K extends AloListName>(
  list: K,
  drafts: Omit<AloLists[K], "id">[],
  userId: string,
  done: MiraStep[],
) {
  const rows = addAloRows(list, userId, drafts);
  done.push({ kind: "rows", list, marks: rows.map((row) => [row.id, mark(row)]) });
}

function save(card: MiraSavableCard, userId: string, epoch: number, done: MiraStep[]) {
  if (card.type === "logHealth") return logHealth(card, done);
  if (card.type === "addShopping") {
    const known = new Set(
      readAloList("shopping", userId)
        .filter((row) => !row.done)
        .map((row) => row.name.toLowerCase()),
    );
    const missing = card.items.filter((name) => !known.has(name.toLowerCase()));
    if (missing.length)
      addRows(
        "shopping",
        missing.map((name) => ({ name, done: false })),
        userId,
        done,
      );
    return;
  }
  if (card.type === "addCountdown")
    return addRows("countdown", [{ title: card.title, date: card.date }], userId, done);
  if (card.type === "addGrade") {
    if (readLocal<string>("grade-system", "") === "points")
      throw new Error("Deine Noten sind in Punkten. Trag sie bitte unter Noten ein.");
    const { subject, grade: value } = card;
    return addRows("grade", [{ subject, value, weight: 1, date: calendarDate() }], userId, done);
  }
  if (card.type === "createCards") {
    const cards = addFlashcards(userId, epoch, card.deck, card.cards);
    done.push({ kind: "cards", ids: cards.map(({ id }) => id) });
    return;
  }
  if (card.type === "createAloEntry" || card.type === "saveDocument") {
    done.push(recordStep(saveMiraActionEntry(card, userId, epoch)));
    return;
  }
  if (card.type === "saveReminder") {
    const known = new Set(listAlo("task", userId).map((record) => record.id));
    const record = saveMiraReminder(userId, epoch, card);
    // The same reminder was there before; it is not Mira's to take away.
    if (!known.has(record.id)) done.push(recordStep(record));
    return;
  }
  if (card.type === "createCalendarEntry") {
    const known = new Set(readCalendar(userId, epoch).map((entry) => entry.id));
    const entry = saveCalendarEntry(userId, epoch, card);
    if (!known.has(entry.id)) done.push({ kind: "calendar", id: entry.id, mark: mark(entry) });
    return;
  }
  if (card.type === "setAlarm") {
    const saved = readSavedAlarmSettings(userId);
    const current = readAlarmSettings(userId);
    // A new time rings every day, as the card says. Without one the chosen days stay.
    const after = card.time
      ? { enabled: card.enabled, time: card.time }
      : { ...alarmOf(current), enabled: card.enabled };
    saveAlarmSettings(userId, fresh(after));
    if (!same(alarmOf(readAlarmSettings(userId)), after))
      throw new Error("Wecker wurde nicht gespeichert.");
    done.push({ kind: "alarm", before: saved && alarmOf(saved), after });
    return;
  }
  const routines = readRoutines(userId);
  const steps = card.tasks.map((text) => ({ app: "task" as const, text }));
  const twin = routines.some(
    (one) => one.name === card.name && same(one.days, card.days) && same(one.steps, steps),
  );
  if (twin) throw new Error("Diese Routine gibt es schon.");
  const routine: Routine = {
    id: crypto.randomUUID(),
    name: card.name,
    days: card.days,
    steps,
    enabled: true,
    runs: [],
  };
  saveRoutines(userId, [...routines, routine]);
  done.push({ kind: "routine", id: routine.id, mark: mark(routine) });
}

/** All or nothing: if one part fails, the parts before it are taken back. */
export function doMiraAction(
  action: MiraActionCard,
  userId: string,
  epoch = getAloOwnerEpoch(),
): MiraStep[] {
  requireOwner(userId, epoch);
  const card = validateMiraActionCard(action);
  if (
    !card ||
    card.type === "startTour" ||
    card.type === "showDayReport" ||
    card.type === "startWorkout" ||
    card.type === "openTool" ||
    (card.type === "saveReminder" && card.mode === "change")
  )
    throw new Error("Dieser Vorschlag lässt sich nicht speichern.");
  const done: MiraStep[] = [];
  try {
    for (const one of card.type === "bundle" ? card.actions : [card])
      save(one, userId, epoch, done);
  } catch (error) {
    undoMiraSteps(done, userId);
    throw error;
  }
  return done;
}

/** Takes back what is still as Mira left it. Returns how many parts were changed since and stay. */
export function undoMiraSteps(steps: readonly MiraStep[], userId: string): number {
  requireOwner(userId);
  let kept = 0;
  for (const step of [...steps].reverse()) if (!undoStep(step, userId)) kept += 1;
  changed();
  return kept;
}

function undoStep(step: MiraStep, userId: string): boolean {
  if (step.kind === "record") {
    const record = listAlo(undefined, userId).find((one) => one.id === step.id);
    if (!record) return true;
    if (record.conflict || mark(record.body) !== step.mark) return false;
    removeAlo(step.id, userId);
    return true;
  }
  if (step.kind === "calendar") {
    const epoch = getAloOwnerEpoch();
    const entry = readCalendar(userId, epoch).find((one) => one.id === step.id);
    if (!entry) return true;
    if (mark(entry) !== step.mark) return false;
    deleteCalendarEntry(userId, epoch, step.id);
    return true;
  }
  if (step.kind === "rows") {
    const marks = new Map(step.marks);
    const rows = readAloList(step.list, userId).filter((row) => marks.has(row.id));
    const untouched = rows.filter((row) => mark(row) === marks.get(row.id));
    removeAloRows(
      step.list,
      userId,
      untouched.map((row) => row.id),
    );
    return untouched.length === rows.length;
  }
  if (step.kind === "cards") {
    const epoch = getAloOwnerEpoch();
    const cards = readFlashcards(userId, epoch).filter(({ id }) => step.ids.includes(id));
    // A card that was already learned with belongs to the person.
    const unused = cards.filter(({ reviews }) => reviews === 0);
    for (const { id } of unused) deleteFlashcard(userId, epoch, id);
    return unused.length === cards.length;
  }
  if (step.kind === "water") {
    const target = Math.max(0, getWaterMl(step.day) - step.ml);
    return setWaterMl(target, step.day) === target;
  }
  if (step.kind === "sleep") {
    const current = readLocal<LogStore>("sleep-log", {})[step.day];
    if (!same(current, step.after)) return false;
    saveSleep(step.day, step.before);
    return true;
  }
  if (step.kind === "mood") {
    if (getMood(step.day) !== step.after) return false;
    return step.before ? setMood(step.before, step.day) : clearMood(step.day);
  }
  if (step.kind === "alarm") {
    const current = readAlarmSettings(userId);
    if (!same(alarmOf(current), step.after)) return false;
    saveAlarmSettings(userId, fresh(step.before ?? { enabled: false, time: step.after.time }));
    return true;
  }
  const routines = readRoutines(userId);
  const routine = routines.find((one) => one.id === step.id);
  if (!routine) return true;
  // An edited or already executed routine now belongs to the user. Preserve its history.
  if (!step.mark || routine.runs.length > 0 || mark(routine) !== step.mark) return false;
  saveRoutines(
    userId,
    routines.filter((one) => one.id !== step.id),
  );
  return true;
}

const isText = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= 200;

/** For steps that were kept on the device: only complete, known ones are used again. */
export function isMiraStep(value: unknown): value is MiraStep {
  if (!value || typeof value !== "object") return false;
  const step = value as Record<string, unknown>;
  const alarm = (one: unknown) =>
    !!one &&
    typeof (one as Alarm).enabled === "boolean" &&
    /^\d{2}:\d{2}$/.test((one as Alarm).time);
  const mood = (one: unknown) => [1, 2, 3, 4, 5].includes(one as number);
  if (step.kind === "record" || step.kind === "calendar")
    return isText(step.id) && isText(step.mark);
  if (step.kind === "routine") return isText(step.id) && isText(step.mark);
  if (step.kind === "cards") return Array.isArray(step.ids) && step.ids.every(isText);
  if (step.kind === "rows")
    return (
      ["shopping", "countdown", "grade"].includes(step.list as string) &&
      Array.isArray(step.marks) &&
      step.marks.every((one) => Array.isArray(one) && one.length === 2 && one.every(isText))
    );
  if (step.kind === "alarm")
    return alarm(step.after) && (step.before === null || alarm(step.before));
  if (!isText(step.day)) return false;
  if (step.kind === "water") return typeof step.ml === "number" && step.ml > 0;
  if (step.kind === "mood") return mood(step.after) && (step.before === null || mood(step.before));
  return (
    step.kind === "sleep" &&
    !!step.after &&
    typeof step.after === "object" &&
    typeof step.before === "object"
  );
}
