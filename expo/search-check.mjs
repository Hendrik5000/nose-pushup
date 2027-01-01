import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { organize } from "./conversation-layout.ts";
import { searchMiraHistory, miraHistoryHit, miraHistoryPreview } from "./mira-history-search.ts";
import { summarizeMiraSessionActivity } from "./mira-session-activity.ts";
import { createMiraChatTitle } from "./mira-chat-title.ts";
const items = [
  {
    id: "1",
    title: "Berlin",
    messages: [
      { role: "user", content: "Straße in Köln" },
      { role: "assistant", content: "Andere Antwort" },
    ],
  },
  {
    id: "2",
    title: "Sport",
    messages: [{ role: "assistant", content: "Übungen", plan: {} }],
    folder: "Kraft",
    pinned: true,
  },
];
assert.deepEqual(searchMiraHistory(items, "strasse KOLN berlin", "all"), [items[0]]);
assert.equal(miraHistoryHit(items[0], "strasse"), 0);
assert.equal(miraHistoryPreview(items[0], "koln"), "Du: Straße in Köln");
assert.deepEqual(searchMiraHistory(items, "", "plans"), [items[1]]);
assert.deepEqual(organize(items, items, "Kraft"), [items[1]]);
assert.equal(organize(items, items, "")[0].id, "2");
assert.equal(items[0].id, "1");
const days = summarizeMiraSessionActivity(
  [
    { updatedAt: new Date(2026, 11, 26) },
    { updatedAt: new Date(2027, 0, 1) },
    { updatedAt: new Date(2026, 11, 25) },
  ],
  new Date(2027, 0, 1),
);
assert.deepEqual(
  days.map((d) => d.count),
  [1, 0, 0, 0, 0, 0, 1],
);
if (existsSync("../src/apps/mira/mira-chat-title.ts")) {
  const web = await import("../src/apps/mira/mira-chat-title.ts");
  for (const q of [
    "Bitte hilf mir mit der Ernährung. Was ist gut?",
    "Hallo! Zweiter Satz",
    "Wie funktioniert das? Text",
    "Erkläre mir Fußball",
    "",
    "Köln. berlin. Österreich",
    "Äpfel 🍎 und Birnen",
  ])
    assert.equal(createMiraChatTitle(q), web.createMiraChatTitle(q));
}
console.log("Mira search, titles, activity and folders passed");
