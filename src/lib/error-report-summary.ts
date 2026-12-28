import { isDynamicImportFetchError } from "./module-load-error";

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
  message?: unknown;
  stack?: unknown;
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
    case "route_recovery":
    case "account_refresh":
      return source;
    default:
      return "Sonstiges";
  }
}

type Cause =
  | "App-Datei"
  | "Netzwerklimit"
  | "Netzwerk"
  | "Anmeldung"
  | "Berechtigung"
  | "Speicher"
  | "Server-Funktion"
  | "Interner Zustandsfehler";

/** Match known runtime signatures only; output never contains a message fragment. */
function reportCause(message: unknown, stack: unknown): Cause | undefined {
  if (typeof message !== "string") return undefined;
  if (/^Invariant failed(?:[.:]|$)/i.test(message))
    return typeof stack === "string" && /\bcreateServerFn(?:[-.]|\b)/.test(stack)
      ? "Server-Funktion"
      : "Interner Zustandsfehler";
  if (isDynamicImportFetchError(message)) return "App-Datei";
  if (
    /^(?:HTTP(?: error)?\s+429\b|too many requests\b|rate limit exceeded\b|failed to load resource:.*\b429\b)/i.test(
      message,
    )
  )
    return "Netzwerklimit";
  if (
    /^(?:failed to fetch\b|networkerror\b|network request failed\b|load failed\b|failed to load resource:.*\b(?:502|503|504)\b|alo ist gerade nicht erreichbar\b|keine verbindung zum internet\b)/i.test(
      message,
    )
  )
    return "Netzwerk";
  if (
    /^(?:HTTP(?: error)?\s+401\b|auth session missing\b|jwt expired\b|invalid jwt\b)/i.test(message)
  )
    return "Anmeldung";
  if (
    /^(?:HTTP(?: error)?\s+403\b|notallowederror\b|permission denied\b|access denied\b)/i.test(
      message,
    )
  )
    return "Berechtigung";
  if (/^(?:quotaexceedederror\b|storage quota exceeded\b|quota exceeded\b)/i.test(message))
    return "Speicher";
  return undefined;
}

/** Local, explicitly selected reports only. Do not copy raw routes, messages, timestamps or metadata. */
export function buildErrorReportSummary(reports: readonly SummaryInput[]) {
  const groups = new Map<
    string,
    { area: string; source: string; severity: string; status: string; cause?: Cause; count: number }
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
    const cause = reportCause(report.message, report.stack);
    const key = JSON.stringify([area, source, severity, status, cause]);
    const previous = groups.get(key);
    if (previous) previous.count++;
    else groups.set(key, { area, source, severity, status, ...(cause ? { cause } : {}), count: 1 });
  }
  return { type: "alo-local-error-summary", total: reports.length, groups: [...groups.values()] };
}
