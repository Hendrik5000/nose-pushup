/**
 * Kleiner TTL-Lese-Cache ffür Startseiten-Daten, die von mehreren Hooks gelesen
 * werden (Profile, Tagesstatistik): Dedupliziert parallele Anfragen beim Start und
 * kurzzeitige Wiederholungen. NUR ffür unkritische Lesezugriffe ohne personenbezogene
 * Erlöschungspflicht in dieser kurzen Zeitspanne; die Kurzwiedergabe passiert
 * ausschließlich im Speicher des Ger\u00e4ts.
 */

import { getAloOwnerEpoch } from "./alo-store";

export const HOME_DATA_CACHE_TTL_MS = 30_000;

type CacheEntry = { value: unknown; expiresAt: number };

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();
let epoch = getAloOwnerEpoch();

/** Nothing outlives the sign-in it was read for; answers still under way are dropped as well. */
function forgetOtherSignIns() {
  if (epoch === getAloOwnerEpoch()) return;
  epoch = getAloOwnerEpoch();
  cache.clear();
  inflight.clear();
}

export async function cachedRead<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  now: () => number = Date.now,
): Promise<T> {
  forgetOtherSignIns();
  const hit = cache.get(key);
  if (hit && hit.expiresAt > now()) return hit.value as T;
  const pending = inflight.get(key);
  if (pending) return pending as Promise<T>;
  const promise: Promise<T> = loader()
    .then((value) => {
      forgetOtherSignIns();
      // Dropped while it was under way: the answer may be older than the write.
      if (inflight.get(key) === promise) cache.set(key, { value, expiresAt: now() + ttlMs });
      return value;
    })
    .finally(() => {
      if (inflight.get(key) === promise) inflight.delete(key);
    });
  inflight.set(key, promise);
  return promise;
}

const forgetListeners = new Set<() => void>();

/** Drops stored values after a write, and lets open screens read them anew. */
export function forgetCachedReads(prefix: string) {
  for (const key of cache.keys()) if (key.startsWith(prefix)) cache.delete(key);
  for (const key of inflight.keys()) if (key.startsWith(prefix)) inflight.delete(key);
  for (const listener of [...forgetListeners]) listener();
}

/** Calls `listener` after stored values were dropped; returns how to stop that. */
export function onForgottenReads(listener: () => void): () => void {
  forgetListeners.add(listener);
  return () => void forgetListeners.delete(listener);
}

export function resetCachedReadsForTests() {
  cache.clear();
  inflight.clear();
  forgetListeners.clear();
}
