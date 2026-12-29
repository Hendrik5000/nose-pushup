/** What fits into one request to Mira. The same numbers guard the server in super-ai.functions.ts. */
export const MIRA_INPUT_MAX_CHARS = 12_000;
export const MIRA_SYSTEM_MAX_CHARS = 12_000;
/** Extra room behind it for pages Mira looks up, so they never push out what belongs to the person. */
export const MIRA_LOOKUP_MAX_CHARS = 3_500;
const EARLIER_MAX_CHARS = 6000;
const EARLIER_MAX_MESSAGES = 15;
/** An earlier question stays readable next to its answer, even when the answer needs the space. */
const QUESTION_RESERVE = 600;
const CUT = "\n[… gekürzt …]\n";
/** Less than this says nothing any more. */
const WORTHWHILE = 200;

type ChatMessage = Readonly<{ role: "user" | "assistant"; content: string }>;

/** Keeps beginning and end: the end is what "weiter" or "und dann?" refers to. */
export function shortenMiraText(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const room = Math.max(0, limit - CUT.length);
  const start = Math.ceil(room / 3);
  return `${text.slice(0, start)}${CUT}${text.slice(text.length - (room - start))}`;
}

/**
 * The newest question always goes along in full. Earlier messages follow from new to old
 * while there is room, so a long chat keeps working instead of being refused.
 */
export function fitMiraHistory(messages: readonly ChatMessage[], reserved = 0): ChatMessage[] {
  const turns: ChatMessage[] = [];
  for (const { role, content } of messages) {
    const last = turns.at(-1);
    // A question that never got its answer belongs to the next one.
    if (last?.role === "user" && role === "user" && turns.length)
      turns[turns.length - 1] = { role, content: `${last.content}\n\n${content}` };
    else turns.push({ role, content });
  }
  const newest = messages.at(-1);
  if (!newest) return [];
  const question =
    (turns.at(-1)?.content.length ?? 0) + reserved > MIRA_INPUT_MAX_CHARS
      ? { role: newest.role, content: newest.content }
      : turns.at(-1)!;
  let room = MIRA_INPUT_MAX_CHARS - reserved - question.content.length;
  const kept: ChatMessage[] = [question];
  for (let index = turns.length - 2; index >= 0; index -= 1) {
    if (kept.length > EARLIER_MAX_MESSAGES) break;
    const { role, content } = turns[index];
    const before = role === "assistant" ? turns[index - 1]?.content.length : 0;
    const limit = Math.min(EARLIER_MAX_CHARS, room - Math.min(before ?? 0, QUESTION_RESERVE));
    if (content.length > limit && limit < WORTHWHILE) break;
    const text = shortenMiraText(content, limit);
    kept.unshift({ role, content: text });
    room -= text.length;
  }
  // Providers expect the conversation to begin with a question.
  while (kept.length > 1 && kept[0].role === "assistant") kept.shift();
  return kept;
}

/** How long one question may be before anything is sent. */
export function miraQuestionProblem(text: string, reserved = 0): string | null {
  const length = text.length + reserved;
  if (length <= MIRA_INPUT_MAX_CHARS) return null;
  const number = (value: number) => value.toLocaleString("de-DE");
  return reserved
    ? `Deine Frage und die Textdateien sind zusammen ${number(length)} Zeichen lang. Mira kann höchstens ${number(MIRA_INPUT_MAX_CHARS)} auf einmal lesen. Teile sie auf mehrere Fragen auf.`
    : `Dein Text ist ${number(length)} Zeichen lang. Mira kann höchstens ${number(MIRA_INPUT_MAX_CHARS)} auf einmal lesen. Teile ihn auf mehrere Nachrichten auf.`;
}

/**
 * Shares the room that the fixed instructions leave among notes, released app data and web
 * results. Short blocks stay whole; only the long ones give way, each at the end of a line.
 */
export function fitMiraSystemBlocks(fixed: string, blocks: readonly string[]): string {
  let room = MIRA_SYSTEM_MAX_CHARS - fixed.length;
  const limits = new Map<string, number>();
  const byLength = [...new Set(blocks.filter(Boolean))].sort((a, b) => a.length - b.length);
  byLength.forEach((block, index) => {
    const share = Math.max(0, Math.floor(room / (byLength.length - index)) - 2);
    const limit = Math.min(block.length, share);
    limits.set(block, limit);
    room -= limit + 2;
  });
  return blocks
    .filter(Boolean)
    .map((block) => cutAtLine(block, limits.get(block) ?? 0))
    .filter(Boolean)
    .reduce((all, block) => `${all}\n\n${block}`, fixed);
}

/** Adds looked-up pages at the very end, where they can only take their own room. */
export function addMiraLookup(system: string, pages: string | null): string {
  const kept = system.slice(0, MIRA_SYSTEM_MAX_CHARS);
  const text = pages ? cutAtLine(pages, MIRA_LOOKUP_MAX_CHARS - 2) : "";
  return text ? `${kept}\n\n${text}` : kept;
}

function cutAtLine(block: string, limit: number): string {
  if (block.length <= limit) return block;
  if (limit < WORTHWHILE) return "";
  const text = block.slice(0, limit - CUT.length);
  const line = text.lastIndexOf("\n");
  return `${line > limit / 2 ? text.slice(0, line) : text}${CUT}`.trimEnd();
}

/** One record may hold 2 MB in the cloud and the device has to keep every chat. */
const CHAT_MAX_MESSAGES = 400;
const CHAT_MAX_CHARS = 600_000;

/** What of a chat is kept on this device: everything, up to the size one record can carry. */
export function trimMiraChat<T extends { content: string }>(messages: readonly T[]): T[] {
  let first = messages.length;
  let size = 0;
  while (first > 0 && messages.length - first < CHAT_MAX_MESSAGES) {
    size += JSON.stringify(messages[first - 1]).length;
    if (size > CHAT_MAX_CHARS && first < messages.length) break;
    first -= 1;
  }
  return messages.slice(first);
}
