import assert from "node:assert/strict";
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
    assert.equal(toPayload(google).useSavedKey, true);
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
    (actions.match(/assertSameAccount\(data\.expectedUserId, context\.userId\)/g) ?? []).length,
    2,
  );
  assert.doesNotMatch(actions, /readMiraAccountKeyForRequest|mira_account_key_use/);
  assert.match(dispatcher, /await readMiraAccountKeyForRequest\(userId, provider\.id\)/);
  assert.match(
    read("src/lib/mira-account-keys.server.ts"),
    /MIRA_ACCOUNT_KEYRING_ENABLED === "true"/,
  );
});
