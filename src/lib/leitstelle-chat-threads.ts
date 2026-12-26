type ReplyReference = { id: number; replyTo: number | null };

/** Direct replies only, from the already loaded history. Never fetch or expose an unknown parent. */
export function indexLeitstelleReplies<T extends ReplyReference>(messages: readonly T[]) {
  const loadedIds = new Set(messages.map((message) => message.id));
  const threads = new Map<number, T[]>();
  for (const message of messages) {
    const parent = message.replyTo;
    if (parent === null || parent >= message.id || !loadedIds.has(parent)) continue;
    const replies = threads.get(parent);
    if (replies) replies.push(message);
    else threads.set(parent, [message]);
  }
  for (const replies of threads.values()) replies.sort((a, b) => a.id - b.id);
  return threads;
}
