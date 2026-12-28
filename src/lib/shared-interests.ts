import type { LocalMessage } from "./local-chat";
export const interestChoices = [
  "Laufen",
  "Krafttraining",
  "Calisthenics",
  "Radfahren",
  "Yoga",
  "Wandern",
  "Spiele",
] as const;
const prefix = "Meine Alo-Interessen · ";
export function interestText(values: readonly string[]) {
  const safe = interestChoices.filter((choice) => values.includes(choice));
  return safe.length ? prefix + safe.join(", ") : "";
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
        item.content.startsWith(prefix),
    );
  if (!message) return [];
  const values = message.content.slice(prefix.length).split(", ");
  return interestText(values) === message.content ? values : [];
}
