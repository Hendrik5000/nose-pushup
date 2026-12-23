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
