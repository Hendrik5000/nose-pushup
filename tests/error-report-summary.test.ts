import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildErrorReportSummary } from "../src/lib/error-report-summary.ts";
import { visibleErrorReports } from "../src/lib/error-report-view.ts";

test("report summary only uses allowlisted labels and aggregated counts", () => {
  const samples = [
    {
      id: "private-id",
      userId: "private-user",
      ts: "private-date",
      message: "private-message",
      stack: "private-stack",
      route: "/ai/private-route?token=private-token",
      source: "unhandledrejection",
      severity: "error",
      fixed: false,
      extra: { key: "private-extra" },
    },
    { route: "/ai/#private-hash", source: "unhandledrejection", severity: "error" },
    {
      route: "/private-unknown",
      source: "private-source",
      severity: "private-severity",
      fixed: true,
    },
  ];
  const summary = buildErrorReportSummary(samples);
  assert.deepEqual(summary, {
    type: "alo-local-error-summary",
    total: 3,
    groups: [
      { area: "Mira", source: "unhandledrejection", severity: "error", status: "open", count: 2 },
      { area: "Sonstiges", source: "Sonstiges", severity: "unknown", status: "marked", count: 1 },
    ],
  });
  assert.doesNotMatch(JSON.stringify(summary), /private/);
  assert.equal(samples[0].route, "/ai/private-route?token=private-token");
});

test("filtered report summary uses all matching rows and not the current page or hidden reports", () => {
  const reports = Array.from({ length: 12 }, (_, index) => ({
    id: String(index),
    ts: "",
    message: index === 11 ? "different" : "Invariant failed",
    route: "/admin",
    source: "unhandledrejection",
    severity: "error" as const,
    fixed: index === 8,
  }));
  const visible = visibleErrorReports(reports, "open", "invariant");
  assert.deepEqual(buildErrorReportSummary(visible).groups, [
    { area: "Admin", source: "unhandledrejection", severity: "error", status: "open", count: 10 },
  ]);
  assert.equal(buildErrorReportSummary([]).total, 0);
});

test("UI offers an explicit filtered summary and keeps raw export in a warned disclosure", () => {
  const panel = readFileSync("src/components/ErrorReportsPanel.tsx", "utf8");
  assert.match(panel, /buildErrorReportSummary\(visible\)/);
  assert.match(panel, /disabled=\{copying \|\| !visible.length\}/);
  assert.match(panel, /onClick=\{copySummary\}/);
  assert.match(
    panel,
    /<details[\s\S]*?Vollständiger Export[\s\S]*?persönliche Inhalte[\s\S]*?onClick=\{copyAll\}/,
  );
  assert.match(panel, /if \(copyLock.current \|\| !visible.length\) return;/);
  assert.doesNotMatch(panel, /fetch\(|supabase|sendSanitizedErrorReport/);
});
