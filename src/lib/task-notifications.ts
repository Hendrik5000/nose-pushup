type TaskRow = {
  id: string;
  kind: string;
  deleted?: boolean;
  body: Record<string, unknown>;
};
export type DueNotification = { key: string; due: number };
const DAY_MS = 24 * 60 * 60 * 1000;
export const TASK_NOTIFICATION_URL = "/ai#alo-aufgaben";

/** A generic navigation target: never include a task title, ID or account in a notification URL. */
export function isTaskNotificationLocation(pathname: string, hash: string): boolean {
  return pathname === "/ai" && hash === "#alo-aufgaben";
}

const enabledKey = (userId: string) => `alo-task-notifications:${userId}`;
const deliveredKey = (userId: string) => `alo-task-notifications-delivered:${userId}`;

export function taskNotificationsEnabled(
  storage: Pick<Storage, "getItem">,
  userId: string,
): boolean {
  return Boolean(userId) && storage.getItem(enabledKey(userId)) === "1";
}
export function setTaskNotificationsEnabled(
  storage: Pick<Storage, "setItem">,
  userId: string,
  value: boolean,
): void {
  if (userId) storage.setItem(enabledKey(userId), value ? "1" : "0");
}

export function dueTaskNotifications(
  rows: readonly TaskRow[],
  now: number,
  delivered: ReadonlySet<string>,
): DueNotification[] {
  if (!Number.isFinite(now)) return [];
  return rows
    .flatMap((row) => {
      if (
        row.kind !== "task" ||
        row.deleted ||
        row.body.done ||
        typeof row.body.due !== "string" ||
        !row.id
      )
        return [];
      const due = Date.parse(row.body.due);
      if (!Number.isFinite(due) || due > now || due < now - DAY_MS) return [];
      const key = `${row.id}:${due}`;
      return delivered.has(key) ? [] : [{ key, due }];
    })
    .sort((a, b) => a.due - b.due || a.key.localeCompare(b.key));
}

export function readDeliveredTaskNotifications(
  storage: Pick<Storage, "getItem">,
  userId: string,
  now: number,
): Set<string> {
  try {
    const raw: unknown = JSON.parse(storage.getItem(deliveredKey(userId)) ?? "[]");
    if (!Array.isArray(raw)) return new Set();
    return new Set(
      raw.filter((entry): entry is string => {
        if (typeof entry !== "string") return false;
        const due = Number(entry.slice(entry.lastIndexOf(":") + 1));
        return Number.isFinite(due) && due >= now - DAY_MS && due <= now;
      }),
    );
  } catch {
    return new Set();
  }
}

export function rememberDeliveredTaskNotifications(
  storage: Pick<Storage, "getItem" | "setItem">,
  userId: string,
  now: number,
  delivered: readonly DueNotification[],
): void {
  const keys = readDeliveredTaskNotifications(storage, userId, now);
  delivered.forEach((entry) => keys.add(entry.key));
  storage.setItem(deliveredKey(userId), JSON.stringify([...keys]));
}
