// One in-process rate budget for the web and native Mira entry points.
const rateBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_PER_WINDOW = 20;

export function checkUserRateLimit(userId: string) {
  const now = Date.now();
  const prev = rateBuckets.get(userId) ?? [];
  const recent = prev.filter((time) => now - time < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_PER_WINDOW) {
    throw new Error("Rate limit — bitte kurz warten (max. 20 Anfragen / Minute).");
  }
  recent.push(now);
  rateBuckets.set(userId, recent);
  if (rateBuckets.size > 5000) {
    for (const [key, values] of rateBuckets) {
      if (!values.some((time) => now - time < RATE_WINDOW_MS)) rateBuckets.delete(key);
    }
  }
}
