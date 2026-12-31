import test from "node:test";
import assert from "node:assert/strict";
import type { WeightUnit } from "../src/lib/weight-units";

test("weight unit sync keeps local and remote conflicts explicit and never copies legacy device preferences", async () => {
  const priorEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  const { setAloOwner } = await import("../src/lib/alo-store");
  const {
    startAccountPreferenceSync,
    getAccountPreferenceStatus,
    saveAccountPreference,
    resolveWeightUnitConflict,
  } = await import("../src/lib/account-preferences-sync");
  const { weightUnitKey, LEGACY_WEIGHT_UNIT_KEY } = await import("../src/lib/weight-units");
  const a = "member-a",
    b = "member-b";
  const data = new Map<string, string>([
    [LEGACY_WEIGHT_UNIT_KEY, "lb"],
    [weightUnitKey(a), "lb"],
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
  const remote = new Map<string, { value: WeightUnit; revision: number }>([
    [a, { value: "kg", revision: 3 }],
    [b, { value: "kg", revision: 1 }],
  ]);
  const writes: unknown[] = [];
  const getClient = async () => ({
    from: () => ({
      select: () => ({
        eq: async (_col: string, owner: string) => ({
          data: remote.has(owner) ? [{ key: "weight-unit", ...remote.get(owner)! }] : [],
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
      if (args.p_key !== "weight-unit" || old?.revision !== args.p_expected_revision)
        return { data: 0, error: null };
      const rev = old.revision + 1;
      remote.set(args.p_expected_user, { value: args.p_value as WeightUnit, revision: rev });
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
    await wait(() => getAccountPreferenceStatus(a, "weight-unit") === "conflict");
    assert.equal(data.get(weightUnitKey(a)), "lb");
    assert.deepEqual(writes, []);
    assert.equal(resolveWeightUnitConflict(a, false), true);
    await wait(() => getAccountPreferenceStatus(a, "weight-unit") === "synced");
    assert.equal(data.get(weightUnitKey(a)), "kg");
    network.onLine = false;
    assert.equal(saveAccountPreference(a, "weight-unit", "lb"), true);
    remote.set(a, { value: "kg", revision: 4 });
    network.onLine = true;
    page.dispatchEvent(new Event("online"));
    await wait(() => getAccountPreferenceStatus(a, "weight-unit") === "conflict");
    assert.equal(resolveWeightUnitConflict(a, true), true);
    await wait(
      () => writes.length === 1 && getAccountPreferenceStatus(a, "weight-unit") === "synced",
    );
    assert.deepEqual(remote.get(a), { value: "lb", revision: 5 });
    stop();
    setAloOwner(b);
    stop = startAccountPreferenceSync(b, getClient);
    await wait(() => getAccountPreferenceStatus(b, "weight-unit") === "synced");
    assert.equal(data.get(weightUnitKey(b)), "kg");
    assert.equal(saveAccountPreference(a, "weight-unit", "kg"), false);
    assert.equal(saveAccountPreference(b, "weight-unit", 165), false);
    assert.equal(data.get(LEGACY_WEIGHT_UNIT_KEY), "lb");
    assert.equal(writes.length, 1);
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
