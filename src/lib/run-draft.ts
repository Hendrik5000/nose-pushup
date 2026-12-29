import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import { readPath, type RunPoint } from "./run-track";

/** A run that is still open. It stays on the device, so that a closed page does not cost it. */
export type RunDraft = {
  startedAt: number;
  elapsed: number;
  distance: number;
  points: RunPoint[];
  /** Kilometres to run, 0 for no goal. */
  goal: number;
};
/** A finished run that could not be saved, neither online nor in the queue. */
export type UnsavedRun = {
  id: string;
  created_at: string;
  user_id: string;
  distance_m: number;
  duration_ms: number;
  calories: number;
  path: RunPoint[];
};

/** Nobody goes on with yesterday's run. */
const OPEN_FOR_MS = 12 * 3_600_000;
const openKey = (userId: string) => scopedStorageKey("alo-run-open", userId);
const unsavedKey = (userId: string) => scopedStorageKey("alo-run-unsaved", userId);

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
function deviceStore(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
function read(key: string, store: Store | null): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(store?.getItem(key) ?? "null");
    return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown, store: Store | null) {
  try {
    if (value === null) store?.removeItem(key);
    else store?.setItem(key, JSON.stringify(value));
  } catch {
    // Without room on the device the run is still open on the page.
  }
}
const amount = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;

export function readRunDraft(
  userId: string,
  now = Date.now(),
  store: Store | null = deviceStore(),
): RunDraft | null {
  const value = read(openKey(userId), store);
  const startedAt = amount(value?.startedAt);
  const elapsed = amount(value?.elapsed);
  const distance = amount(value?.distance);
  if (startedAt === null || elapsed === null || distance === null) return null;
  if (now - startedAt > OPEN_FOR_MS || startedAt > now) return null;
  return {
    startedAt,
    elapsed,
    distance,
    points: readPath(value?.points),
    goal: amount(value?.goal) ?? 0,
  };
}
export function writeRunDraft(
  userId: string,
  draft: RunDraft | null,
  store: Store | null = deviceStore(),
) {
  write(openKey(userId), draft, store);
}

export function readUnsavedRun(
  userId: string,
  store: Store | null = deviceStore(),
): UnsavedRun | null {
  const run = read(unsavedKey(userId), store) as Partial<UnsavedRun> | null;
  if (!run || run.user_id !== userId || typeof run.id !== "string") return null;
  if (typeof run.created_at !== "string" || Number.isNaN(Date.parse(run.created_at))) return null;
  const distance_m = amount(run.distance_m);
  const duration_ms = amount(run.duration_ms);
  if (distance_m === null || duration_ms === null) return null;
  return {
    id: run.id,
    created_at: run.created_at,
    user_id: userId,
    distance_m,
    duration_ms,
    calories: amount(run.calories) ?? 0,
    path: readPath(run.path),
  };
}
export function writeUnsavedRun(
  userId: string,
  run: UnsavedRun | null,
  store: Store | null = deviceStore(),
) {
  write(unsavedKey(userId), run, store);
}
