import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createCallsClient } from "./calls/calls-client";
import { startCallWithBestEffortPush, validateCallStartInput } from "./calls/call-push";
import type { RpcGateway } from "./friends/rpc";

export const startCallWithPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validateCallStartInput)
  .handler(async ({ data, context }) => {
    const calls = createCallsClient(context.supabase as unknown as RpcGateway);
    return startCallWithBestEffortPush(data, {
      start: (calleeId, kind, conversationId) => calls.start(calleeId, kind, conversationId),
      notify: async (recipient, payload) => {
        const { sendPushNotification } = await import("./push-notifications.server");
        await sendPushNotification(recipient, payload, { ttl: 45, timeoutMs: 2500 });
      },
    });
  });
