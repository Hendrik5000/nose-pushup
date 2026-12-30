import type { LocalMessage } from "./local-chat";
import { localGoalDay } from "./nexus-friend-goals";
export function replay(messages: LocalMessage[], year: number) {
  const days = new Map<string, number>();
  const people = new Set<string>();
  let total = 0,
    photos = 0;
  for (const m of messages) {
    const time = new Date(m.created_at);
    if (time.getFullYear() !== year || !m.user_id) continue;
    const date = localGoalDay(time);
    days.set(date, (days.get(date) ?? 0) + 1);
    people.add(m.user_id);
    total++;
    if (m.attachment_type?.startsWith("image")) photos++;
  }
  const peak = [...days].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return { total, photos, people: people.size, days: days.size, peak };
}
export const activities = ["Training", "Spielen", "Lernen"] as const;
export type SharedActivity = (typeof activities)[number];
export const checkIn = (activity: SharedActivity) => "Alo · Heute gemeinsam · " + activity;
export function streak(
  messages: LocalMessage[],
  owner: string,
  peer: string,
  activity: SharedActivity,
  now = new Date(),
) {
  if (!owner || !peer || owner === peer) return 0;
  const dates = new Map<string, Set<string>>();
  for (const m of messages) {
    if (
      m.content !== checkIn(activity) ||
      m.edited_at ||
      m.attachment_url ||
      ![owner, peer].includes(m.user_id) ||
      !Number.isFinite(Date.parse(m.created_at))
    )
      continue;
    const day = localGoalDay(new Date(m.created_at));
    const authors = dates.get(day) ?? new Set<string>();
    authors.add(m.user_id);
    dates.set(day, authors);
  }
  const cursor = new Date(now);
  const previous = () => cursor.setDate(cursor.getDate() - 1);
  if (dates.get(localGoalDay(cursor))?.size !== 2) previous();
  let count = 0;
  while (dates.get(localGoalDay(cursor))?.size === 2) {
    count++;
    previous();
  }
  return count;
}
export function duoEntry(text: string) {
  const match = /^Alo Duo · (Erinnerung|Ziel|Countdown) · (\d{4}-\d{2}-\d{2}) · (.{1,120})$/u.exec(
    text,
  );
  if (!match) return null;
  const date = Date.parse(match[2]);
  if (!Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== match[2]) return null;
  return { kind: match[1], day: match[2], title: match[3] };
}
