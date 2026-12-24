import assert from "node:assert/strict";
import { assertMiraAccountIdentity } from "../src/lib/mira-account-identity.ts";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  isProviderReady,
  loadProviders,
  reconcileMiraAccountKeys,
  saveProviders,
  toPayload,
} from "../src/lib/ai-providers.ts";
import { clearProviderMemory } from "../src/lib/ai-provider-memory.ts";

const read = (file: string) => readFileSync(new URL("../" + file, import.meta.url), "utf8");

test("saved availability enables the selected account without bringing a secret into the browser", () => {
  const priorWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage: {}, sessionStorage: {} },
  });
  clearProviderMemory();
  try {
    const [google] = reconcileMiraAccountKeys("account-a", ["google"]);
    assert.equal(isProviderReady(google), true);
    assert.equal(google.apiKey, "");
    assert.equal(toPayload(google, "account-a").useSavedKey, true);
    assert.equal(toPayload(google, "account-a").expectedUserId, "account-a");
    assert.equal(toPayload(google).expectedUserId, undefined);
    assert.equal(isProviderReady(loadProviders("account-b")[0]), false);
    assert.equal(toPayload(loadProviders("account-b")[0]).useSavedKey, undefined);
    saveProviders(
      loadProviders("account-a").map((p) =>
        p.id === "google" ? { ...p, apiKey: "test-override" } : p,
      ),
      "account-a",
    );
    const override = loadProviders("account-a")[0];
    assert.equal(override.apiKey, "test-override");
    assert.equal(toPayload(override).useSavedKey, undefined);
    const [removed] = reconcileMiraAccountKeys("account-a", [], "google");
    assert.equal(isProviderReady(removed), false);
    assert.equal(removed.apiKey, "");
  } finally {
    clearProviderMemory();
    if (priorWindow) Object.defineProperty(globalThis, "window", priorWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("Vault database access is service-only, scoped by account, and removes secrets at deletion", () => {
  const sql = read("supabase/migrations/20261220002500_mira_account_keyring.sql");
  for (const suffix of ["status", "save", "use", "delete"]) {
    assert.match(
      sql,
      new RegExp(
        "revoke all on function public.mira_account_key_" +
          suffix +
          "\\(.*?\\) from public, anon, authenticated",
      ),
    );
    assert.match(
      sql,
      new RegExp(
        "grant execute on function public.mira_account_key_" + suffix + "\\(.*?\\) to service_role",
      ),
    );
  }
  assert.match(
    sql,
    /join vault\.decrypted_secrets v on v\.id = k\.secret_id\s+where k\.account_id = p_account and k\.provider = p_provider/,
  );
  assert.match(sql, /references auth\.users \(id\) on delete cascade/);
  assert.match(sql, /delete from vault\.secrets where id = old\.secret_id/);
});

test("browser RPCs cannot select a different owner or return a plaintext secret", () => {
  const actions = read("src/lib/mira-account-keys.functions.ts");
  const dispatcher = read("src/lib/super-ai.functions.ts");
  assert.equal((actions.match(/\.middleware\(\[requireSupabaseAuth\]\)/g) ?? []).length, 3);
  assert.equal(
    (
      actions.match(
        /assertMiraAccountIdentity\(data\.expectedUserId, context\.userId, context\.claims\)/g,
      ) ?? []
    ).length,
    3,
  );
  assert.doesNotMatch(actions, /readMiraAccountKeyForRequest|mira_account_key_use/);
  assert.match(dispatcher, /await readMiraAccountKeyForRequest\(userId, provider\.id\)/);
  assert.match(
    read("src/lib/mira-account-keys.server.ts"),
    /MIRA_ACCOUNT_KEYRING_ENABLED === "true"/,
  );
});

test("saved-key requests require matching expected and verified registered account", () => {
  const a = "160070f0-bfb3-47b6-9a15-4d8a85e03fa5";
  const b = "c376e58e-d48a-43cf-b28e-2c358d604eef";
  assert.doesNotThrow(() => assertMiraAccountIdentity(a, a, { sub: a, is_anonymous: false }));
  for (const [expected, user, claims] of [
    [a, b, { sub: b, is_anonymous: false }],
    [a, a, { sub: b, is_anonymous: false }],
    [a, a, { sub: a, is_anonymous: true }],
    [a, a, { sub: a }],
    [undefined, a, { sub: a, is_anonymous: false }],
  ] as const) {
    assert.throws(() => assertMiraAccountIdentity(expected, user, claims));
  }
  assert.match(
    read("src/lib/super-ai.functions.ts"),
    /assertMiraAccountIdentity\(provider.expectedUserId, userId, context.claims\)/,
  );
});
