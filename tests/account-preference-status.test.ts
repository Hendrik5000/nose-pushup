import assert from "node:assert/strict";
import test from "node:test";
import { ACCOUNT_PREFERENCE_KEYS } from "../src/lib/account-preferences";
import {
  ACCOUNT_PREFERENCE_LABELS,
  summarizeAccountPreferenceStatus,
} from "../src/lib/account-preference-status";

test("status overview reads every known key exactly once and only counts confirmed sync", () => {
  const calls: string[] = [];
  const summary = summarizeAccountPreferenceStatus((key) => {
    calls.push(key);
    if (key === "mira-model") return "synced";
    if (key === "dashboard-layout") return "pending";
    if (key === "dock-layout") return "conflict";
    return "local";
  });
  assert.equal(ACCOUNT_PREFERENCE_KEYS.length, 21);
  assert.deepEqual(calls, ACCOUNT_PREFERENCE_KEYS);
  assert.equal(new Set(calls).size, calls.length);
  assert.deepEqual(summary.counts, { synced: 1, pending: 1, conflict: 1, local: 18 });
  assert.equal(summary.rows.length, Object.keys(ACCOUNT_PREFERENCE_LABELS).length);
  assert.ok(summary.rows.every(({ label }) => typeof label === "string" && label.length > 0));
  assert.equal(summary.rows.find(({ key }) => key === "mira-model")?.status, "synced");
  assert.doesNotMatch(JSON.stringify(summary), /apiKey|access_token|service_role|password/);
  const unknownAccount = summarizeAccountPreferenceStatus(() => "local");
  assert.equal(unknownAccount.counts.synced, 0);
  assert.equal(unknownAccount.counts.local, 21);
});
