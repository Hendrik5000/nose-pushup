// Alo 1.273: Dashboard-Aufgaben — reine Logik für das Aufgaben-Widget.
//
// Ehrlicher Rahmen: Aufgaben werden lokal auf dem Gerät gespeichert
// (localStorage, user- und backend-scoped). Es gibt keine Cloud-Synchronisation
// und keine erfundenen Aufgaben — nur was die Besitzerin/der Besitzer selbst
// einträgt. Ein späterer Cloud-Export kann auf dieser Struktur aufbauen.

import { scopedStorageKey } from "@/integrations/supabase/backendScope";

export const TASKS_STORAGE_PREFIX = "np-tasks";

export type DashboardTask = Readonly<{
  id: string;
  title: string;
  done: boolean;
  createdAt: string;
  /** Alo 1.276: Optionales echtes Fälligkeitsdatum (YYYY-MM-DD) — fehlt, wenn nicht gesetzt. */
  due?: string;
  /** Alo 1.277: Echter ISO-Zeitstempel des Abhakens — fehlt, solange offen. */
  doneAt?: string;
}>;

const TITLE_MAX = 80;
const TASKS_MAX = 50;

export function tasksStorageKey(userId: string): string {
  return scopedStorageKey(TASKS_STORAGE_PREFIX, userId);
}

