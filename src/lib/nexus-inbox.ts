import type { LocalDm, LocalRoom } from "./local-chat";

export type NexusPreview = {
  latest: {
    content: string;
    created_at: string;
    user_id: string;
    /** Null together with an empty text: the message was withdrawn. */
    attachment_url?: string | null;
  } | null;
  /** Counted up to NEXUS_UNREAD_LIMIT; null means the count is not known. */
  unread: number | null;
  error: boolean;
};

export type NexusPreviews = Record<string, NexusPreview>;

export const NEXUS_UNREAD_LIMIT = 100;

type Embedded = {
  latest?: NexusPreview["latest"][] | null;
  unread?: { created_at: string }[] | null;
};

/** The chat a message belongs to, in the form used for previews and read marks. */
export function nexusChatKey(message: {
  room_id: string | null;
  conversation_id: string | null;
}): string | null {
  if (!!message.room_id === !!message.conversation_id) return null;
  return message.room_id ? `room:${message.room_id}` : `dm:${message.conversation_id}`;
}

/** Null when the backend did not deliver the embedded messages. */
export function readEmbeddedPreview(row: Embedded, since?: string): NexusPreview | null {
  if (!Array.isArray(row.latest) || !Array.isArray(row.unread)) return null;
  return {
    latest: row.latest[0] ?? null,
    unread: row.unread.filter((message) => !since || message.created_at > since).length,
    error: false,
  };
}

/** Undefined when nothing was read yet or a mark cannot be trusted. */
export function oldestNexusRead(marks: string[]): string | undefined {
  if (!marks.length || marks.some((mark) => !Number.isFinite(Date.parse(mark)))) return undefined;
  return marks.reduce((oldest, mark) => (Date.parse(mark) < Date.parse(oldest) ? mark : oldest));
}

/** A message that just arrived changes its row without asking the backend again. */
export function noteNexusMessage(
  previews: NexusPreviews,
  message: {
    room_id: string | null;
    conversation_id: string | null;
    user_id: string;
    content: string;
    created_at: string;
    attachment_url?: string | null;
  },
  own: boolean,
  read: boolean,
): NexusPreviews {
  const key = nexusChatKey(message);
  const known = key ? previews[key] : undefined;
  if (!key || !known || (known.latest && known.latest.created_at >= message.created_at))
    return previews;
  return {
    ...previews,
    [key]: {
      latest: {
        content: message.content,
        created_at: message.created_at,
        user_id: message.user_id,
        attachment_url: message.attachment_url,
      },
      unread: read
        ? 0
        : known.unread === null
          ? null
          : Math.min(NEXUS_UNREAD_LIMIT, known.unread + (own ? 0 : 1)),
      error: false,
    },
  };
}

export function readNexusPreview(previews: NexusPreviews, key: string): NexusPreviews {
  const known = previews[key];
  return known && known.unread !== 0 && !known.error
    ? { ...previews, [key]: { ...known, unread: 0 } }
    : previews;
}

export function nexusUnreadLabel(count: number): { short: string; long: string } {
  if (count >= NEXUS_UNREAD_LIMIT)
    return { short: "99+", long: "Mehr als 99 ungelesene Nachrichten" };
  return {
    short: String(count),
    long: count === 1 ? "1 ungelesene Nachricht" : `${count} ungelesene Nachrichten`,
  };
}

const newestFirst = (a: string | undefined, b: string | undefined) =>
  (Date.parse(b ?? "") || 0) - (Date.parse(a ?? "") || 0);

/** Favourites first, then the chat with the latest message; quiet rooms by name. */
export function sortNexusRooms(
  rooms: LocalRoom[],
  favorites: string[],
  latestAt: (roomId: string) => string | undefined,
): LocalRoom[] {
  return [...rooms].sort(
    (a, b) =>
      Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)) ||
      newestFirst(latestAt(a.id), latestAt(b.id)) ||
      a.name.localeCompare(b.name, "de"),
  );
}

export function sortNexusDms(
  dms: LocalDm[],
  latestAt: (conversationId: string) => string | undefined,
): LocalDm[] {
  const at = (dm: LocalDm) => latestAt(dm.id) ?? dm.last_message_at;
  return [...dms].sort((a, b) => newestFirst(at(a), at(b)));
}
