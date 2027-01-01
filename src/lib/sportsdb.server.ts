import { SPORTS_DB_BASE, sportsDbCollection, sportsDbRequest } from "./sportsdb-policy";

const MAX_BYTES = 1_048_576;
const MAX_PENDING = 4;
const MAX_CACHE = 64;
const RATE_WINDOW = 60_000;
// Best effort per server process, not a distributed/global provider quota.
const MAX_REQUESTS = 24;
const FRESH_MS = 60_000;
const FAILURE_MS = 5_000;
const TIMEOUT_MS = 7_000;
type Result = ReturnType<typeof sportsDbCollection>;

async function boundedJson(response: Response, controller: AbortController): Promise<unknown> {
  const size = Number(response.headers.get("content-length"));
  if (size > MAX_BYTES || !response.body) {
    controller.abort();
    return null;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) {
        controller.abort();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text);
  } finally {
    reader.releaseLock();
  }
}

/** Small bounded, process-local cache and coalescing for public results. No retry or paid fallback. */
export function createSportsDbReader(fetcher: typeof fetch = fetch, now = () => Date.now()) {
  const cache = new Map<string, { value: Result; expires: number }>();
  const pending = new Map<string, Promise<Result>>();
  let sent: number[] = [];
  let cooldown = 0;

  return async (raw: unknown): Promise<Result> => {
    const request = sportsDbRequest(raw);
    if (!request) return null;
    const { path, collection } = request;
    const time = now();
    const previous = cache.get(path);
    if (previous && previous.expires > time) return previous.value;
    const ongoing = pending.get(path);
    if (ongoing) return ongoing;
    sent = sent.filter((stamp) => time - stamp < RATE_WINDOW);
    if (time < cooldown || sent.length >= MAX_REQUESTS || pending.size >= MAX_PENDING) return null;
    sent.push(time);
    const task = (async (): Promise<Result> => {
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([
          (async () => {
            const response = await fetcher(SPORTS_DB_BASE + "/" + path, {
              signal: controller.signal,
              credentials: "omit",
              redirect: "error",
              headers: { Accept: "application/json" },
            });
            if (response.status === 429) cooldown = now() + RATE_WINDOW;
            if (!response.ok) return null;
            return sportsDbCollection(await boundedJson(response, controller), collection);
          })(),
          new Promise<null>((resolve) => {
            timer = setTimeout(() => {
              controller.abort();
              resolve(null);
            }, TIMEOUT_MS);
          }),
        ]);
      } catch {
        return null;
      } finally {
        if (timer !== undefined) clearTimeout(timer);
      }
    })();
    pending.set(path, task);
    try {
      const value = await task;
      cache.delete(path);
      cache.set(path, { value, expires: now() + (value ? FRESH_MS : FAILURE_MS) });
      while (cache.size > MAX_CACHE) {
        const first = cache.keys().next().value;
        if (first === undefined) break;
        cache.delete(first);
      }
      return value;
    } finally {
      pending.delete(path);
    }
  };
}

export const readSportsDb = createSportsDbReader();
