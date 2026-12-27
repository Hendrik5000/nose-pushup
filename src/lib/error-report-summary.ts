const AREAS = {
  "/": "Start",
  "/ai": "Mira",
  "/mira": "Mira",
  "/chat": "Nexus",
  "/admin": "Admin",
  "/areas": "App-Bibliothek",
  "/profile": "Einstellungen",
  "/settings": "Einstellungen",
  "/postfach": "Postfach",
  "/games": "Spiele",
  "/marketplace": "Marketplace",
  "/sports": "Sport",
  "/training": "Training",
  "/health": "Health",
} as const;

type SummaryInput = {
  route?: unknown;
  source?: unknown;
  severity?: unknown;
  fixed?: unknown;
};

function reportArea(route: unknown): string {
  if (typeof route !== "string" || !route.startsWith("/")) return "Sonstiges";
  const path = route.split(/[?#]/, 1)[0];
  const area = "/" + (path.split("/")[1] ?? "");
  return Object.hasOwn(AREAS, area) ? AREAS[area as keyof typeof AREAS] : "Sonstiges";
}

function reportSource(source: unknown): string {
  switch (source) {
    case "window.onerror":
    case "unhandledrejection":
    case "console.error":
    case "api":
    case "service_worker":
      return source;
    default:
      return "Sonstiges";
  }
}

/** Local, explicitly selected reports only. Do not copy raw routes, messages, timestamps or metadata. */
export function buildErrorReportSummary(reports: readonly SummaryInput[]) {
  const groups = new Map<
    string,
    { area: string; source: string; severity: string; status: string; count: number }
  >();
  for (const report of reports) {
    const area = reportArea(report.route);
    const source = reportSource(report.source);
    const severity =
      report.severity === "error" || report.severity === "warning" || report.severity === "info"
        ? report.severity
        : "unknown";
    const status =
      report.fixed === true
        ? "marked"
        : report.fixed === false || report.fixed === undefined
          ? "open"
          : "unknown";
    const key = JSON.stringify([area, source, severity, status]);
    const previous = groups.get(key);
    if (previous) previous.count++;
    else groups.set(key, { area, source, severity, status, count: 1 });
  }
  return { type: "alo-local-error-summary", total: reports.length, groups: [...groups.values()] };
}
