import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const editor = readFileSync("src/components/DailyGoalEditor.tsx", "utf8");
const training = readFileSync("src/components/TrainingDashboard.tsx", "utf8");
const css = readFileSync("src/alo-mobile.css", "utf8");

test("goal editor restores focus after the change button commits to the DOM", () => {
  assert.match(
    editor,
    /useLayoutEffect\(\(\) => \{[\s\S]*?draft === null && restoreFocus\.current && openButton\.current[\s\S]*?openButton\.current\.focus\(\)/,
  );
  assert.match(
    editor,
    /const close = \(\) => \{\s*restoreFocus\.current = true;\s*setDraft\(null\)/,
  );
  assert.doesNotMatch(editor, /requestAnimationFrame\(/);
});
test("same-account identity object replacement does not reset training data or remount goal editor", () => {
  assert.match(training, /const accountId = user\.id;/);
  // loadAttempt only changes when the person asks for another try or the connection returns.
  assert.match(training, /\}, \[accountId, initialDisplayName, loadAttempt\]\);/);
  assert.doesNotMatch(training, /\}, \[user\]\);/);
});
test("compact portals keep their grid and children constrained and may wrap", () => {
  assert.match(css, /\.alo-home-portals \{[^}]*grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(
    css,
    /\.alo-home-portals > a \{[^}]*flex-wrap: wrap;[^}]*min-width: 0;[^}]*max-width: 100%;[^}]*overflow-wrap: break-word/,
  );
  assert.match(css, /\.alo-home-portals a > span:last-child \{[^}]*max-width: 100%/);
});
