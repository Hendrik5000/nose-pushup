import { MIRA_ANSWER_CUT_OFF } from "@/lib/mira-failure";

/** Never follow a provider redirect: it could forward BYOK credentials or private input.
 * `error` is not implemented by the deployed worker fetch runtime; inspect manual responses.
 */
export async function fetchAiProvider(
  input: string,
  init: RequestInit,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  let response: Response;
  try {
    response = await fetcher(input, { ...init, redirect: "manual" });
  } catch {
    throw new Error(
      init.signal?.aborted
        ? "Die Anfrage an den KI-Anbieter wurde abgebrochen."
        : "Der KI-Anbieter konnte über das Netzwerk nicht erreicht werden. Bitte versuche es erneut.",
    );
  }
  if ((response.status >= 300 && response.status < 400) || response.type === "opaqueredirect") {
    try {
      await response.body?.cancel();
    } catch {
      // A failure while discarding the body must not expose redirect details.
    }
    throw new Error(
      "KI-Anbieter hat eine Weiterleitung zurückgegeben. Aus Sicherheitsgründen wurde sie nicht verfolgt. Bitte die Anbieter-URL prüfen.",
    );
  }
  return response;
}

/** Never expose parser errors or provider body fragments to callers. */
export async function readOpenRouterReply(
  response: Response,
  { complete = false }: { complete?: boolean } = {},
): Promise<string> {
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new Error("OpenRouter hat keine lesbare Antwort geliefert. Bitte versuche es erneut.");
  }
  const choices = data && typeof data === "object" ? (data as { choices?: unknown }).choices : null;
  const first = Array.isArray(choices) ? choices[0] : null;
  if (
    complete &&
    first &&
    typeof first === "object" &&
    (first as { finish_reason?: unknown }).finish_reason === "length"
  )
    throw new Error(MIRA_ANSWER_CUT_OFF);
  const message =
    first && typeof first === "object" ? (first as { message?: unknown }).message : null;
  const content =
    message && typeof message === "object" ? (message as { content?: unknown }).content : null;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error(
      "OpenRouter hat keine verwendbare Antwort geliefert. Bitte versuche es erneut.",
    );
  }
  return content.trim();
}
