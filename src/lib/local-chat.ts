/** Local-first chat store (no Nexus Supabase). Per-user localStorage. */

export type LocalRoom = { id: string; name: string; description: string | null };

export type LocalMessage = {
  id: string;
  room_id: string | null;
  conversation_id: string | null;
  user_id: string;
  content: string;
  created_at: string;
  edited_at: string | null;
  reply_to_id: string | null;
  /** Cloud mode only: private storage path in the chat-uploads bucket. */
  attachment_url?: string | null;
  attachment_type?: string | null;
  attachment_name?: string | null;
  attachment_size?: number | null;
};

export type LocalReaction = {
  id: string;
  message_id: string;
  user_id: string;
  emoji: string;
};

export type LocalDm = {
  id: string;
  other_id: string;
  other_name: string;
  last_message_at: string;
  /** Set for a private group; then `other_id` is empty. */
  group?: { role: "owner" | "moderator" | "member"; members: number };
};

type Store = {
  rooms: LocalRoom[];
  messages: LocalMessage[];
  reactions: LocalReaction[];
  dms: LocalDm[];
};

const LEGACY_SYSTEM_WELCOME =
  "Willkommen im lokalen Chat von Nosy Push-Ups! Nachrichten bleiben auf diesem Gerät (localStorage).";
const CURRENT_SYSTEM_WELCOME =
  "Willkommen im lokalen Chat von Alo! Nachrichten bleiben auf diesem Gerät (localStorage).";

function key(userId: string) {
  return `nose-pushup-local-chat:${userId}`;
}

function uid() {
  return crypto.randomUUID();
}

function defaultStore(): Store {
  const generalId = uid();
  const tipsId = uid();
  return {
    rooms: [
      { id: generalId, name: "Allgemein", description: "Nexus Chat" },
      { id: tipsId, name: "Trainings-Tipps", description: "Form, Sets, Recovery" },
    ],
    messages: [
      {
        id: uid(),
        room_id: generalId,
        conversation_id: null,
        user_id: "system",
        content: CURRENT_SYSTEM_WELCOME,
        created_at: new Date().toISOString(),
        edited_at: null,
        reply_to_id: null,
      },
    ],
    reactions: [],
    dms: [],
  };
}

/** Search must not seed or migrate storage merely by reading a user's messages. */
export function readChatStoreForSearch(userId: string): Store | null {
  if (!userId || typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(key(userId));
    if (!raw) return null;
    const store = JSON.parse(raw) as Store;
    return Array.isArray(store?.rooms) &&
      Array.isArray(store?.messages) &&
      Array.isArray(store?.dms)
      ? store
      : null;
  } catch {
    return null;
  }
}

export function loadChatStore(userId: string): Store {
  if (typeof window === "undefined") return defaultStore();
  try {
    const raw = localStorage.getItem(key(userId));
    if (!raw) {
      const s = defaultStore();
      saveChatStore(userId, s);
      return s;
    }
    const store = JSON.parse(raw) as Store;
    let normalized = false;
    for (const message of store.messages) {
      if (message.user_id === "system" && message.content === LEGACY_SYSTEM_WELCOME) {
        message.content = CURRENT_SYSTEM_WELCOME;
        normalized = true;
      }
    }
    if (normalized) {
      try {
        saveChatStore(userId, store);
      } catch {
        // Keep the normalized in-memory store usable if localStorage is read-only.
      }
    }
    return store;
  } catch {
    return defaultStore();
  }
}

export function saveChatStore(userId: string, store: Store) {
  if (typeof window === "undefined") return;
  localStorage.setItem(key(userId), JSON.stringify(store));
}

export function createRoom(userId: string, name: string): LocalRoom {
  const store = loadChatStore(userId);
  const room: LocalRoom = { id: uid(), name: name.trim(), description: null };
  store.rooms.push(room);
  saveChatStore(userId, store);
  return room;
}

export function getOrCreateDm(userId: string, otherId: string, otherName: string): LocalDm {
  const store = loadChatStore(userId);
  const existing = store.dms.find((d) => d.other_id === otherId);
  if (existing) return existing;
  const dm: LocalDm = {
    id: uid(),
    other_id: otherId,
    other_name: otherName,
    last_message_at: new Date().toISOString(),
  };
  store.dms.unshift(dm);
  saveChatStore(userId, store);
  return dm;
}

