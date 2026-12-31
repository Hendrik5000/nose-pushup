import assert from "node:assert/strict";
import test from "node:test";
import type { PreferenceKey, PreferenceValue } from "../src/lib/account-preferences";
async function until(predicate: () => boolean) {
  const deadline = Date.now() + 3000;
  while (!predicate() && Date.now() < deadline)
    await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(predicate(), true, "expected sync state");
}

test("first-device favorites, weight unit and repository conflicts can be resolved centrally", async () => {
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
  const owner = "expanded-conflict-test-a";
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
  const { engagementKey } = await import("../src/lib/private-engagement");
  const { writeThemeFavoritePreference } = await import("../src/lib/theme-account-favorites");
  const { writeWeightUnitPreference } = await import("../src/lib/weight-units");
  const { writeCodeRepository } = await import("../src/lib/alo-code-repository-preference");
  const keys = [
    "profile-look",
    "game-favorites",
    "theme-favorites",
    "weight-unit",
    "alo-code-repository",
  ] as const;
  const remote: Record<(typeof keys)[number], PreferenceValue> = {
    "profile-look": {
      banner: "own",
      frame: true,
      place: 70,
      picture: "data:image/jpeg;base64,Y2xvdWQ=",
    },
    "game-favorites": ["kupferkern"],
    "theme-favorites": ["ember"],
    "weight-unit": "lb",
    "alo-code-repository": "sample-owner/example",
  };
  const expectedLocal: Record<(typeof keys)[number], PreferenceValue> = {
    "profile-look": {
      banner: "own",
      frame: false,
      place: 30,
      picture: "data:image/jpeg;base64,ZW5jb2RlZA==",
    },
    "game-favorites": ["chess"],
    "theme-favorites": [],
    "weight-unit": "kg",
    "alo-code-repository": "",
  };
  const revisions = new Map<PreferenceKey, number>(keys.map((key) => [key, 3]));
  const writes: [PreferenceKey, number][] = [];
  let stop = () => {};
  try {
    setAloOwner(owner);
    const gameKey = engagementKey("game-extras", owner);
    const history = {
      lastPlayed: { chess: "2026-12-30T12:00:00.000Z" },
      sessionCounts: { chess: 7 },
    };
    values.set(gameKey, JSON.stringify({ ...history, favorites: ["retired-game", "chess"] }));
    assert.equal(saveAccountPreference(owner, "profile-look", expectedLocal["profile-look"]), true);
    writeThemeFavoritePreference(owner, [], win.localStorage);
    writeWeightUnitPreference(owner, "kg", win.localStorage);
    writeCodeRepository(owner, "", win.localStorage);
    const fake = {
      from: () => ({
        select: () => ({
          eq: async () => ({
            data: keys.map((key) => ({ key, value: remote[key], revision: revisions.get(key)! })),
            error: null,
          }),
        }),
      }),
      rpc: async (
        _name: string,
        args: {
          p_key: PreferenceKey;
          p_expected_user: string;
          p_value: PreferenceValue;
          p_expected_revision: number;
        },
      ) => {
        assert.equal(args.p_expected_user, owner);
        const key = keys.find((candidate) => candidate === args.p_key);
        assert.ok(key);
        assert.equal(args.p_expected_revision, revisions.get(key));
        writes.push([key, args.p_expected_revision]);
        remote[key] = args.p_value;
        revisions.set(key, args.p_expected_revision + 1);
        return { data: revisions.get(key)!, error: null };
      },
    };
    stop = startAccountPreferenceSync(owner, async () => fake);
    await until(() => keys.every((key) => !!getCentralPreferenceConflict(owner, key)));
    assert.deepEqual(writes, []);
    const { AccountPreferenceConflicts } =
      await import("../src/components/settings/AccountPreferenceConflicts");
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const markup = renderToStaticMarkup(createElement(AccountPreferenceConflicts, { owner }));
    for (const label of [
      "Profilbanner dieses Geräts",
      "Profilbanner der Kontoversion",
      "Position 30%",
      "Position 70%",
      'src="data:image/jpeg;base64,ZW5jb2RlZA=="',
      'src="data:image/jpeg;base64,Y2xvdWQ="',
      "Spielfavoriten",
      "Farbwelt-Favoriten",
      "Gewichtseinheit",
      "Alo Code Repository",
      "Schach",
      "Kupferkern",
      "Keine Farbwelt-Favoriten",
      "Feuerrot",
      "Kilogramm (kg)",
      "Pfund (lb)",
      "Kein Repository",
      "sample-owner/example",
    ])
      assert.ok(markup.includes(label), label);
    assert.match(markup, /Cloud-Abgleich: 0 von 21 zuletzt bestätigt/);
    assert.match(markup, /Cloud-Status der Einstellungen/);
    assert.match(markup, /Nicht bestätigt/);
    assert.match(markup, />Konflikt<\/dd>/);
    const previews = keys.map((key) => getCentralPreferenceConflict(owner, key)!);
    for (const preview of previews) {
      assert.equal(preview.revision, 3);
      assert.deepEqual(preview.local, expectedLocal[preview.key as (typeof keys)[number]]);
      assert.deepEqual(preview.remote, remote[preview.key as (typeof keys)[number]]);
      assert.equal(
        resolveCentralPreferenceConflict(owner, preview, preview.key === "weight-unit"),
        true,
      );
    }
    await until(() => keys.every((key) => getAccountPreferenceStatus(owner, key) === "synced"));
    assert.deepEqual(writes, [["weight-unit", 3]]);
    const syncedMarkup = renderToStaticMarkup(createElement(AccountPreferenceConflicts, { owner }));
    assert.match(syncedMarkup, /Cloud-Abgleich: 5 von 21 zuletzt bestätigt/);
    assert.match(syncedMarkup, />Zuletzt bestätigt<\/dd>/);
    assert.equal(remote["weight-unit"], "kg");
    assert.deepEqual(JSON.parse(values.get(gameKey)!), {
      ...history,
      favorites: ["retired-game", "kupferkern"],
    });
    assert.equal(readAccountPreference(owner, "alo-code-repository"), "sample-owner/example");
    for (const key of [
      "profile-look",
      "game-favorites",
      "theme-favorites",
      "alo-code-repository",
    ] as const)
      assert.equal(hasCentralPreferenceBackup(owner, key), true);
    assert.equal(hasCentralPreferenceBackup(owner, "weight-unit"), false);
    assert.equal(restoreCentralPreferenceBackup(owner, "profile-look"), true);
    assert.equal(restoreCentralPreferenceBackup(owner, "game-favorites"), true);
    assert.equal(restoreCentralPreferenceBackup(owner, "theme-favorites"), true);
    assert.equal(restoreCentralPreferenceBackup(owner, "alo-code-repository"), true);
    await until(() => keys.every((key) => getAccountPreferenceStatus(owner, key) === "synced"));
    assert.deepEqual(writes, [
      ["weight-unit", 3],
      ["profile-look", 3],
      ["game-favorites", 3],
      ["theme-favorites", 3],
      ["alo-code-repository", 3],
    ]);
    for (const key of keys) assert.deepEqual(remote[key], expectedLocal[key]);
    assert.deepEqual(JSON.parse(values.get(gameKey)!), {
      ...history,
      favorites: ["retired-game", "chess"],
    });
    setAloOwner("expanded-conflict-test-b");
    for (const key of keys) {
      assert.equal(getCentralPreferenceConflict(owner, key), null);
      assert.equal(hasCentralPreferenceBackup(owner, key), false);
      assert.equal(restoreCentralPreferenceBackup(owner, key), false);
    }
    for (const preview of previews)
      assert.equal(resolveCentralPreferenceConflict(owner, preview, true), false);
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
