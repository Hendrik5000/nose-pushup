import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync("src/components/postfach/PostfachPage.tsx", "utf8");

test("actionable invitations precede reminders and history in navigation order", () => {
  const open = page.search(/<section\s+aria-labelledby="postfach-open"/);
  const reminders = page.search(/<section\s+aria-labelledby="postfach-reminders"/);
  const history = page.search(/<section\s+aria-labelledby="postfach-history"/);
  assert.ok(open >= 0 && reminders > open && history > reminders);
  assert.ok(page.includes('filter === "tasks" || (filter === "all" && !searchActive)'));
});

test("task reminders are scoped to the current account and account epoch", () => {
  assert.ok(page.includes("reminderState.epoch === ownerEpoch"));
  assert.ok(page.includes("[owner, ownerEpoch, postfach.isGuest]"));
  assert.ok(page.includes("getAloOwnerEpoch() !== ownerEpoch"));
  assert.ok(page.includes("!reminderCurrent"));
});
