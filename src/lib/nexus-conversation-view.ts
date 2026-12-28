import type { LocalMessage, LocalReaction } from "./local-chat";
export type NexusConversation = { kind: "room" | "dm"; id: string };
export type NexusConversationBatch = {
  owner: string;
  target: NexusConversation;
  messages: LocalMessage[];
  reactions: LocalReaction[];
};

export function sameNexusConversation(
  left: NexusConversation | null,
  right: NexusConversation | null,
): boolean {
  return !!left && !!right && left.kind === right.kind && left.id === right.id;
}

/** Never render a message or reaction from a different conversation or account snapshot. */
export function visibleNexusConversation(
  batch: NexusConversationBatch | null,
  owner: string | null,
  target: NexusConversation | null,
): { messages: LocalMessage[]; reactions: LocalReaction[] } {
  if (!batch || !owner || batch.owner !== owner || !sameNexusConversation(batch.target, target))
    return { messages: [], reactions: [] };
  const messages = batch.messages.filter((message) =>
    target?.kind === "room"
      ? message.room_id === target.id && message.conversation_id === null
      : message.conversation_id === target?.id && message.room_id === null,
  );
  const ids = new Set(messages.map((message) => message.id));
  return {
    messages,
    reactions: batch.reactions.filter((reaction) => ids.has(reaction.message_id)),
  };
}

export function canApplyNexusConversation(
  request: number,
  newest: number,
  requestedOwner: string,
  currentOwner: string | null,
  requestedTarget: NexusConversation,
  currentTarget: NexusConversation | null,
): boolean {
  return (
    request === newest &&
    requestedOwner === currentOwner &&
    sameNexusConversation(requestedTarget, currentTarget)
  );
}

/** Use the same device calendar as the displayed message time; explicit zone supports deterministic tests. */
export function nexusDayKey(value: string, timeZone?: string): string | null {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  if (!timeZone)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).formatToParts(date);
  const fields = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}

export function nexusDayLabel(value: string, timeZone?: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Datum unbekannt";
  return new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeZone }).format(date);
}

/** "Heute" and "Gestern" read faster than a date; older days keep the date. */
export function nexusDayName(
  value: string,
  { now = new Date(), short = false }: { now?: Date; short?: boolean } = {},
): string {
  const key = nexusDayKey(value);
  if (key && key === nexusDayKey(now.toISOString())) return "Heute";
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12);
  if (key && key === nexusDayKey(yesterday.toISOString())) return "Gestern";
  const date = new Date(value);
  return short && Number.isFinite(date.getTime())
    ? date.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit" })
    : nexusDayLabel(value);
}
