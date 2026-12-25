import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { MiraConversationActivity } from "../src/components/mira/MiraConversationActivity";
import { summarizeMiraSessionActivity } from "../src/lib/mira-session-activity";

const page = readFileSync(
  new URL("../src/components/mira/SuperAiPage.tsx", import.meta.url),
  "utf8",
);
const component = readFileSync(
  new URL("../src/components/mira/MiraConversationActivity.tsx", import.meta.url),
  "utf8",
);

const localTimestamp = (year: number, month: number, day: number, hour = 9) =>
  new Date(year, month, day, hour).toISOString();

test("Mira session activity counts conversations across the latest seven local calendar days", () => {
  const now = new Date(2026, 11, 9, 16, 45);
  const sessions = [
    { updatedAt: localTimestamp(2026, 11, 3) },
    { updatedAt: localTimestamp(2026, 11, 7) },
    { updatedAt: localTimestamp(2026, 11, 9, 8) },
    { updatedAt: localTimestamp(2026, 11, 9, 15) },
    { updatedAt: localTimestamp(2026, 11, 2) },
    { updatedAt: localTimestamp(2026, 11, 10) },
    { updatedAt: "not-a-date" },
  ];

  const activity = summarizeMiraSessionActivity(sessions, now);
  assert.deepEqual(
    activity.map(({ date, count }) => [date.getMonth(), date.getDate(), count]),
    [
      [11, 3, 1],
      [11, 4, 0],
      [11, 5, 0],
      [11, 6, 0],
      [11, 7, 1],
      [11, 8, 0],
      [11, 9, 2],
    ],
  );
  assert.equal(activity.length, 7);
  assert.equal(now.getDate(), 9, "the caller's date is not mutated");
});

test("Mira activity handles a month boundary and returns seven empty days without sessions", () => {
  const now = new Date(2027, 0, 3, 12);
  const activity = summarizeMiraSessionActivity(
    [{ updatedAt: localTimestamp(2026, 11, 28) }, { updatedAt: localTimestamp(2027, 0, 3) }],
    now,
  );

  assert.deepEqual(
    activity.map(({ date, count }) => [date.getMonth(), date.getDate(), count]),
    [
      [11, 28, 1],
      [11, 29, 0],
      [11, 30, 0],
      [11, 31, 0],
      [0, 1, 0],
      [0, 2, 0],
      [0, 3, 1],
    ],
  );
  assert.deepEqual(
    summarizeMiraSessionActivity([], now).map(({ count }) => count),
    [0, 0, 0, 0, 0, 0, 0],
  );
});

test("Mira chart hides an empty week and renders seven accessible theme-colored items", () => {
  const now = new Date(2026, 11, 9, 12);
  assert.equal(MiraConversationActivity({ sessions: [], now }), null);

  const chart = MiraConversationActivity({
    sessions: [{ updatedAt: localTimestamp(2026, 11, 9) }],
    now,
  });
  assert.ok(chart);
  assert.equal(chart.type, "details");
  assert.equal(chart.props["aria-label"], "Mira-Gesprächsaktivität der letzten sieben Tage");
  const children = Array.isArray(chart.props.children)
    ? chart.props.children
    : [chart.props.children];
  assert.equal(children[0].type, "summary");
  assert.equal(chart.props.open, undefined);
  const list = children.find((child) => child?.props?.role === "list");
  assert.ok(list);
  assert.equal(list.props.children.length, 7);
  assert.equal(list.props.children[6].props.role, "listitem");
  const dayItems = list.props.children;
  assert.deepEqual(
    dayItems.map((item) => item.props.children[2].props.children),
    [3, 4, 5, 6, 7, 8, 9],
  );
  assert.deepEqual(
    dayItems.map((item) => item.props.children[3].props.children),
    ["Do", "Fr", "Sa", "So", "Mo", "Di", "Mi"],
  );
  assert.match(list.props.children[0].props["aria-label"], /3\. Dezember/);
});

test("the compact chart appears only in history and exposes each day accessibly", () => {
  const historyStart = page.indexOf('{sportAiView === "history" && (');
  const historyEnd = page.indexOf('{sportAiView === "chat" && (', historyStart);
  const history = page.slice(historyStart, historyEnd);

  assert.ok(historyStart >= 0 && historyEnd > historyStart);
  assert.match(history, /<MiraConversationActivity sessions=\{sessions\} \/>/);
  assert.doesNotMatch(history, /＋/);
  assert.doesNotMatch(page, /<Plus\b/);
  assert.match(component, /if \(total === 0\) return null/);
  assert.match(component, /role="list"/);
  assert.match(component, /role="listitem"/);
  assert.match(component, /aria-label=\{`\$\{fullDate\}: \$\{count\}/);
  assert.match(component, /formatAloCalendarDayLabel\(date\)/);
  assert.match(component, /bg-foreground/);
  assert.match(component, /text-muted-foreground/);
  assert.doesNotMatch(component, /supabase|listAlo|loadSessions/);
});
