import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { summarizeMiraSessionActivity } from "../src/lib/mira-session-activity.ts";

const page = readFileSync("src/components/mira/SuperAiPage.tsx", "utf8");
const chart = readFileSync("src/components/mira/MiraConversationActivity.tsx", "utf8");
const style = readFileSync("src/mira-history-polish.css", "utf8");

test("only the Mira history view locks the outer document and keeps the dock outside its scroller", () => {
  assert.match(page, /data-mira-history=\{sportAiView === "history" \|\| undefined\}/);
  assert.match(
    style,
    /html:root:has\(\.alo-mobile-shell\[data-alo-mira\] main\[data-mira-history\]\)/,
  );
  assert.match(style, /height: var\(--alo-mira-history-height\) !important/);
  assert.match(style, /\.alo-module-surface \{[\s\S]*?overflow: hidden !important/);
  assert.match(style, /main\[data-mira-history\] \{[\s\S]*?overflow-y: auto !important/);
  assert.match(style, /> \.alo-shell-dock \{\s*grid-row: 2/);
  assert.match(style, /--alo-mira-history-height: clamp/);
});

test("history keeps all actions, with no giant card or third-party color", () => {
  const section = page.slice(
    page.indexOf('{sportAiView === "history" && ('),
    page.indexOf('{sportAiView === "chat" && (', page.indexOf('{sportAiView === "history" && (')),
  );
  assert.match(section, /startNewSession/);
  assert.match(
    section,
    /switchSession\(session.id, null, miraHistoryHit\(session, sessionQuery\)\)/,
  );
  assert.match(section, /setSessionQuery/);
  assert.match(section, /setSessionFilter/);
  assert.match(section, /alo-mira-history-list/);
  assert.match(style, /background: light-dark\(#fff, #000\) !important/);
  assert.match(style, /\.sport-ai-session-row \{[\s\S]*?min-height: 58px/);
  assert.match(style, /\.sport-ai-session-filters button\[aria-pressed="true"\]/);
  assert.match(style, /\.sport-ai-session-search input \{[\s\S]*?border: 0 !important/);
});

test("activity is a collapsed disclosure and truthful counts remain available", () => {
  assert.match(chart, /<details[\s\S]*?<summary/);
  assert.match(chart, /Gesprächsaktivität · 7 Tage/);
  assert.match(chart, /if \(total === 0\) return null/);
  assert.match(chart, /role="listitem"/);
  assert.match(chart, /bg-foreground/);
  const now = new Date(2026, 11, 25, 16);
  const activity = summarizeMiraSessionActivity(
    [
      { updatedAt: new Date(2026, 11, 20, 12).toISOString() },
      { updatedAt: new Date(2026, 11, 20, 14).toISOString() },
      { updatedAt: new Date(2026, 11, 23, 12).toISOString() },
    ],
    now,
  );
  assert.equal(activity.length, 7);
  assert.deepEqual(
    activity.map((d) => d.count),
    [0, 2, 0, 0, 1, 0, 0],
  );
});
