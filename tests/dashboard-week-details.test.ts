import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync("src/components/DashboardWeekCard.tsx", "utf8");
const rows = source.slice(
  source.indexOf("group.map(({ entry, status, date })"),
  source.indexOf("{hidden > 0 && !showAll"),
);

test("week preview offers native expandable appointment details with stable local-date identity", () => {
  assert.match(rows, /key=\{`\$\{entry\.id\}-\$\{formatDayKey\(date\)\}`\}/);
  assert.match(rows, /<details className="group">/);
  const summary = rows.slice(rows.indexOf("<summary"), rows.indexOf("</summary>"));
  assert.match(summary, /entry.title/);
  assert.match(summary, /entry.start\}–\{entry.end/);
  assert.match(summary, /status === "running"/);
  assert.doesNotMatch(summary, /<button|entry.room|entry.teacher/);
});

test("only stored optional details appear after opening a selected weekly appointment", () => {
  const details = rows.slice(rows.indexOf("</summary>"));
  assert.match(details, /date.toLocaleDateString\("de-DE"/);
  assert.match(details, /year: "numeric"/);
  assert.match(details, /entry.room \? \(/);
  assert.match(details, /Raum \/ Ort: \{entry.room\}/);
  assert.match(details, /entry.teacher \? \(/);
  assert.match(details, /Lehrkraft: \{entry.teacher\}/);
  assert.match(details, /Wöchentliche Stundenplanvorlage/);
  assert.doesNotMatch(rows, /localStorage|onClick|fetch\(|persist\(/);
});
