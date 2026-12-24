import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { searchPostfachItems } from "../src/lib/postfach-search";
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
