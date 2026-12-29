import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  frequentHomeAppSuggestions,
  rememberHomeAppOpen,
  forgetRecentHomeApps,
  homeRecentAppsStorageKey,
} from "../src/lib/home-recent-apps.ts";
const now = 1_700_000_000_000;
function store() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}
const catalog = [{ id: "mira" }, { id: "nexus" }, { id: "training" }];
test("frequency uses only actual local opens, handles recency and account separation", () => {
  const storage = store();
  for (const [id, offset] of [
    ["mira", 0],
    ["nexus", 1],
    ["mira", 2],
    ["mira", 3],
    ["training", 4],
    ["nexus", 5],
  ] as const)
    rememberHomeAppOpen(storage, "a", id, now + offset);
  assert.deepEqual(frequentHomeAppSuggestions(storage, "a", catalog, now + 5), [
    { app: catalog[0], observedOpens: 3 },
    { app: catalog[1], observedOpens: 2 },
  ]);
  assert.deepEqual(frequentHomeAppSuggestions(storage, "b", catalog, now + 5), []);
  assert.deepEqual(frequentHomeAppSuggestions(storage, "a", catalog, now + 31 * 86400000), []);
  forgetRecentHomeApps(storage, "a");
  assert.deepEqual(frequentHomeAppSuggestions(storage, "a", catalog, now + 5), []);
});
test("legacy recents count only one actual observation; unknown IDs cannot appear", () => {
  const storage = store();
  storage.setItem(homeRecentAppsStorageKey("a"), JSON.stringify([{ id: "mira", at: now }]));
  assert.deepEqual(frequentHomeAppSuggestions(storage, "a", catalog, now), []);
  rememberHomeAppOpen(storage, "a", "mira", now + 1);
  rememberHomeAppOpen(storage, "a", "admin", now + 2);
  rememberHomeAppOpen(storage, "a", "admin", now + 3);
  assert.deepEqual(frequentHomeAppSuggestions(storage, "a", catalog, now + 3), [
    { app: catalog[0], observedOpens: 2 },
  ]);
});
test("long usage is bounded and shown with an honest lower bound", () => {
  const storage = store();
  for (let i = 0; i < 20; i++) rememberHomeAppOpen(storage, "a", "mira", now + i);
  assert.equal(frequentHomeAppSuggestions(storage, "a", catalog, now + 20)[0].observedOpens, 12);
  const source = readFileSync(
    new URL("../src/components/DashboardSuggestionsCard.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /Mind\. 12/);
  assert.match(source, /getAloOwnerEpoch\(\) !== epoch/);
  assert.match(source.replace(/\s+/g, " "), /ohne Analyse privater Inhalte/);
});
