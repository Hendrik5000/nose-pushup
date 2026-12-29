/** Loads the whole chat list with one request per kind of chat, whatever its length. */

import { supabase } from "@/integrations/supabase/client";
import {
  loadDmPreview,
  loadRoomPreview,
  loadRooms,
  type LocalDm,
  type LocalRoom,
} from "@/lib/chat-backend";
import { BackendNotReadyError } from "@/lib/friends/rpc";
import { loadCloudDms, loadCloudGroups } from "@/lib/nexus-cloud";
import {
  NEXUS_UNREAD_LIMIT,
  oldestNexusRead,
  readEmbeddedPreview,
  type NexusPreviews,
} from "@/lib/nexus-inbox";

type Row = LocalRoom & Parameters<typeof readEmbeddedPreview>[0];
type Marks = Record<string, string>;

export type NexusInbox = {
  rooms: LocalRoom[];
  /** Null when they could not be loaded; an empty list means there are none. */
  dms: LocalDm[] | null;
  previews: NexusPreviews;
};

/** The foreign key makes sure that each chat only brings its own messages; RLS decides the rest. */
function embedded(
  table: "rooms" | "conversations",
  columns: string,
  userId: string,
  since: string | undefined,
) {
  const key = `messages!messages_${table === "rooms" ? "room" : "conversation"}_id_fkey`;
  let query = supabase
    .from(table as never)
    .select(
      `${columns}, latest:${key}(content, created_at, user_id, attachment_url), unread:${key}(created_at)` as never,
    )
    .order("created_at" as never, { referencedTable: "latest", ascending: false })
    .limit(1, { referencedTable: "latest" })
    .neq("unread.user_id" as never, userId as never)
    .order("created_at" as never, { referencedTable: "unread", ascending: false })
    .limit(NEXUS_UNREAD_LIMIT, { referencedTable: "unread" });
  if (since) query = query.gt("unread.created_at" as never, since as never);
  return query;
}

/** One chat after the other, four at a time: for a backend that cannot embed messages. */
async function loadOneByOne(
  userId: string,
  chats: { kind: "room" | "dm"; id: string }[],
  marks: Marks,
): Promise<NexusPreviews> {
  const previews: NexusPreviews = {};
  let index = 0;
  const next = async () => {
    while (index < chats.length) {
      const { kind, id } = chats[index++];
      const key = `${kind}:${id}`;
      previews[key] = await (kind === "room" ? loadRoomPreview : loadDmPreview)(
        userId,
        id,
        marks[key],
      ).catch(() => ({ latest: null, unread: null, error: true }));
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, chats.length) }, next));
  return previews;
}

/** Only messages after the oldest read mark can be unread, so older ones are not even requested. */
const oldestMark = (kind: "room" | "dm", marks: Marks) =>
  oldestNexusRead(
    Object.entries(marks)
      .filter(([key]) => key.startsWith(`${kind}:`))
      .map(([, mark]) => mark),
  );

async function readPreviews(
  userId: string,
  kind: "room" | "dm",
  rows: Row[],
  marks: Marks,
  since: string | undefined,
): Promise<NexusPreviews> {
  const keyOf = ({ id }: Row) => `${kind}:${id}`;
  // A chat that was never opened also counts messages from before the oldest mark.
  const unopened = since ? rows.filter((row) => !marks[keyOf(row)] && row.latest?.length) : [];
  const again = new Map<string, Row>();
  if (unopened.length) {
    const table = kind === "room" ? "rooms" : "conversations";
    const ids = unopened.map(({ id }) => id);
    const { data } = await embedded(table, "id", userId, undefined).in("id" as never, ids as never);
    for (const row of (data ?? []) as unknown as Row[]) again.set(row.id, row);
  }
  const previews: NexusPreviews = {};
  const missing: { kind: "room" | "dm"; id: string }[] = [];
  for (const row of rows) {
    const source = unopened.includes(row) ? again.get(row.id) : row;
    const preview = source && readEmbeddedPreview(source, marks[keyOf(row)]);
    if (preview) previews[keyOf(row)] = preview;
    else missing.push({ kind, id: row.id });
  }
  return { ...previews, ...(await loadOneByOne(userId, missing, marks)) };
}

async function loadRoomList(userId: string, marks: Marks) {
  const since = oldestMark("room", marks);
  const { data, error } = await embedded("rooms", "id, name, description", userId, since).order(
    "created_at" as never,
  );
  // PGRST errors mean that this backend cannot embed; everything else is a real failure.
  if (error && !error.code?.startsWith("PGRST"))
    throw new Error("Räume konnten nicht geladen werden.");
  const rows = (error ? await loadRooms() : (data ?? [])) as unknown as Row[];
  return {
    rooms: rows.map(({ id, name, description }): LocalRoom => ({ id, name, description })),
    previews: await readPreviews(userId, "room", rows, marks, since),
  };
}

async function loadDmList(userId: string, marks: Marks) {
  const [direct, groups] = await Promise.all([
    loadCloudDms().catch((error) => (error instanceof BackendNotReadyError ? [] : null)),
    loadCloudGroups().catch(() => []),
  ]);
  const dms: LocalDm[] | null = direct && [...direct, ...groups];
  if (!dms?.length) return { dms, previews: {} };
  const since = oldestMark("dm", marks);
  const { data } = await embedded("conversations", "id", userId, since).in(
    "id" as never,
    dms.map((dm) => dm.id) as never,
  );
  const loaded = new Map(((data ?? []) as unknown as Row[]).map((row) => [row.id, row]));
  return {
    dms,
    previews: await readPreviews(
      userId,
      "dm",
      dms.map((dm) => loaded.get(dm.id) ?? ({ id: dm.id } as Row)),
      marks,
      since,
    ),
  };
}

export async function loadNexusInbox(userId: string, marks: Marks): Promise<NexusInbox> {
  const [rooms, dms] = await Promise.all([loadRoomList(userId, marks), loadDmList(userId, marks)]);
  return {
    rooms: rooms.rooms,
    dms: dms.dms,
    previews: { ...rooms.previews, ...dms.previews },
  };
}
