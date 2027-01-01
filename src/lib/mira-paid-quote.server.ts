import { assertMiraAccountIdentity } from "./mira-account-identity";

export const MIRA_PAID_QUOTE_TTL_MS = 120_000;
const MAX_PROMPT_BYTES = 4000;
const MAX_OUTPUT_TOKENS = 1024;
const MAX_COST_MICROS = 2_000_000; // USD 2.00; provider token charges only.
const MAX_TARIFF_AGE_MS = 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const MODEL_ID = /^[a-zA-Z0-9._-]{1,120}$/;
const DENIED = "Kostenpflichtige Mira-Anfrage nicht sicher freigegeben.";

export type PaidMiraProvider = "anthropic" | "openai";
export type PaidMiraRequest = {
  provider: PaidMiraProvider;
  model: string;
  prompt: string;
  maxOutputTokens: number;
  maximumUsdMicros: number;
};
export type PaidScope = { accountId: string; sessionId: string };

/** A reviewed server-owned conservative maximum, not a provider catalogue price.
 * maxInputTokens must be a documented hard upper bound for the complete actual request.
 * output ceiling must include billed reasoning tokens and fixed charges must include every
 * enabled capability. If these cannot be proven, that model must NOT enter the registry.
 */
export type ReviewedPaidTariff = {
  provider: PaidMiraProvider;
  model: string;
  revision: string;
  source: string;
  verifiedAt: number;
  expiresAt: number;
  maxInputTokens: number;
  maxOutputTokens: number;
  inputUsdMicrosPerMillion: number;
  outputUsdMicrosPerMillion: number;
  fixedUsdMicros: number;
};

export type PaidQuoteRecord = {
  scope: PaidScope;
  provider: PaidMiraProvider;
  model: string;
  envelopeDigest: string;
  tariffRevision: string;
  maximumUsdMicros: number;
  maxOutputTokens: number;
};
export type PaidQuote = {
  id: string;
  expiresAt: number;
  provider: PaidMiraProvider;
  model: string;
  currency: "USD";
  maximumUsdMicros: number;
  maxInputTokens: number;
  maxOutputTokens: number;
  source: string;
  tariffRevision: string;
};
export type PaidQuoteStore = {
  issue(record: PaidQuoteRecord): Promise<{ id: string; expiresAt: number }>;
  /** Must be atomic, single-use, session-checked, and fail closed. */
  consume(id: string, record: PaidQuoteRecord): Promise<boolean>;
};

export type PaidQuoteDependencies = {
  enabled: boolean;
  // Must read a separate affirmative paid opt-in bound to the verified account/session.
  optedIn(scope: PaidScope, provider: PaidMiraProvider): Promise<boolean>;
  tariffs: readonly ReviewedPaidTariff[];
  digestKey: string;
  store: PaidQuoteStore;
  now(): number;
};

const reject = (): never => {
  throw new Error(DENIED);
};
const positiveInteger = (value: unknown, limit: number): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= limit;

export function readPaidMiraRequest(input: unknown): PaidMiraRequest {
  if (!input || typeof input !== "object" || Array.isArray(input)) return reject();
  const raw = input as Record<string, unknown>;
  if (
    Object.keys(raw).length !== 5 ||
    Object.keys(raw).some(
      (key) =>
        !["provider", "model", "prompt", "maxOutputTokens", "maximumUsdMicros"].includes(key),
    )
  )
    return reject();
  if (raw.provider !== "anthropic" && raw.provider !== "openai") return reject();
  if (
    typeof raw.model !== "string" ||
    !MODEL_ID.test(raw.model) ||
    typeof raw.prompt !== "string" ||
    raw.prompt.length > MAX_PROMPT_BYTES ||
    !raw.prompt.trim() ||
    new TextEncoder().encode(raw.prompt).byteLength > MAX_PROMPT_BYTES ||
    !positiveInteger(raw.maxOutputTokens, MAX_OUTPUT_TOKENS) ||
    !positiveInteger(raw.maximumUsdMicros, MAX_COST_MICROS)
  )
    return reject();
  return {
    provider: raw.provider,
    model: raw.model,
    prompt: raw.prompt,
    maxOutputTokens: raw.maxOutputTokens,
    maximumUsdMicros: raw.maximumUsdMicros,
  };
}

/** Only use a scope derived from verified auth middleware. No browser claims are trusted. */
export function verifiedPaidScope(
  expectedUserId: unknown,
  verifiedUserId: string,
  claims: unknown,
): PaidScope {
  return {
    accountId: verifiedUserId,
    sessionId: assertMiraAccountIdentity(expectedUserId, verifiedUserId, claims),
  };
}

function validOfficialTariffSource(tariff: ReviewedPaidTariff) {
  try {
    const url = new URL(tariff.source);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      (tariff.provider === "anthropic"
        ? url.origin === "https://platform.claude.com" && url.pathname.startsWith("/docs/")
        : url.origin === "https://developers.openai.com" && url.pathname.startsWith("/api/docs/"))
    );
  } catch {
    return false;
  }
}

