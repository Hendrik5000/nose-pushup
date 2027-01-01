import assert from "node:assert/strict";
import test from "node:test";
import {
  issuePaidMiraQuote,
  MIRA_PAID_QUOTE_TTL_MS,
  type PaidQuoteDependencies,
  type PaidQuoteRecord,
} from "../src/lib/mira-paid-quote.server";
import {
  dispatchStagedPaidMiraRequest,
  REVIEWED_PAID_DISPATCH_PROFILES,
  type AtomicPaidCredentialLease,
  type StagedPaidDispatchDependencies,
} from "../src/lib/mira-paid-dispatch.server";

const accountId = "11111111-2222-4333-8444-555555555555";
const sessionId = "11111111-2222-4333-8444-666666666666";
const scope = { accountId, sessionId };
const id = "33333333-2222-4333-8444-555555555555";
const privateKey = "SYNTHETIC_TEST_KEY_DO_NOT_USE";
const now = 1_800_000_000_000;

function fixture(provider: "anthropic" | "openai" = "anthropic") {
  let quote: PaidQuoteRecord | undefined;
  let consumed = false;
  let currentVersion = "synthetic-credential-version-1";
  let active = true;
  let optIn = true;
  let claims = 0;
  let time = now;
  const calls: { url: string; init?: RequestInit }[] = [];
  const request = {
    provider,
    model: "synthetic-model",
    prompt: "Exact synthetic text",
    maxOutputTokens: 512,
    maximumUsdMicros: 10_000,
  };
  const tarif = {
    provider,
    model: request.model,
    revision: "synthetic-v1",
    source:
      provider === "anthropic"
        ? "https://platform.claude.com/docs/en/about-claude/pricing"
        : "https://developers.openai.com/api/docs/pricing",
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
    optedIn: async () => optIn,
    tariffs: [tarif],
    digestKey: "11".repeat(32),
    now: () => time,
    store: {
      async issue(record) {
        quote = structuredClone(record);
        return { id, expiresAt: now + MIRA_PAID_QUOTE_TTL_MS };
      },
      async consume() {
        throw new Error("Old non-atomic consume must never be called");
      },
    },
  };
  function goodResponse() {
    return provider === "anthropic"
      ? {
          model: request.model,
          stop_reason: "end_turn",
          content: [{ type: "text", text: "Synthetic answer" }],
          usage: {
            input_tokens: 40,
            output_tokens: 11,
            service_tier: "standard",
            speed: "standard",
            output_tokens_details: { thinking_tokens: 0 },
            cache_creation_input_tokens: 0,
            cache_read_input_tokens: 0,
          },
        }
      : {
          model: request.model,
          status: "completed",
          service_tier: "default",
          output: [
            {
              type: "message",
              status: "completed",
              role: "assistant",
              content: [{ type: "output_text", text: "Synthetic answer" }],
            },
          ],
          usage: {
            input_tokens: 40,
            output_tokens: 11,
            output_tokens_details: { reasoning_tokens: 0 },
          },
        };
  }
  let leasePatch: Partial<AtomicPaidCredentialLease> = {};
  let responder = async (): Promise<Response> => Response.json(goodResponse());
  const dispatchDeps: StagedPaidDispatchDependencies = {
    quote: deps,
    profiles: [
      {
        provider,
        model: request.model,
        tariffRevision: tarif.revision,
        requestMode: "single-standard-text-no-reasoning",
        hardChargeBoundVerified: true,
      },
    ],
    async consumeQuoteAndReadCredential(quoteId, record) {
      claims++;
      // Atomic fixture: no await between compare-and-consume; this is not production Vault.
      if (
        quoteId !== id ||
        !active ||
        !optIn ||
        !quote ||
        consumed ||
        time >= now + MIRA_PAID_QUOTE_TTL_MS ||
        currentVersion !== "synthetic-credential-version-1" ||
        JSON.stringify(quote) !== JSON.stringify(record)
      )
        return null;
      consumed = true;
      return {
        scope: record.scope,
        provider: record.provider,
        model: record.model,
        quoteId,
        envelopeDigest: record.envelopeDigest,
        credentialVersion: currentVersion,
        quotedUsdMicros: record.maximumUsdMicros,
        key: privateKey,
        ...leasePatch,
      };
    },
    fetcher: async (url, init) => {
      calls.push({ url: String(url), init });
      return responder();
    },
  };
  return {
    request,
    deps,
    dispatchDeps,
    calls,
    goodResponse,
    issue: () => issuePaidMiraQuote(scope, request, deps),
    dispatch: () => dispatchStagedPaidMiraRequest(scope, request, id, true, dispatchDeps),
    claims: () => claims,
    rotate: () => {
      currentVersion = "synthetic-credential-version-2";
    },
    revoke: () => {
      active = false;
    },
    disable: () => {
      optIn = false;
    },
    expire: () => {
      time = now + MIRA_PAID_QUOTE_TTL_MS;
    },
    setLease: (patch: Partial<AtomicPaidCredentialLease>) => {
      leasePatch = patch;
    },
    respond: (next: () => Promise<Response>) => {
      responder = next;
    },
  };
}

