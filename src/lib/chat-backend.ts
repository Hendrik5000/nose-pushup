/** Hybrid chat: Supabase (Nexus schema) when available, else localStorage. */

import { supabase } from "@/integrations/supabase/client";
import { isBackendMissing } from "@/lib/friends/rpc";
import { removeChatImage } from "@/lib/nexus-cloud";
import { callSocial } from "@/lib/social";
import { isChatUploadPath, type ChatTarget } from "@/lib/nexus-images";
import {
  createRoom as localCreateRoom,
  deleteMessage as localDelete,
  editMessage as localEdit,
  getOrCreateDm as localGetDm,
  loadChatStore,
  messagesFor,
  saveChatStore,
  sendMessage as localSend,
  toggleReaction as localReact,
  type LocalDm,
  type LocalMessage,
  type LocalReaction,
  type LocalRoom,
} from "@/lib/local-chat";

const MESSAGE_COLUMNS =
  "id, room_id, conversation_id, user_id, content, created_at, edited_at, reply_to_id, attachment_url, attachment_type, attachment_name, attachment_size" as never;

export type ChatMode = "supabase" | "local";

let mode: Promise<ChatMode> | null = null;

/**
 * Asks once, also when several parts of the page want to know at the same time. Only a backend
 * without chat tables means device-only chats: a lost connection must not put messages where
 * nobody else will ever see them.
 */
export function detectChatMode(): Promise<ChatMode> {
  mode ??= (async () => {
    const { error } = await supabase
      .from("rooms" as never)
      .select("id")
      .limit(1);
    if (error && !isBackendMissing(error)) mode = null;
    return error && isBackendMissing(error) ? ("local" as const) : ("supabase" as const);
  })().catch(() => {
    mode = null;
    return "supabase" as const;
  });
  return mode;
}

export async function loadRooms(): Promise<LocalRoom[]> {
  if ((await detectChatMode()) === "local") {
    return loadChatStore("__probe__").rooms;
  }
  const { data, error } = await supabase
    .from("rooms" as never)
    .select("id, name, description")
    .order("created_at" as never);
  if (error || !data) return [];
  return data as unknown as LocalRoom[];
}

export async function loadRoomsForUser(
  userId: string,
  options: { strict?: boolean } = {},
): Promise<LocalRoom[]> {
  if ((await detectChatMode()) === "local") {
    return loadChatStore(userId).rooms;
  }
  return loadRooms();
}

export async function loadMessages(
  userId: string,
  target: { kind: "room" | "dm"; id: string },
  options: { strict?: boolean; before?: string } = {},
): Promise<{
  messages: LocalMessage[];
  reactions: LocalReaction[];
  available: boolean;
  /** Nothing older is left to load. */
  complete: boolean;
}> {
  if ((await detectChatMode()) === "local") {
    const store = loadChatStore(userId);
    const messages = messagesFor(store, target);
    const ids = new Set(messages.map((m) => m.id));
    return {
      available: true,
      complete: true,
      messages,
      reactions: store.reactions.filter((r) => ids.has(r.message_id)),
    };
  }

  let q = supabase
    .from("messages" as never)
    .select(MESSAGE_COLUMNS)
    .order("created_at" as never, { ascending: false })
    .limit(200);

  q =
    target.kind === "room"
      ? q.eq("room_id" as never, target.id as never)
      : q.eq("conversation_id" as never, target.id as never);
  // "At or before": messages of the same moment must not disappear between two pages.
  if (options.before) q = q.lte("created_at" as never, options.before as never);

  const { data, error } = await q;
  if (error && options.strict)
    throw new Error(
      "Freigegebene Nexus-Nachrichten konnten nicht geladen werden. Es wurden keine App-Daten an Mira gesendet.",
    );
  const messages = [...((data ?? []) as unknown as LocalMessage[])].reverse();
  const ids = messages.map((m) => m.id);
  let reactions: LocalReaction[] = [];
  if (ids.length) {
    const { data: reacts } = await supabase
      .from("message_reactions" as never)
      .select("id, message_id, user_id, emoji" as never)
      .in("message_id" as never, ids as never);
    reactions = (reacts ?? []) as unknown as LocalReaction[];
  }
  return { messages, reactions, available: !error, complete: !error && messages.length < 200 };
}

