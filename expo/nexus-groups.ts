import { nexusDayKey } from "./nexus-date";
type LocalMessage = { id: string; user_id: string; created_at: string };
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
