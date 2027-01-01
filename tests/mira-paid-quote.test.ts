import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  issuePaidMiraQuote,
  claimPaidMiraQuote,
  MIRA_PAID_QUOTE_TTL_MS,
  readPaidMiraRequest,
  verifiedPaidScope,
  type PaidQuoteDependencies,
  type PaidQuoteRecord,
  type ReviewedPaidTariff,
} from "../src/lib/mira-paid-quote.server";

const accountId = "11111111-2222-4333-8444-555555555555";
const sessionId = "11111111-2222-4333-8444-666666666666";
const otherId = "22222222-2222-4333-8444-555555555555";
const quoteId = "33333333-2222-4333-8444-555555555555";
const scope = { accountId, sessionId };
const request = {
  provider: "anthropic" as const,
  model: "synthetic-claude",
  prompt: "Private synthetic prompt.",
  maxOutputTokens: 512,
  maximumUsdMicros: 10_000,
};

function setup() {
  let now = 1_800_000_000_000;
  let optedIn = true;
  let pending: { record: PaidQuoteRecord; expiresAt: number; consumed: boolean } | null = null;
  let claims = 0;
  let issued = 0;
  const tariff: ReviewedPaidTariff = {
    provider: "anthropic",
    model: "synthetic-claude",
    revision: "synthetic-price-v1",
    source: "https://platform.claude.com/docs/en/about-claude/pricing",
    verifiedAt: now - 60_000,
    expiresAt: now + 60 * 60 * 1000,
    maxInputTokens: 1000,
    maxOutputTokens: 1024,
    inputUsdMicrosPerMillion: 250_001,
    outputUsdMicrosPerMillion: 500_001,
    fixedUsdMicros: 7,
  };
  const deps: PaidQuoteDependencies = {
    enabled: true,
    optedIn: async () => optedIn,
    tariffs: [tariff],
    digestKey: "11".repeat(32),
    now: () => now,
    store: {
      async issue(record) {
        issued++;
        pending = {
          record: structuredClone(record),
          expiresAt: now + MIRA_PAID_QUOTE_TTL_MS,
          consumed: false,
        };
        return { id: quoteId, expiresAt: pending.expiresAt };
      },
      async consume(id, record) {
        claims++;
        if (
          id !== quoteId ||
          !pending ||
          pending.consumed ||
          now >= pending.expiresAt ||
          JSON.stringify(record) !== JSON.stringify(pending.record)
        )
          return false;
        // Atomic mock: compare and consume synchronously before returning to the async caller.
        pending.consumed = true;
        return true;
      },
    },
  };
  return {
    deps,
    tariff,
    getPending: () => pending,
    counts: () => ({ claims, issued }),
    setOptIn: (on: boolean) => {
      optedIn = on;
    },
    advance: (ms: number) => {
      now += ms;
    },
  };
}

test("paid input is explicit, text-only and strictly bounded; owner uses verified claims", () => {
  assert.deepEqual(readPaidMiraRequest(request), request);
  for (const invalid of [
    { ...request, provider: "google" },
    { ...request, provider: "openrouter" },
    { ...request, model: "https://evil" },
    { ...request, maximumUsdMicros: 2_000_001 },
    { ...request, maximumUsdMicros: 0.1 },
    { ...request, maxOutputTokens: 1025 },
    { ...request, maxOutputTokens: 1.5 },
    { ...request, prompt: "🧠".repeat(1001) },
    { ...request, prompt: " " },
    { ...request, apiKey: "SYNTHETIC" },
    { ...request, tools: ["web"] },
    { ...request, messages: [] },
  ])
    assert.throws(() => readPaidMiraRequest(invalid));
  assert.deepEqual(
    verifiedPaidScope(accountId, accountId, {
      sub: accountId,
      is_anonymous: false,
      session_id: sessionId,
    }),
    scope,
  );
  assert.throws(() =>
    verifiedPaidScope(otherId, accountId, {
      sub: accountId,
      is_anonymous: false,
      session_id: sessionId,
    }),
  );
  assert.throws(() =>
    verifiedPaidScope(accountId, accountId, {
      sub: accountId,
      is_anonymous: true,
      session_id: sessionId,
    }),
  );
  assert.throws(() =>
    verifiedPaidScope(accountId, accountId, {
      sub: otherId,
      is_anonymous: false,
      session_id: sessionId,
    }),
  );
});

test("unknown, stale, unverifiable, duplicate or unbounded tariffs, missing opt-in and disabled flags fail closed", async () => {
  for (const patch of [
    { enabled: false },
    { tariffs: [] },
    { digestKey: "" },
    { digestKey: "11".repeat(32) + "a" },
  ]) {
    const s = setup();
    await assert.rejects(issuePaidMiraQuote(scope, request, { ...s.deps, ...patch }));
    assert.deepEqual(s.counts(), { claims: 0, issued: 0 });
  }
  for (const patch of [
    { source: "https://evil.example/pricing" },
    { source: "https://platform.claude.com/docs/pricing?key=private" },
    { maxInputTokens: 0 },
    { maxOutputTokens: 256 },
    { inputUsdMicrosPerMillion: Infinity },
    { fixedUsdMicros: -1 },
    { inputUsdMicrosPerMillion: 999_999_999 },
    { verifiedAt: 0 },
  ]) {
    const s = setup();
    await assert.rejects(
      issuePaidMiraQuote(scope, request, { ...s.deps, tariffs: [{ ...s.tariff, ...patch }] }),
    );
    assert.deepEqual(s.counts(), { claims: 0, issued: 0 });
  }
  const s = setup();
  await assert.rejects(
    issuePaidMiraQuote(scope, request, { ...s.deps, tariffs: [s.tariff, s.tariff] }),
  );
  s.setOptIn(false);
  await assert.rejects(issuePaidMiraQuote(scope, request, s.deps));
  assert.deepEqual(s.counts(), { claims: 0, issued: 0 });
});

