import { ServerUnreachable } from "@/lib/failure-text";

/** Set on every answer of Alo's own server functions, their errors included. */
const OWN_ANSWER = ["x-tss-serialized", "x-tss-raw"];

/** "Not found" is the one failed answer the router understands without that mark. */
async function isRouterNotFound(response: Response) {
  if (response.status !== 404) return false;
  const body: unknown = await response
    .clone()
    .json()
    .catch(() => null);
  return (body as { isNotFound?: unknown } | null)?.isNotFound === true;
}

/**
 * Fetches a server function. Without this, the error page of a crashed server would reach the
 * screen as a message, and its JSON form would even count as a successful answer.
 */
export async function fetchServerFn(input: RequestInfo | URL, init?: RequestInit) {
  let response: Response;
  try {
    response = await fetch(input, init);
  } catch (error) {
    if (init?.signal?.aborted) throw error;
    throw new ServerUnreachable(error);
  }
  if (response.ok || OWN_ANSWER.some((name) => response.headers.has(name))) return response;
  if (await isRouterNotFound(response)) return response;
  throw new ServerUnreachable(`HTTP ${response.status}`);
}
