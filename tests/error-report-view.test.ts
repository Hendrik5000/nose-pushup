import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { errorReportPath, visibleErrorReports } from "../src/lib/error-report-view";

const samples = [
  {
    id: "1",
    ts: "",
    message: "Failed to fetch",
    route: "/sports?private=alpha",
    source: "console.error",
    severity: "warning" as const,
  },
  {
    id: "2",
    ts: "",
    message: "Invariant failed",
    route: "/profile",
    source: "unhandledrejection",
    severity: "error" as const,
    fixed: true,
    stack: "private technical details",
  },
  {
    id: "3",
    ts: "",
    message: "Network error",
    route: "/settings#internal",
    source: "window.onerror",
    severity: "error" as const,
  },
];

test("filters status and local message searches without changing report order or contents", () => {
  assert.deepEqual(
    visibleErrorReports(samples, "open", "").map((r) => r.id),
    ["1", "3"],
  );
  assert.deepEqual(
    visibleErrorReports(samples, "fixed", " invariant ").map((r) => r.id),
    ["2"],
  );
  assert.deepEqual(
    visibleErrorReports(samples, "all", "ERROR").map((r) => r.id),
    ["1", "2", "3"],
  );
  assert.deepEqual(
    visibleErrorReports(samples, "open", "/sports").map((r) => r.id),
    ["1"],
  );
  assert.deepEqual(visibleErrorReports(samples, "all", "private"), []);
  assert.equal(samples[1].fixed, true);
});

test("route summary hides query and hash; original is not modified", () => {
  assert.equal(errorReportPath(samples[0].route), "/sports");
  assert.equal(errorReportPath(samples[2].route), "/settings");
  assert.equal(errorReportPath(""), "/");
  assert.equal(samples[0].route, "/sports?private=alpha");
});

test("technical details are collapsed, all loaded reports are paginated and copying is explicit", () => {
  const panel = readFileSync("src/components/ErrorReportsPanel.tsx", "utf8");
  assert.match(panel, /<details[\s\S]*?<summary[\s\S]*?Technische Details/);
  assert.doesNotMatch(panel, /<details\s+open|max-h-72/);
  assert.match(panel, /currentPage \* PAGE_SIZE/);
  assert.match(panel, /aria-label="Fehlerberichte durchsuchen"/);
  assert.match(panel, /aria-pressed=\{filter === id\}/);
  assert.match(panel, /navigator.clipboard.writeText\(exportErrorReportsJson\(\)\)/);
  assert.match(panel, /unabhängig vom Filter/);
  assert.match(panel, /markReportFixed\(r.id\)/);
  assert.match(panel, /disabled=\{open.length === reports.length\}/);
  assert.doesNotMatch(panel, /fetch\(|supabase|sendSanitizedErrorReport/);
});

test("refresh is available even when no local reports are stored", () => {
  const panel = readFileSync("src/components/ErrorReportsPanel.tsx", "utf8");
  assert.match(panel, /if \(reports.length === 0\)[\s\S]*?onClick=\{refresh\}/);
});