test("unapproved, unknown or changed model/tariff and non-text payload are blocked before claim or network", async () => {
  const f = fixture();
  await f.issue();
  const run = (input: unknown, confirmed: unknown, deps = f.dispatchDeps) =>
    dispatchStagedPaidMiraRequest(scope, input, id, confirmed, deps);
  assert.equal((await run(f.request, false)).status, "blocked");
  assert.equal((await run(f.request, "true")).status, "blocked");
  assert.equal(
    (await run(f.request, true, { ...f.dispatchDeps, profiles: REVIEWED_PAID_DISPATCH_PROFILES }))
      .status,
    "blocked",
  );
  assert.equal((await run({ ...f.request, model: "unknown" }, true)).status, "blocked");
  assert.equal((await run({ ...f.request, tools: ["web"] }, true)).status, "blocked");
  assert.equal((await run({ ...f.request, maximumUsdMicros: 1 }, true)).status, "blocked");
  assert.equal(
    (await run(f.request, true, { ...f.dispatchDeps, quote: { ...f.deps, enabled: false } }))
      .status,
    "blocked",
  );
  assert.equal(
    (
      await run(f.request, true, {
        ...f.dispatchDeps,
        profiles: [{ ...f.dispatchDeps.profiles[0], tariffRevision: "wrong" }],
      })
    ).status,
    "blocked",
  );
  assert.equal(f.claims(), 0);
  assert.equal(f.calls.length, 0);
});

test("wrong exact request/owner/session, rotated credential, revoked session or opt-in, expiry never sends", async () => {
  for (const change of [
    "prompt",
    "owner",
    "session",
    "rotate",
    "revoke",
    "disable",
    "expire",
    "tariff",
    "quote",
  ] as const) {
    const f = fixture();
    await f.issue();
    if (change === "rotate") f.rotate();
    if (change === "revoke") f.revoke();
    if (change === "disable") f.disable();
    if (change === "expire") f.expire();
    const result = await dispatchStagedPaidMiraRequest(
      change === "owner"
        ? { ...scope, accountId: id }
        : change === "session"
          ? { ...scope, sessionId: id }
          : scope,
      change === "prompt" ? { ...f.request, prompt: "new text" } : f.request,
      change === "quote" ? accountId : id,
      true,
      change === "tariff"
        ? {
            ...f.dispatchDeps,
            quote: { ...f.deps, tariffs: [{ ...f.deps.tariffs[0], fixedUsdMicros: 8 }] },
          }
        : f.dispatchDeps,
    );
    assert.equal(result.status, "blocked");
    assert.equal(f.calls.length, 0);
  }
});

test("lease must match owner, session, model, quote, digest, cap and private credential before dispatch", async () => {
  for (const patch of [
    { scope: { ...scope, accountId: id } },
    { scope: { ...scope, sessionId: id } },
    { provider: "openai" as const },
    { model: "wrong" },
    { quoteId: accountId },
    { envelopeDigest: "a".repeat(64) },
    { quotedUsdMicros: 1 },
    { credentialVersion: "" },
    { key: "short" },
    { key: "SYNTHETIC\r\nINVALID" },
  ]) {
    const f = fixture();
    await f.issue();
    f.setLease(patch);
    assert.equal((await f.dispatch()).status, "blocked");
    assert.equal(f.calls.length, 0);
  }
});

