import type { LocalMessage } from "./local-chat";

const PREFIX = "Alo Tagesziel / 1";
const ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
function validDay(value: string) {
  return (
    DATE.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}
export function localGoalDay(now = new Date()): string {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}
export function friendGoalProposal(day: string, title: string): string | null {
  title = title.trim();
  if (
    !validDay(day) ||
    !title ||
    [...title].length > 120 ||
    [...title].some((char) => char.charCodeAt(0) < 32)
  )
    return null;
  return PREFIX + "\nVorschlag: " + day + "\n" + title;
}
export function friendGoalAccept(proposalId: string): string | null {
  return ID.test(proposalId) ? PREFIX + "\nAngenommen: " + proposalId : null;
}
export type FriendGoal = {
  id: string;
  author: string;
  day: string;
  title: string;
  accepted: boolean;
};
/** Only unedited, confirmed messages in the exact two-person DM qualify. */
export function friendGoals(
  rows: LocalMessage[],
  conversationId: string,
  owner: string,
  peer: string,
  day: string,
): FriendGoal[] {
  if (!owner || !peer || owner === peer || !validDay(day)) return [];
  const eligible = rows.filter(
    (m) =>
      ID.test(m.id) &&
      m.conversation_id === conversationId &&
      m.room_id === null &&
      !m.edited_at &&
      !m.attachment_url &&
      (m.user_id === owner || m.user_id === peer) &&
      Number.isFinite(Date.parse(m.created_at)),
  );
  const result: FriendGoal[] = [];
  for (const m of eligible) {
    const [prefix, date, title, ...rest] = m.content.split("\n");
    if (
      prefix !== PREFIX ||
      date !== "Vorschlag: " + day ||
      rest.length ||
      friendGoalProposal(day, title ?? "") !== m.content
    )
      continue;
    const accepted = eligible.some(
      (a) =>
        a.user_id !== m.user_id &&
        a.content === friendGoalAccept(m.id) &&
        Date.parse(a.created_at) >= Date.parse(m.created_at),
    );
    result.push({ id: m.id, author: m.user_id, day, title, accepted });
  }
  return result.reverse();
}
