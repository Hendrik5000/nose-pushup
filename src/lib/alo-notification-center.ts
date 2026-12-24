import type { AloRecord } from "./alo-store";
import { isUnread, type PostfachItem } from "./friends/postfach";

export const ALO_NOTIFICATION_FILTERS = [
  { id: "all", label: "Alle" },
  { id: "unread", label: "Ungelesen" },
  { id: "invites", label: "Einladungen" },
  { id: "calls", label: "Anrufe" },
  { id: "updates", label: "Updates" },
  { id: "tasks", label: "Aufgaben" },
] as const;
export type AloNotificationFilter = (typeof ALO_NOTIFICATION_FILTERS)[number]["id"];

export function filterAloNotifications(
  items: readonly PostfachItem[],
  filter: AloNotificationFilter,
  now = Date.now(),
): PostfachItem[] {
  return items.filter((item) => {
    switch (filter) {
      case "all":
        return true;
      case "unread":
        return isUnread(item, now);
      case "invites":
        return [
          "friend_request",
          "friend_accepted",
          "battle_invitation",
          "battle_accepted",
        ].includes(item.kind);
      case "calls":
        return item.kind === "missed_call";
      case "updates":
        return item.kind === "feature_release";
      case "tasks":
        return false;
    }
  });
}

export type AloTaskReminder = { id: string; title: string; due: number; overdue: boolean };

/** Read-only projection of real, unfinished tasks already stored for the current account. */
export function selectAloTaskReminders(
  rows: readonly AloRecord[],
  now = Date.now(),
): AloTaskReminder[] {
  if (!Number.isFinite(now)) return [];
  return rows
    .flatMap((row) => {
      if (
        row.kind !== "task" ||
        row.deleted ||
        row.body.done ||
        typeof row.body.due !== "string" ||
        typeof row.body.title !== "string"
      )
        return [];
      const due = Date.parse(row.body.due);
      const title = row.body.title.trim();
      if (!title || !Number.isFinite(due) || due > now + 24 * 60 * 60 * 1000) return [];
      return [{ id: row.id, title, due, overdue: due <= now }];
    })
    .sort((a, b) => a.due - b.due || a.id.localeCompare(b.id));
}
