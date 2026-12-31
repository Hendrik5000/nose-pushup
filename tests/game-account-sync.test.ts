import test from "node:test";
import assert from "node:assert/strict";
import type {
  GameAccountControls,
  GameControlPreferenceKey,
} from "../src/lib/game-account-controls";
test("separate game controls hydrate, retain local performance choices and preserve a divergent device", async () => {
  const priorEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  const { setAloOwner } = await import("../src/lib/alo-store");
  const {
    startAccountPreferenceSync,
    getAccountPreferenceStatus,
    saveAccountPreference,
    resolveGameControlConflict,
    hasGameControlBackup,
  } = await import("../src/lib/account-preferences-sync");
  const { gameMenuPreferencesKey } = await import("../src/lib/game-menu-preferences");
  const data = new Map<string, string>();
  const page = Object.assign(new EventTarget(), {
    localStorage: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => data.set(k, v),
      removeItem: (k: string) => data.delete(k),
    },
  });
  const originals = new Map<string, PropertyDescriptor | undefined>();
  for (const [k, v] of Object.entries({
    window: page,
    document: Object.assign(new EventTarget(), { visibilityState: "visible" }),
    navigator: { onLine: true },
  })) {
    originals.set(k, Object.getOwnPropertyDescriptor(globalThis, k));
    Object.defineProperty(globalThis, k, { configurable: true, value: v });
  }
  const owner = "member-a",
    second = "member-b";
  const base = { showHints: true, reduceMenuMotion: false };
  const remote = new Map<
    GameControlPreferenceKey,
    { value: GameAccountControls; revision: number }
  >([
    [
      "game-controls:neonhain-city-drive",
      { value: { showHints: false, reduceMenuMotion: true }, revision: 3 },
    ],
    ["game-controls:chess", { value: base, revision: 1 }],
    ["game-controls:darts", { value: base, revision: 2 }],
  ]);
  let writes = 0,
    stop = () => {};
  const getClient = async () => ({
    from: () => ({
      select: () => ({
        eq: async () => ({ data: [...remote].map(([key, row]) => ({ key, ...row })), error: null }),
      }),
    }),
    rpc: async (
      _name: string,
      args: { p_key: string; p_value: unknown; p_expected_revision: number },
    ) => {
      const key = args.p_key as GameControlPreferenceKey;
      const prev = remote.get(key);
      if ((prev?.revision ?? 0) !== args.p_expected_revision) return { data: 0, error: null };
      const revision = (prev?.revision ?? 0) + 1;
      remote.set(key, { value: args.p_value as GameAccountControls, revision });
      writes++;
      return { data: revision, error: null };
    },
  });
  const wait = async (p: () => boolean) => {
    const end = Date.now() + 2500;
    while (!p() && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
    assert.equal(p(), true);
  };
  try {
    setAloOwner(owner);
    const localKey = gameMenuPreferencesKey(owner, "neonhain-city-drive");
    data.set(
      localKey,
      JSON.stringify({ ...base, neonhainQuality: "0.6", neonhainSteering: "direct" }),
    );
    stop = startAccountPreferenceSync(owner, getClient);
    await wait(
      () =>
        getAccountPreferenceStatus(owner, "game-controls:neonhain-city-drive") === "synced" &&
        getAccountPreferenceStatus(owner, "game-controls:darts") === "synced",
    );
    assert.deepEqual(JSON.parse(data.get(localKey)!), {
      showHints: false,
      reduceMenuMotion: true,
      neonhainQuality: "0.6",
      neonhainSteering: "direct",
    });
    assert.equal(writes, 0);
    assert.equal(
      saveAccountPreference(owner, "game-controls:chess", { ...base, showHints: false }),
      true,
    );
    assert.equal(
      saveAccountPreference(owner, "game-controls:darts", { ...base, reduceMenuMotion: true }),
      true,
    );
    await wait(
      () =>
        writes === 2 &&
        getAccountPreferenceStatus(owner, "game-controls:chess") === "synced" &&
        getAccountPreferenceStatus(owner, "game-controls:darts") === "synced",
    );
    assert.equal(remote.get("game-controls:chess")?.revision, 2);
    assert.equal(remote.get("game-controls:darts")?.revision, 3);
    assert.deepEqual(JSON.parse(data.get(localKey)!), {
      showHints: false,
      reduceMenuMotion: true,
      neonhainQuality: "0.6",
      neonhainSteering: "direct",
    });
    stop();
    setAloOwner(second);
    const secondKey = gameMenuPreferencesKey(second, "chess");
    data.set(secondKey, JSON.stringify({ showHints: true, reduceMenuMotion: true }));
    stop = startAccountPreferenceSync(second, getClient);
    await wait(() => getAccountPreferenceStatus(second, "game-controls:chess") === "conflict");
    assert.deepEqual(JSON.parse(data.get(secondKey)!), { showHints: true, reduceMenuMotion: true });
    assert.equal(resolveGameControlConflict(second, "game-controls:chess", false), true);
    await wait(() => getAccountPreferenceStatus(second, "game-controls:chess") === "synced");
    assert.deepEqual(JSON.parse(data.get(secondKey)!), {
      showHints: false,
      reduceMenuMotion: false,
    });
    assert.equal(hasGameControlBackup(second, "game-controls:chess"), true);
    assert.equal(hasGameControlBackup(owner, "game-controls:chess"), false);
    assert.equal(writes, 2);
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
