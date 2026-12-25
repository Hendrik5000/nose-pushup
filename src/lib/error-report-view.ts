import type { ErrorReport } from "./error-reports";

export type ErrorReportFilter = "all" | "open" | "fixed";

export function errorReportPath(route: string): string {
  return route.split(/[?#]/, 1)[0] || "/";
}

export function visibleErrorReports(
  reports: readonly ErrorReport[],
  filter: ErrorReportFilter,
  query: string,
): ErrorReport[] {
  const needle = query.trim().toLocaleLowerCase("de-DE");
  return reports.filter((report) => {
    if (filter === "open" && report.fixed) return false;
    if (filter === "fixed" && !report.fixed) return false;
    if (!needle) return true;
    return [report.message, errorReportPath(report.route), report.source, report.severity].some(
      (value) => value.toLocaleLowerCase("de-DE").includes(needle),
    );
  });
}
