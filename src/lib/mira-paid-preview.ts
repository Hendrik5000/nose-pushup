/** Client-only guard for showing an explicit paid API confirmation preview.
 * Never authorizes a provider call; the server must independently check and atomically
 * consume an authentic quote and its bound encrypted credential. No real capability
 * is available today. The live catalogue supplies no quote, callback or paid key.
 */
export type PaidPreviewProvider = "openai" | "anthropic";
export type PaidPreviewRequest = {
  provider: PaidPreviewProvider;
  model: string;
  prompt: string;
  maxOutputTokens: number;
  maximumUsdMicros: number;
};
export type PaidPreviewScope = {
  accountId: string;
  ownerEpoch: number;
};
export type PaidPreviewBundle = {
  /** Exact ephemeral client snapshot taken when requesting the server quote. */
  snapshot: PaidPreviewRequest & PaidPreviewScope;
  /** Future authenticated server response. Not assembled from model-list information. */
  quote: {
    status: "issued";
    id: string;
    accountId: string;
    provider: PaidPreviewProvider;
    model: string;
    currency: "USD";
    maximumUsdMicros: number;
    maxInputTokens: number;
    maxOutputTokens: number;
    expiresAt: number;
    tariffRevision: string;
    source: string;
    credentialVersion: string;
  };
  /** Separate server-confirmed active, account-owned encrypted key. No key contents. */
  credential: {
    status: "active-own-encrypted";
    accountId: string;
    provider: PaidPreviewProvider;
    credentialVersion: string;
  };
};
export type PaidPreviewApproval = {
  quoteId: string;
  accountId: string;
  ownerEpoch: number;
  request: PaidPreviewRequest;
  quotedUsdMicros: number;
  expiresAt: number;
};
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const MODEL_ID = /^[a-zA-Z0-9._-]{1,120}$/;
const VERSION = /^[\w.-]{16,100}$/;
const bounded = (value: unknown, limit: number): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= limit;

function officialSource(provider: PaidPreviewProvider, source: string) {
  try {
    const url = new URL(source);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      (provider === "openai"
        ? url.origin === "https://developers.openai.com" && url.pathname.startsWith("/api/docs/")
        : url.origin === "https://platform.claude.com" && url.pathname.startsWith("/docs/"))
    );
  } catch {
    return false;
  }
}

/** UI may display confirmation only for the exact current text, provider, model,
 * account epoch, quote bound and credential generation. Any uncertainty stays disabled.
 */
export function paidPreviewApproval(
  scope: PaidPreviewScope | null,
  currentRequest: PaidPreviewRequest | null,
  bundle: PaidPreviewBundle | null,
  hasConfirmHandler: boolean,
  now = Date.now(),
): PaidPreviewApproval | null {
  try {
    if (!scope || !currentRequest || !bundle || !hasConfirmHandler) return null;
    const { snapshot, quote, credential } = bundle;
    if (
      typeof scope.accountId !== "string" ||
      !UUID.test(scope.accountId) ||
      !Number.isSafeInteger(scope.ownerEpoch) ||
      scope.ownerEpoch < 0 ||
      !Number.isSafeInteger(now) ||
      snapshot.accountId !== scope.accountId ||
      snapshot.ownerEpoch !== scope.ownerEpoch ||
      snapshot.provider !== currentRequest.provider ||
      snapshot.model !== currentRequest.model ||
      snapshot.prompt !== currentRequest.prompt ||
      snapshot.maxOutputTokens !== currentRequest.maxOutputTokens ||
      snapshot.maximumUsdMicros !== currentRequest.maximumUsdMicros ||
      Object.keys(currentRequest).length !== 5 ||
      Object.keys(currentRequest).some(
        (key) =>
          !["provider", "model", "prompt", "maxOutputTokens", "maximumUsdMicros"].includes(key),
      ) ||
      (currentRequest.provider !== "openai" && currentRequest.provider !== "anthropic") ||
      typeof currentRequest.model !== "string" ||
      !MODEL_ID.test(currentRequest.model) ||
      typeof currentRequest.prompt !== "string" ||
      !currentRequest.prompt.trim() ||
      currentRequest.prompt.length > 4000 ||
      new TextEncoder().encode(currentRequest.prompt).byteLength > 4000 ||
      !bounded(currentRequest.maxOutputTokens, 1024) ||
      !bounded(currentRequest.maximumUsdMicros, 2_000_000) ||
      quote.status !== "issued" ||
      typeof quote.id !== "string" ||
      !UUID.test(quote.id) ||
      quote.accountId !== scope.accountId ||
      quote.provider !== currentRequest.provider ||
      quote.model !== currentRequest.model ||
      quote.currency !== "USD" ||
      !bounded(quote.maximumUsdMicros, currentRequest.maximumUsdMicros) ||
      !bounded(quote.maxInputTokens, 2_000_000) ||
      quote.maxOutputTokens !== currentRequest.maxOutputTokens ||
      !Number.isSafeInteger(quote.expiresAt) ||
      quote.expiresAt <= now ||
      quote.expiresAt > now + 120_000 ||
      typeof quote.tariffRevision !== "string" ||
      !MODEL_ID.test(quote.tariffRevision) ||
      typeof quote.source !== "string" ||
      !officialSource(quote.provider, quote.source) ||
      typeof quote.credentialVersion !== "string" ||
      !VERSION.test(quote.credentialVersion) ||
      credential.status !== "active-own-encrypted" ||
      credential.accountId !== scope.accountId ||
      credential.provider !== quote.provider ||
      credential.credentialVersion !== quote.credentialVersion
    )
      return null;
    return {
      quoteId: quote.id,
      accountId: scope.accountId,
      ownerEpoch: scope.ownerEpoch,
      request: {
        provider: currentRequest.provider,
        model: currentRequest.model,
        prompt: currentRequest.prompt,
        maxOutputTokens: currentRequest.maxOutputTokens,
        maximumUsdMicros: currentRequest.maximumUsdMicros,
      },
      quotedUsdMicros: quote.maximumUsdMicros,
      expiresAt: quote.expiresAt,
    };
  } catch {
    return null;
  }
}

/** Show exact decimal USD ceiling without rounding it down or pretending to know the invoice. */
export function formatPaidPreviewUsd(micros: number): string {
  if (!bounded(micros, 2_000_000)) return "Unbekannt";
  const whole = Math.floor(micros / 1_000_000);
  const fraction = String(micros % 1_000_000)
    .padStart(6, "0")
    .replace(/0+$/, "")
    .padEnd(2, "0");
  return `${whole},${fraction} USD`;
}