function reviewedTariff(request: PaidMiraRequest, deps: PaidQuoteDependencies): ReviewedPaidTariff {
  const tariffs = deps.tariffs.filter(
    (t) => t.provider === request.provider && t.model === request.model,
  );
  const tariff = tariffs.length === 1 ? tariffs[0] : undefined;
  const now = deps.now();
  if (
    !tariff ||
    !validOfficialTariffSource(tariff) ||
    typeof tariff.revision !== "string" ||
    !MODEL_ID.test(tariff.revision) ||
    !Number.isSafeInteger(tariff.verifiedAt) ||
    !Number.isSafeInteger(tariff.expiresAt) ||
    tariff.verifiedAt > now ||
    now - tariff.verifiedAt > MAX_TARIFF_AGE_MS ||
    tariff.expiresAt <= now + MIRA_PAID_QUOTE_TTL_MS ||
    tariff.expiresAt - tariff.verifiedAt > MAX_TARIFF_AGE_MS ||
    !positiveInteger(tariff.maxInputTokens, 2_000_000) ||
    !positiveInteger(tariff.maxOutputTokens, 2_000_000) ||
    request.maxOutputTokens > tariff.maxOutputTokens ||
    !positiveInteger(tariff.inputUsdMicrosPerMillion, 1_000_000_000) ||
    !positiveInteger(tariff.outputUsdMicrosPerMillion, 1_000_000_000) ||
    !Number.isSafeInteger(tariff.fixedUsdMicros) ||
    tariff.fixedUsdMicros < 0 ||
    tariff.fixedUsdMicros > MAX_COST_MICROS
  )
    return reject();
  return tariff;
}

function maximum(request: PaidMiraRequest, tariff: ReviewedPaidTariff): number {
  // Integer arithmetic always rounds upward; never allow floating point underquotes.
  const ceiling = (tokens: number, microPerMillion: number) =>
    (BigInt(tokens) * BigInt(microPerMillion) + 999_999n) / 1_000_000n;
  const amount =
    ceiling(tariff.maxInputTokens, tariff.inputUsdMicrosPerMillion) +
    ceiling(request.maxOutputTokens, tariff.outputUsdMicrosPerMillion) +
    BigInt(tariff.fixedUsdMicros);
  if (amount > BigInt(request.maximumUsdMicros) || amount > BigInt(MAX_COST_MICROS))
    return reject();
  return Number(amount);
}

async function digest(key: string, data: unknown): Promise<string> {
  if (!/^[0-9a-f]{64}$/i.test(key)) return reject();
  const secret = Uint8Array.from(key.match(/../g) ?? [], (byte) => Number.parseInt(byte, 16));
  const signingKey = await crypto.subtle.importKey(
    "raw",
    secret,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    signingKey,
    new TextEncoder().encode(JSON.stringify(data)),
  );
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

async function prepare(scope: PaidScope, input: unknown, deps: PaidQuoteDependencies) {
  if (!deps.enabled || !UUID.test(scope.accountId) || !UUID.test(scope.sessionId)) return reject();
  const request = readPaidMiraRequest(input);
  const tariff = reviewedTariff(request, deps);
  const maximumUsdMicros = maximum(request, tariff);
  if (!(await deps.optedIn(scope, request.provider))) return reject();
  const envelopeDigest = await digest(deps.digestKey, [
    "mira-paid-quote-v1",
    scope.accountId,
    scope.sessionId,
    request.provider,
    request.model,
    request.prompt,
    request.maxOutputTokens,
    request.maximumUsdMicros,
    tariff.revision,
    tariff.source,
    tariff.verifiedAt,
    tariff.expiresAt,
    tariff.maxInputTokens,
    tariff.maxOutputTokens,
    tariff.inputUsdMicrosPerMillion,
    tariff.outputUsdMicrosPerMillion,
    tariff.fixedUsdMicros,
    maximumUsdMicros,
  ]);
  const record: PaidQuoteRecord = {
    scope,
    provider: request.provider,
    model: request.model,
    envelopeDigest,
    tariffRevision: tariff.revision,
    maximumUsdMicros,
    maxOutputTokens: request.maxOutputTokens,
  };
  return { request, tariff, record };
}

/** Quote only; this function cannot spend anything or retrieve credentials. */
export async function issuePaidMiraQuote(
  scope: PaidScope,
  input: unknown,
  deps: PaidQuoteDependencies,
): Promise<PaidQuote> {
  const { tariff, record } = await prepare(scope, input, deps);
  const issued = await deps.store.issue(record);
  const now = deps.now();
  if (
    !UUID.test(issued.id) ||
    !Number.isSafeInteger(issued.expiresAt) ||
    issued.expiresAt <= now ||
    issued.expiresAt > now + MIRA_PAID_QUOTE_TTL_MS ||
    issued.expiresAt > tariff.expiresAt
  )
    return reject();
  return {
    id: issued.id,
    expiresAt: issued.expiresAt,
    provider: record.provider,
    model: record.model,
    currency: "USD",
    maximumUsdMicros: record.maximumUsdMicros,
    maxInputTokens: tariff.maxInputTokens,
    maxOutputTokens: record.maxOutputTokens,
    source: tariff.source,
    tariffRevision: tariff.revision,
  };
}

/** Internal future dispatcher boundary. Only an explicit confirmation of the exact quote
 * and request can consume a quote; no endpoint exposes this or treats it as an answer.
 * A caller may dispatch only once after this successful atomic claim, using precisely
 * the returned text and same bounded provider/model/limits. Never retry a consumed quote.
 */
export async function claimPaidMiraQuote(
  scope: PaidScope,
  input: unknown,
  quoteId: unknown,
  confirmed: unknown,
  deps: PaidQuoteDependencies,
): Promise<Readonly<PaidMiraRequest> & { readonly quotedUsdMicros: number }> {
  if (confirmed !== true || typeof quoteId !== "string" || !UUID.test(quoteId)) return reject();
  const { request, record } = await prepare(scope, input, deps);
  if (!(await deps.store.consume(quoteId, record))) return reject();
  return Object.freeze({ ...request, quotedUsdMicros: record.maximumUsdMicros });
}