function cleanText(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function freshTaskId(): string {
  return `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Alo 1.276: Echtes Kalenderdatum prüfen (YYYY-MM-DD, z. B. 2026-13-40 wird verworfen). */
function isValidDueDate(due: string): boolean {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(due)) return false;
  const [year, month, day] = due.split("-").map(Number);
  const date = new Date(year!, month! - 1, day!);
  return date.getFullYear() === year && date.getMonth() === month! - 1 && date.getDate() === day;
}

/** Ehrliche Normalisierung: leere/ungültige Einträge werden verworfen. */
export function normalizeTask(input: unknown): DashboardTask | null {
  const raw = (input ?? {}) as Record<string, unknown>;
  const title = cleanText(raw.title, TITLE_MAX);
  if (!title) return null;
  const due = cleanText(raw.due, 10);
  const doneAt = typeof raw.doneAt === "string" ? cleanText(raw.doneAt, 40) : "";
  return {
    id: typeof raw.id === "string" && /^[A-Za-z0-9-]{4,64}$/.test(raw.id) ? raw.id : freshTaskId(),
    title,
    done: raw.done === true,
    createdAt: cleanText(raw.createdAt, 40),
    // Ungültige Datumsangaben werden ehrlich verworfen statt geraten.
    ...(isValidDueDate(due) ? { due } : {}),
    // Alo 1.277: Echter Abhaken-Zeitstempel bleibt erhalten, wenn vorhanden.
    ...(doneAt ? { doneAt } : {}),
  };
}

export function parseTasks(raw: unknown): DashboardTask[] {
  const list = Array.isArray(raw) ? raw : [];
  const byId = new Map<string, DashboardTask>();
  for (const item of list) {
    const task = normalizeTask(item);
    // Reihenfolge erhalten (nicht umsortieren) — die Liste bleibt so, wie sie
    // gepflegt wurde; Doppelte per ID verwerfen.
    if (task && !byId.has(task.id)) byId.set(task.id, task);
  }
  return [...byId.values()].slice(0, TASKS_MAX);
}

/** Strikter Lesezugriff: fehlender Eintrag ist leer, beschädigte Daten sind ein Fehler. */
export function readTasks(storage: Pick<Storage, "getItem">, userId: string): DashboardTask[] {
  const stored = storage.getItem(tasksStorageKey(userId));
  if (stored === null) return [];
  const raw: unknown = JSON.parse(stored);
  if (!Array.isArray(raw)) throw new Error("Ungültige Aufgabenliste");
  return parseTasks(raw);
}

export function loadTasks(storage: Pick<Storage, "getItem">, userId: string): DashboardTask[] {
  let raw: unknown = null;
  try {
    raw = JSON.parse(storage.getItem(tasksStorageKey(userId)) ?? "null");
  } catch {
    return [];
  }
  return parseTasks(raw);
}

export function saveTasks(
  storage: Pick<Storage, "getItem" | "setItem">,
  userId: string,
  tasks: DashboardTask[],
): DashboardTask[] {
  const clean = parseTasks(tasks);
  storage.setItem(tasksStorageKey(userId), JSON.stringify(clean));
  return clean;
}

/** Neue Aufgabe mit erzeugter ID; schlägt ehrlich fehl, wenn Limit erreicht. */
export function addTask(
  tasks: DashboardTask[],
  input: { title: string; done?: boolean; id?: string; due?: string },
): { tasks: DashboardTask[]; task: DashboardTask | null } {
  if (tasks.length >= TASKS_MAX) return { tasks, task: null };
  const task = normalizeTask({ ...input, createdAt: new Date().toISOString() });
  if (!task) return { tasks, task: null };
  return { tasks: [...tasks, task], task };
}

export function toggleTask(tasks: DashboardTask[], id: string): DashboardTask[] {
  return tasks.map((task) => {
    if (task.id !== id) return task;
    if (task.done) {
      // Wieder öffnen: das erledigt-Merkmal wird ehrlich entfernt, nicht
      // stillschweigend mitgeschleppt.
      const { doneAt: _dropped, ...rest } = task;
      return { ...rest, done: false };
    }
    // Abhaken: echter Zeitpunkt, nichts geschätzt.
    return { ...task, done: true, doneAt: new Date().toISOString() };
  });
}

/** Alo 1.277: Echte erledigte Aufgaben entfernen — offene bleiben unangetastet. */
export function removeDoneTasks(tasks: DashboardTask[]): DashboardTask[] {
  return tasks.filter((task) => !task.done);
}

/**
 * Alo 1.278 — Titel einer Aufgabe ehrlich umbenennen: Der neue Titel wird
 * normalisiert; ein leerer Titel verwirft die Umbenennung (statt die Aufgabe
 * still zu zerstören) und wird mit `renamed: false` gemeldet.
 */
export function renameTask(
  tasks: DashboardTask[],
  id: string,
  title: string,
): { tasks: DashboardTask[]; renamed: boolean } {
  const clean = cleanText(title, TITLE_MAX);
  if (!clean) return { tasks, renamed: false };
  let renamed = false;
  const next = tasks.map((task) => {
    if (task.id !== id || task.title === clean) return task;
    renamed = true;
    return { ...task, title: clean };
  });
  return { tasks: next, renamed };
}

export function removeTask(tasks: DashboardTask[], id: string): DashboardTask[] {
  return tasks.filter((task) => task.id !== id);
}

/** Echte Zählung aus der Liste — nichts geschätzt, nichts erfunden. */
export function taskCounts(tasks: DashboardTask[]): {
  open: number;
  done: number;
  total: number;
} {
  const done = tasks.filter((task) => task.done).length;
  return { open: tasks.length - done, done, total: tasks.length };
}

/**
 * Alo 1.276 — Echte Fälligkeits-Zählung gegen ein echtes Datum (YYYY-MM-DD):
 * "heute fällig" (offen, due = heute) und "überfällig" (offen, due < heute).
 * Erledigte Aufgaben zählen bewusst nicht mehr als fällig.
 */
export function countTasksDue(
  tasks: DashboardTask[],
  today: string,
): { dueToday: number; overdue: number } {
  let dueToday = 0;
  let overdue = 0;
  for (const task of tasks) {
    if (task.done || !task.due) continue;
    if (task.due === today) dueToday += 1;
    else if (task.due < today) overdue += 1;
  }
  return { dueToday, overdue };
}

/** Lokalen Geräte-Kalendertag eines echten Zeitstempels ableiten; ungültige Werte zählen nicht. */
function localDateKeyFromDoneAt(doneAt: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?$/i.test(doneAt)) {
    return null;
  }
  const date = new Date(doneAt);
  if (Number.isNaN(date.getTime())) return null;
  return `${String(date.getFullYear()).padStart(4, "0")}-${String(date.getMonth() + 1).padStart(
    2,
    "0",
  )}-${String(date.getDate()).padStart(2, "0")}`;
}

/**
 * Alo 1.277 — Echte Zählung: wie viele Aufgaben wurden an diesem lokalen
 * Geräte-Kalendertag (YYYY-MM-DD) abgehakt? Nur echte Zeitstempel zählen.
 */
export function countTasksDoneOn(tasks: DashboardTask[], day: string): number {
  return tasks.filter(
    (task) =>
      task.done && typeof task.doneAt === "string" && localDateKeyFromDoneAt(task.doneAt) === day,
  ).length;
}

/**
 * Alo 1.279 — Echte Rückblick-Zählung: wie viele Aufgaben wurden seit dem
 * echten Zeitpunkt `sinceISO` (inklusive) abgehakt? Nur echte doneAt-
 * Zeitstempel zählen; ein ungültiger since-Wert zählt ehrlich null.
 */
export function countTasksDoneSince(tasks: DashboardTask[], sinceISO: string): number {
  const since = new Date(sinceISO).getTime();
  if (Number.isNaN(since)) return 0;
  return tasks.filter(
    (task) =>
      task.done && typeof task.doneAt === "string" && new Date(task.doneAt).getTime() >= since,
  ).length;
}

export type DoneDayChip = Readonly<{
  /** Echtes Datum (YYYY-MM-DD) dieses Tages. */
  day: string;
  /** Ehrliches Kurz-Label wie "Mo 8.12." — aus dem echten Datum abgeleitet. */
  label: string;
  /** Echte Anzahl abgehakter Aufgaben an diesem Tag (nur echte doneAt-Zeitstempel). */
  count: number;
  /** true nur für den echten heutigen Tag. */
  isToday: boolean;
}>;

/**
 * Alo 1.284 — Echte 7-Tage-Erledigt-Rückgabe: 7 Tages-Chips, Index 0 = vor 6
 * Tagen … Index 6 = heute (lokale Gerätezeit, abgeleitet vom echten `today`).
 * Nur echte doneAt-Zeitstempel zählen; ein ungültiges `today` liefert ehrlich
 * eine leere Liste statt erfundener Tage.
 */
export function doneDayChips(tasks: DashboardTask[], today: string): DoneDayChip[] {
  const base = new Date(`${today}T00:00:00`);
  if (Number.isNaN(base.getTime())) return [];
  const weekday = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  const chips: DoneDayChip[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const day = new Date(base);
    day.setDate(day.getDate() - offset);
    const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
    chips.push({
      day: key,
      label: `${weekday[day.getDay()]} ${day.getDate()}.${day.getMonth() + 1}.`,
      count: countTasksDoneOn(tasks, key),
      isToday: offset === 0,
    });
  }
  return chips;
}

export type DueDayChip = Readonly<{
  /** Echtes lokales Kalenderdatum (YYYY-MM-DD) des Fälligkeitstags. */
  day: string;
  /** Kurzes, echtes Wochentags-/Datumslabel des lokalen Kalendertags. */
  label: string;
  /** Anzahl offener Aufgaben, die an diesem Tag fällig sind. */
  count: number;
  /** true nur für den heutigen lokalen Kalendertag. */
  isToday: boolean;
}>;

/**
 * Ehrliche 7-Tage-Fälligkeitsvorschau: heute plus die folgenden sechs lokalen
 * Kalendertage. Überfällige, erledigte, undatierte und außerhalb des Fensters
 * fällige Aufgaben zählen nicht. Ein ungültiges `today` liefert keine Tage.
 */
export function dueDayChips(tasks: DashboardTask[], today: string): DueDayChip[] {
  if (!isValidDueDate(today)) return [];
  const weekday = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  const chips: DueDayChip[] = [];
  for (let offset = 0; offset < 7; offset += 1) {
    const day = dateKeyAfter(today, offset);
    if (day === null) return [];
    const date = new Date(`${day}T00:00:00`);
    if (Number.isNaN(date.getTime())) return [];
    chips.push({
      day,
      label: `${weekday[date.getDay()]} ${date.getDate()}.${date.getMonth() + 1}.`,
      count: tasks.filter((task) => !task.done && task.due === day).length,
      isToday: offset === 0,
    });
  }
  return chips;
}

export type TaskStreak = Readonly<{
  /** Echte Anzahl aufeinanderfolgender Tage mit mindestens einer Erledigung. */
  days: number;
  /** true, wenn der Streak bis zum echten heutigen Tag läuft (sonst bis gestern). */
  endedToday: boolean;
}>;

/**
 * Alo 1.287 — Echter Erledigt-Streak: wie viele Tage in Folge (rückwärts ab
 * heute) wurde mindestens eine Aufgabe abgehakt? Läuft heute noch nichts,
 * zählt der Streak ehrlich bis gestern weiter (endedToday: false). Nur echte
 * doneAt-Zeitstempel; ungültiges `today` → ehrlich { days: 0, endedToday: false }.
 */
export function taskStreak(tasks: DashboardTask[], today: string): TaskStreak {
  const base = new Date(`${today}T00:00:00`);
  if (Number.isNaN(base.getTime())) return { days: 0, endedToday: false };
  const dayKey = (date: Date): string =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const endedToday = countTasksDoneOn(tasks, today) > 0;
  const cursor = new Date(base);
  if (!endedToday) cursor.setDate(cursor.getDate() - 1);
  let days = 0;
  while (countTasksDoneOn(tasks, dayKey(cursor)) > 0) {
    days += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return { days, endedToday };
}

export type BestDoneWeekday = Readonly<{
  /** 0 = Sonntag … 6 = Samstag (Date#getDay) — null, wenn nichts erledigt wurde. */
  weekday: number | null;
  /** Echte Anzahl Erledigungen an diesem Wochentag im Rückblickzeitraum. */
  count: number;
}>;

/**
 * Alo 1.288 — Ehrlicher Rückblick: an welchem Wochentag wurden in den letzten
 * `days` Tagen (echte doneAt-Zeitstempel) am meisten Aufgaben abgehakt? Bei
 * Gleichstand zählt der frühere Wochentag (deterministisch, nichts geraten);
 * ohne echte Erledigungen bleibt weekday ehrlich null.
 */
export function bestDoneWeekday(tasks: DashboardTask[], today: string, days = 30): BestDoneWeekday {
  const base = new Date(`${today}T00:00:00`);
  if (Number.isNaN(base.getTime()) || days <= 0) return { weekday: null, count: 0 };
  const perWeekday = new Array<number>(7).fill(0);
  for (const task of tasks) {
    if (!task.done || typeof task.doneAt !== "string") continue;
    const doneDate = new Date(task.doneAt);
    if (Number.isNaN(doneDate.getTime())) continue;
    // Kalendertag-Differenz über lokale Mitternacht — auch ein Abhaken am
    // selben Tag (nach Mitternacht) zählt ehrlich als Tag 0.
    const doneMidnight = new Date(doneDate);
    doneMidnight.setHours(0, 0, 0, 0);
    const diffDays = Math.round((base.getTime() - doneMidnight.getTime()) / 86_400_000);
    if (diffDays < 0 || diffDays >= days) continue;
    perWeekday[doneDate.getDay()] += 1;
  }
  let best = -1;
  for (let index = 0; index < 7; index += 1) {
    if (perWeekday[index] > best) best = perWeekday[index]!;
  }
  if (best <= 0) return { weekday: null, count: 0 };
  return { weekday: perWeekday.indexOf(best), count: best };
}

/**
 * Alo 1.291 — Ehrliches "wie lange schon überfällig": Alter der ältesten
 * überfälligen Aufgabe in ganzen Kalendertagen (lokale Gerätezeit, Basis
 * `today`). Nur echte Fälligkeiten (due < today, nicht erledigt); ohne
 * Überfällige ehrlich null, ungültiges today ebenfalls null.
 */
export function oldestOverdueAgeDays(tasks: DashboardTask[], today: string): number | null {
  const base = new Date(`${today}T00:00:00`);
  if (Number.isNaN(base.getTime())) return null;
  let oldest: number | null = null;
  for (const task of tasks) {
    if (task.done || !task.due || task.due >= today) continue;
    const dueDate = new Date(`${task.due}T00:00:00`);
    if (Number.isNaN(dueDate.getTime())) continue;
    const ageDays = Math.round((base.getTime() - dueDate.getTime()) / 86_400_000);
    if (ageDays <= 0) continue;
    if (oldest === null || ageDays > oldest) oldest = ageDays;
  }
  return oldest;
}

/** Alo 1.297 — Ehrliches deutsches Langformat: "Freitag, 11.12.2026". */
export function formatDueLong(due: string): string {
  const dueDate = new Date(`${due}T00:00:00`);
  if (Number.isNaN(dueDate.getTime())) return due;
  const weekday = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
  return `${weekday[dueDate.getDay()]}, ${dueDate.getDate()}.${dueDate.getMonth() + 1}.${dueDate.getFullYear()}`;
}

/**
 * Alo 1.297 — Ehrlicher Vorausblick: die nächstgelegene OFFENE Aufgabe mit
 * echter Fälligkeit heute oder später (lokale Gerätezeit, Basis `today`).
 * Überfällige und erledigte zählen nicht; ohne Kandidatin ehrlich null.
 */
export function nextDueTask(tasks: DashboardTask[], today: string): DashboardTask | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return null;
  const candidates = tasks.filter(
    (task) => !task.done && typeof task.due === "string" && task.due >= today,
  );
  if (candidates.length === 0) return null;
  return candidates.reduce((best, task) => ((task.due ?? "") < (best.due ?? "") ? task : best));
}

/**
 * Alo 1.298 — Ehrliche Lückenzählung: wie viele OFFENE Aufgaben haben gar
 * keine Fälligkeit? Reine Zählung — nichts geschätzt.
 */
export function countTasksWithoutDue(tasks: DashboardTask[]): number {
  return tasks.filter((task) => !task.done && !task.due).length;
}

/**
 * Alo 1.299 — Ehrliche Aufgaben-Zusammenfassung für Screenreader: nur wahre
 * Teile, ehrliche Ruhemeldung wenn nichts offen ist.
 */
export function describeTasksSummary(tasks: DashboardTask[], today: string): string {
  const open = tasks.filter((task) => !task.done).length;
  const dueCounts = countTasksDue(tasks, today);
  const parts: string[] = [];
  if (open > 0) {
    parts.push(`${open} ${open === 1 ? "Aufgabe offen" : "Aufgaben offen"}`);
  }
  if (dueCounts.dueToday > 0) parts.push(`${dueCounts.dueToday} heute fällig`);
  if (dueCounts.overdue > 0) parts.push(`${dueCounts.overdue} überfällig`);
  const doneCount = tasks.length - open;
  if (doneCount > 0) parts.push(`${doneCount} erledigt`);
  return parts.length > 0 ? parts.join(", ") : "Keine Aufgaben eingetragen.";
}

/**
 * Alo 1.300 — Ehrliche Anzeige-Reihenfolge (reine Optik, die Daten selbst
 * bleiben unangetastet): offene Aufgaben zuerst, sortiert nach Fälligkeit
 * (aufsteigend, ohne Fälligkeit ans Ende), dann Titel (alphabetisch);
 * erledigte Aufgaben rutschen ehrlich ans Ende.
 */
export function sortTasksForDisplay(tasks: DashboardTask[]): DashboardTask[] {
  return [...tasks].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    const dueA = typeof a.due === "string" ? a.due : "9999-12-31";
    const dueB = typeof b.due === "string" ? b.due : "9999-12-31";
    if (dueA !== dueB) return dueA < dueB ? -1 : 1;
    return a.title.localeCompare(b.title, "de");
  });
}

/**
 * Alo 1.301 — Ehrliche Überfällig-Vorschau: die Titel der ältesten
 * überfälligen Aufgaben (aufsteigend nach Fälligkeit), begrenzt auf `limit`;
 * der Rest wird vom Widget ehrlich als "+X weitere" benannt.
 */
export function overdueTitles(
  tasks: DashboardTask[],
  today: string,
  limit = 3,
): { titles: string[]; hidden: number } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today) || limit <= 0) {
    return { titles: [], hidden: 0 };
  }
  const overdue = tasks
    .filter((task) => !task.done && typeof task.due === "string" && task.due < today)
    .sort((a, b) => (a.due ?? "").localeCompare(b.due ?? ""));
  return {
    titles: overdue.slice(0, limit).map((task) => task.title),
    hidden: Math.max(0, overdue.length - limit),
  };
}

/**
 * Alo 1.302 — Ehrliche Best-Serie: die längste Kette aufeinanderfolgender
 * Tage mit echter Erledigung im gesamten verfügbaren Verlauf (bis heute);
 * nur echte doneAt-Zeitstempel. Ohne Erledigungen ehrlich 0.
 */
export function longestDoneStreak(tasks: DashboardTask[], today: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return 0;
  const doneDays = new Set<string>();
  for (const task of tasks) {
    if (!task.done || typeof task.doneAt !== "string") continue;
    const day = localDateKeyFromDoneAt(task.doneAt);
    if (day) doneDays.add(day);
  }
  // Echtes globales Maximum: Durchgang über die sortierten echten Tage.
  const sortedDays = [...doneDays].sort();
  let best = 0;
  let run = 0;
  let previous: Date | null = null;
  for (const day of sortedDays) {
    const current = new Date(`${day}T00:00:00`);
    if (previous !== null) {
      const diff = Math.round((current.getTime() - previous.getTime()) / 86_400_000);
      run = diff === 1 ? run + 1 : 1;
    } else {
      run = 1;
    }
    if (run > best) best = run;
    previous = current;
  }
  return best;
}

/**
 * Alo 1.310 — Ehrlicher Wochen-Vorausblick: wie viele OFFENE Aufgaben fallen
 * in den nächsten `days` Tagen an (Fälligkeit heute oder später, aber noch
 * innerhalb des Fensters; überfällige zählen NICHT mit)? Ungültiges today →
 * ehrlich 0.
 */
export function countTasksDueUntil(tasks: DashboardTask[], today: string, days = 7): number {
  const base = new Date(`${today}T00:00:00`);
  if (Number.isNaN(base.getTime()) || days <= 0) return 0;
  const horizon = new Date(base);
  horizon.setDate(horizon.getDate() + days);
  const horizonKey = `${horizon.getFullYear()}-${String(horizon.getMonth() + 1).padStart(2, "0")}-${String(horizon.getDate()).padStart(2, "0")}`;
  return tasks.filter(
    (task) =>
      !task.done && typeof task.due === "string" && task.due >= today && task.due < horizonKey,
  ).length;
}

/** Intern: YYYY-MM-DD um offsetDays verschoben (lokale Zeit) — null bei ungültigem today. */
function dateKeyAfter(today: string, offsetDays: number): string | null {
  const base = new Date(`${today}T00:00:00`);
  if (Number.isNaN(base.getTime())) return null;
  const shifted = new Date(base);
  shifted.setDate(shifted.getDate() + offsetDays);
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, "0")}-${String(
    shifted.getDate(),
  ).padStart(2, "0")}`;
}

/**
 * Alo 1.317 — Echte Vorschau: wie viele OFFENE Aufgaben fallen MORGEN an
 * (Fälligkeit exakt am Tag nach `today`, lokale Zeit)? Erledigte und
 * überfällige zählen nicht; ungültiges today zählt ehrlich 0.
 */
export function countTasksDueTomorrow(tasks: DashboardTask[], today: string): number {
  const tomorrow = dateKeyAfter(today, 1);
  if (tomorrow === null) return 0;
  return tasks.filter((task) => !task.done && task.due === tomorrow).length;
}

export type DueTodayPreview = Readonly<{
  /** Echte Titel der (bis zu `limit`) heute fälligen offenen Aufgaben. */
  titles: string[];
  /** Ehrliche Anzahl der nicht angezeigten weiteren Titel. */
  hidden: number;
}>;

/**
 * Alo 1.318 — Ehrliche Heute-Vorschau: die ersten `limit` offenen Aufgaben mit
 * Fälligkeit heute (Reihenfolge wie gespeichert, nichts umsortiert). Der Rest
 * wird ehrlich als `hidden` benannt statt still weggelassen.
 */
export function dueTodayTitles(tasks: DashboardTask[], today: string, limit = 3): DueTodayPreview {
  const titles = tasks.filter((task) => !task.done && task.due === today).map((task) => task.title);
  if (limit <= 0) return { titles: [], hidden: titles.length };
  return {
    titles: titles.slice(0, limit),
    hidden: Math.max(0, titles.length - limit),
  };
}

export type DueGroups = Readonly<{
  overdue: number;
  today: number;
  tomorrow: number;
  later: number;
  /** Offene Aufgaben ohne jede Fälligkeit. */
  none: number;
}>;

/**
 * Alo 1.319 — Ehrliche Verteilung ALLER offenen Aufgaben auf echte
 * Fälligkeits-Gruppen (überfällig / heute / morgen / später / ohne Datum).
 * Reine Zählung aus den echten due-Daten; ungültiges today liefert ehrlich
 * Nullen (das Widget zeigt die Zeile dann schlicht nicht).
 */
export function dueGroups(tasks: DashboardTask[], today: string): DueGroups {
  const tomorrow = dateKeyAfter(today, 1);
  const groups: {
    overdue: number;
    today: number;
    tomorrow: number;
    later: number;
    none: number;
  } = { overdue: 0, today: 0, tomorrow: 0, later: 0, none: 0 };
  if (tomorrow === null) return groups;
  for (const task of tasks) {
    if (task.done) continue;
    if (!task.due) groups.none += 1;
    else if (task.due < today) groups.overdue += 1;
    else if (task.due === today) groups.today += 1;
    else if (task.due === tomorrow) groups.tomorrow += 1;
    else groups.later += 1;
  }
  return groups;
}

export type DueSpread = Readonly<{
  /** Echtes frühestes Fälligkeitsdatum (YYYY-MM-DD) unter den offenen Aufgaben. */
  earliest: string;
  /** Echtes spätestes Fälligkeitsdatum (YYYY-MM-DD) unter den offenen Aufgaben. */
  latest: string;
}>;

/**
 * Alo 1.320 — Ehrliche Spannweite: früheste und späteste echte Fälligkeit
 * unter den OFFENEN Aufgaben. Weniger als zwei verschiedene Daten → ehrlich
 * null (eine Spannweite aus einem einzigen Datum wäre gelogen). Überfällige
 * zählen mit — sie sind echte Fälligkeiten.
 */
export function taskDueSpread(tasks: DashboardTask[], today: string): DueSpread | null {
  const dues = [
    ...new Set(
      tasks
        .filter((task) => !task.done && typeof task.due === "string")
        .map((task) => task.due)
        .filter((due): due is string => /^\d{4}-\d{2}-\d{2}$/.test(due ?? "")),
    ),
  ].sort();
  if (dues.length < 2) return null;
  return { earliest: dues[0]!, latest: dues[dues.length - 1]! };
}

/**
 * Alo 1.321 — Ehrliche Datenqualität: wie viele bereits ERLEDIGTE Aufgaben
 * haben keinen echten doneAt-Zeitstempel (z. B. ältere Bestände vor Alo
 * 1.277)? Nur eine Zählung — nichts wird nachträglich erfunden.
 */
export function countTasksDoneWithoutDoneAt(tasks: DashboardTask[]): number {
  return tasks.filter((task) => task.done && typeof task.doneAt !== "string").length;
}

/** Alo 1.322 — Ehrliches Kurzformat (9.12.2026) für Fälligkeits-Labels. */
export function formatDueShort(due: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(due);
  if (!match) return due;
  return `${Number(match[3])}.${Number(match[2])}.${match[1]}`;
}

/**
 * Alo 1.322 — Gemeinsames ehrliches Label für eine Aufgabe: „Heute fällig",
 * „Fällig am 11.12.2026" oder „Überfällig seit 8.12.2026". Erledigte Aufgaben
 * und Aufgaben ohne Fälligkeit erhalten ehrlich null (die Zeile zeigt dann
 * den Erledigt-Stempel bzw. gar kein Datum).
 */
export function dueLabelForTask(task: DashboardTask, today: string): string | null {
  if (task.done || !task.due) return null;
  if (task.due === today) return "Heute fällig";
  if (task.due < today) return `Überfällig seit ${formatDueShort(task.due)}`;
  return `Fällig am ${formatDueShort(task.due)}`;
}

/**
 * Alo 1.323 — Echte Wochenend-Vorschau: wie viele OFFENE Aufgaben fallen an
 * einem SAMSTAG oder SONNTAG an (Fälligkeit heute oder später)? Ungültiges
 * today oder ungültige Daten zählen ehrlich nicht mit.
 */
export function countTasksDueWeekend(tasks: DashboardTask[], today: string): number {
  return tasks.filter((task) => {
    if (task.done || !task.due || task.due < today) return false;
    const date = new Date(`${task.due}T00:00:00`);
    if (Number.isNaN(date.getTime())) return false;
    const weekday = date.getDay(); // 0 = Sonntag, 6 = Samstag
    return weekday === 0 || weekday === 6;
  }).length;
}

/**
 * Alo 1.324 — Ehrliche Abdeckung: wie viele der OFFENEN Aufgaben haben
 * überhaupt eine echte Fälligkeit? Grundlage für „X von Y offenen …".
 */
export function countOpenTasksWithDue(tasks: DashboardTask[]): number {
  return tasks.filter((task) => !task.done && typeof task.due === "string" && task.due).length;
}

export type DoneTimesToday = Readonly<{
  /** Echte lokale Uhrzeiten (HH:MM) der heute abgehakten Aufgaben, aufsteigend. */
  times: string[];
  /** Ehrliche Anzahl der nicht angezeigten weiteren Uhrzeiten. */
  hidden: number;
}>;

/**
 * Alo 1.325 — Echte Uhrzeiten: wann wurden heute Aufgaben abgehakt? Nur echte
 * doneAt-Zeitstempel mit heutigem Datum zählen; sortiert aufsteigend, der Rest
 * wird ehrlich als `hidden` benannt. Nichts wird gerundet oder erfunden.
 */
export function doneTimesToday(tasks: DashboardTask[], today: string, limit = 3): DoneTimesToday {
  const times = tasks
    .filter(
      (task) =>
        task.done &&
        typeof task.doneAt === "string" &&
        localDateKeyFromDoneAt(task.doneAt) === today,
    )
    .map((task) => {
      const date = new Date(task.doneAt!);
      if (Number.isNaN(date.getTime())) return null;
      return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
    })
    .filter((time): time is string => time !== null)
    .sort();
  if (limit <= 0) return { times: [], hidden: times.length };
  return {
    times: times.slice(0, limit),
    hidden: Math.max(0, times.length - limit),
  };
}

/**
 * Alo 1.326 — Ehrlicher Datenqualitäts-Hinweis: wie viele OFFENE Aufgaben
 * tragen denselben Titel wie mindestens eine andere offene Aufgabe? Reine
 * Zählung aus der echten Liste — keine Annahme, kein Umbenennen von selbst.
 */
export function countDuplicateTaskTitles(tasks: DashboardTask[]): number {
  const counts = new Map<string, number>();
  for (const task of tasks) {
    if (task.done) continue;
    counts.set(task.title, (counts.get(task.title) ?? 0) + 1);
  }
  let duplicates = 0;
  for (const count of counts.values()) {
    if (count > 1) duplicates += count;
  }
  return duplicates;
}

/**
 * Alo 1.342 — Gemeinsame ehrliche Uhrzeit-Formatierung (HH:MM, LOKALE Zeit)
 * für echte ISO-Zeitstempel; ungültige Stempel ehrlich als leerer String.
 * Ersetzt die widget-lokale Kopie durch eine zentrale, getestete Funktion.
 */
export function formatDoneTimeLocal(doneAt: string): string {
  const date = new Date(doneAt);
  if (Number.isNaN(date.getTime())) return "";
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}
