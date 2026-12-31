import { scopedStorageKey } from "@/integrations/supabase/backendScope";

type Queue = { ids: string[]; clearId: string | null };
type QueueStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const MAX_PENDING = 2000;
const key = (owner: string) => scopedStorageKey("alo-memory-pending-deletions", owner);
export const validMemoryId = (id: unknown): id is string =>
  typeof id === "string" && id.length > 0 && id.length <= 100;

function read(owner: string, storage: QueueStorage): Queue {
  const raw = storage.getItem(key(owner));
  if (raw === null) return { ids: [], clearId: null };
  const value = JSON.parse(raw) as Partial<Queue>;
  if (
    !value ||
    !Array.isArray(value.ids) ||
    value.ids.length > MAX_PENDING ||
    value.ids.some((id) => !validMemoryId(id)) ||
    (value.clearId !== null && !validMemoryId(value.clearId))
  )
    throw Error("Löschwarteschlange nicht lesbar.");
  return { ids: [...new Set(value.ids)], clearId: value.clearId };
}

function write(owner: string, queue: Queue, storage: QueueStorage) {
  if (!queue.ids.length && !queue.clearId) storage.removeItem(key(owner));
  else storage.setItem(key(owner), JSON.stringify(queue));
}

export function queueMemoryDelete(
  owner: string,
  ids: string[],
  clearId: string | null,
  storage: QueueStorage,
) {
  if (
    !owner ||
    ids.some((id) => !validMemoryId(id)) ||
    (clearId !== null && !validMemoryId(clearId))
  )
    return false;
  try {
    const current = read(owner, storage);
    const next = [...new Set([...current.ids, ...ids])];
    if (next.length > MAX_PENDING) return false;
    write(owner, { ids: next, clearId: clearId ?? current.clearId }, storage);
    return true;
  } catch {
    return false;
  }
}

/** No note text is retained. A clear operation keeps the same id until it is acknowledged. */
export async function drainMemoryDeletes(
  owner: string,
  current: () => boolean,
  storage: QueueStorage,
  remove: (ids: string[], clearId: string | null) => Promise<boolean>,
): Promise<boolean> {
  try {
    if (!current()) return false;
    let pending = read(owner, storage);
    while (pending.ids.length || pending.clearId) {
      const expected = JSON.stringify(pending);
      const batch = pending.ids.slice(0, 40);
      if (!current() || !(await remove(batch, pending.clearId)) || !current()) return false;
      // Concurrent local changes are never erased by an older reply. Retrying is idempotent on the server.
      const latest = read(owner, storage);
      if (JSON.stringify(latest) !== expected) return false;
      pending = { ids: pending.ids.slice(batch.length), clearId: null };
      write(owner, pending, storage);
    }
    return true;
  } catch {
    return false;
  }
}
