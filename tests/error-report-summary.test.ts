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
    {
      area: "Admin",
      source: "unhandledrejection",
      severity: "error",
      status: "open",
      cause: "Interner Zustandsfehler",
      count: 10,
    },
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

test("recognized runtime causes are safe fixed categories, never raw detail or private tokens", () => {
  const sources = [
    {
      message:
        "Failed to fetch dynamically imported module: https://private.test/app.js?secret=private-token",
      cause: "App-Datei",
    },
    { message: "HTTP 429 private-account", cause: "Netzwerklimit" },
    { message: "Failed to fetch private-address", cause: "Netzwerk" },
    { message: "JWT expired private-token", cause: "Anmeldung" },
    { message: "HTTP 403 private-service", cause: "Berechtigung" },
    { message: "QuotaExceededError: private-storage", cause: "Speicher" },
  ];
  const reports = sources.map(({ message }) => ({
    message,
    route: "/games?private-game",
    source: "unhandledrejection",
    severity: "error",
  }));
  const summary = buildErrorReportSummary(reports);
  assert.deepEqual(
    summary.groups.map((group) => group.cause),
    sources.map(({ cause }) => cause),
  );
  assert.doesNotMatch(JSON.stringify(summary), /private/);
  assert.equal(summary.total, reports.length);
  assert.equal(
    buildErrorReportSummary([
      {
        ...reports[0],
        route: "/games",
        source: "api",
        severity: "error",
        message: "private-user said HTTP 429",
      },
    ]).groups[0].cause,
    undefined,
  );
});

test("server-function invariant is distinguishable without exposing its stack or URLs", () => {
  const groups = buildErrorReportSummary([
    {
      route: "/games?private",
      source: "unhandledrejection",
      severity: "error",
      message: "Invariant failed",
      stack: "at x (https://private.test/assets/createServerFn-secret.js:3:42)",
    },
    {
      route: "/games?also-private",
      source: "unhandledrejection",
      severity: "error",
      message: "Invariant failed",
      stack: "at private-component",
    },
  ]).groups;
  assert.deepEqual(
    groups.map((group) => group.cause),
    ["Server-Funktion", "Interner Zustandsfehler"],
  );
  assert.doesNotMatch(JSON.stringify(groups), /private|secret|https/);
});
