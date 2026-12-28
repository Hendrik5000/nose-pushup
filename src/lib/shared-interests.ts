import type { LocalMessage } from "./local-chat";
import { periodRows, type Activity } from "./shared-period";
export const interestChoices = [
  "Laufen",
  "Krafttraining",
  "Calisthenics",
  "Radfahren",
  "Yoga",
  "Wandern",
  "Spiele",
] as const;
/** Marks a message in which someone tells the other person their interests. */
export const INTEREST_PREFIX = "Meine Alo-Interessen · ";
export function interestText(values: readonly string[]) {
  const safe = interestChoices.filter((choice) => values.includes(choice));
  return safe.length ? INTEREST_PREFIX + safe.join(", ") : "";
}
export function sharedInterests(
  messages: readonly Pick<LocalMessage, "user_id" | "room_id" | "conversation_id" | "content">[],
  conversation: string,
  peer: string,
) {
  if (!conversation || !peer) return [];
  // Use only an explicit message from the other person in this open DM.
  const message = [...messages]
    .reverse()
    .find(
      (item) =>
        item.room_id === null &&
        item.conversation_id === conversation &&
        item.user_id === peer &&
        item.content.startsWith(INTEREST_PREFIX),
    );
  if (!message) return [];
  const values = message.content.slice(INTEREST_PREFIX.length).split(", ");
  return interestText(values) === message.content ? values : [];
}

/** What a friend's shared daily values add up to; each day counts once. */
export function friendWeek(days: readonly Activity[], friend: string, from: string) {
  const own = days.filter((day) => day.user_id === friend && day.day >= from);
  const total = (metric: "sessions" | "total_reps") =>
    periodRows([{ id: friend }], own, metric, from, "9999-12-31")[0]?.value ?? 0;
  return {
    days: new Set(own.filter((day) => day.sessions > 0 || day.total_reps > 0).map((d) => d.day))
      .size,
    sessions: total("sessions"),
    reps: total("total_reps"),
  };
}
