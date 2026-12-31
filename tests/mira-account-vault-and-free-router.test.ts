import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { assertMiraAccountIdentity } from "../src/lib/mira-account-identity.ts";
import {
  DEFAULT_PROVIDERS,
  loadProviders,
  saveProviders,
  selectProvider,
  toPayload,
} from "../src/lib/ai-providers.ts";
import { miraModelChoices } from "../src/lib/mira-model.ts";
import { clearProviderMemory, setProviderVaultStatus } from "../src/lib/ai-provider-memory.ts";

const a = "160070f0-bfb3-47b6-9a15-4d8a85e03fa5";
const b = "c376e58e-d48a-43cf-b28e-2c358d604eef";
const session = "2877a739-84fd-494d-904c-4433b98d6a80";
const freeStatus = { available: true, remaining: 50, limit: 50 };
const empty = { available: true, providers: [], shared: freeStatus };
const browser = (run: () => void) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage: {}, sessionStorage: {} },
  });
  clearProviderMemory();
  try {
    run();
  } finally {
    clearProviderMemory();
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  }
};

test("a confirmed shared Free status enables text chat without a personal or browser key", () =>
  browser(() => {
    setProviderVaultStatus(a, empty);
    const choice = selectProvider(loadProviders(a), "general").provider!;
    assert.equal(choice.label, "OpenRouter Free (Alo)");
    assert.equal(choice.apiKey, "");
    assert.deepEqual(toPayload(choice), {
      id: "openrouter",
      apiKey: "",
      baseUrl: undefined,
      accountId: undefined,
      model: "openrouter/free",
      useSharedKey: true,
      expectedUserId: a,
    });
    assert.equal(selectProvider(loadProviders(b), "general").provider, null);
    assert.equal(
      selectProvider(loadProviders(a), "vision", { requiresGoogle: true }).provider,
      null,
    );
  }));

test("an explicitly enabled personal Gemini is primary regardless of shared Free quota", () =>
  browser(() => {
    saveProviders(
      DEFAULT_PROVIDERS.map((p) =>
        p.id === "google" ? { ...p, apiKey: "synthetic-tab-credential", enabled: true } : p,
      ),
      a,
    );
    setProviderVaultStatus(a, {
      ...empty,
      shared: { ...freeStatus, remaining: 0 },
    });
    assert.equal(selectProvider(loadProviders(a), "general").provider?.id, "google");
    assert.equal(
      selectProvider(loadProviders(a), "general", { requestedModel: "openrouter/free" }).provider,
      null,
    );
    assert.equal(
      selectProvider(loadProviders(a), "vision", { requiresGoogle: true }).provider?.id,
      "google",
    );
    setProviderVaultStatus(a, empty);
    assert.equal(selectProvider(loadProviders(a), "general").provider?.id, "google");
    assert.equal(
      selectProvider(loadProviders(a), "general", { requestedModel: "openrouter/free" }).provider
        ?.id,
      "openrouter",
    );
    assert.equal(
      selectProvider(loadProviders(a), "general", {
        requestedModel: "gemini-3.1-flash-lite",
      }).provider?.id,
      "google",
    );
  }));

test("stored keys expose only redacted account metadata and require explicit activation", () =>
  browser(() => {
    setProviderVaultStatus(a, {
      available: true,
      providers: [
        {
          provider: "google",
          updatedAt: "2026-12-29T00:00:00Z",
          enabled: false,
        },
      ],
      shared: { available: false, remaining: 0, limit: 50 },
    });
    assert.equal(selectProvider(loadProviders(a), "general").provider, null);
    setProviderVaultStatus(a, {
      available: true,
      providers: [
        {
          provider: "google",
          updatedAt: "2026-12-29T00:00:00Z",
          enabled: true,
        },
      ],
      shared: { available: false, remaining: 0, limit: 50 },
    });
    const selected = selectProvider(loadProviders(a), "general").provider!;
    assert.equal(selected.apiKey, "");
    assert.equal(toPayload(selected).useSavedKey, true);
    assert.equal(toPayload(selected).expectedUserId, a);
    assert.equal(selectProvider(loadProviders(b), "general").provider, null);
    clearProviderMemory();
    assert.equal(selectProvider(loadProviders(a), "general").provider, null);
  }));

test("stored or shared calls require the expected registered account and verified active-session identifier", () => {
  assert.equal(
    assertMiraAccountIdentity(a, a, {
      sub: a,
      is_anonymous: false,
      session_id: session,
    }),
    session,
  );
  assert.throws(() =>
    assertMiraAccountIdentity(a, b, {
      sub: b,
      is_anonymous: false,
      session_id: session,
    }),
  );
  assert.throws(() =>
    assertMiraAccountIdentity(a, a, {
      sub: a,
      is_anonymous: true,
      session_id: session,
    }),
  );
  assert.throws(() => assertMiraAccountIdentity(a, a, { sub: a, is_anonymous: false }));
  const server = readFileSync(new URL("../src/lib/super-ai.functions.ts", import.meta.url), "utf8");
  assert.match(server, /if \(provider\.id !== "openrouter" && provider\.id !== "google"\)/);
  assert.match(
    server,
    /assertMiraAccountIdentity\(provider.expectedUserId, userId, context.claims\)/,
  );
  assert.match(server, /reserveSharedOpenRouter\(userId, sessionId\)/);
  assert.match(server, /assertOpenRouterModelAllowed\(provider.model\)/);
  assert.doesNotMatch(server, /ALO_SHARED_OPENROUTER_KEY/);
});

test("shared Free status outage does not block the explicitly activated personal Gemini", () => {
  const providers = DEFAULT_PROVIDERS.map((provider) =>
    provider.id === "google"
      ? { ...provider, apiKey: "synthetic-tab-credential", enabled: true }
      : provider.id === "openrouter"
        ? { ...provider, sharedRequired: true, sharedAvailable: false }
        : provider,
  );
  assert.equal(selectProvider(providers, "general").provider?.id, "google");
  assert.equal(
    selectProvider(providers, "vision", { requiresGoogle: true }).provider?.id,
    "google",
  );
  assert.equal(
    selectProvider(providers, "general", { requestedModel: "openrouter/free" }).provider,
    null,
  );
  const noPersonal = providers.map((provider) => ({ ...provider, enabled: false }));
  assert.equal(selectProvider(noPersonal, "general").provider, null);
  assert.equal(
    selectProvider(providers, "general", {
      requestedModel: "gemini-3.1-flash-lite",
    }).provider?.id,
    "google",
  );
});

test("Agent and Alo Code expose enabled saved Gemini before shared Free, with cost confirmation", () =>
  browser(() => {
    setProviderVaultStatus(a, {
      ...empty,
      providers: [{ provider: "google", updatedAt: "2026-12-29T00:00:00Z", enabled: true }],
    });
    const choices = miraModelChoices(a);
    assert.equal(choices[0].provider.id, "google");
    assert.equal(choices[0].paid, true);
    assert.equal(toPayload(choices[0].provider).useSavedKey, true);
    assert.equal(toPayload(choices[0].provider).expectedUserId, a);
    assert.equal(choices.at(-1)?.id, "shared");
    assert.equal(choices.at(-1)?.paid, false);
    assert.deepEqual(miraModelChoices(b), []);
  }));
