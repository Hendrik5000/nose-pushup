import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertMiraAccountIdentity } from "@/lib/mira-account-identity";
import { MIRA_WORK_MODELS, readMiraWorkRequest } from "@/lib/mira-model-request";

/** An answer as text, because a completion holds whatever a provider signs it with. */
export type MiraWorkReply =
  | { state: "answer"; completion: string; sharedRemaining?: number }
  /** Nothing was sent to a provider yet, so asking again costs nothing. */
  | { state: "busy"; message: string; seconds: number };

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 30;
const turns = new Map<string, number[]>();

/** How many seconds this account has to wait; 0 takes the turn. */
function takeTurn(userId: string, now = Date.now()): number {
  const recent = (turns.get(userId) ?? []).filter((time) => now - time < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) return Math.ceil((WINDOW_MS - (now - recent[0])) / 1000);
  turns.set(userId, [...recent, now]);
  if (turns.size > 5000)
    for (const [key, times] of turns)
      if (times.every((time) => now - time >= WINDOW_MS)) turns.delete(key);
  return 0;
}

/**
 * One step of Alo Code or of Mira's agent with a normal model of Mira. The tools are fixed here
 * and are only described to the model. They run in the person's own browser.
 */
export const askMiraWorkModel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(readMiraWorkRequest)
  .handler(async ({ data, context }): Promise<MiraWorkReply> => {
    const seconds = takeTurn(context.userId);
    if (seconds) return { state: "busy", message: "Zu viele Anfragen in einer Minute.", seconds };
    const { purpose, model, messages, key } = data;
    const { requestMiraModel } = await import("@/lib/mira-model.server");
    let apiKey: string;
    let sharedRemaining: number | undefined;
    if (key.from === "tab") apiKey = key.value;
    else {
      const sessionId = assertMiraAccountIdentity(
        key.expectedUserId,
        context.userId,
        context.claims,
      );
      const vault = await import("@/lib/mira-account-keys.server");
      if (key.from === "account")
        apiKey = await vault.readMiraAccountKeyForRequest(
          context.userId,
          sessionId,
          MIRA_WORK_MODELS[model],
        );
      else {
        const reserved = await vault.reserveSharedOpenRouter(context.userId, sessionId);
        apiKey = reserved.key;
        sharedRemaining = reserved.remaining;
      }
    }
    const tools =
      purpose === "code"
        ? (await import("@/lib/alo-code/agent")).TOOLS
        : [
            ...(await import("@/lib/mira-agent/definitions")).AGENT_TOOLS,
            (await import("@/lib/mira-agent/browser-tool-definition")).MIRA_BROWSER_TOOL,
          ];
    const completion = await requestMiraModel({ model, apiKey, messages, tools });
    return {
      state: "answer",
      completion: JSON.stringify(completion),
      ...(sharedRemaining === undefined ? {} : { sharedRemaining }),
    };
  });