export async function loadMessageReactions(
  userId: string,
  messageId: string,
): Promise<LocalReaction[] | null> {
  if ((await detectChatMode()) === "local")
    return loadChatStore(userId).reactions.filter((entry) => entry.message_id === messageId);
  const { data, error } = await supabase
    .from("message_reactions" as never)
    .select("id, message_id, user_id, emoji" as never)
    .eq("message_id" as never, messageId as never);
  return error ? null : ((data ?? []) as unknown as LocalReaction[]);
}

export async function postMessage(
  userId: string,
  opts: {
    /** Chosen by the sender, so that trying again after a lost answer cannot send twice. */
    id?: string;
    roomId?: string | null;
    conversationId?: string | null;
    content: string;
    replyToId?: string | null;
    attachment?: { path: string; type: string; name: string; size: number } | null;
  },
): Promise<LocalMessage | null> {
  if ((await detectChatMode()) === "local") {
    return localSend(userId, opts);
  }
  const row = {
    ...(opts.id ? { id: opts.id } : {}),
    user_id: userId,
    content: opts.content.trim(),
    reply_to_id: opts.replyToId ?? null,
    room_id: opts.roomId ?? null,
    conversation_id: opts.conversationId ?? null,
    ...(opts.attachment
      ? {
          attachment_url: opts.attachment.path,
          attachment_type: opts.attachment.type,
          attachment_name: opts.attachment.name,
          attachment_size: opts.attachment.size,
        }
      : {}),
  };
  const { data, error } = await supabase
    .from("messages" as never)
    .insert(row as never)
    .select(MESSAGE_COLUMNS)
    .single();
  if (opts.id && error?.code === "23505") {
    const { data: sent } = await supabase
      .from("messages" as never)
      .select(MESSAGE_COLUMNS)
      .eq("id" as never, opts.id as never)
      .eq("user_id" as never, userId as never)
      .maybeSingle();
    return (sent as unknown as LocalMessage | null) ?? null;
  }
  if (error || !data) return null;
  return data as unknown as LocalMessage;
}

export async function createChatRoom(userId: string, name: string): Promise<LocalRoom | null> {
  if ((await detectChatMode()) === "local") {
    return localCreateRoom(userId, name);
  }
  const { data, error } = await supabase
    .from("rooms" as never)
    .insert({ name: name.trim(), created_by: userId } as never)
    .select("id, name, description" as never)
    .single();
  if (error || !data) return null;
  return data as unknown as LocalRoom;
}

export async function reactToMessage(
  userId: string,
  messageId: string,
  emoji: string,
): Promise<void> {
  if ((await detectChatMode()) === "local") {
    localReact(userId, messageId, emoji);
    return;
  }
  const { data: existing } = await supabase
    .from("message_reactions" as never)
    .select("id" as never)
    .eq("message_id" as never, messageId as never)
    .eq("user_id" as never, userId as never)
    .eq("emoji" as never, emoji as never)
    .maybeSingle();
  const { error } = existing
    ? await supabase
        .from("message_reactions" as never)
        .delete()
        .eq("id" as never, (existing as { id: string }).id as never)
    : await supabase.from("message_reactions" as never).insert({
        message_id: messageId,
        user_id: userId,
        emoji,
      } as never);
  if (error) throw new Error("Reaktion nicht gespeichert.");
}

/** Removes the uploaded picture of a discarded message, unless the message did arrive after all. */
export async function discardUnsentImage(messageId: string, path: string): Promise<void> {
  const { data, error } = await supabase
    .from("messages" as never)
    .select("id" as never)
    .eq("id" as never, messageId as never)
    .maybeSingle();
  if (!error && !data) await removeChatImage(path);
}

