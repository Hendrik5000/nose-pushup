export type NexusTextPart =
  | { kind: "text" | "code"; text: string }
  | { kind: "link"; text: string; href: string }
  | { kind: "bold" | "italic" | "strike"; parts: NexusTextPart[] };

const MARKS = [
  ["**", "bold"],
  ["~~", "strike"],
  ["*", "bold"],
  ["_", "italic"],
  ["~", "strike"],
  ["`", "code"],
] as const;

const LINK = /(?:https?:\/\/|www\.)[^\s<>"`]+/iuy;
const WORD = /[\p{L}\p{N}]/u;

/** Punctuation after a link belongs to the sentence; a bracket only if it was not opened inside. */
function trimLink(raw: string): string {
  let end = raw.length;
  while (end > 0) {
    const last = raw[end - 1];
    if (/[.,;:!?'*_~\]}]/.test(last)) end -= 1;
    else if (last === ")" && !raw.slice(0, end - 1).includes("(")) end -= 1;
    else break;
  }
  return raw.slice(0, end);
}

function readLink(text: string, at: number): { text: string; href: string } | null {
  LINK.lastIndex = at;
  const match = LINK.exec(text);
  if (!match) return null;
  const shown = trimLink(match[0]);
  try {
    const url = new URL(/^www\./i.test(shown) ? `https://${shown}` : shown);
    return url.hostname.includes(".") ? { text: shown, href: url.href } : null;
  } catch {
    return null;
  }
}

/** Where the text after an opening mark ends, or -1 if it is only a normal character. */
function closing(text: string, mark: string, from: number): number {
  if (!text[from] || /\s/.test(text[from]) || text[from] === mark[0]) return -1;
  for (let at = from + 1; at < text.length && text[at] !== "\n"; at += 1) {
    if (!text.startsWith(mark, at) || /\s/.test(text[at - 1])) continue;
    const after = text[at + mark.length];
    if (!after || (!WORD.test(after) && after !== mark[0])) return at;
  }
  return -1;
}

function readParts(text: string): NexusTextPart[] {
  const parts: NexusTextPart[] = [];
  let plain = "";
  const push = (part: NexusTextPart) => {
    if (plain) parts.push({ kind: "text", text: plain });
    plain = "";
    parts.push(part);
  };
  let at = 0;
  next: while (at < text.length) {
    const starts = !at || !WORD.test(text[at - 1]);
    if (starts && /[hw]/i.test(text[at])) {
      const link = readLink(text, at);
      if (link) {
        push({ kind: "link", ...link });
        at += link.text.length;
        continue;
      }
    }
    if (starts && "*_~`".includes(text[at]))
      for (const [mark, kind] of MARKS) {
        if (!text.startsWith(mark, at)) continue;
        const from = at + mark.length;
        const end = closing(text, mark, from);
        if (end < 0) continue;
        const inner = text.slice(from, end);
        push(kind === "code" ? { kind, text: inner } : { kind, parts: readParts(inner) });
        at = end + mark.length;
        continue next;
      }
    plain += text[at];
    at += 1;
  }
  if (plain) parts.push({ kind: "text", text: plain });
  return parts;
}

/** *fett*, _kursiv_, ~durchgestrichen~, `Code`, links and lists, as people type them in a chat. */
export function parseNexusText(content: string): NexusTextPart[] {
  return readParts(content.replace(/^([ \t]*)[-*] (?=\S)/gm, "$1• "));
}

function plainParts(parts: NexusTextPart[]): string {
  return parts.map((part) => ("parts" in part ? plainParts(part.parts) : part.text)).join("");
}

/** One line without formatting, for the chat list and quotes. */
export function plainNexusText(content: string): string {
  return plainParts(parseNexusText(content)).replace(/\s+/g, " ").trim();
}
