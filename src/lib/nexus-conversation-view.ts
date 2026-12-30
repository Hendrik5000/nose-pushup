import type { LocalMessage, LocalReaction } from "./local-chat";
export type NexusConversation = { kind: "room" | "dm"; id: string };
export type NexusConversationBatch = {
  owner: string;
  target: NexusConversation;
  messages: LocalMessage[];
  reactions: LocalReaction[];
  /** True once the first message of the conversation is loaded. */
  complete?: boolean;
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

const inOrder = (a: LocalMessage, b: LocalMessage) =>
  Date.parse(a.created_at) - Date.parse(b.created_at);

const belongsTo = (message: LocalMessage, target: NexusConversation) =>
  target.kind === "room"
    ? message.room_id === target.id && message.conversation_id === null
    : message.conversation_id === target.id && message.room_id === null;

/** Adds what was sent or received while the page was loading and is not part of it yet. */
export function addMissedNexusMessages(
  page: LocalMessage[],
  meanwhile: LocalMessage[],
  target: NexusConversation,
  removed: ReadonlySet<string> = new Set(),
): LocalMessage[] {
  const retained = page.filter((message) => !removed.has(message.id));
  const known = new Set(retained.map((message) => message.id));
  const missed: LocalMessage[] = [];
  for (const message of meanwhile) {
    if (known.has(message.id) || removed.has(message.id) || !belongsTo(message, target)) continue;
    known.add(message.id);
    missed.push(message);
  }
  if (!missed.length && retained.length === page.length) return page;
  return missed.length ? [...retained, ...missed].sort(inOrder) : retained;
}

/** A temporary journal belongs to this single read, not all future messages or accounts. */
export function createNexusLoadJournal(owner: string, target: NexusConversation, epoch: number) {
  const messages = new Map<string, LocalMessage>();
  const removed = new Set<string>();
  const matches = (uid: string, t: NexusConversation, generation: number) =>
    uid === owner && generation === epoch && sameNexusConversation(t, target);
  return {
    removed,
    record(uid: string, t: NexusConversation, generation: number, message: LocalMessage) {
      if (matches(uid, t, generation) && belongsTo(message, target) && !removed.has(message.id))
        messages.set(message.id, message);
    },
    remove(uid: string, t: NexusConversation, generation: number, id: string) {
      if (!matches(uid, t, generation)) return;
      removed.add(id);
      messages.delete(id);
    },
    apply(page: LocalMessage[]) {
      return addMissedNexusMessages(page, [...messages.values()], target, removed);
    },
  };
}

/**
 * A reload brings the newest page. Older pages that were already read stay, unless messages in
 * between are missing: then the gap would be invisible, so reading starts again from the page.
 */
export function mergeNexusHistory(
  previous: NexusConversationBatch | null,
  page: NexusConversationBatch,
): NexusConversationBatch {
  const first = page.messages[0];
  if (
    page.complete ||
    !first ||
    !previous ||
    previous.owner !== page.owner ||
    !sameNexusConversation(previous.target, page.target)
  )
    return page;
  const fresh = new Set(page.messages.map((message) => message.id));
  if (!previous.messages.some((message) => fresh.has(message.id))) return page;
  const older = previous.messages.filter(
    (message) =>
      !fresh.has(message.id) && Date.parse(message.created_at) < Date.parse(first.created_at),
  );
  if (!older.length) return page;
  const kept = new Set(older.map((message) => message.id));
  return {
    ...page,
    messages: [...older, ...page.messages],
    reactions: [
      ...previous.reactions.filter((reaction) => kept.has(reaction.message_id)),
      ...page.reactions,
    ],
    complete: previous.complete,
  };
}

export function prependNexusHistory(
  current: NexusConversationBatch,
  page: NexusConversationBatch,
): NexusConversationBatch {
  const known = new Set(current.messages.map((message) => message.id));
  const older = page.messages.filter((message) => !known.has(message.id));
  const added = new Set(older.map((message) => message.id));
  return {
    ...current,
    messages: [...older, ...current.messages].sort(inOrder),
    reactions: [
      ...page.reactions.filter((reaction) => added.has(reaction.message_id)),
      ...current.reactions,
    ],
    complete: page.complete,
  };
}

/** Adds a message or replaces an older version of it. */
export function putNexusMessage(
  batch: NexusConversationBatch,
  message: LocalMessage,
): NexusConversationBatch {
  const index = batch.messages.findIndex((known) => known.id === message.id);
  return {
    ...batch,
    messages:
      index < 0
        ? [...batch.messages, message].sort(inOrder)
        : batch.messages.map((known) => (known.id === message.id ? message : known)),
  };
}

export function dropNexusMessage(
  batch: NexusConversationBatch,
  id: string,
): NexusConversationBatch {
  return {
    ...batch,
    messages: batch.messages.filter((message) => message.id !== id),
    reactions: batch.reactions.filter((reaction) => reaction.message_id !== id),
  };
}

/** The first message of others after the read mark, and how many follow from there. */
export function firstUnreadNexusMessage(
  messages: LocalMessage[],
  since: string | undefined,
  owner: string,
): { id: string; count: number } | null {
  if (!since) return null;
  const unread = messages.filter(
    (message) => message.user_id !== owner && message.created_at > since,
  );
  return unread.length ? { id: unread[0].id, count: unread.length } : null;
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

/** "Heute", "Gestern" and the weekday read faster than a date; older days keep the date. */
export function nexusDayName(
  value: string,
  { now = new Date(), short = false }: { now?: Date; short?: boolean } = {},
): string {
  const key = nexusDayKey(value);
  const date = new Date(value);
  if (!key) return nexusDayLabel(value);
  // Noon keeps the distance right when the clocks change.
  const noon = (day: Date) =>
    new Date(day.getFullYear(), day.getMonth(), day.getDate(), 12).getTime();
  const daysAgo = Math.round((noon(now) - noon(date)) / 86_400_000);
  if (daysAgo === 0) return "Heute";
  if (daysAgo === 1) return "Gestern";
  if (daysAgo > 1 && daysAgo < 7) return date.toLocaleDateString("de-DE", { weekday: "long" });
  return short
    ? date.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit" })
    : nexusDayLabel(value);
}