/** A withdrawn message has neither text nor file; only its place in the chat is left. */
export const isWithdrawnMessage = (message: LocalMessage) =>
  !message.content && !message.attachment_url && message.user_id !== "system";

/** The text is gone for everyone at once. Own files are removed from the storage as well. */
export async function withdrawChatMessage(userId: string, message: LocalMessage): Promise<boolean> {
  if (!(await callSocial<boolean>("withdraw_message", { p_message: message.id }))) return false;
  if (message.user_id === userId && isChatUploadPath(message.attachment_url))
    await removeChatImage(message.attachment_url).catch(() => undefined);
  return true;
}

export async function editChatMessage(
  userId: string,
  original: Pick<
    LocalMessage,
    "id" | "user_id" | "content" | "edited_at" | "room_id" | "conversation_id"
  >,
  content: string,
): Promise<LocalMessage | null> {
  const text = content.trim();
  if (
    !text ||
    text === original.content ||
    original.user_id !== userId ||
    !!original.room_id === !!original.conversation_id
  )
    return null;
  if ((await detectChatMode()) === "local") return localEdit(userId, original, text);
  let query = supabase
    .from("messages" as never)
    .update({ content: text, edited_at: new Date().toISOString() } as never)
    .eq("id" as never, original.id as never)
    .eq("user_id" as never, userId as never)
    .eq("content" as never, original.content as never);
  query = original.edited_at
    ? query.eq("edited_at" as never, original.edited_at as never)
    : query.is("edited_at" as never, null);
  query = original.room_id
    ? query.eq("room_id" as never, original.room_id as never)
    : query.is("room_id" as never, null);
  query = original.conversation_id
    ? query.eq("conversation_id" as never, original.conversation_id as never)
    : query.is("conversation_id" as never, null);
  const { data, error } = await query.select(MESSAGE_COLUMNS).maybeSingle();
  if (error) throw new Error("Änderung konnte nicht bestätigt werden.");
  const saved = data as unknown as LocalMessage | null;
  if (
    !saved ||
    saved.id !== original.id ||
    saved.user_id !== userId ||
    saved.room_id !== original.room_id ||
    saved.conversation_id !== original.conversation_id ||
    saved.content !== text ||
    !saved.edited_at
  )
    return null;
  return saved;
}

export async function deleteChatMessage(
  userId: string,
  messageId: string,
  target?: ChatTarget,
  mode?: ChatMode,
  expected?: Pick<LocalMessage, "id" | "user_id" | "content" | "edited_at" | "attachment_url">,
): Promise<boolean> {
  if (!userId || !messageId || (target && !target.id)) return false;
  if (expected && (expected.id !== messageId || expected.user_id !== userId)) return false;
  if ((mode ?? (await detectChatMode())) === "local")
    return localDelete(userId, messageId, target, expected);
  try {
    const { data: session, error: accountError } = await supabase.auth.getUser();
    if (accountError || session.user?.id !== userId) return false;
    let query = supabase
      .from("messages" as never)
      .delete()
      .eq("id" as never, messageId as never)
      .eq("user_id" as never, userId as never);
    if (target) {
      query =
        target.kind === "room"
          ? query.eq("room_id" as never, target.id as never).is("conversation_id" as never, null)
          : query.eq("conversation_id" as never, target.id as never).is("room_id" as never, null);
    }
    if (expected) {
      query = query.eq("content" as never, expected.content as never);
      query = expected.edited_at
        ? query.eq("edited_at" as never, expected.edited_at as never)
        : query.is("edited_at" as never, null);
      query = expected.attachment_url
        ? query.eq("attachment_url" as never, expected.attachment_url as never)
        : query.is("attachment_url" as never, null);
    }
    const { data, error } = await query
      .select("id, user_id, room_id, conversation_id, attachment_url" as never)
      .maybeSingle();
    const deleted = data as Pick<
      LocalMessage,
      "id" | "user_id" | "room_id" | "conversation_id" | "attachment_url"
    > | null;
    if (
      error ||
      !deleted ||
      deleted.id !== messageId ||
      deleted.user_id !== userId ||
      (expected && (deleted.attachment_url ?? null) !== (expected.attachment_url ?? null)) ||
      (target &&
        (target.kind === "room"
          ? deleted.room_id !== target.id || deleted.conversation_id !== null
          : deleted.conversation_id !== target.id || deleted.room_id !== null))
    )
      return false;
    // Only an acknowledged delete can trigger cleanup. Shared references, unknown
    // access or differently scoped paths are retained; do not claim freed bytes.
    const path = deleted.attachment_url;
    if (
      target &&
      isChatUploadPath(path) &&
      path.startsWith(
        `${userId}/${target.kind === "room" ? "room" : "conv"}-${target.id}/`.toLowerCase(),
      )
    ) {
      try {
        const { data: current, error: currentError } = await supabase.auth.getUser();
        if (currentError || current.user?.id !== userId) return true;
        const { data: references, error: referenceError } = await supabase
          .from("messages" as never)
          .select("id" as never)
          .eq("attachment_url" as never, path as never)
          .limit(1);
        if (!referenceError && Array.isArray(references) && references.length === 0) {
          const { data: finalAccount, error: finalError } = await supabase.auth.getUser();
          if (!finalError && finalAccount.user?.id === userId) await removeChatImage(path);
        }
      } catch {
        // The message deletion is confirmed even if optional attachment cleanup fails.
      }
    }
    return true;
  } catch {
    return false;
  }
}

