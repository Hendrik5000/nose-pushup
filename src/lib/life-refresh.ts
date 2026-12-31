/** A single read at a time; repeated local events trigger at most one follow-up.
 * No polling, reward grants or writes. The caller supplies its account/epoch lease. */
export function createLifeRefresh<T>(deps: {
  current: () => boolean;
  load: () => Promise<T>;
  onValue: (value: T) => void;
  onError: () => void;
  debounceMs?: number;
}) {
  let stopped = false;
  let running = false;
  let queued = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const current = () => !stopped && deps.current();
  const run = async () => {
    if (!current()) return;
    if (running) {
      queued = true;
      return;
    }
    running = true;
    try {
      const value = await deps.load();
      if (current()) deps.onValue(value);
    } catch {
      if (current()) deps.onError();
    } finally {
      running = false;
      if (queued && current()) {
        queued = false;
        request();
      }
    }
  };
  const request = () => {
    if (!current()) return;
    if (running) {
      queued = true;
      return;
    }
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void run();
    }, deps.debounceMs ?? 250);
  };
  return {
    start: () => void run(),
    request,
    stop: () => {
      stopped = true;
      queued = false;
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
  };
}

export type LifeSnapshot<T> = { owner: string; epoch: number; value: T };
export function lifeSnapshotFor<T>(
  snapshot: LifeSnapshot<T> | null,
  owner: string,
  epoch: number,
): T | null {
  return snapshot?.owner === owner && snapshot.epoch === epoch ? snapshot.value : null;
}
