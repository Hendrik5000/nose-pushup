import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { countOtherPostfachMatches, searchPostfachItems } from "../src/lib/postfach-search";
import type { PostfachItem } from "../src/lib/friends/postfach";

const base: PostfachItem = {
  id: "PRIVATE-INTERNAL-ID",
  fromUserId: "PRIVATE-USER-ID",
  refId: null,
  fromName: "Jürgen",
  fromAvatarUrl: null,
  kind: "missed_call",
  createdAt: "2026-12-24T00:00:00Z",
  readAt: null,
  resolvedAt: null,
  resolution: null,
  mode: null,
  durationS: null,
  targetReps: null,
  expiresAt: null,
  battleId: null,
  callKind: "audio",
  featureTitle: null,
  featureBody: null,
};
const update: PostfachItem = {
  ...base,
  id: "update",
  kind: "feature_release",
  fromName: "Alo",
  featureTitle: "Mira Studio",
  featureBody: "Entwürfe anzeigen",
};

test("search is case-insensitive, token based, and does not mutate or reveal hidden IDs", () => {
  const list = [base, update];
  assert.deepEqual(searchPostfachItems(list, "  JÜRGEN    anruf "), [base]);
  assert.deepEqual(searchPostfachItems(list, "mira entwürfe"), [update]);
  assert.deepEqual(searchPostfachItems(list, "PRIVATE-INTERNAL-ID"), []);
  assert.deepEqual(searchPostfachItems(list, "PRIVATE-USER-ID"), []);
  assert.deepEqual(searchPostfachItems(list, " "), list);
  assert.deepEqual(searchPostfachItems([update], "Jürgen"), []);
  assert.equal(list.length, 2);
});

test("search uses only locally filtered current-account items and resets independently", () => {
  const source = readFileSync("src/components/postfach/PostfachPage.tsx", "utf8");
  assert.ok(source.includes("search.epoch === ownerEpoch"));
  assert.ok(source.includes("owner === getAloOwner() ? postfach.items : []"));
  assert.ok(source.includes('changeSearch("")'));
  assert.ok(source.includes("!searchActive &&"));
  assert.ok(source.includes("setClearIntent(null)"));
  assert.ok(source.includes("owner, filter, searchQuery, ownerEpoch"));
});

test("search folds accent and sharp-s variants without using another item to match a term", () => {
  const friend = { ...base, fromName: "Groß Jürgen" };
  assert.deepEqual(searchPostfachItems([friend, update], "gross jurgen anruf"), [friend]);
  assert.deepEqual(searchPostfachItems([friend, update], "mira entwurfe"), [update]);
  assert.deepEqual(searchPostfachItems([friend, update], "jurgen mira"), []);
});

test("broaden count includes distinct loaded matches outside only the selected view", () => {
  const another = { ...base, id: "another" };
  assert.equal(countOtherPostfachMatches([base, another, another, update], [base], "jurgen"), 1);
  assert.equal(countOtherPostfachMatches([base, update], [base], "jurgen"), 0);
  assert.equal(countOtherPostfachMatches([update], [], "jurgen"), 0);
  assert.equal(countOtherPostfachMatches([base, update], [], " "), 0);
});

test("broaden control preserves query, guards account epoch, and does not request more data", () => {
  const source = readFileSync("src/components/postfach/PostfachPage.tsx", "utf8");
  const count = source.slice(
    source.indexOf("const otherMatches ="),
    source.indexOf("const open = visible"),
  );
  assert.match(count, /owner === getAloOwner\(\)/);
  assert.match(count, /!postfach\.isGuest/);
  assert.match(count, /filter !== "tasks"/);
  assert.match(count, /countOtherPostfachMatches\(postfach.items, visible, searchQuery\)/);
  const control = source.slice(
    source.indexOf("{otherMatches > 0"),
    source.indexOf("Alle durchsuchen"),
  );
  assert.match(control, /ownerEpoch !== getAloOwnerEpoch\(\)/);
  assert.match(control, /setFilter\("all"\)/);
  assert.doesNotMatch(control, /changeSearch|reload|fetch|markRead/);
});
