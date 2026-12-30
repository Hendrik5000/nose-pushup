import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import {
  rewardAccent,
  rewardFrame,
  rewardName,
  showFrame,
  wearFrame,
  wornFrame,
} from "../src/lib/rewards";
import { isCustomAccentColor } from "../src/lib/theme";

const stored = new Map<string, string>();
let full = false;
const dataset: Record<string, string> = {};
Object.assign(globalThis, {
  localStorage: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (full) throw new Error("QuotaExceededError");
      stored.set(key, value);
    },
    removeItem: (key: string) => stored.delete(key),
  },
  document: { documentElement: { dataset } },
});
beforeEach(() => {
  stored.clear();
  full = false;
  showFrame(null);
});

test("everything the shop sells does something", () => {
  const sql = readdirSync("supabase/migrations")
    .map((file) => readFileSync(`supabase/migrations/${file}`, "utf8"))
    .join("\n");
  const rows = sql.match(/insert into public\.shop_items[^;]*;/gi)!.join("\n");
  const sold = [...rows.matchAll(/^\s*\('(\w+)', '[^']*', '[^']*', '(\w+)'/gm)];
  assert.equal(sold.length, 5);
  for (const [, id, kind] of sold) {
    assert.equal(rewardFrame(id) !== null, kind === "frame", id);
    assert.equal(isCustomAccentColor(rewardAccent(id)), kind === "theme", id);
  }
});

test("a ring belongs to one account and goes away with it", () => {
  assert.equal(wearFrame("alex", "gold"), true);
  assert.equal(dataset.aloFrame, "gold");
  showFrame("mia");
  assert.equal(dataset.aloFrame, undefined);
  showFrame("alex");
  assert.equal(dataset.aloFrame, "gold");
  wearFrame("alex", null);
  assert.equal(wornFrame("alex"), null);
  assert.equal(dataset.aloFrame, undefined);
});

test("without room on the device nothing pretends to be worn", () => {
  full = true;
  assert.equal(wearFrame("alex", "flame"), false);
  assert.equal(dataset.aloFrame, undefined);
});

test("rewards are called what Alo calls them; unknown ones keep their own name", () => {
  assert.equal(rewardName({ id: "streak_freeze", name: "Streak-Freeze" }), "Serien-Schutz");
  assert.equal(rewardName({ id: "new", name: "Neu" }), "Neu");
  for (const id of ["toString", "constructor", "__proto__"]) {
    assert.equal(rewardName({ id, name: "Neu" }), "Neu");
  }
  assert.equal(rewardFrame("toString"), null);
});