test("quote ceiling rounds both token components upward, binds all requested parameters and stores no prompt", async () => {
  const s = setup();
  const quote = await issuePaidMiraQuote(scope, request, s.deps);
  assert.equal(quote.currency, "USD");
  assert.equal(quote.maximumUsdMicros, 251 + 257 + 7);
  const record = s.getPending()?.record;
  assert.match(record?.envelopeDigest ?? "", /^[0-9a-f]{64}$/);
  assert.doesNotMatch(JSON.stringify(record), /Private synthetic prompt/);
  assert.doesNotMatch(JSON.stringify(quote), /Private synthetic prompt/);
  assert.deepEqual(s.counts(), { claims: 0, issued: 1 });
  await assert.rejects(issuePaidMiraQuote(scope, { ...request, maximumUsdMicros: 514 }, s.deps));
});

test("quote claim is explicit, binds owner, session, exact prompt, model, limit, tariff and budget; then only one concurrent claim wins", async () => {
  const s = setup();
  const quote = await issuePaidMiraQuote(scope, request, s.deps);
  await assert.rejects(claimPaidMiraQuote(scope, request, quote.id, "true", s.deps));
  assert.equal(s.counts().claims, 0);
  for (const [changedScope, changedRequest] of [
    [{ ...scope, accountId: otherId }, request],
    [{ ...scope, sessionId: otherId }, request],
    [scope, { ...request, prompt: "Different private text" }],
    [scope, { ...request, maximumUsdMicros: 9999 }],
    [scope, { ...request, maxOutputTokens: 511 }],
    [scope, { ...request, model: "different" }],
  ] as const)
    await assert.rejects(claimPaidMiraQuote(changedScope, changedRequest, quote.id, true, s.deps));
  await assert.rejects(
    claimPaidMiraQuote(scope, request, quote.id, true, {
      ...s.deps,
      tariffs: [{ ...s.tariff, inputUsdMicrosPerMillion: s.tariff.inputUsdMicrosPerMillion - 1 }],
    }),
  );
  s.setOptIn(false);
  await assert.rejects(claimPaidMiraQuote(scope, request, quote.id, true, s.deps));
  s.setOptIn(true);
  const results = await Promise.allSettled(
    Array.from({ length: 8 }, () => claimPaidMiraQuote(scope, request, quote.id, true, s.deps)),
  );
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  const success = results.find((result) => result.status === "fulfilled");
  assert.equal(success?.value.quotedUsdMicros, quote.maximumUsdMicros);
  assert(Object.isFrozen(success?.value));
  await assert.rejects(claimPaidMiraQuote(scope, request, quote.id, true, s.deps));
});

test("expired quote, changed revision or expiry and secret rotation require a new explicit quote", async () => {
  const s = setup();
  const quote = await issuePaidMiraQuote(scope, request, s.deps);
  await assert.rejects(
    claimPaidMiraQuote(scope, request, quote.id, true, { ...s.deps, digestKey: "22".repeat(32) }),
  );
  await assert.rejects(
    claimPaidMiraQuote(scope, request, quote.id, true, {
      ...s.deps,
      tariffs: [{ ...s.tariff, revision: "v2" }],
    }),
  );
  s.advance(MIRA_PAID_QUOTE_TTL_MS);
  await assert.rejects(claimPaidMiraQuote(scope, request, quote.id, true, s.deps));
});

test("staged migration keeps private tables and one-time atomic RPCs restricted; production adapter deliberately denies", () => {
  const sql = readFileSync("docs/security/supabase-cutover/mira-paid-quotes.sql", "utf8");
  assert.match(sql, /paid_quotes enable row level security/);
  assert.match(sql, /paid_provider_opt_ins enable row level security/);
  assert.match(
    sql,
    /revoke all on table alo_mira_keyring\.paid_quotes from public, anon, authenticated, service_role/i,
  );
  assert.match(sql, /update alo_mira_keyring\.paid_quotes q set consumed_at=claimed/);
  for (const condition of [
    "q.account_id=p_account",
    "q.session_id=p_session",
    "q.envelope_digest=p_envelope",
    "q.tariff_revision=p_tariff_revision",
    "q.expires_at>claimed",
    "q.consumed_at is null",
    "active_session(p_account,p_session)",
    "o.opted_in",
  ])
    assert(sql.includes(condition));
  assert.match(
    sql,
    /grant execute on function public\.mira_paid_quote_consume\([^)]*\)\s+to service_role/,
  );
  assert.doesNotMatch(sql, /grant .* to (public|anon|authenticated)/i);
  const adapter = readFileSync("src/lib/mira-paid-quote-store.server.ts", "utf8");
  assert.match(
    adapter,
    /REVIEWED_TARIFFS: readonly ReviewedPaidTariff\[\] = Object\.freeze\(\[\]\)/,
  );
  assert.match(adapter, /optedIn: async \(\) => false/);
  assert.match(adapter, /MIRA_PAID_BYOK_ENABLED === "true"/);
});
