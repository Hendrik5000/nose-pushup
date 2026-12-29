import { useCallback } from "react";
import { useNavigate } from "@tanstack/react-router";
import { signalAlo } from "@/lib/alo-store";
import { currentMiraSession, handoffToMira, readMiraDraft } from "@/lib/mira-handoff";

/** Puts words into Mira's field and goes there. Sending stays with the person. */
export function useAskMira(userId: string) {
  const navigate = useNavigate();
  return useCallback(
    (text: string) => {
      const sessionId = currentMiraSession();
      handoffToMira({
        userId,
        sessionId,
        expectedDraft: readMiraDraft(sessionId),
        text,
        choice: sessionId ? "append" : "new",
      });
      signalAlo();
      return navigate({ to: "/ai" }).then(() =>
        document.querySelector<HTMLElement>('[aria-label="Deine Frage an Mira"]')?.focus(),
      );
    },
    [navigate, userId],
  );
}
