import { supabase } from "@/integrations/supabase/client";
import { SUPABASE_BACKEND_SCOPE } from "@/integrations/supabase/backendScope";
import { forgetCachedReads } from "@/lib/cached-read";

/** Offline entries keep their original save timestamp and stable row ID. */
export type QueueTable = "workouts" | "runs" | "health_entries";
export type QueueItem = {
  id: number;
  table: QueueTable;
  row: Record<string, unknown>;
  created_at: number;
  backend_scope?: string;
};
// The original `nosy-offline` database is legacy data of unknown origin. Never open,
// migrate, clear or flush it automatically. New queues live in a per-project database.
const DB_NAME = SUPABASE_BACKEND_SCOPE ? `nosy-offline-v2:${SUPABASE_BACKEND_SCOPE}` : null;
const STORE = "queue";
const EVENT = "offline-queue-change";

function openDb(): Promise<IDBDatabase | null> {
  if (!DB_NAME || typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) {
          req.result.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function tx<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const transaction = db.transaction(STORE, mode);
      const req = fn(transaction.objectStore(STORE));
      let result: T;
      req.onsuccess = () => {
        result = req.result;
      };
      transaction.oncomplete = () => {
        db.close();
        resolve(result);
      };
      transaction.onerror = transaction.onabort = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}
function notify() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}
export function onQueueChange(cb: () => void) {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}
export async function enqueue(table: QueueTable, row: Record<string, unknown>): Promise<boolean> {
  if (!SUPABASE_BACKEND_SCOPE) return false;
  const id = await tx("readwrite", (store) =>
    store.add({
      table,
      row,
      created_at: Date.now(),
      backend_scope: SUPABASE_BACKEND_SCOPE,
    }),
  );
  if (id === null) return false;
  notify();
  return true;
}
export async function pendingItems(): Promise<QueueItem[]> {
  if (!SUPABASE_BACKEND_SCOPE) return [];
  const items = (await tx<QueueItem[]>("readonly", (store) => store.getAll())) ?? [];
  // Unknown/mismatched entries remain stored in place and are not shown as sendable.
  return items.filter((item) => item.backend_scope === SUPABASE_BACKEND_SCOPE);
}
export async function pendingCount(): Promise<number> {
  return (await pendingItems()).length;
}
async function remove(id: number) {
  await tx("readwrite", (store) => store.delete(id));
}
let flushing: Promise<number> | null = null;
export function flushQueue(): Promise<number> {
  if (flushing) return flushing;
  flushing = flush().finally(() => {
    flushing = null;
  });
  return flushing;
}
async function flush(): Promise<number> {
  if (!SUPABASE_BACKEND_SCOPE || (typeof navigator !== "undefined" && !navigator.onLine)) return 0;
  const waiting = await pendingItems();
  // Nearly every start: nothing waits, so there is nothing to ask the server for.
  if (!waiting.length) return 0;
  const { data } = await supabase.auth.getUser();
  if (!data.user) return 0;
  let sent = 0;
  for (const item of waiting) {
    // Never send another account's locally buffered data under the current login.
    if (item.backend_scope !== SUPABASE_BACKEND_SCOPE || item.row.user_id !== data.user.id)
      continue;
    try {
      const { error } = await supabase.from(item.table as never).insert(item.row as never);
      if (!error || (error.code === "23505" && typeof item.row.id === "string")) {
        await remove(item.id);
        sent++;
      }
    } catch {
      break;
    }
  }
  if (sent) {
    notify();
    forgetCachedReads("alo-home-");
  }
  return sent;
}

async function queueRow(table: QueueTable, row: Record<string, unknown>) {
  const ok = await enqueue(table, row);
  return {
    queued: ok,
    error: ok
      ? null
      : "Nicht gespeichert: Der lokale Speicher ist nicht verfügbar. Bitte erneut versuchen und diese Seite geöffnet lassen.",
  };
}

export async function saveOrQueue(
  table: QueueTable,
  row: Record<string, unknown>,
): Promise<{ queued: boolean; error: string | null }> {
  const stableRow =
    table === "health_entries"
      ? row
      : {
          ...row,
          id: row.id ?? crypto.randomUUID(),
          created_at: row.created_at ?? new Date().toISOString(),
        };
  const queue = () => queueRow(table, stableRow);
  if (typeof navigator !== "undefined" && !navigator.onLine) return queue();
  try {
    const { error, status } = await supabase.from(table as never).insert(stableRow as never);
    if (!error) {
      if (table === "workouts") forgetCachedReads("alo-home-");
      return { queued: false, error: null };
    }
    if (error.code === "23505" && typeof stableRow.id === "string")
      return { queued: false, error: null };
    // Invalid values and permission errors need attention, not an endless queue.
    if (status >= 400 && status < 500 && status !== 408 && status !== 429) {
      return {
        queued: false,
        error:
          "Nicht gespeichert: Trainingsdaten oder Zugriffsberechtigung prüfen und erneut versuchen.",
      };
    }
    return queue();
  } catch {
    return queue();
  }
}

/**
 * Saves rows that belong together, one after the other: each one updates the same totals in the
 * database. Give every row its own `id` and `created_at`, then a second attempt after an error
 * cannot save a row twice. Once one row has to wait on the device, the rest waits with it.
 */
export async function saveRowsOrQueue(
  table: "workouts" | "runs",
  rows: (Record<string, unknown> & { id: string; created_at: string })[],
): Promise<{ queued: boolean; error: string | null }> {
  let queued = false;
  for (const row of rows) {
    const result: Awaited<ReturnType<typeof saveOrQueue>> = queued
      ? await queueRow(table, row)
      : await saveOrQueue(table, row);
    if (result.error) return { queued, error: result.error };
    queued ||= result.queued;
  }
  return { queued, error: null };
}
