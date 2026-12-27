type ReportIdentity = {
  message: string;
  route: string;
  source: string;
  severity: string;
};

type PreviousReport = ReportIdentity & { ts: string; fixed?: boolean };

/** A real new error must not disappear behind a prior warning or a marked report. */
export function hasRecentIdenticalReport(
  reports: readonly PreviousReport[],
  current: ReportIdentity,
  now: number,
): boolean {
  return reports.some((report) => {
    const age = now - Date.parse(report.ts);
    return (
      !report.fixed &&
      age >= 0 &&
      age < 30_000 &&
      report.message === current.message &&
      report.route === current.route &&
      report.source === current.source &&
      report.severity === current.severity
    );
  });
}
