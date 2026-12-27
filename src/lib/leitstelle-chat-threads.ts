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

/** Parent chain of one already-loaded contribution; no new fetch or cursor. */
export function loadedLeitstelleContext<T extends ReplyReference>(
  message: T,
  byId: ReadonlyMap<number, T>,
) {
  const ancestors: T[] = [];
  let child = message;
  for (let depth = 0; depth < 10; depth++) {
    const parent = child.replyTo;
    if (parent === null) return { ancestors: ancestors.reverse(), stop: "root" } as const;
    if (!Number.isSafeInteger(parent) || parent < 1 || parent >= child.id)
      return { ancestors: ancestors.reverse(), stop: "invalid" } as const;
    const loaded = byId.get(parent);
    if (!loaded || loaded.id !== parent)
      return { ancestors: ancestors.reverse(), stop: "missing" } as const;
    ancestors.push(loaded);
    child = loaded;
  }
  return {
    ancestors: ancestors.reverse(),
    stop: child.replyTo === null ? "root" : "limit",
  } as const;
}
