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

/** Ehrliche Normalisierung: leere/ungültige Einträge werden verworfen. */
export function normalizeTask(input: unknown): DashboardTask | null {
  const raw = (input ?? {}) as Record<string, unknown>;
  const title = cleanText(raw.title, TITLE_MAX);
  if (!title) return null;
  return {
    id: typeof raw.id === "string" && /^[A-Za-z0-9-]{4,64}$/.test(raw.id) ? raw.id : freshTaskId(),
    title,
    done: raw.done === true,
    createdAt: cleanText(raw.createdAt, 40),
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
  input: { title: string; done?: boolean; id?: string },
): { tasks: DashboardTask[]; task: DashboardTask | null } {
  if (tasks.length >= TASKS_MAX) return { tasks, task: null };
  const task = normalizeTask({ ...input, createdAt: new Date().toISOString() });
  if (!task) return { tasks, task: null };
  return { tasks: [...tasks, task], task };
}

export function toggleTask(tasks: DashboardTask[], id: string): DashboardTask[] {
  return tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task));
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
