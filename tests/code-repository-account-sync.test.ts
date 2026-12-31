import test from "node:test";
import assert from "node:assert/strict";

test("repository sync imports only the previous verified slug, resolves conflicts and restores it on another device", async () => {
  const priorEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  const { setAloOwner } = await import("../src/lib/alo-store");
  const {
    startAccountPreferenceSync,
    getAccountPreferenceReadPhase,
    getAccountPreferenceStatus,
    requestAccountPreferenceSync,
    subscribeAccountPreferenceReadPhase,
    saveAccountPreference,
    resolveCodeRepositoryConflict,
    readAccountPreference,
  } = await import("../src/lib/account-preferences-sync");
  const { codeRepositoryKey, validCodeRepository } =
    await import("../src/lib/alo-code-repository-preference");
  const a = "member-a",
    b = "member-b",
    legacy = "alo-code-setup:" + a;
  const data = new Map<string, string>([
    [
      legacy,
      JSON.stringify({
        repository: "MyName/Previous",
        githubToken: "NEVER-UPLOAD-SYNTHETIC",
        baseUrl: "https://private.example",
      }),
    ],
  ]);
  const network = { onLine: true };
  const page = Object.assign(new EventTarget(), {
    localStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
      removeItem: (key: string) => data.delete(key),
    },
  });
  const originals = new Map<string, PropertyDescriptor | undefined>();
  for (const [k, v] of Object.entries({
    window: page,
    document: Object.assign(new EventTarget(), { visibilityState: "visible" }),
    navigator: network,
  })) {
    originals.set(k, Object.getOwnPropertyDescriptor(globalThis, k));
    Object.defineProperty(globalThis, k, { configurable: true, value: v });
  }
  const remote = new Map<string, { value: string; revision: number }>([
    [a, { value: "MyName/Cloud", revision: 3 }],
    [b, { value: "Other/Repo", revision: 1 }],
  ]);
  const writes: unknown[] = [];
  let reads = 0;
  let readFails = false;
  const getClient = async () => ({
    from: () => ({
      select: () => ({
        eq: async (_col: string, owner: string) => {
          reads += 1;
          return {
            data: remote.has(owner) ? [{ key: "alo-code-repository", ...remote.get(owner)! }] : [],
            error: readFails ? new Error("synthetic read failure") : null,
          };
        },
      }),
    }),
    rpc: async (
      _name: string,
      args: {
        p_expected_user: string;
        p_key: string;
        p_value: unknown;
        p_expected_revision: number;
      },
    ) => {
      writes.push(args);
      const old = remote.get(args.p_expected_user);
      if (
        args.p_key !== "alo-code-repository" ||
        old?.revision !== args.p_expected_revision ||
        !validCodeRepository(args.p_value)
      )
        return { data: 0, error: null };
      const rev = old.revision + 1;
      remote.set(args.p_expected_user, { value: args.p_value, revision: rev });
      return { data: rev, error: null };
    },
  });
  const wait = async (condition: () => boolean) => {
    const end = Date.now() + 3500;
    while (!condition() && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
    assert.ok(condition());
  };
  let stop = () => {};
  try {
    setAloOwner(a);
    stop = startAccountPreferenceSync(a, getClient);
    await wait(() => getAccountPreferenceStatus(a, "alo-code-repository") === "conflict");
    assert.equal(readAccountPreference(a, "alo-code-repository"), "MyName/Previous");
    assert.deepEqual(writes, []);
    assert.equal(getAccountPreferenceReadPhase(a), "checked");
    assert.equal(requestAccountPreferenceSync(b), "unavailable");
    assert.equal(getAccountPreferenceReadPhase(b), "idle");
    const phases: string[] = [];
    const unsubscribe = subscribeAccountPreferenceReadPhase(a, () =>
      phases.push(getAccountPreferenceReadPhase(a)),
    );
    try {
      const initialReads = reads;
      network.onLine = false;
      assert.equal(requestAccountPreferenceSync(a), "offline");
      assert.equal(reads, initialReads);
      network.onLine = true;
      readFails = true;
      assert.equal(requestAccountPreferenceSync(a), "requested");
      await wait(() => getAccountPreferenceReadPhase(a) === "unavailable");
      assert.equal(getAccountPreferenceStatus(a, "alo-code-repository"), "conflict");
      assert.deepEqual(writes, []);
      readFails = false;
      assert.equal(requestAccountPreferenceSync(a), "requested");
      await wait(() => getAccountPreferenceReadPhase(a) === "checked");
      assert.deepEqual(phases, ["checking", "unavailable", "checking", "checked"]);
      assert.equal(reads, initialReads + 2);
      assert.equal(getAccountPreferenceStatus(a, "alo-code-repository"), "conflict");
      assert.deepEqual(writes, []);
    } finally {
      unsubscribe();
    }
    assert.equal(resolveCodeRepositoryConflict(a, true), true);
    await wait(
      () =>
        getAccountPreferenceStatus(a, "alo-code-repository") === "synced" && writes.length === 1,
    );
    assert.deepEqual(remote.get(a), { value: "MyName/Previous", revision: 4 });
    assert.equal(JSON.stringify(writes).includes("NEVER-UPLOAD-SYNTHETIC"), false);
    network.onLine = false;
    assert.equal(saveAccountPreference(a, "alo-code-repository", "MyName/New"), true);
    remote.set(a, { value: "MyName/Remote", revision: 5 });
    network.onLine = true;
    page.dispatchEvent(new Event("online"));
    await wait(() => getAccountPreferenceStatus(a, "alo-code-repository") === "conflict");
    assert.equal(resolveCodeRepositoryConflict(a, false), true);
    await wait(() => getAccountPreferenceStatus(a, "alo-code-repository") === "synced");
    assert.equal(data.get(codeRepositoryKey(a)), "MyName/Remote");
    stop();
    assert.equal(getAccountPreferenceReadPhase(a), "idle");
    assert.equal(requestAccountPreferenceSync(a), "unavailable");
    data.delete(codeRepositoryKey(a));
    data.delete(legacy);
    setAloOwner(b);
    stop = startAccountPreferenceSync(b, getClient);
    await wait(() => getAccountPreferenceStatus(b, "alo-code-repository") === "synced");
    assert.equal(readAccountPreference(a, "alo-code-repository"), null);
    assert.equal(data.get(codeRepositoryKey(b)), "Other/Repo");
    assert.equal(saveAccountPreference(a, "alo-code-repository", "x/y"), false);
    stop();
    setAloOwner(a);
    stop = startAccountPreferenceSync(a, getClient);
    await wait(() => data.get(codeRepositoryKey(a)) === "MyName/Remote");
    assert.equal(saveAccountPreference(a, "alo-code-repository", ""), true);
    await wait(() => remote.get(a)?.value === "");
    assert.equal(readAccountPreference(a, "alo-code-repository"), "");
    assert.equal(
      saveAccountPreference(a, "alo-code-repository", "https://github.com/x/y?token=secret"),
      false,
    );
  } finally {
    stop();
    setAloOwner(null);
    if (priorEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = priorEnv;
    for (const [k, v] of originals) {
      if (v) Object.defineProperty(globalThis, k, v);
      else Reflect.deleteProperty(globalThis, k);
    }
  }
});
