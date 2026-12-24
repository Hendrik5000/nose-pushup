import assert from "node:assert/strict";
import test from "node:test";
import { formatPostfachCopy } from "../src/lib/postfach-copy";
import type { PostfachItem } from "../src/lib/friends/postfach";

const update: PostfachItem = {
  id: "private-message-id",
  kind: "feature_release",
  fromUserId: "private-user-id",
  refId: "private-reference",
  fromName: "Alo",
  fromAvatarUrl: "private-avatar",
  createdAt: "invalid",
  readAt: null,
  resolvedAt: null,
  resolution: null,
  mode: null,
  durationS: null,
  targetReps: null,
  expiresAt: null,
  battleId: null,
  callKind: null,
  featureTitle: "Mira Studio",
  featureBody: "Entwürfe\nVorschau",
};

test("plain text copy contains full displayed text and no internal metadata", () => {
  const text = formatPostfachCopy(update, new Date("2026-12-24T00:00:00Z"));
  assert.equal(text, "Mira Studio\nEntwürfe\nVorschau\nZeitpunkt unbekannt");
  assert.doesNotMatch(text, /private-/);
  const known = formatPostfachCopy({ ...update, createdAt: "2026-12-23T09:00:00Z" });
  assert.match(known, /23\.12\.2026/);
  assert.doesNotMatch(known, /Zeitpunkt unbekannt/);
});

test("expired invitation text uses known status without exposing route IDs", () => {
  const item: PostfachItem = {
    ...update,
    kind: "battle_invitation",
    fromName: "Testkonto",
    expiresAt: "2026-12-22T00:00:00Z",
    battleId: "private-battle-id",
  };
  const copied = formatPostfachCopy(item, new Date("2026-12-24T00:00:00Z"));
  assert.match(copied, /Testkonto/);
  assert.match(copied, /Abgelaufen$/);
  assert.doesNotMatch(copied, /private-/);
});
