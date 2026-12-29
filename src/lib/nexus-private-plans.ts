import type { LocalMessage } from "./local-chat";
const id = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const task = "Alo · Aufgabe aus Nachricht ";
const training = "Alo · Training (UTC) ";
const yes = "Alo · Zusage ";
const no = "Alo · Absage ";
export function planReply(key: string, accept: boolean) {
  return id.test(key) ? (accept ? yes : no) + key : null;
}
export function planTask(key: string) {
  return id.test(key) ? task + key : null;
}
export function planTraining(date: Date, title: string) {
  const name = title.trim();
  if (
    !Number.isFinite(date.getTime()) ||
    !name ||
    [...name].length > 100 ||
    /[<>]/.test(name) ||
    [...name].some((c) => c.charCodeAt(0) < 32)
  )
    return null;
  return training + date.toISOString() + "\n" + name;
}
export function privatePlans(
  messages: LocalMessage[],
  conversation: string,
  owner: string,
  peer: string,
) {
  const rows = messages.filter(
    (m) =>
      owner &&
      peer &&
      peer !== owner &&
      conversation &&
      m.conversation_id === conversation &&
      m.room_id === null &&
      (m.user_id === owner || m.user_id === peer) &&
      id.test(m.id) &&
      !m.edited_at &&
      !m.attachment_url &&
      Number.isFinite(Date.parse(m.created_at)),
  );
  const sources = rows.filter(
    (m) => m.content.trim() && m.content.length <= 200 && !m.content.startsWith("Alo · "),
  );
  const plans = [];
  for (const m of rows) {
    let title: string,
      at: Date | null = null;
    if (m.content.startsWith(task)) {
      const source = sources.find(
        (s) => planTask(s.id) === m.content && Date.parse(s.created_at) <= Date.parse(m.created_at),
      );
      if (!source) continue;
      title = source.content.trim();
    } else if (m.content.startsWith(training)) {
      const [iso, name] = m.content.slice(training.length).split("\n");
      at = new Date(iso);
      if (!name || planTraining(at, name) !== m.content) continue;
      title = name;
    } else continue;
    const reply = rows
      .filter(
        (r) =>
          r.user_id !== m.user_id &&
          Date.parse(r.created_at) >= Date.parse(m.created_at) &&
          (r.content === planReply(m.id, true) || r.content === planReply(m.id, false)),
      )
      .sort(
        (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id),
      )[0];
    plans.push({
      id: m.id,
      mine: m.user_id === owner,
      title,
      at,
      accepted: reply ? reply.content === planReply(m.id, true) : null,
    });
  }
  return { sources, plans };
}
const gamePrefix = "Alo · Spieleabend · Drei gewinnt · ";
export function roundInvite(key: string) {
  return id.test(key) ? gamePrefix + key : null;
}
export function invitedRounds(
  messages: LocalMessage[],
  conversation: string,
  owner: string,
  peer: string,
) {
  const keys = new Set<string>();
  for (const m of messages) {
    if (
      !conversation ||
      !owner ||
      !peer ||
      owner === peer ||
      m.room_id !== null ||
      m.conversation_id !== conversation ||
      m.edited_at ||
      m.attachment_url ||
      !id.test(m.id) ||
      (m.user_id !== peer && m.user_id !== owner)
    )
      continue;
    const key = m.content.slice(gamePrefix.length);
    if (roundInvite(key) === m.content) keys.add(key);
  }
  return keys;
}
