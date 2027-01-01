import {
  claimPaidMiraQuote,
  readPaidMiraRequest,
  type PaidMiraProvider,
  type PaidQuoteDependencies,
  type PaidQuoteRecord,
  type PaidScope,
  type ReviewedPaidTariff,
} from "./mira-paid-quote.server";
import { withMiraResponseDeadline } from "./mira-response-deadline";

/** A server-owned profile needs both a current reviewed tariff and independently verified
 * request semantics: exactly one stateless, standard-tier text call, no tools or reasoning;
 * all billable tokens/charges covered by the quote. Model listings are NOT such proof.
 */
export type ReviewedPaidDispatchProfile = {
  provider: PaidMiraProvider;
  model: string;
  tariffRevision: string;
  requestMode: "single-standard-text-no-reasoning";
  hardChargeBoundVerified: true;
};

// Never populate from a browser request or an upstream model list. No real model is enabled.
export const REVIEWED_PAID_DISPATCH_PROFILES: readonly ReviewedPaidDispatchProfile[] =
  Object.freeze([]);

export type AtomicPaidCredentialLease = {
  scope: PaidScope;
  provider: PaidMiraProvider;
  model: string;
  quoteId: string;
  envelopeDigest: string;
  // Must match the immutable, owner-only credential version recorded when issuing the quote.
  credentialVersion: string;
  quotedUsdMicros: number;
  key: string;
};
export type StagedPaidDispatchDependencies = {
  quote: PaidQuoteDependencies;
  profiles: readonly ReviewedPaidDispatchProfile[];
  /** A future audited service-role RPC must:
   * check the exact quote row, owner, active session, paid opt-in, tariff revision,
   * and the current active private key version bound at quote issuance; consume and
   * read that exact key in the same transaction. No generic Vault read afterwards.
   * The current #1059 quote store DOES NOT implement this interface; no production
   * adapter is supplied. The only caller in this candidate is a synthetic fixture.
   */
  consumeQuoteAndReadCredential(
    quoteId: string,
    record: PaidQuoteRecord,
  ): Promise<AtomicPaidCredentialLease | null>;
  // Explicit mock transport, with no default global fetch.
  fetcher: typeof fetch;
};

export type PaidDispatchResult =
  | { status: "blocked"; message: string }
  | { status: "attempted-unverified"; message: string; quotedUsdMicros: number }
  | {
      status: "answer";
      reply: string;
      usage: { inputTokens: number; outputTokens: number };
      quotedUsdMicros: number;
      accounting: "provider-usage-only-actual-bill-unverified";
    };
type Dict = Record<string, unknown>;
const object = (value: unknown): Dict =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Dict) : {};
const blocked = (): PaidDispatchResult => ({
  status: "blocked",
  message:
    "Kostenfreigabe, Tarif oder eigener Schlüssel konnte nicht bestätigt werden. Keine KI-Anfrage gesendet.",
});
const attempted = (quotedUsdMicros: number): PaidDispatchResult => ({
  status: "attempted-unverified",
  message:
    "Eine Anfrage wurde versucht. Antwort oder Abrechnung konnte nicht sicher bestätigt werden. Keine automatische Wiederholung.",
  quotedUsdMicros,
});
const isCount = (value: unknown, maximum: number): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= maximum;
const isCredential = (value: unknown): value is string =>
  typeof value === "string" && /^[\x21-\x7e]{16,500}$/.test(value);
const version = /^[\w.-]{16,100}$/;
const MAX_BODY_BYTES = 64 * 1024;

async function boundedResponse(response: Response, signal: AbortSignal): Promise<Dict> {
  if (
    !response.ok ||
    response.redirected ||
    response.type === "opaqueredirect" ||
    Number(response.headers.get("content-length")) > MAX_BODY_BYTES ||
    !response.body
  ) {
    void response.body?.cancel().catch(() => undefined);
    throw new Error("Unverified provider response");
  }
  const reader = response.body.getReader();
  let bytes = 0;
  let json = "";
  const decoder = new TextDecoder();
  try {
    for (;;) {
      if (signal.aborted) throw new Error("Unverified provider response");
      const next = await reader.read();
      if (next.done) break;
      bytes += next.value.byteLength;
      if (bytes > MAX_BODY_BYTES) throw new Error("Unverified provider response");
      json += decoder.decode(next.value, { stream: true });
    }
    return object(JSON.parse(json + decoder.decode()));
  } finally {
    void reader.cancel().catch(() => undefined);
  }
}

function parseText(
  provider: PaidMiraProvider,
  model: string,
  data: Dict,
  tariff: ReviewedPaidTariff,
  maxOutputTokens: number,
  key: string,
): { reply: string; usage: { inputTokens: number; outputTokens: number } } | null {
  const usage = object(data.usage);
  const inputTokens = usage.input_tokens;
  const outputTokens = usage.output_tokens;
  if (
    data.model !== model ||
    !isCount(inputTokens, tariff.maxInputTokens) ||
    !isCount(outputTokens, maxOutputTokens)
  )
    return null;
  let text: unknown[];
  if (provider === "openai") {
    const details = object(usage.output_tokens_details);
    if (
      data.status !== "completed" ||
      data.service_tier !== "default" ||
      details.reasoning_tokens !== 0 ||
      !Array.isArray(data.output)
    )
      return null;
    const blocks: unknown[] = [];
    for (const message of data.output) {
      const row = object(message);
      if (
        row.type !== "message" ||
        row.role !== "assistant" ||
        row.status !== "completed" ||
        !Array.isArray(row.content)
      )
        return null;
      for (const block of row.content) {
        const part = object(block);
        if (part.type !== "output_text") return null;
        blocks.push(part.text);
      }
    }
    text = blocks;
  } else {
    // Cache writes, tool calls, speed tiers and hidden thinking cannot enter this profile.
    if (
      data.stop_reason !== "end_turn" ||
      usage.service_tier !== "standard" ||
      usage.speed !== "standard" ||
      object(usage.output_tokens_details).thinking_tokens !== 0 ||
      Object.values(object(usage.server_tool_use)).some((count) => count !== 0) ||
      (usage.cache_creation_input_tokens !== undefined &&
        usage.cache_creation_input_tokens !== 0) ||
      (usage.cache_read_input_tokens !== undefined && usage.cache_read_input_tokens !== 0) ||
      !Array.isArray(data.content)
    )
      return null;
    text = data.content.map((block) => {
      const part = object(block);
      return part.type === "text" ? part.text : null;
    });
  }
  if (!text.length || text.some((part) => typeof part !== "string")) return null;
  const reply = (text as string[]).join("\n").trim();
  if (!reply || reply.length > MAX_BODY_BYTES || reply.replace(/\s+/g, "").includes(key))
    return null;
  return { reply, usage: { inputTokens, outputTokens } };
}

