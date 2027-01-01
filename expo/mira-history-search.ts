type HistoryMessage = Readonly<{ content: string; role: string; plan?: unknown }>;
type HistorySession = Readonly<{ title: string; messages: readonly HistoryMessage[] }>;

function fold(value: string) {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/ß/g, "ss");
}

function terms(query: string) {
  return [...new Set(fold(query.slice(0, 120)).trim().split(/\s+/).filter(Boolean))];
}

/** Search only the supplied, already scoped local saved history; no provider call. */
export function searchMiraHistory<T extends HistorySession>(
  sessions: readonly T[],
  query: string,
  filter: "all" | "plans",
): T[] {
  const tokens = terms(query);
  return sessions.filter((session) => {
    if (filter === "plans" && !session.messages.some((message) => message.plan)) return false;
    if (tokens.length === 0) return true;
    const title = fold(session.title);
    const messages = session.messages.map((message) => fold(message.content));
    return tokens.every(
      (token) => title.includes(token) || messages.some((text) => text.includes(token)),
    );
  });
}

/** The newest message that contains a searched word, or -1. */
export function miraHistoryHit(session: HistorySession, query: string): number {
  const tokens = terms(query);
  for (let index = session.messages.length - 1; index >= 0; index -= 1)
    if (tokens.some((token) => fold(session.messages[index].content).includes(token))) return index;
  return -1;
}

export function miraHistoryPreview(session: HistorySession, query: string): string {
  const tokens = terms(query);
  const latest = session.messages.at(-1);
  const matching = session.messages[miraHistoryHit(session, query)];
  const message = matching ?? latest;
  if (!message) return "Noch keine Nachrichten";
  const prefix = message.role === "user" ? "Du: " : "Mira: ";
  if (!matching) return prefix + message.content;
  const words = message.content.trim().split(/\s+/);
  const position = words.findIndex((word) => tokens.some((token) => fold(word).includes(token)));
  const start = Math.max(0, position - 4);
  const excerpt = words.slice(start, start + 18).join(" ");
  const clipped = excerpt.length > 180 ? excerpt.slice(0, 180) : excerpt;
  return (
    prefix +
    (start ? "… " : "") +
    clipped +
    (start + 18 < words.length || clipped.length < excerpt.length ? " …" : "")
  );
}
