import type { LocalMessage } from "./local-chat";
import { sameNexusConversation, type NexusConversation } from "./nexus-conversation-view";
import type { ChatUploadType } from "./nexus-images";

export const NEXUS_MESSAGE_LIMIT = 4000;

export type NexusOutgoing = {
  /** Has the final id already: sending it twice can never create a second message. */
  message: LocalMessage;
  owner: string;
  target: NexusConversation;
  status: "sending" | "failed";
  /** Only in memory: a picture cannot survive a reload. */
  image?: { blob: Blob; type: ChatUploadType; name: string; url: string; path?: string };
};

const storageKey = (owner: string) => `np-chat-outbox:${owner}`;

export function createNexusOutgoing(
  owner: string,
  target: NexusConversation,
  content: string,
  replyToId: string | null,
  image?: NexusOutgoing["image"],
): NexusOutgoing {
  const id = crypto.randomUUID();
  return {
    owner,
    target,
    status: "sending",
    image,
    message: {
      id,
      room_id: target.kind === "room" ? target.id : null,
      conversation_id: target.kind === "dm" ? target.id : null,
      user_id: owner,
      content,
      created_at: new Date().toISOString(),
      edited_at: null,
      reply_to_id: replyToId,
      ...(image
        ? {
            attachment_url: `outbox:${id}`,
            attachment_type: image.type,
            attachment_name: image.name,
          }
        : {}),
    },
  };
}

/** Text that was not confirmed as sent stays on this device, also after a reload. */
export function saveNexusOutbox(owner: string, entries: NexusOutgoing[]): boolean {
  try {
    const rest = entries.filter((entry) => entry.owner === owner && !entry.image);
    if (rest.length) localStorage.setItem(storageKey(owner), JSON.stringify(rest));
    else localStorage.removeItem(storageKey(owner));
    return true;
  } catch {
    return false;
  }
}

export function loadNexusOutbox(owner: string): NexusOutgoing[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey(owner)) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return (saved as NexusOutgoing[])
      .filter(
        (entry) =>
          entry?.owner === owner &&
          entry.message?.user_id === owner &&
          typeof entry.message.id === "string" &&
          typeof entry.message.content === "string" &&
          (entry.target?.kind === "room" || entry.target?.kind === "dm") &&
          typeof entry.target.id === "string",
      )
      .map((entry) => ({ ...entry, status: "failed" as const }));
  } catch {
    return [];
  }
}

/** What is still on its way in this conversation. Confirmed messages are already in the chat. */
export function pendingNexusMessages(
  entries: NexusOutgoing[],
  owner: string | null,
  target: NexusConversation | null,
  confirmed: LocalMessage[],
): NexusOutgoing[] {
  if (!entries.length) return entries;
  const known = new Set(confirmed.map((message) => message.id));
  return entries.filter(
    (entry) =>
      entry.owner === owner &&
      sameNexusConversation(entry.target, target) &&
      !known.has(entry.message.id),
  );
}