export type { LocalDm, LocalMessage, LocalReaction, LocalRoom };
export { loadChatStore, saveChatStore, localGetDm as getOrCreateLocalDm };

/** One latest message and an exact unread count; RLS remains authoritative. */
export async function loadRoomPreview(userId: string, roomId: string, since?: string) {
  const latestQuery = supabase
    .from("messages" as never)
    .select("content,created_at,user_id" as never)
    .eq("room_id" as never, roomId as never)
    .order("created_at" as never, { ascending: false })
    .limit(1);
  let unreadQuery = supabase
    .from("messages" as never)
    .select("id" as never, { count: "exact", head: true })
    .eq("room_id" as never, roomId as never)
    .neq("user_id" as never, userId as never);
  if (since && Number.isFinite(Date.parse(since)))
    unreadQuery = unreadQuery.gt("created_at" as never, since as never);
  const [latest, unread] = await Promise.all([latestQuery, unreadQuery]);
  return {
    latest: latest.error
      ? null
      : ((latest.data?.[0] ?? null) as {
          content: string;
          created_at: string;
          user_id: string;
        } | null),
    unread: unread.error ? null : (unread.count ?? 0),
    error: Boolean(latest.error || unread.error),
  };
}

/** One latest direct message and its own unread count, restricted by existing message RLS. */
export async function loadDmPreview(userId: string, conversationId: string, since?: string) {
  const ownsSession = async () => {
    const { data, error } = await supabase.auth.getSession();
    return !error && data.session?.user.id === userId;
  };
  if (!(await ownsSession())) return { latest: null, unread: null, error: true };

  const latestQuery = supabase
    .from("messages" as never)
    .select("content,created_at,user_id" as never)
    .eq("conversation_id" as never, conversationId as never)
    .order("created_at" as never, { ascending: false })
    .limit(1);
  let unreadQuery = supabase
    .from("messages" as never)
    .select("id" as never, { count: "exact", head: true })
    .eq("conversation_id" as never, conversationId as never)
    .neq("user_id" as never, userId as never);
  if (since && Number.isFinite(Date.parse(since)))
    unreadQuery = unreadQuery.gt("created_at" as never, since as never);
  const [latest, unread] = await Promise.all([latestQuery, unreadQuery]);
  if (!(await ownsSession())) return { latest: null, unread: null, error: true };
  return {
    latest: latest.error
      ? null
      : ((latest.data?.[0] ?? null) as {
          content: string;
          created_at: string;
          user_id: string;
        } | null),
    unread: unread.error ? null : (unread.count ?? 0),
    error: Boolean(latest.error || unread.error),
  };
}
