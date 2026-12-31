import test from "node:test";
import assert from "node:assert/strict";
import type { ThemeFavorites } from "../src/lib/theme-account-favorites";

test("theme favorites keep local and remote divergence explicit, isolate accounts, and retain legacy data", async () => {
  const priorEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  const { setAloOwner } = await import("../src/lib/alo-store");
  const {
    startAccountPreferenceSync,
    getAccountPreferenceStatus,
    saveAccountPreference,
    resolveThemeFavoritesConflict,
    hasThemeFavoritesBackup,
    restoreThemeFavoritesBackup,
  } = await import("../src/lib/account-preferences-sync");
  const { themeFavoritesKey, LEGACY_THEME_FAVORITES_KEY } =
    await import("../src/lib/theme-account-favorites");
  const a = "member-a",
    b = "member-b";
  const data = new Map<string, string>([
    [LEGACY_THEME_FAVORITES_KEY, '["contrast"]'],
    [themeFavoritesKey(a), '["rose"]'],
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
  const remote = new Map<string, { value: ThemeFavorites; revision: number }>([
    [a, { value: ["mono"], revision: 3 }],
    [b, { value: ["forest"], revision: 1 }],
  ]);
  const writes: unknown[] = [];
  const getClient = async () => ({
    from: () => ({
      select: () => ({
        eq: async (_col: string, owner: string) => ({
          data: remote.has(owner) ? [{ key: "theme-favorites", ...remote.get(owner)! }] : [],
          error: null,
        }),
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
      if (args.p_key !== "theme-favorites" || old?.revision !== args.p_expected_revision)
        return { data: 0, error: null };
      const rev = old.revision + 1;
      remote.set(args.p_expected_user, { value: args.p_value as ThemeFavorites, revision: rev });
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
    await wait(() => getAccountPreferenceStatus(a, "theme-favorites") === "conflict");
    assert.equal(data.get(themeFavoritesKey(a)), '["rose"]');
    assert.deepEqual(writes, []);
    assert.equal(resolveThemeFavoritesConflict(a, false), true);
    await wait(() => getAccountPreferenceStatus(a, "theme-favorites") === "synced");
    assert.equal(data.get(themeFavoritesKey(a)), '["mono"]');
    assert.equal(hasThemeFavoritesBackup(a), true);
    assert.equal(restoreThemeFavoritesBackup(a), true);
    await wait(
      () => writes.length === 1 && getAccountPreferenceStatus(a, "theme-favorites") === "synced",
    );
    assert.deepEqual(remote.get(a), { value: ["rose"], revision: 4 });
    network.onLine = false;
    assert.equal(saveAccountPreference(a, "theme-favorites", []), true);
    remote.set(a, { value: ["solar"], revision: 5 });
    network.onLine = true;
    page.dispatchEvent(new Event("online"));
    await wait(() => getAccountPreferenceStatus(a, "theme-favorites") === "conflict");
    assert.equal(resolveThemeFavoritesConflict(a, true), true);
    await wait(
      () => writes.length === 2 && getAccountPreferenceStatus(a, "theme-favorites") === "synced",
    );
    assert.deepEqual(remote.get(a), { value: [], revision: 6 });
    stop();
    setAloOwner(b);
    stop = startAccountPreferenceSync(b, getClient);
    await wait(() => getAccountPreferenceStatus(b, "theme-favorites") === "synced");
    assert.equal(data.get(themeFavoritesKey(b)), '["forest"]');
    assert.equal(saveAccountPreference(a, "theme-favorites", ["mono"]), false);
    assert.equal(hasThemeFavoritesBackup(b), false);
    assert.equal(data.get(LEGACY_THEME_FAVORITES_KEY), '["contrast"]');
    assert.equal(writes.length, 2);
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
