import { useEffect, useState } from "react";
import { detectChatMode, loadChatStore } from "@/lib/chat-backend";
import { aggregateUnread, loadChatPrefs } from "@/lib/chat-extras";
import { messagesFor } from "@/lib/local-chat";
import { sumKnownUnread } from "@/lib/home-day-widgets";
import { loadNexusInbox } from "@/lib/nexus-inbox-cloud";

/**
 * Total unread Nexus Chat messages across rooms and DMs, or null when the
 * count is unknown (errors, unavailable backend). No badge is shown for null.
 */
export function useNexusUnread(userId: string): number | null {
  const [unread, setUnread] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setUnread(null);
    void (async () => {
      try {
        const prefs = loadChatPrefs(userId);
        if ((await detectChatMode()) === "local") {
          const store = loadChatStore(userId);
          const targets = [
            ...store.rooms.map((room) => ({
              kind: "room" as const,
              id: room.id,
              messages: messagesFor(store, { kind: "room", id: room.id }),
            })),
            ...store.dms.map((dm) => ({
              kind: "dm" as const,
              id: dm.id,
              messages: messagesFor(store, { kind: "dm", id: dm.id }),
            })),
          ];
          if (!cancelled) setUnread(aggregateUnread(prefs, targets, userId).total);
          return;
        }
        const { dms, previews } = await loadNexusInbox(userId, prefs.lastRead);
        // Without the direct messages the sum would look complete although it is not.
        if (!cancelled) setUnread(dms ? sumKnownUnread(previews) : null);
      } catch {
        if (!cancelled) setUnread(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  return unread;
}