export function sendMessage(
  userId: string,
  opts: {
    id?: string;
    roomId?: string | null;
    conversationId?: string | null;
    content: string;
    replyToId?: string | null;
  },
): LocalMessage {
  const store = loadChatStore(userId);
  const msg: LocalMessage = {
    id: opts.id ?? uid(),
    room_id: opts.roomId ?? null,
    conversation_id: opts.conversationId ?? null,
    user_id: userId,
    content: opts.content.trim(),
    created_at: new Date().toISOString(),
    edited_at: null,
    reply_to_id: opts.replyToId ?? null,
  };
  store.messages.push(msg);
  if (opts.conversationId) {
    const dm = store.dms.find((d) => d.id === opts.conversationId);
    if (dm) dm.last_message_at = msg.created_at;
  }
  saveChatStore(userId, store);
  return msg;
}

export function editMessage(
  userId: string,
  original: Pick<
    LocalMessage,
    "id" | "user_id" | "content" | "edited_at" | "room_id" | "conversation_id"
  >,
  content: string,
): LocalMessage | null {
  const text = content.trim();
  if (
    !text ||
    text === original.content ||
    original.user_id !== userId ||
    !!original.room_id === !!original.conversation_id
  )
    return null;
  const store = readChatStoreForSearch(userId);
  if (!store) return null;
  const row = store.messages.find(
    (message) => message.id === original.id && message.user_id === userId,
  );
  if (
    !row ||
    row.room_id !== original.room_id ||
    row.conversation_id !== original.conversation_id ||
    row.content !== original.content ||
    row.edited_at !== original.edited_at
  )
    return null;
  row.content = text;
  row.edited_at = new Date().toISOString();
  saveChatStore(userId, store);
  return row;
}

export function deleteMessage(
  userId: string,
  messageId: string,
  scope?: { kind: "room" | "dm"; id: string },
  expected?: Pick<LocalMessage, "id" | "user_id" | "content" | "edited_at" | "attachment_url">,
): boolean {
  const store = readChatStoreForSearch(userId);
  if (!store || !Array.isArray(store.reactions)) return false;
  if (store.messages.filter((m) => m.id === messageId).length !== 1) return false;
  const target = store.messages.find(
    (m) =>
      m.id === messageId &&
      m.user_id === userId &&
      (!scope ||
        (scope.kind === "room"
          ? m.room_id === scope.id && m.conversation_id === null
          : m.conversation_id === scope.id && m.room_id === null)),
  );
  if (!target) return false;
  if (
    expected &&
    (expected.id !== target.id ||
      expected.user_id !== target.user_id ||
      expected.content !== target.content ||
      expected.edited_at !== target.edited_at ||
      (expected.attachment_url ?? null) !== (target.attachment_url ?? null))
  )
    return false;
  store.messages = store.messages
    .filter((m) => m.id !== messageId)
    .map((m) => (m.reply_to_id === messageId ? { ...m, reply_to_id: null } : m));
  store.reactions = store.reactions.filter((r) => r.message_id !== messageId);
  try {
    saveChatStore(userId, store);
    const confirmed = readChatStoreForSearch(userId);
    return !!confirmed && !confirmed.messages.some((m) => m.id === messageId);
  } catch {
    return false;
  }
}

export function toggleReaction(userId: string, messageId: string, emoji: string): LocalReaction[] {
  const store = loadChatStore(userId);
  const existing = store.reactions.find(
    (r) => r.message_id === messageId && r.user_id === userId && r.emoji === emoji,
  );
  if (existing) {
    store.reactions = store.reactions.filter((r) => r.id !== existing.id);
  } else {
    store.reactions.push({
      id: uid(),
      message_id: messageId,
      user_id: userId,
      emoji,
    });
  }
  saveChatStore(userId, store);
  return store.reactions.filter((r) => r.message_id === messageId);
}

export function messagesFor(
  store: Store,
  target: { kind: "room" | "dm"; id: string },
): LocalMessage[] {
  return store.messages
    .filter((m) =>
      target.kind === "room" ? m.room_id === target.id : m.conversation_id === target.id,
    )
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}
