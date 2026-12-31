import test from "node:test";
import assert from "node:assert/strict";
import type { GameFavoritePreference } from "../src/lib/game-account-favorites";

test("game favorites synchronize with CAS, keep divergent devices private and never replace local sessions", async () => {
  const priorEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  const { setAloOwner } = await import("../src/lib/alo-store");
  const {
    startAccountPreferenceSync,
    getAccountPreferenceStatus,
    saveAccountPreference,
    resolveGameFavoritesConflict,
    hasGameFavoritesBackup,
    restoreGameFavoritesBackup,
  } = await import("../src/lib/account-preferences-sync");
  const { engagementKey } = await import("../src/lib/private-engagement");
  const data = new Map<string, string>();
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
  const a = "member-a";
  const b = "member-b";
  const remote = new Map<string, { value: GameFavoritePreference; revision: number }>([
    [a, { value: ["grid-defense"], revision: 3 }],
    [b, { value: ["kupferkern"], revision: 1 }],
  ]);
  let stop = () => {};
  const submitted: { owner: string; key: string; value: unknown; expected: number }[] = [];
  const getClient = async () => ({
    from: () => ({
      select: () => ({
        eq: async (_col: string, owner: string) => ({
          data: remote.has(owner) ? [{ key: "game-favorites", ...remote.get(owner)! }] : [],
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
      submitted.push({
        owner: args.p_expected_user,
        key: args.p_key,
        value: args.p_value,
        expected: args.p_expected_revision,
      });
      const previous = remote.get(args.p_expected_user);
      if (args.p_key !== "game-favorites" || previous?.revision !== args.p_expected_revision)
        return { data: 0, error: null };
      const revision = previous.revision + 1;
      remote.set(args.p_expected_user, { value: args.p_value as GameFavoritePreference, revision });
      return { data: revision, error: null };
    },
  });
  const wait = async (condition: () => boolean) => {
    const until = Date.now() + 3500;
    while (!condition() && Date.now() < until)
      await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(condition(), true);
  };
  const keyA = engagementKey("game-extras", a);
  const keyB = engagementKey("game-extras", b);
  const oldA = {
    lastPlayed: { chess: "2026-12-29T11:00:00.000Z" },
    sessionCounts: { chess: 76 },
    favorites: ["retired", "chess"],
  };
  const oldB = {
    lastPlayed: { kupferkern: "2026-12-30T12:00:00.000Z" },
    sessionCounts: { kupferkern: 12 },
  };
  try {
    data.set(keyA, JSON.stringify(oldA));
    data.set(keyB, JSON.stringify(oldB));
    setAloOwner(a);
    stop = startAccountPreferenceSync(a, getClient);
    await wait(() => getAccountPreferenceStatus(a, "game-favorites") === "conflict");
    assert.deepEqual(JSON.parse(data.get(keyA)!), oldA);
    assert.deepEqual(submitted, []);
    assert.equal(resolveGameFavoritesConflict(a, false), true);
    await wait(() => getAccountPreferenceStatus(a, "game-favorites") === "synced");
    assert.deepEqual(JSON.parse(data.get(keyA)!), {
      ...oldA,
      favorites: ["retired", "grid-defense"],
    });
    assert.equal(hasGameFavoritesBackup(a), true);
    assert.equal(restoreGameFavoritesBackup(a), true);
    await wait(
      () => submitted.length === 1 && getAccountPreferenceStatus(a, "game-favorites") === "synced",
    );
    assert.deepEqual(submitted, [
      { owner: a, key: "game-favorites", value: ["chess"], expected: 3 },
    ]);
    assert.deepEqual(remote.get(a), { value: ["chess"], revision: 4 });
    assert.deepEqual(JSON.parse(data.get(keyA)!), oldA);

    // Offline edit is queued against revision 4, not a simultaneous device's revision 5.
    network.onLine = false;
    assert.equal(saveAccountPreference(a, "game-favorites", []), true);
    remote.set(a, { value: ["neon-starfighter"], revision: 5 });
    network.onLine = true;
    page.dispatchEvent(new Event("online"));
    await wait(() => getAccountPreferenceStatus(a, "game-favorites") === "conflict");
    assert.equal(submitted.length, 1);
    assert.deepEqual(JSON.parse(data.get(keyA)!).favorites, ["retired"]);
    assert.equal(resolveGameFavoritesConflict(a, true), true);
    await wait(
      () => submitted.length === 2 && getAccountPreferenceStatus(a, "game-favorites") === "synced",
    );
    assert.deepEqual(submitted[1], { owner: a, key: "game-favorites", value: [], expected: 5 });
    assert.deepEqual(JSON.parse(data.get(keyA)!).sessionCounts, oldA.sessionCounts);

    stop();
    setAloOwner(b);
    stop = startAccountPreferenceSync(b, getClient);
    await wait(() => getAccountPreferenceStatus(b, "game-favorites") === "synced");
    assert.deepEqual(JSON.parse(data.get(keyB)!), { ...oldB, favorites: ["kupferkern"] });
    assert.equal(saveAccountPreference(a, "game-favorites", ["grid-defense"]), false);
    assert.equal(hasGameFavoritesBackup(b), false);
    assert.equal(submitted.length, 2);
    assert.deepEqual(JSON.parse(data.get(keyA)!).favorites, ["retired"]);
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
