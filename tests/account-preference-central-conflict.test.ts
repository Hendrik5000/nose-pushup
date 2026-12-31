import assert from "node:assert/strict";
import test from "node:test";
async function until(predicate: () => boolean) {
  const deadline = Date.now() + 3000;
  while (!predicate() && Date.now() < deadline)
    await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(predicate(), true, "expected sync state");
}

test("repeated edits keep CAS base, explicit central choice and backup are owner-scoped", async () => {
  // The fake client is entirely local, but exercises the production sync gate.
  const oldNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  const { setAloOwner } = await import("../src/lib/alo-store");
  const {
    getAccountPreferenceStatus,
    getCentralPreferenceConflict,
    hasCentralPreferenceBackup,
    readAccountPreference,
    resolveCentralPreferenceConflict,
    restoreCentralPreferenceBackup,
    saveAccountPreference,
    startAccountPreferenceSync,
  } = await import("../src/lib/account-preferences-sync");
  const owner = "preference-conflict-test-a";
  const values = new Map<string, string>();
  const originals = new Map(
    ["window", "document", "navigator"].map((key) => [
      key,
      Object.getOwnPropertyDescriptor(globalThis, key),
    ]),
  );
  const win = Object.assign(new EventTarget(), {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
  });
  const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  for (const [key, value] of Object.entries({
    window: win,
    document: doc,
    navigator: { onLine: true },
  }))
    Object.defineProperty(globalThis, key, { configurable: true, value });
  let stop = () => {};
  let remote = { key: "mira-model", value: "gemini-4-hydrogen", revision: 3 };
  const writes: number[] = [];
  try {
    setAloOwner(owner);
    assert.equal(saveAccountPreference(owner, "mira-model", "openrouter/free"), true);
    const pendingKey = [...values.keys()].find((key) => key.endsWith(":mira-model:pending"));
    assert.ok(pendingKey);
    const revisionKey = pendingKey.replace(/:pending$/, ":revision");
    values.set(pendingKey, JSON.stringify({ value: "openrouter/free", baseRevision: 1 }));
    values.set(revisionKey, JSON.stringify(1));
    const fake = {
      from: () => ({ select: () => ({ eq: async () => ({ data: [remote], error: null }) }) }),
      rpc: async (
        _name: string,
        args: {
          p_key: string;
          p_expected_user: string;
          p_value: unknown;
          p_expected_revision: number;
        },
      ) => {
        assert.equal(args.p_expected_user, owner);
        assert.equal(args.p_key, "mira-model");
        writes.push(args.p_expected_revision);
        assert.equal(args.p_expected_revision, remote.revision);
        remote = { ...remote, value: String(args.p_value), revision: remote.revision + 1 };
        return { data: remote.revision, error: null };
      },
    };
    stop = startAccountPreferenceSync(owner, async () => fake);
    await until(() => !!getCentralPreferenceConflict(owner, "mira-model"));
    const first = getCentralPreferenceConflict(owner, "mira-model")!;
    assert.equal(first.revision, 3);
    assert.equal(saveAccountPreference(owner, "mira-model", "auto"), true);
    assert.equal(JSON.parse(values.get(pendingKey)!).baseRevision, 1);
    await until(() => getCentralPreferenceConflict(owner, "mira-model")?.local === "auto");
    assert.deepEqual(writes, []);
    assert.equal(resolveCentralPreferenceConflict(owner, first, true), false);
    const current = getCentralPreferenceConflict(owner, "mira-model")!;
    assert.equal(resolveCentralPreferenceConflict(owner, current, true), true);
    await until(() => writes.length === 1 && !values.has(pendingKey));
    assert.deepEqual(writes, [3]);
    assert.equal(remote.value, "auto");
    remote = { ...remote, value: "gemini-3.1-flash-lite", revision: 5 };
    assert.equal(saveAccountPreference(owner, "mira-model", "openrouter/free"), true);
    await until(() => getCentralPreferenceConflict(owner, "mira-model")?.revision === 5);
    const second = getCentralPreferenceConflict(owner, "mira-model")!;
    assert.equal(resolveCentralPreferenceConflict(owner, second, false), true);
    assert.equal(readAccountPreference(owner, "mira-model"), "gemini-3.1-flash-lite");
    assert.equal(hasCentralPreferenceBackup(owner, "mira-model"), true);
    await until(() => getAccountPreferenceStatus(owner, "mira-model") === "synced");
    assert.deepEqual(writes, [3]);
    setAloOwner("preference-conflict-test-b");
    assert.equal(getCentralPreferenceConflict(owner, "mira-model"), null);
    assert.equal(hasCentralPreferenceBackup(owner, "mira-model"), false);
    assert.equal(restoreCentralPreferenceBackup(owner, "mira-model"), false);
    assert.equal(resolveCentralPreferenceConflict(owner, second, true), false);
    stop();
    setAloOwner(owner);
    assert.equal(hasCentralPreferenceBackup(owner, "mira-model"), true);
    assert.equal(restoreCentralPreferenceBackup(owner, "mira-model"), true);
    assert.equal(readAccountPreference(owner, "mira-model"), "openrouter/free");
    assert.deepEqual(writes, [3]);
  } finally {
    stop();
    setAloOwner(null);
    if (oldNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = oldNodeEnv;
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