/** Internal staged dispatcher; no public endpoint, no real Vault reader, no real model profile.
 * The quote is consumed inside the atomic credential lease, not in a second independent call.
 * A transport attempt is never repeated, even if timeout/billing is ambiguous.
 */
export async function dispatchStagedPaidMiraRequest(
  verifiedScope: PaidScope,
  input: unknown,
  quoteId: string,
  confirmed: unknown,
  dependencies: StagedPaidDispatchDependencies,
): Promise<PaidDispatchResult> {
  let claimed: Awaited<ReturnType<typeof claimPaidMiraQuote>>;
  let tariff: ReviewedPaidTariff;
  const leaseRef: { value: AtomicPaidCredentialLease | null } = { value: null };
  try {
    if (confirmed !== true || !dependencies.quote.enabled) return blocked();
    const scope = Object.freeze({ ...verifiedScope });
    const request = readPaidMiraRequest(input);
    const tariffs = dependencies.quote.tariffs.filter(
      (row) => row.provider === request.provider && row.model === request.model,
    );
    if (tariffs.length !== 1) return blocked();
    tariff = Object.freeze({ ...tariffs[0] });
    const profiles = dependencies.profiles.filter(
      (row) =>
        row.provider === request.provider &&
        row.model === request.model &&
        row.tariffRevision === tariff.revision &&
        row.requestMode === "single-standard-text-no-reasoning" &&
        row.hardChargeBoundVerified === true,
    );
    if (profiles.length !== 1) return blocked();
    claimed = await claimPaidMiraQuote(scope, request, quoteId, confirmed, {
      ...dependencies.quote,
      tariffs: [tariff],
      store: {
        // This path cannot issue a quote; the ordinary quote store must never be consumed separately.
        issue: async () => {
          throw new Error("Dispatch cannot issue quotes");
        },
        consume: async (id, record) => {
          const lease = await dependencies.consumeQuoteAndReadCredential(id, record);
          if (
            !lease ||
            lease.scope.accountId !== scope.accountId ||
            lease.scope.sessionId !== scope.sessionId ||
            lease.scope.accountId !== record.scope.accountId ||
            lease.scope.sessionId !== record.scope.sessionId ||
            lease.provider !== record.provider ||
            lease.model !== record.model ||
            lease.quoteId !== id ||
            lease.envelopeDigest !== record.envelopeDigest ||
            lease.quotedUsdMicros !== record.maximumUsdMicros ||
            typeof lease.credentialVersion !== "string" ||
            !version.test(lease.credentialVersion) ||
            !isCredential(lease.key)
          )
            return false;
          leaseRef.value = Object.freeze({ ...lease });
          return true;
        },
      },
    });
  } catch {
    return blocked();
  }
  const lease = leaseRef.value;
  if (!lease) return blocked();
  const key = lease.key;
  const endpoint =
    claimed.provider === "openai"
      ? "https://api.openai.com/v1/responses"
      : "https://api.anthropic.com/v1/messages";
  const headers: HeadersInit =
    claimed.provider === "openai"
      ? { "content-type": "application/json", authorization: "Bearer " + key }
      : { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2026-10-21" };
  const body =
    claimed.provider === "openai"
      ? {
          model: claimed.model,
          input: claimed.prompt,
          max_output_tokens: claimed.maxOutputTokens,
          store: false,
          service_tier: "default",
          truncation: "disabled",
          tools: [],
        }
      : {
          model: claimed.model,
          max_tokens: claimed.maxOutputTokens,
          messages: [{ role: "user", content: claimed.prompt }],
          thinking: { type: "disabled" },
          service_tier: "standard_only",
          speed: "standard",
          tools: [],
          stream: false,
        };
  try {
    return await withMiraResponseDeadline(
      async (signal): Promise<PaidDispatchResult> => {
        if (signal.aborted) return attempted(claimed.quotedUsdMicros);
        const response = await dependencies.fetcher(endpoint, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
          redirect: "manual",
          signal,
        });
        const data = await boundedResponse(response, signal);
        const answer = parseText(
          claimed.provider,
          claimed.model,
          data,
          tariff,
          claimed.maxOutputTokens,
          key,
        );
        return answer
          ? {
              status: "answer",
              ...answer,
              quotedUsdMicros: claimed.quotedUsdMicros,
              accounting: "provider-usage-only-actual-bill-unverified",
            }
          : attempted(claimed.quotedUsdMicros);
      },
      30_000,
      "Unverified paid request",
    );
  } catch {
    return attempted(claimed.quotedUsdMicros);
  }
}
