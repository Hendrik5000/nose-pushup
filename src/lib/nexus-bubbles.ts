import type { LocalMessage, LocalReaction } from "./local-chat";
import { nexusDayKey } from "./nexus-conversation-view";

const GROUP_GAP_MS = 10 * 60_000;

export type NexusBubble = {
  message: LocalMessage;
  /** First and last bubble of a run by the same person carry the name and the corner. */
  first: boolean;
  last: boolean;
};

export type NexusDay = { key: string; at: string; bubbles: NexusBubble[] };

/** Days, and within them runs: messages by one person within ten minutes read as one block. */
export function groupNexusDays(messages: LocalMessage[]): NexusDay[] {
  const joined = (a: LocalMessage | undefined, b: LocalMessage | undefined) =>
    !!a &&
    !!b &&
    a.user_id === b.user_id &&
    nexusDayKey(a.created_at) === nexusDayKey(b.created_at) &&
    Math.abs(Date.parse(b.created_at) - Date.parse(a.created_at)) <= GROUP_GAP_MS;
  const days: NexusDay[] = [];
  messages.forEach((message, index) => {
    const day = nexusDayKey(message.created_at);
    if (!index || day !== nexusDayKey(messages[index - 1].created_at))
      days.push({ key: `${day}:${message.id}`, at: message.created_at, bubbles: [] });
    days[days.length - 1].bubbles.push({
      message,
      first: !joined(messages[index - 1], message),
      last: !joined(message, messages[index + 1]),
    });
  });
  return days;
}

/** Nothing but a picture: no words, no quote, and not a file of another kind. */
const isBarePicture = (message: LocalMessage) =>
  !!message.attachment_url &&
  message.attachment_type?.startsWith("image/") !== false &&
  !message.content?.trim() &&
  !message.reply_to_id;

/** Pictures sent in a row belong together. `apart` always begins something new, like the unread mark. */
export function groupNexusAlbums(bubbles: NexusBubble[], apart?: string | null): NexusBubble[][] {
  const groups: NexusBubble[][] = [];
  for (const bubble of bubbles) {
    const group = groups.at(-1);
    const joins =
      !!group &&
      !bubble.first &&
      bubble.message.id !== apart &&
      isBarePicture(bubble.message) &&
      isBarePicture(group[0].message);
    if (joins) group.push(bubble);
    else groups.push([bubble]);
  }
  return groups;
}

/** A steady colour per person or room, so names stay recognisable at a glance. */
export function nexusHue(id: string): number {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1)
    hash = (hash * 31 + id.charCodeAt(index)) >>> 0;
  return Math.round(((hash * 0.618034) % 1) * 360);
}

export type NexusReactionGroup = { emoji: string; count: number; mine: boolean };

export function groupNexusReactions(
  reactions: LocalReaction[],
  messageId: string,
  userId: string | null,
): NexusReactionGroup[] {
  const groups = new Map<string, NexusReactionGroup>();
  for (const reaction of reactions) {
    if (reaction.message_id !== messageId) continue;
    const group = groups.get(reaction.emoji) ?? { emoji: reaction.emoji, count: 0, mine: false };
    group.count += 1;
    if (reaction.user_id === userId) group.mine = true;
    groups.set(reaction.emoji, group);
  }
  return [...groups.values()];
}

/** Shows a tap on a reaction at once; the backend confirms or corrects it afterwards. */
export function toggleNexusReaction(
  reactions: LocalReaction[],
  messageId: string,
  userId: string,
  emoji: string,
): LocalReaction[] {
  const mine = (reaction: LocalReaction) =>
    reaction.message_id === messageId && reaction.user_id === userId && reaction.emoji === emoji;
  return reactions.some(mine)
    ? reactions.filter((reaction) => !mine(reaction))
    : [
        ...reactions,
        { id: `eigene:${messageId}:${emoji}`, message_id: messageId, user_id: userId, emoji },
      ];
}

export type NexusArrivals = { scope: string; known: Set<string> | null; fresh: Set<string> };

/** Only messages that arrive while the chat is open are animated, never the loaded history. */
export function trackNexusArrivals(
  previous: NexusArrivals,
  scope: string,
  ids: string[] | null,
): NexusArrivals {
  const current =
    previous.scope === scope ? previous : { scope, known: null, fresh: new Set<string>() };
  if (!ids) return current;
  if (!current.known) return { ...current, known: new Set(ids) };
  const arrived = ids.filter((id) => !current.known!.has(id));
  if (!arrived.length) return current;
  return {
    scope,
    known: new Set([...current.known, ...arrived]),
    fresh: new Set([...current.fresh, ...arrived]),
  };
}

const EMOJI_ONLY =
  /^(?:\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*\s?){1,3}$/u;

/** One to three emoji on their own are shown large. */
export function isNexusEmojiOnly(text: string): boolean {
  return EMOJI_ONLY.test(text.trim());
}
