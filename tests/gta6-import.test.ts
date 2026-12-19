import assert from "node:assert/strict";
import test from "node:test";
import { confirmGta6Import, parseGta6Import, GTA6_IMPORT_LIMIT } from "../src/lib/gta6-import";
import {
  createGta6Progress,
  scopeGta6Storage,
  loadGta6Progress,
  saveGta6Progress,
  GTA6_PROGRESS_STORAGE_KEY,
  GTA6_BACKUP_STORAGE_KEY,
  recordGta6VehiclePurchase,
  addGta6Money,
  addGta6Marker,
  addGta6Collectible,
} from "../src/lib/gta6-progress";

function fixture() {
  const data = new Map<string, string>();
  const raw = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
  const first = scopeGta6Storage(raw, "a/b")!;
  const second = scopeGta6Storage(raw, "a%2Fb")!;
  const current = createGta6Progress();
  const next = createGta6Progress();
  next.missions = [];
  addGta6Money(next, -22.5, "Kosten");
  addGta6Collectible(next, "Ring", "Eigener");
  addGta6Marker(next, "Hafen", "Shop", "");
  recordGta6VehiclePurchase(next, { name: "Test", className: "SUV", price: 10 });
  return { data, raw, first, second, current, next, json: JSON.stringify(next, null, 2) };
}

test("preview is read-only, confirmation backs up only the active account and can be reversed", () => {
  const { first, second, data, raw, current, next, json } = fixture();
  assert.deepEqual(parseGta6Import(json), next);
  assert.throws(() => confirmGta6Import(raw, current, json));
  assert.throws(() => confirmGta6Import(null, current, json));
  assert.equal(data.size, 0);
  saveGta6Progress(first, current);
  assert.deepEqual(confirmGta6Import(first, current, json), next);
  assert.deepEqual(loadGta6Progress(first), next);
  assert.equal(second.getItem(GTA6_PROGRESS_STORAGE_KEY), null);
  assert.equal(second.getItem(GTA6_BACKUP_STORAGE_KEY), null);
  const backup = first.getItem(GTA6_BACKUP_STORAGE_KEY)!;
  assert.deepEqual(confirmGta6Import(first, next, backup), current);
  assert.deepEqual(JSON.parse(first.getItem(GTA6_BACKUP_STORAGE_KEY)!), next);
});

test("invalid exports never trigger backup or replacement", () => {
  const { first, current, next, data } = fixture();
  for (const value of [
    "{",
    "[]",
    "{}",
    " ".repeat(GTA6_IMPORT_LIMIT + 1),
    ...[
      { userId: "other" },
      { updatedAt: "bad" },
      { storyPercent: 101 },
      { money: "12" },
      { missions: [current.missions[0], current.missions[0]] },
      { garage: [{ ...next.garage[0], history: [null] }] },
      { garage: [{ ...next.garage[0], className: "unknown" }] },
      { moneyLog: [{ ...next.moneyLog[0], amount: 0 }] },
      { markers: [{ ...next.markers[0], label: " " }] },
      { collectibles: [{ ...next.collectibles[0], found: 1 }] },
    ].map((patch) => JSON.stringify({ ...next, ...patch })),
  ]) {
    assert.throws(() => confirmGta6Import(first, current, value));
  }
  assert.equal(data.size, 0);
});

test("blocked backup and failed replacement preserve the original and notify subscribers", () => {
  for (const fail of [GTA6_BACKUP_STORAGE_KEY, GTA6_PROGRESS_STORAGE_KEY]) {
    const { first, current, json, raw } = fixture();
    saveGta6Progress(first, current);
    const write = raw.setItem;
    raw.setItem = (key, value) => {
      if (key.startsWith(fail + ":")) throw new Error("quota");
      write(key, value);
    };
    let warned = false;
    first.subscribe!(() => {
      warned = first.blocked!();
    });
    assert.throws(() => confirmGta6Import(first, current, json));
    assert.equal(warned, true);
    assert.deepEqual(loadGta6Progress(first), current);
    raw.setItem = write;
    assert.equal(saveGta6Progress(first, current), true);
    assert.equal(warned, false);
  }
});

test("unreadable or stale progress cannot be overwritten by import", () => {
  const { first, current, next, json, raw, data } = fixture();
  saveGta6Progress(first, next);
  assert.throws(() => confirmGta6Import(first, current, json), /geändert/);
  raw.getItem = () => {
    throw new Error("denied");
  };
  const fallback = loadGta6Progress(first);
  assert.equal(saveGta6Progress(first, fallback), false);
  assert.throws(() => confirmGta6Import(first, fallback, json));
  assert.deepEqual([...data.values()], [JSON.stringify(next)]);
});
