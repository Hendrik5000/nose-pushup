import { isUuid } from "../friends/rpc";
import type { CallKind, StartCallResult } from "./calls-client";

export type CallStartInput = { calleeId: string; kind: CallKind; conversationId: string | null };
export type IncomingCallPush = {
  title: string;
  body: string;
  kind: "alo-incoming-call";
  ownerId: string;
  callId: string;
  tag: string;
  url: "/postfach";
};

export function validateCallStartInput(input: unknown): CallStartInput {
  if (!input || typeof input !== "object") throw new Error("Ungültiger Anruf.");
  const data = input as Partial<CallStartInput>;
  if (!isUuid(data.calleeId) || (data.kind !== "audio" && data.kind !== "video")) {
    throw new Error("Ungültiger Anruf.");
  }
  if (data.conversationId != null && !isUuid(data.conversationId)) {
    throw new Error("Ungültige Unterhaltung.");
  }
  return { calleeId: data.calleeId, kind: data.kind, conversationId: data.conversationId ?? null };
}

/** The authenticated, user-scoped start_call RPC is the only authority to create a call.
 * No arbitrary user-targeted notification endpoint is exposed; only a newly created call can push. */
export async function startCallWithBestEffortPush(
  input: CallStartInput,
  deps: {
    start: (
      calleeId: string,
      kind: CallKind,
      conversationId: string | null,
    ) => Promise<StartCallResult>;
    notify: (calleeId: string, payload: IncomingCallPush) => Promise<unknown>;
  },
): Promise<StartCallResult> {
  const result = await deps.start(input.calleeId, input.kind, input.conversationId);
  if (!result.ok || !isUuid(result.callId)) return result;
  const payload: IncomingCallPush = {
    title: input.kind === "video" ? "Eingehender Videoanruf" : "Eingehender Sprachanruf",
    body: "Öffne Alo, um den Anruf anzunehmen.",
    kind: "alo-incoming-call",
    ownerId: input.calleeId,
    callId: result.callId,
    tag: `alo-call-${result.callId}`,
    url: "/postfach",
  };
  try {
    await deps.notify(input.calleeId, payload);
  } catch {
    // The existing ringing call is still usable even without VAPID or push connectivity.
  }
  return result;
}
