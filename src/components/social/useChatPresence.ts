import { useEffect, useRef, useState } from "react";
import { callSocial, loadSocialOverview, type ChatPeer } from "@/lib/social";

const POLL_MS = 5000;
const TYPING_MS = 6000;
const NOBODY: ChatPeer[] = [];

/**
 * Tells the others what this person agreed to share and reads what they share. Stops as soon as the
 * chat is not visible; the server lets typing and online run out by itself.
 */
export function useChatPresence(conversation: string | null, draft: string, readUntil?: string) {
  const [state, setState] = useState<{ id: string; peers: ChatPeer[] } | null>(null);
  const [sharing, setSharing] = useState(false);
  const typedAt = useRef(0);
  const lastDraft = useRef({ conversation, draft });
  const read = useRef(readUntil);
  read.current = readUntil;

  if (lastDraft.current.conversation !== conversation) typedAt.current = 0;
  else if (draft && draft !== lastDraft.current.draft) typedAt.current = Date.now();
  if (!draft) typedAt.current = 0;
  lastDraft.current = { conversation, draft };

  useEffect(() => {
    if (!conversation) return;
    let active = true;
    // Without an own permission there is nothing to send and nothing to see.
    loadSocialOverview()
      .then((own) => active && setSharing(own.online || own.receipts || own.typing))
      .catch(() => active && setSharing(false));
    return () => {
      active = false;
    };
  }, [conversation]);

  useEffect(() => {
    if (!conversation || !sharing) return;
    let active = true;
    let running = false;
    const sync = async () => {
      if (running || document.visibilityState !== "visible") return;
      running = true;
      try {
        const peers = await callSocial<ChatPeer[]>("chat_presence_sync", {
          p_conversation: conversation,
          p_typing: Date.now() - typedAt.current < TYPING_MS,
          p_read_until: read.current ?? null,
        });
        if (active) setState({ id: conversation, peers: Array.isArray(peers) ? peers : [] });
      } catch {
        // An old "online" would be wrong now.
        if (active) setState(null);
      } finally {
        running = false;
      }
    };
    void sync();
    const timer = window.setInterval(() => void sync(), POLL_MS);
    document.addEventListener("visibilitychange", sync);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [conversation, sharing]);

  return state?.id === conversation ? state.peers : NOBODY;
}
