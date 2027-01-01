import { assertMiraAccountIdentity } from "./mira-account-identity";
import { assertPublicHttpUrl } from "./browser-agent.server";
import { normalizeNewsTopic, researchAloNews } from "./alo-news-research";
import { withMiraResponseDeadline } from "./mira-response-deadline";

export type NativeNewsResearchInput = {
  expectedUserId: string;
  topic: string;
  confirmedFreeResearch: true;
};

type Scope = { owner: string; sessionId: string };
type SearchHit = { title: string; url: string; snippet: string };
type FreeScopeProof = Scope & {
  model: "openrouter/free";
  credential: "shared-server-only";
  zeroChargeVerified: true;
  paidAddOnsDisabled: true;
};

export type NativeNewsResearchDependencies = {
  // Future production adapter must use exactly the verified independent-Supabase
  // bearer authentication implementation used by /native/mira.
  verify: (token: string) => Promise<{ userId: string; claims: unknown } | null>;
  checkRate: (owner: string) => void;
  // Must independently check the live active session and the shared key's actual
  // zero-charge configuration, not merely the free-router name or a browser flag.
  activeFreeScope: (scope: Scope) => Promise<FreeScopeProof | null>;
  // Only free, fixed-host search with actual returned links. Never take URL from client.
  search: (topic: string, signal: AbortSignal) => Promise<SearchHit[]>;
  // Only existing trusted-host allowlisted browser reader (no fallback to arbitrary host).
  read: (url: string, signal: AbortSignal) => Promise<string>;
  // Future implementation must reserve the shared OpenRouter Free allowance atomically
  // for this exact owner/session and make exactly one zero-charge text call; no Gemini,
  // user keys, paid plugins/tools, retries, model fallback or credentials in the response.
  composeFree: (
    prompt: string,
    scope: Scope,
    signal: AbortSignal,
  ) => Promise<{ reply: string; provider: string; model: string }>;
};

const MAX_BYTES = 2048;
const REQUEST_TIMEOUT_MS = 70_000;
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function json(status: number, body: object) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export function parseNativeNewsResearch(value: unknown): NativeNewsResearchInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (
    Object.keys(raw).length !== 3 ||
    Object.keys(raw).some(
      (key) => !["expectedUserId", "topic", "confirmedFreeResearch"].includes(key),
    ) ||
    typeof raw.expectedUserId !== "string" ||
    !UUID.test(raw.expectedUserId) ||
    typeof raw.topic !== "string" ||
    raw.confirmedFreeResearch !== true
  )
    return null;
  const topic = normalizeNewsTopic(raw.topic);
  return topic ? { expectedUserId: raw.expectedUserId, topic, confirmedFreeResearch: true } : null;
}

async function body(request: Request, signal: AbortSignal) {
  if (!request.body) return null;
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_BYTES)) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";
  try {
    for (;;) {
      signal.throwIfAborted();
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > MAX_BYTES) return null;
      text += decoder.decode(chunk.value, { stream: true });
    }
    text += decoder.decode();
    return parseNativeNewsResearch(JSON.parse(text));
  } catch {
    return null;
  } finally {
    void reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

/** Internal staged transport. There is deliberately no registered native route or
 * real dependency adapter: the shared provider's zero-charge defaults are not yet
 * independently verified. All current callers are synthetic tests.
 */
export async function nativeNewsResearchWith(
  request: Request,
  deps: NativeNewsResearchDependencies,
): Promise<Response> {
  if (request.method !== "POST") return json(405, { error: "POST erforderlich." });
  const type = request.headers.get("content-type") ?? "";
  if (type.split(";")[0].trim().toLowerCase() !== "application/json")
    return json(415, { error: "JSON erforderlich." });
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/)?.[1];
  if (!token || token.length > 16000) return json(401, { error: "Anmeldung erforderlich." });
  try {
    return await withMiraResponseDeadline(
      async (signal) => {
        signal.throwIfAborted();
        const verified = await deps.verify(token);
        signal.throwIfAborted();
        if (!verified) return json(401, { error: "Anmeldung erforderlich." });
        const input = await body(request, signal);
        signal.throwIfAborted();
        if (!input)
          return json(400, {
            error: "Öffentliches Thema und ausdrückliche Free-Anfrage erforderlich.",
          });
        let sessionId: string;
        try {
          sessionId = assertMiraAccountIdentity(
            input.expectedUserId,
            verified.userId,
            verified.claims,
          );
        } catch {
          return json(403, { error: "Alo-Konto nicht bestätigt." });
        }
        try {
          deps.checkRate(verified.userId);
        } catch {
          return json(429, { error: "Bitte kurz warten." });
        }
        const scope = Object.freeze({ owner: verified.userId, sessionId });
        let invalidated = false;
        const check = async () => {
          signal.throwIfAborted();
          if (invalidated) throw new Error("Free research not verified");
          try {
            const proof = await deps.activeFreeScope(scope);
            signal.throwIfAborted();
            if (
              !proof ||
              proof.owner !== scope.owner ||
              proof.sessionId !== scope.sessionId ||
              proof.model !== "openrouter/free" ||
              proof.credential !== "shared-server-only" ||
              proof.zeroChargeVerified !== true ||
              proof.paidAddOnsDisabled !== true
            )
              throw new Error("Free research not verified");
          } catch {
            // A transiently restored lease must never revive this old research run.
            invalidated = true;
            throw new Error("Free research not verified");
          }
        };
        let composed = false;
        await check();
        const article = await researchAloNews(input.topic, signal, {
          current: () => !signal.aborted && !invalidated,
          onStage: () => undefined,
          search: async (topic) => {
            await check();
            const hits = await deps.search(topic, signal);
            await check();
            return hits;
          },
          read: async (url) => {
            await check();
            // The common source pipeline already restricts eligible URLs. Apply the
            // existing backend's exact trusted-host SSRF policy as a second boundary.
            const safe = assertPublicHttpUrl(url);
            // Preserve source identity: never read a normalized or different link.
            if (safe.href !== url) return "";
            const page = await deps.read(safe.href, signal);
            await check();
            return page;
          },
          compose: async (prompt, innerSignal) => {
            if (composed) throw new Error("Free research was already attempted");
            await check();
            composed = true;
            const result = await deps.composeFree(prompt, scope, innerSignal);
            await check();
            if (result.provider !== "openrouter" || result.model !== "openrouter/free")
              throw new Error("Free research provider not verified");
            return result.reply;
          },
        });
        await check();
        // Keep only the validated source IDs and retrieved evidence returned by the
        // shared Web News parser. This does not independently verify every statement.
        return json(200, {
          kind: "mira-source-summary",
          article,
          notice:
            "KI-Zusammenfassung anhand der angegebenen Quellenauszüge. Aussagen und Aktualität sind nicht unabhängig verifiziert.",
        });
      },
      REQUEST_TIMEOUT_MS,
      "Native News research timed out",
      request.signal,
    );
  } catch {
    return json(503, { error: "Mira-Recherche oder bestätigter Free-Zugang nicht verfügbar." });
  }
}
