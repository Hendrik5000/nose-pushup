/** Sets of a running Calisthenics session, kept on the device until they are saved. */
export type CaliSet = {
  /** Row ID in the training log, so that a second attempt cannot save a set twice. */
  id: string;
  /** Repetitions, or seconds for holds. */
  count: number;
  /** Rate of perceived exertion, 1 to 10. */
  rpe: number;
  createdAt: string;
};

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Older sets belong to a session that is over; they are not offered again. */
const KEEP_MS = 6 * 60 * 60 * 1000;

const storageKey = (userId: string, skillId: string) => `np-cali-session:${userId}:${skillId}`;

const isCaliSet = (value: unknown): value is CaliSet => {
  const set = value as CaliSet | null;
  return (
    typeof set?.id === "string" &&
    Number.isInteger(set.count) &&
    set.count >= 0 &&
    Number.isInteger(set.rpe) &&
    !Number.isNaN(Date.parse(set.createdAt))
  );
};

export function readCaliSets(
  storage: Store,
  userId: string,
  skillId: string,
  now = Date.now(),
): CaliSet[] {
  try {
    const stored: unknown = JSON.parse(storage.getItem(storageKey(userId, skillId)) ?? "[]");
    if (!Array.isArray(stored) || !stored.length || !stored.every(isCaliSet)) return [];
    const last = Date.parse(stored[stored.length - 1].createdAt);
    return now - last < KEEP_MS ? stored : [];
  } catch {
    return [];
  }
}

export function storeCaliSets(storage: Store, userId: string, skillId: string, sets: CaliSet[]) {
  try {
    if (sets.length) storage.setItem(storageKey(userId, skillId), JSON.stringify(sets));
    else storage.removeItem(storageKey(userId, skillId));
  } catch {
    // Blocked storage: the sets still live in the open page.
  }
}
