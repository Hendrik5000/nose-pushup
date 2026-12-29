import type { LocalReaction } from "./local-chat";

export type ReactionIntentPorts = {
  read: () => Promise<LocalReaction[] | null>;
  toggle: (emoji: string) => Promise<void>;
  current: () => boolean;
};

/**
 * Apply one deliberate selection against the actual loaded reactions, not a stale
 * optimistic cache. A new emoji replaces the user's prior choices; selecting an
 * existing emoji removes it. Changes use the existing authorized backend.
 * Multiple backend mutations are not a transaction: return confirmed state only.
 */
export async function applyNexusReactionIntent(
  ports: ReactionIntentPorts,
  messageId: string,
  userId: string,
  emoji: string,
): Promise<{ reactions: LocalReaction[] | null; complete: boolean }> {
  const mine = (rows: LocalReaction[]) =>
    new Set(
      rows.filter((r) => r.message_id === messageId && r.user_id === userId).map((r) => r.emoji),
    );
  let rows: LocalReaction[] | null = null;
  try {
    if (!ports.current()) return { reactions: null, complete: false };
    rows = await ports.read();
    if (!rows || !ports.current()) return { reactions: null, complete: false };
    const previous = mine(rows);
    const removing = previous.has(emoji);
    // Add first: a failed addition must not erase the existing reaction.
    const desired = removing ? [...previous].filter((value) => value !== emoji) : [emoji];
    const operations = removing ? [emoji] : [emoji, ...previous];
    for (const value of operations) {
      if (!ports.current()) return { reactions: null, complete: false };
      if (mine(rows).has(value) !== desired.includes(value)) {
        await ports.toggle(value);
        if (!ports.current()) return { reactions: null, complete: false };
        rows = await ports.read();
        if (!rows || !ports.current()) return { reactions: null, complete: false };
        if (mine(rows).has(value) !== desired.includes(value)) break;
      }
    }
    const actual = mine(rows);
    return {
      reactions: rows,
      complete: actual.size === desired.length && desired.every((value) => actual.has(value)),
    };
  } catch {
    // A lost response can mean a successful mutation. Read it back, never retry a toggle blindly.
    if (!ports.current()) return { reactions: null, complete: false };
    try {
      const confirmed = await ports.read();
      return { reactions: ports.current() ? confirmed : null, complete: false };
    } catch {
      return { reactions: null, complete: false };
    }
  }
}
