import type { Relay } from "./turn-credentials.server";
export type TurnixEnv = { ALO_TURNIX_ENABLED?: string; ALO_TURNIX_API_TOKEN?: string };
const cache = new Map<string, { expires: number; promise: Promise<Relay[]> }>();
function token(env: TurnixEnv) {
  const secret = env.ALO_TURNIX_API_TOKEN;
  return env.ALO_TURNIX_ENABLED === "true" &&
    typeof secret === "string" &&
    secret.length >= 20 &&
    secret.length <= 500 &&
    !Array.from(secret).some((c) => c.charCodeAt(0) <= 32 || c.charCodeAt(0) === 127)
    ? secret
    : null;
}
export function hasTurnix(env: TurnixEnv) {
  return Boolean(token(env));
}
export function freeTurnixPlan(raw: unknown): boolean {
  if (!raw || typeof raw !== "object") return false;
  const x = raw as Record<string, unknown>;
  return (
    x.current_plan === "FREE" &&
    x.is_overage_available === false &&
    typeof x.current_period_usage_gb === "number" &&
    Number.isFinite(x.current_period_usage_gb) &&
    x.current_period_usage_gb >= 0 &&
    typeof x.limit_before_avarage_gb === "number" &&
    Number.isFinite(x.limit_before_avarage_gb) &&
    x.limit_before_avarage_gb > 0 &&
    x.current_period_usage_gb < x.limit_before_avarage_gb
  );
}
export function parseTurnixRelay(raw: unknown, now: number): Relay[] {
  if (!raw || typeof raw !== "object") return [];
  const { iceServers, expiresAt } = raw as { iceServers?: unknown; expiresAt?: unknown };
  if (!Array.isArray(iceServers) || iceServers.length !== 2 || typeof expiresAt !== "string")
    return [];
  const expiry = Date.parse(expiresAt);
  if (!Number.isFinite(expiry) || expiry < now + 30000 || expiry > now + 1900000) return [];
  const row = iceServers[1] as Partial<Relay> | null;
  if (
    !row ||
    !Array.isArray(row.urls) ||
    row.urls.length < 1 ||
    row.urls.length > 4 ||
    !row.urls.every(
      (u) =>
        typeof u === "string" &&
        /^turns?:[a-z0-9-]+\.turnix\.io:(?:3478|443)\?transport=(?:udp|tcp)$/i.test(u),
    ) ||
    typeof row.username !== "string" ||
    !/^[a-f0-9-]{36}$/i.test(row.username) ||
    typeof row.credential !== "string" ||
    !/^[a-f0-9]{32}$/i.test(row.credential)
  )
    return [];
  return [{ urls: [...row.urls], username: row.username, credential: row.credential }];
}
export async function turnixRelay(
  env: TurnixEnv,
  opaqueCallSide: string,
  now: number,
  fetcher: typeof fetch = fetch,
): Promise<Relay[]> {
  const secret = token(env);
  if (!secret || !/^[a-f0-9]{64}$/.test(opaqueCallSide)) return [];
  for (const [k, v] of cache) if (v.expires <= now) cache.delete(k);
  // Hash the project token to avoid reusing cached credentials across token rotations.
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  const ck =
    Array.from(new Uint8Array(hash), (x) => x.toString(16).padStart(2, "0")).join("") +
    ":" +
    opaqueCallSide;
  const existing = cache.get(ck);
  if (existing) return existing.promise;
  if (cache.size >= 128) return [];
  const promise = (async () => {
    try {
      const headers = { authorization: "Bearer " + secret, "content-type": "application/json" };
      const usage = await fetcher("https://turnix.io/api/v1/usage/current", {
        method: "GET",
        headers,
        redirect: "manual",
        signal: AbortSignal.timeout(2000),
      });
      if (!usage.ok || usage.redirected || !freeTurnixPlan(await usage.json())) return [];
      const result = await fetcher("https://turnix.io/api/v1/credentials/ice", {
        method: "POST",
        headers,
        redirect: "manual",
        signal: AbortSignal.timeout(2000),
        body: JSON.stringify({ ttl: 1800 }),
      });
      if (result.status !== 200 || result.redirected) return [];
      // No personal identity, IP header, conversation or room metadata sent.
      return parseTurnixRelay(await result.json(), now);
    } catch {
      return [];
    }
  })();
  cache.set(ck, { expires: now + 1800000, promise });
  return promise;
}
