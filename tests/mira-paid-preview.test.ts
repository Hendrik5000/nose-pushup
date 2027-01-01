import assert from "node:assert/strict";
import test from "node:test";
import {
  formatPaidPreviewUsd,
  paidPreviewApproval,
  type PaidPreviewBundle,
  type PaidPreviewRequest,
} from "../src/lib/mira-paid-preview";

const accountId = "11111111-2222-4333-8444-555555555555";
const quoteId = "33333333-2222-4333-8444-555555555555";
const scope = { accountId, ownerEpoch: 5 };
const now = 1_800_000_000_000;
const request: PaidPreviewRequest = {
  provider: "anthropic",
  model: "synthetic-model",
  prompt: "Exact synthetic text. ",
  maxOutputTokens: 512,
  maximumUsdMicros: 10_000,
};
const version = "synthetic-credential-version-1";
function ready(): PaidPreviewBundle {
  return {
    snapshot: { ...scope, ...request },
    quote: {
      status: "issued",
      id: quoteId,
      accountId,
      provider: request.provider,
      model: request.model,
      currency: "USD",
      maximumUsdMicros: 515,
      maxInputTokens: 1000,
      maxOutputTokens: request.maxOutputTokens,
      expiresAt: now + 60_000,
      tariffRevision: "synthetic-v1",
      source: "https://platform.claude.com/docs/en/about-claude/pricing",
      credentialVersion: version,
    },
    credential: {
      status: "active-own-encrypted",
      accountId,
      provider: request.provider,
      credentialVersion: version,
    },
  };
}

test("catalogue-only or absent quote/key/callback can never open a paid preview", () => {
  assert.equal(paidPreviewApproval(scope, request, null, false, now), null);
  assert.equal(paidPreviewApproval(scope, request, ready(), false, now), null);
  assert.equal(paidPreviewApproval(null, request, ready(), true, now), null);
  assert.equal(paidPreviewApproval(scope, null, ready(), true, now), null);
  for (const patch of [
    { quote: undefined },
    { credential: undefined },
    { credential: { ...ready().credential, status: "catalog-only-key" } },
    { credential: { ...ready().credential, status: "inactive" } },
  ])
    assert.equal(
      paidPreviewApproval(scope, request, { ...ready(), ...patch } as PaidPreviewBundle, true, now),
      null,
    );
});

test("future synthetic matching quote and own credential create only the exact preview snapshot", () => {
  const bundle = ready();
  const result = paidPreviewApproval(scope, request, bundle, true, now);
  assert.deepEqual(result, {
    quoteId,
    accountId,
    ownerEpoch: scope.ownerEpoch,
    request,
    quotedUsdMicros: 515,
    expiresAt: bundle.quote.expiresAt,
  });
  assert.equal(result?.request.prompt, request.prompt);
  assert(!JSON.stringify(result).includes(version));
  assert.equal(formatPaidPreviewUsd(515), "0,000515 USD");
  assert.equal(formatPaidPreviewUsd(10_000), "0,01 USD");
  assert.equal(formatPaidPreviewUsd(1_000_000), "1,00 USD");
  assert.equal(formatPaidPreviewUsd(2_000_000), "2,00 USD");
  assert.equal(formatPaidPreviewUsd(1_234_567), "1,234567 USD");
});

test("account/session epoch, exact text/model/provider/budget/limits cannot change after quote", () => {
  for (const changedScope of [
    { ...scope, accountId: quoteId },
    { ...scope, ownerEpoch: 6 },
  ])
    assert.equal(paidPreviewApproval(changedScope, request, ready(), true, now), null);
  for (const changed of [
    { ...request, prompt: request.prompt.trim() },
    { ...request, provider: "openai" },
    { ...request, model: "other-model" },
    { ...request, maximumUsdMicros: 9999 },
    { ...request, maxOutputTokens: 511 },
    { ...request, apiKey: "synthetic-secret" },
    { ...request, provider: "google" },
  ])
    assert.equal(
      paidPreviewApproval(scope, changed as PaidPreviewRequest, ready(), true, now),
      null,
    );
});

test("invalid quote price, expiry, model, provenance and credential generation all fail closed", () => {
  for (const patch of [
    { maximumUsdMicros: 10_001 },
    { maximumUsdMicros: 0 },
    { maximumUsdMicros: 0.1 },
    { expiresAt: now },
    { expiresAt: now + 120_001 },
    { currency: "EUR" },
    { maxOutputTokens: 513 },
    { maxInputTokens: 0 },
    { accountId: quoteId },
    { model: "different-model" },
    { id: "fake" },
    { tariffRevision: undefined },
    { source: "https://wrong.example/pricing" },
    { source: "https://platform.claude.com/docs/en/pricing?key=private" },
    { credentialVersion: "changed-credential-version-2" },
  ]) {
    const bundle = ready();
    assert.equal(
      paidPreviewApproval(
        scope,
        request,
        { ...bundle, quote: { ...bundle.quote, ...patch } } as PaidPreviewBundle,
        true,
        now,
      ),
      null,
    );
  }
  for (const patch of [
    { accountId: quoteId },
    { provider: "openai" },
    { credentialVersion: "changed-credential-version-2" },
  ]) {
    const bundle = ready();
    assert.equal(
      paidPreviewApproval(
        scope,
        request,
        { ...bundle, credential: { ...bundle.credential, ...patch } } as PaidPreviewBundle,
        true,
        now,
      ),
      null,
    );
  }
});

test("synthetic OpenAI quote needs its own official source and account credential", () => {
  const openai = { ...request, provider: "openai" as const };
  const b = ready();
  const bundle: PaidPreviewBundle = {
    snapshot: { ...scope, ...openai },
    quote: {
      ...b.quote,
      provider: "openai",
      source: "https://developers.openai.com/api/docs/pricing",
    },
    credential: { ...b.credential, provider: "openai" },
  };
  assert.equal(paidPreviewApproval(scope, openai, bundle, true, now)?.request.provider, "openai");
  assert.equal(
    paidPreviewApproval(
      scope,
      openai,
      { ...bundle, quote: { ...bundle.quote, source: b.quote.source } },
      true,
      now,
    ),
    null,
  );
  assert.equal(formatPaidPreviewUsd(0), "Unbekannt");
  assert.equal(formatPaidPreviewUsd(Infinity), "Unbekannt");
});
