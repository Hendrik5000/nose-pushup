import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const page = readFileSync("src/components/postfach/PostfachPage.tsx", "utf8");
const bar = readFileSync("src/components/postfach/PostfachFilterBar.tsx", "utf8");
const source = page
  .match(/const confirmedItems =([\s\S]*?)const showInbox =/)?.[0]
  .replace("const showInbox =", "");
assert.ok(source);

type Item = { type: string; unread: boolean };
const items = [
  { type: "invites", unread: true },
  { type: "invites", unread: false },
  { type: "calls", unread: true },
  { type: "updates", unread: true },
];

function evaluate(overrides: Record<string, unknown> = {}) {
  const postfach = {
    isGuest: false,
    available: true,
    loading: false,
    syncStatus: { failed: false, lastConfirmed: "confirmed" },
    items,
  };
  return vm.runInNewContext(`${source}\n({count: confirmedItems.length, ...badgeCounts})`, {
    owner: "account",
    getAloOwner: () => "account",
    postfach,
    now: new Date("2026-12-26T12:00:00Z"),
    filterAloNotifications: (rows: Item[], filter: string) =>
      rows.filter((item) => (filter === "unread" ? item.unread : item.type === filter)),
    reminderCurrent: true,
    reminderError: false,
    reminders: [{ id: "due" }],
    ...overrides,
  });
}
test("category badges use unread confirmed items and separate local reminders", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(evaluate())), {
    count: 3,
    invites: 1,
    calls: 1,
    updates: 1,
    tasks: 1,
  });
});
test("account mismatch, guest, failure and incomplete sync suppress unrelated counts", () => {
  for (const overrides of [
    { owner: "wrong", reminderCurrent: false },
    { postfach: { isGuest: true }, reminderCurrent: false },
    { postfach: { available: true, loading: true }, reminderError: true },
    { postfach: { available: true, syncStatus: { failed: true } }, reminderError: true },
    {
      postfach: { available: true, syncStatus: { failed: false, lastConfirmed: null } },
      reminderError: true,
    },
  ]) {
    assert.deepEqual(JSON.parse(JSON.stringify(evaluate(overrides))), {
      count: 0,
      invites: 0,
      calls: 0,
      updates: 0,
      tasks: 0,
    });
  }
});
test("only positive counts are presented, with accessible meaning and compact cap", () => {
  assert.match(bar, /id !== "all" && count > 0/);
  assert.match(bar, /count > 99 \? "99\+"/);
  assert.match(bar, /fällige oder bald fällige Aufgaben/);
  assert.match(bar, /ungelesene Meldungen/);
  assert.match(page, /unreadCount=\{confirmedItems.length\}/);
});
