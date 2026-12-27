/** TURN REST credentials for an explicitly configured, trusted relay (e.g. coturn).
 * Master credentials never enter the browser. No external API or usage charge is initiated here.
 */
export type TurnEnv = { ALO_TURN_URLS?: string; ALO_TURN_SHARED_SECRET?: string };
type Call = {
  id: string;
  caller_id: string;
  callee_id: string;
  status: string;
  answered_at: string | null;
};
export type Relay = { urls: string[]; username: string; credential: string };
const TTL_SECONDS = 1800;
const TURN_URI =
  /^(?:turn|turns):(?:[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?|\[[0-9a-fA-F:]+\])(?::(?:[1-9]\d{0,4}))?(?:\?transport=(?:udp|tcp))?$/;
export function relayConfig(env: TurnEnv) {
  const secret = env.ALO_TURN_SHARED_SECRET;
  const urls = (env.ALO_TURN_URLS ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  if (
    !secret ||
    secret.length < 32 ||
    secret.length > 512 ||
    !urls.length ||
    urls.length > 6 ||
    !urls.every((x) => TURN_URI.test(x))
  )
    return null;
  return { secret, urls: [...new Set(urls)] };
}
export function canIssueRelay(call: Call | null, userId: string, callId: string, now: number) {
  if (
    !call ||
    call.id !== callId ||
    call.status !== "accepted" ||
    (call.caller_id !== userId && call.callee_id !== userId) ||
    !call.answered_at
  )
    return false;
  const answeredAt = Date.parse(call.answered_at);
  return Number.isFinite(answeredAt) && answeredAt <= now && now - answeredAt < 120000;
}
export async function makeRelay(env: TurnEnv, now: number, nonce: string): Promise<Relay[]> {
  const config = relayConfig(env);
  if (!config || !Number.isSafeInteger(now) || now < 0 || !/^[a-zA-Z0-9-]{16,64}$/.test(nonce))
    return [];
  // RFC TURN REST / coturn time-limited password formula uses HMAC-SHA1.
  const username = Math.floor(now / 1000 + TTL_SECONDS) + ":" + nonce;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(config.secret),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(username));
  const credential = btoa(String.fromCharCode(...new Uint8Array(mac)));
  return [{ urls: config.urls, username, credential }];
}