for (const provider of ["anthropic", "openai"] as const) {
  test(
    provider + " does one exact fixed-host POST only after atomic quote claim, no replay",
    async () => {
      const f = fixture(provider);
      const quote = await f.issue();
      const results = await Promise.all(Array.from({ length: 5 }, () => f.dispatch()));
      assert.equal(results.filter((result) => result.status === "answer").length, 1);
      assert.equal(f.calls.length, 1);
      const call = f.calls[0];
      assert.equal(
        call.url,
        provider === "anthropic"
          ? "https://api.anthropic.com/v1/messages"
          : "https://api.openai.com/v1/responses",
      );
      assert.equal(call.init?.method, "POST");
      assert.equal(call.init?.redirect, "manual");
      assert.equal(
        new Headers(call.init?.headers).get(
          provider === "anthropic" ? "x-api-key" : "authorization",
        ),
        provider === "anthropic" ? privateKey : "Bearer " + privateKey,
      );
      const body = JSON.parse(String(call.init?.body));
      assert(!JSON.stringify(body).includes(privateKey));
      assert.equal(body.model, f.request.model);
      assert.deepEqual(body.tools, []);
      if (provider === "anthropic") {
        assert.deepEqual(body.messages, [{ role: "user", content: f.request.prompt }]);
        assert.equal(body.max_tokens, f.request.maxOutputTokens);
        assert.deepEqual(body.thinking, { type: "disabled" });
        assert.equal(body.service_tier, "standard_only");
        assert.equal(body.speed, "standard");
      } else {
        assert.equal(body.input, f.request.prompt);
        assert.equal(body.max_output_tokens, f.request.maxOutputTokens);
        assert.equal(body.store, false);
        assert.equal(body.service_tier, "default");
        assert.equal(body.truncation, "disabled");
      }
      const answer = results.find((result) => result.status === "answer");
      assert.deepEqual(answer, {
        status: "answer",
        reply: "Synthetic answer",
        usage: { inputTokens: 40, outputTokens: 11 },
        quotedUsdMicros: quote.maximumUsdMicros,
        accounting: "provider-usage-only-actual-bill-unverified",
      });
      assert.equal((await f.dispatch()).status, "blocked");
      assert.equal(f.calls.length, 1);
    },
  );
}

test("attempted response errors, redirects, oversized or nonverified usage never retry and never leak key/error", async () => {
  for (const responder of [
    () => new Response(privateKey, { status: 301, headers: { location: "https://wrong.example" } }),
    () => new Response(privateKey, { status: 429 }),
    () => new Response(privateKey.repeat(4000)),
    () => {
      throw new Error(privateKey);
    },
    () =>
      Response.json({
        model: "synthetic-model",
        stop_reason: "end_turn",
        content: [{ type: "text", text: privateKey }],
        usage: {
          input_tokens: 1,
          output_tokens: 1,
          service_tier: "standard",
          speed: "standard",
          output_tokens_details: { thinking_tokens: 0 },
        },
      }),
    () =>
      Response.json({
        model: "synthetic-model",
        stop_reason: "end_turn",
        content: [{ type: "thinking", text: privateKey }],
        usage: {
          input_tokens: 1,
          output_tokens: 1,
          service_tier: "standard",
          speed: "standard",
          output_tokens_details: { thinking_tokens: 0 },
        },
      }),
    () =>
      Response.json({
        model: "synthetic-model",
        stop_reason: "end_turn",
        content: [{ type: "text", text: "text" }],
        usage: {
          input_tokens: 1001,
          output_tokens: 1,
          service_tier: "standard",
          speed: "standard",
          output_tokens_details: { thinking_tokens: 0 },
        },
      }),
  ]) {
    const f = fixture();
    await f.issue();
    f.respond(async () => responder());
    const result = await f.dispatch();
    assert.equal(result.status, "attempted-unverified");
    assert(!JSON.stringify(result).includes(privateKey));
    assert.equal((await f.dispatch()).status, "blocked");
    assert.equal(f.calls.length, 1);
  }
});

test("OpenAI reasoning, tool items and alternate tier are unverified even if nominal usage fits", async () => {
  for (const update of [
    { service_tier: "priority" },
    { output: [{ type: "reasoning", summary: [] }] },
    {
      usage: { input_tokens: 1, output_tokens: 1, output_tokens_details: { reasoning_tokens: 1 } },
    },
  ]) {
    const f = fixture("openai");
    await f.issue();
    f.respond(async () => Response.json({ ...f.goodResponse(), ...update }));
    assert.equal((await f.dispatch()).status, "attempted-unverified");
    assert.equal(f.calls.length, 1);
  }
});
