import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { NEXUS_CALLS_ENABLED } from "./nexus-call-policy";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Treat old string-shaped anonymous claims defensively without widening the JWT type.
function isAnonymousClaim(value: unknown): boolean {
  return value === true || value === "true";
}

export const getCallRelay = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw: unknown) => {
    const v = raw as Record<string, unknown> | null;
    if (!v || typeof v.callId !== "string" || !uuid.test(v.callId))
      throw new Error("Ungültiger Anruf.");
    return { callId: v.callId };
  })
  .handler(async ({ data, context }) => {
    if (!NEXUS_CALLS_ENABLED) return [];
    const { relayConfig, canIssueRelay, makeRelay } = await import("./turn-credentials.server");
    const { hasTurnix, turnixRelay } = await import("./turnix-turn.server");
    const turnixEnv = readTurnixEnv();
    const env = {
      ALO_TURN_URLS: process.env.ALO_TURN_URLS,
      ALO_TURN_SHARED_SECRET: process.env.ALO_TURN_SHARED_SECRET,
    };
    if (
      (turnixEnv.ALO_TURNIX_ENABLED === "true" ? !hasTurnix(turnixEnv) : !relayConfig(env)) ||
      isAnonymousClaim(context.claims.is_anonymous)
    )
      return [];
    // The participant's own JWT and RLS (never the service-role client).
    const { data: call, error } = await context.supabase
      .from("calls")
      .select("id,caller_id,callee_id,status,answered_at")
      .eq("id", data.callId)
      .maybeSingle();
    const now = Date.now();
    if (error || !canIssueRelay(call, context.userId, data.callId, now)) return [];
    // One opaque, short-lived credential per call/side,
    // anchored to the accepted call timestamp so retries cannot extend its validity.
    const answeredAt = Date.parse(call!.answered_at!);
    const identifier = call!.id + "-" + (call!.caller_id === context.userId ? "caller" : "callee");
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identifier));
    const nonce = Array.from(new Uint8Array(hash), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    // An enabled Turnix provider never falls back to another relay provider.
    if (turnixEnv.ALO_TURNIX_ENABLED !== "true") return makeRelay(env, answeredAt, nonce);
    const servers = await turnixRelay(turnixEnv, nonce, now);
    // Re-check the active call before returning any relay access after asynchronous provider work.
    const recheck = await context.supabase
      .from("calls")
      .select("id,caller_id,callee_id,status,answered_at")
      .eq("id", data.callId)
      .maybeSingle();
    return !recheck.error && canIssueRelay(recheck.data, context.userId, data.callId, Date.now())
      ? servers
      : [];
  });

function readTurnixEnv() {
  return {
    ALO_TURNIX_ENABLED: process.env.ALO_TURNIX_ENABLED,
    ALO_TURNIX_API_TOKEN: process.env.ALO_TURNIX_API_TOKEN,
  };
}
export const getCallRelayAvailability = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!NEXUS_CALLS_ENABLED) return false;
    if (isAnonymousClaim(context.claims.is_anonymous)) return false;
    const { relayConfig } = await import("./turn-credentials.server");
    const { hasTurnix } = await import("./turnix-turn.server");
    return readTurnixEnv().ALO_TURNIX_ENABLED === "true"
      ? hasTurnix(readTurnixEnv())
      : Boolean(
          relayConfig({
            ALO_TURN_URLS: process.env.ALO_TURN_URLS,
            ALO_TURN_SHARED_SECRET: process.env.ALO_TURN_SHARED_SECRET,
          }),
        );
  });
