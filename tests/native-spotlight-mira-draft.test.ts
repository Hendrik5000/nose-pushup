import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createSpotlightAccountScope } from "../expo/spotlight-scope";
import { prepareSpotlightMiraDraft, spotlightMiraQuery } from "../expo/spotlight-mira-draft";

function fixture() {
  const scope = createSpotlightAccountScope();
  scope.update("member-a");
  return { scope, lease: scope.capture("member-a") };
}

test("visibility and transfer use identical normalized typed text", () => {
  assert.equal(spotlightMiraQuery("  Frage   an Mira  "), "Frage an Mira");
  for (const query of ["", " ", "x", "x".repeat(121), "a\u0000b", null])
    assert.equal(spotlightMiraQuery(query), null);
});

test("typed Spotlight text becomes an unsent local draft", () => {
  const { lease } = fixture();
  assert.deepEqual(prepareSpotlightMiraDraft(lease, lease, "  2+2  ", "", false), {
    status: "ready",
    draft: "2+2",
  });
  assert.deepEqual(prepareSpotlightMiraDraft(lease, lease, "Training?", "Mein Entwurf  ", false), {
    status: "ready",
    draft: "Mein Entwurf  \nTraining?",
  });
});

test("a stale owner or reused old epoch cannot seed another Mira composer", () => {
  const { lease, scope } = fixture();
  scope.update("member-b");
  const other = scope.capture("member-b");
  assert.deepEqual(prepareSpotlightMiraDraft(lease, other, "privat", "", false), {
    status: "stale",
  });
  scope.update("member-a");
  assert.deepEqual(
    prepareSpotlightMiraDraft(lease, scope.capture("member-a"), "privat", "", false),
    { status: "stale" },
  );
});

test("a different active account or mismatching token is refused even if both leases are current", () => {
  const { lease } = fixture();
  const other = createSpotlightAccountScope();
  other.update("member-b");
  assert.deepEqual(prepareSpotlightMiraDraft(other.capture("member-b"), lease, "x", "", false), {
    status: "stale",
  });
  other.update("member-a");
  assert.deepEqual(prepareSpotlightMiraDraft(other.capture("member-a"), lease, "x", "", false), {
    status: "stale",
  });
});

test("voice, dictation and in-flight requests can reject without changing the draft", () => {
  const { lease } = fixture();
  assert.deepEqual(prepareSpotlightMiraDraft(lease, lease, "Frage", "Bestehend", true), {
    status: "busy",
  });
});

test("empty, oversized, hidden-control and non-text queries do not get transferred", () => {
  const { lease } = fixture();
  for (const query of [
    "",
    "  ",
    "x",
    "x".repeat(121),
    "a\u0000b",
    "a\nb",
    { text: "private" },
    null,
  ])
    assert.deepEqual(prepareSpotlightMiraDraft(lease, lease, query, "Bestehend", false), {
      status: "invalid",
    });
});

test("query respects the composer limit without truncating or replacing an existing draft", () => {
  const { lease } = fixture();
  const previous = "x".repeat(5997);
  assert.deepEqual(prepareSpotlightMiraDraft(lease, lease, "yy", previous, false), {
    status: "ready",
    draft: previous + "\nyy",
  });
  assert.deepEqual(prepareSpotlightMiraDraft(lease, lease, "yyy", previous, false), {
    status: "too-long",
  });
});

test("Shell handoff only appends via the local prompt setter and navigates to existing Mira", () => {
  const source = readFileSync(new URL("../expo/index.js", import.meta.url), "utf8");
  const start = source.indexOf("  function draftFromSpotlight(query, source) {");
  const end = source.indexOf("  const back = ", start);
  assert.ok(start >= 0 && end > start);
  const handoff = source.slice(start, end);
  assert.match(handoff, /promptRef\.current/);
  assert.match(handoff, /P\(result\.draft\)/);
  assert.match(handoff, /go\("Mira"\)/);
  assert.match(handoff, /sending\.current/);
  assert.match(handoff, /request\.current/);
  assert.match(handoff, /talk/);
  assert.match(handoff, /listening/);
  assert.doesNotMatch(handoff, /askMira\(|send\(|store\.choose\(|\bH\(|vault\.|\.rpc\(/);
});
