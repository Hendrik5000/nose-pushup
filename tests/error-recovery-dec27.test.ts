import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { hasRecentIdenticalReport } from "../src/lib/error-report-dedup.ts";
import { runReportedTask } from "../src/lib/reported-task.ts";

test("identical game route query is deduplicated without hiding another game, severity or recurrence", () => {
  const now = 1_000_000;
  const report = {
    message: "network failure",
    route: "/games?game=chess",
    source: "unhandledrejection",
    severity: "error",
    ts: new Date(now - 1000).toISOString(),
  };
  assert.equal(hasRecentIdenticalReport([report], report, now), true);
  assert.equal(
    hasRecentIdenticalReport([report], { ...report, route: "/games?game=kupferkern" }, now),
    false,
  );
  assert.equal(hasRecentIdenticalReport([report], { ...report, severity: "warning" }, now), false);
  assert.equal(
    hasRecentIdenticalReport([report], { ...report, source: "console.error" }, now),
    false,
  );
  assert.equal(hasRecentIdenticalReport([{ ...report, fixed: true }], report, now), false);
  assert.equal(
    hasRecentIdenticalReport(
      [{ ...report, ts: new Date(now - 30_000).toISOString() }],
      report,
      now,
    ),
    false,
  );
  assert.equal(
    hasRecentIdenticalReport([{ ...report, ts: new Date(now + 1000).toISOString() }], report, now),
    false,
  );
});

test("recovery captures actual rejected and synchronous failures without a second rejection", async () => {
  const reports: unknown[] = [];
  const report = (error: unknown) => {
    reports.push(error);
  };
  const error = new Error("failed");
  assert.equal(await runReportedTask(() => 1, report), true);
  assert.equal(await runReportedTask(() => Promise.reject(error), report), false);
  assert.equal(
    await runReportedTask(() => {
      throw error;
    }, report),
    false,
  );
  assert.deepEqual(reports, [error, error]);
  assert.equal(
    await runReportedTask(
      () => Promise.reject(error),
      () => {
        throw Error("reporter failed");
      },
    ),
    false,
  );
});

test("root protects route recovery and background account refresh without removing its identity guards", () => {
  const root = readFileSync("src/routes/__root.tsx", "utf8");
  assert.match(root, /await router\.invalidate\(\);\s*reset\(\);/);
  assert.match(root, /runReportedTask\(\(\) => router\.invalidate\(\), reportRefreshFailure\)/);
  assert.match(
    root,
    /runReportedTask\(\(\) => queryClient\.invalidateQueries\(\), reportRefreshFailure\)/,
  );
  assert.match(
    root,
    /observeAloAuthSession\(event, nextUserId\)[\s\S]*?clearSensitiveClientStorage\(\)[\s\S]*?runReportedTask\(\(\) => router\.invalidate/,
  );
  assert.match(root, /Kontosynchronisierung unterbrochen/);
  assert.match(root, /Erneutes Laden fehlgeschlagen/);
  const local = readFileSync("src/lib/error-reports.ts", "utf8");
  assert.match(local, /route = window\.location\.pathname \+ window\.location\.search/);
  assert.match(
    local,
    /hasRecentIdenticalReport\([\s\S]*?\{ message: ser\.message, route, source, severity \}/,
  );
  const outbound = local.slice(local.indexOf("const sanitized = buildSanitizedErrorReport"));
  assert.match(outbound, /pathname: window\.location\.pathname/);
  assert.doesNotMatch(
    outbound.slice(0, outbound.indexOf("void sendSanitizedErrorReport")),
    /ser\.message|stack|location\.search/,
  );
});
