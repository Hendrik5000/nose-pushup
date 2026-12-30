import type { LocalMessage } from "./local-chat";
export const questions = [
  ["Was würdest du lieber erkunden?", "Tiefsee", "Weltall"],
  ["Ein Tag ohne …", "Musik", "Internet"],
  ["Welche Superkraft?", "Fliegen", "Zeit anhalten"],
  ["Was rettet den Spieleabend?", "Pizza", "Eis"],
  ["Ein Jahr unterwegs mit …", "Segelboot", "Campingbus"],
];
export const partyCode = /^[A-F0-9]{6}$/;
export function partyQuestion(code: string, round: number) {
  return questions[(parseInt(code, 16) + round) % questions.length];
}
export function partyVote(code: string, round: number, choice: number) {
  const q = partyQuestion(code, round);
  return `Alo Party · ${code} · Runde ${round + 1}\n${q[0]} → ${q[choice + 1]}`;
}
export function partyScore(messages: LocalMessage[], code: string, round: number) {
  const votes = new Map<string, number>();
  const choices = [0, 1].map((i) => partyVote(code, round, i));
  for (const m of messages
    .filter((m) => !m.edited_at && !m.attachment_url)
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))) {
    const i = choices.indexOf(m.content);
    if (i >= 0 && !votes.has(m.user_id)) votes.set(m.user_id, i);
  }
  return choices.map((_, i) => [...votes.values()].filter((v) => v === i).length);
}
export const watchPrefix = "Alo Hangout · Filmstart ";
export function watchTime(content: string) {
  if (!content.startsWith(watchPrefix)) return null;
  const value = content.slice(watchPrefix.length);
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value ? time : null;
}

export function partyInvite(code: string) {
  return (
    "Alo Party · Raumcode " +
    code +
    " · Öffne Hangout in der Chatinfo für Entweder oder und Wortkette."
  );
}
export function recentCodes(messages: LocalMessage[]) {
  const codes = new Set<string>();
  for (const m of messages.slice().reverse()) {
    const code = /^Alo Party · Raumcode ([A-F0-9]{6}) /.exec(m.content)?.[1];
    if (code && !m.edited_at && !m.attachment_url && partyInvite(code) === m.content)
      codes.add(code);
    if (codes.size === 5) break;
  }
  return [...codes];
}
export const chainMove = (code: string, word: string) => "Alo Wortkette · " + code + " · " + word;
export function wordChain(messages: LocalMessage[], code: string) {
  const words = new Set<string>();
  let lastPlayer = "";
  let next = "";
  const prefix = chainMove(code, "");
  function allowed(user: string, word: string) {
    return (
      user !== lastPlayer &&
      /^[a-zäöüß]{2,18}$/u.test(word) &&
      word.startsWith(next) &&
      !words.has(word)
    );
  }
  for (const m of messages
    .filter((m) => !m.edited_at && !m.attachment_url && m.content.startsWith(prefix))
    .sort(
      (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id),
    )) {
    const word = m.content.slice(prefix.length).toLowerCase();
    if (!allowed(m.user_id, word)) continue;
    words.add(word);
    lastPlayer = m.user_id;
    next = word.slice(-1);
  }
  return { words: [...words], lastPlayer, next, allowed };
}
