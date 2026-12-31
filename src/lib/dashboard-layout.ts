/** Customizable home overview layout (order, size, visibility). */

export type WidgetSize = "sm" | "md" | "lg";

export type WidgetId =
  | "trainingProgress"
  | "readiness"
  | "briefing"
  | "quickActions"
  | "mood"
  | "water"
  | "notes"
  | "microChallenge"
  | "streakFreeze"
  | "recoveryCal"
  | "statsRing"
  | "reminder"
  | "miniBlock"
  | "tiles"
  | "pushupHero"
  | "weekPlan"
  | "weeklyReview"
  | "weeklyVolume"
  | "news"
  | "games"
  | "nexus"
  | "battleStats"
  | "dayStats"
  | "timetable"
  | "suggestions"
  | "tasks"
  | "week"
  | "pet"
  | "aiCoach"
  | "challenges"
  | "friends"
  | "history"
  | "exercises";

export type LayoutItem = {
  id: WidgetId;
  size: WidgetSize;
};

export type WidgetMeta = {
  id: WidgetId;
  label: string;
  description: string;
  defaultSize: WidgetSize;
};

export const WIDGET_CATALOG: WidgetMeta[] = [
  {
    id: "trainingProgress",
    label: "Trainingsfortschritt",
    description: "Tagesziel, Trainingsserie und Wochenfortschritt",
    defaultSize: "lg",
  },
  {
    id: "readiness",
    label: "Tagesform",
    description: "Datengestützte Readiness",
    defaultSize: "md",
  },
  {
    id: "briefing",
    label: "Tagesüberblick",
    description: "Kurzer Überblick",
    defaultSize: "md",
  },
  {
    id: "quickActions",
    label: "Schnellaktionen",
    description: "4 Shortcuts",
    defaultSize: "md",
  },
  { id: "mood", label: "Stimmung", description: "Check-in", defaultSize: "sm" },
  { id: "water", label: "Wasser", description: "Trinkziel", defaultSize: "sm" },
  {
    id: "notes",
    label: "Notizen",
    description: "Trainingsnotizen",
    defaultSize: "md",
  },
  {
    id: "microChallenge",
    label: "Micro-Challenge",
    description: "Tägliche Challenge",
    defaultSize: "md",
  },
  {
    id: "streakFreeze",
    label: "Serien-Schutz",
    description: "Streak absichern",
    defaultSize: "sm",
  },
  {
    id: "recoveryCal",
    label: "Recovery-Kalender",
    description: "Erholung",
    defaultSize: "md",
  },
  {
    id: "statsRing",
    label: "Bestwerte & Level",
    description: "Persönlicher Bestwert, Schritte und Level – ohne Tagesziel oder Serie",
    defaultSize: "lg",
  },
  {
    id: "reminder",
    label: "Smart Reminder",
    description: "Hinweis",
    defaultSize: "sm",
  },
  {
    id: "miniBlock",
    label: "Mini-Block",
    description: "Routine starten",
    defaultSize: "md",
  },
  {
    id: "tiles",
    label: "Navigation",
    description: "Chat, Health, AI…",
    defaultSize: "md",
  },
  {
    id: "pushupHero",
    label: "Push-Ups",
    description: "Haupt-Workout",
    defaultSize: "lg",
  },
  {
    id: "weekPlan",
    label: "Wochenplan",
    description: "Plan der Woche",
    defaultSize: "md",
  },
  {
    id: "weeklyVolume",
    label: "Wochen-Volumen",
    description: "Liegestütz-Wiederholungen der letzten 8 Wochen aus echten Einträgen",
    defaultSize: "md",
  },
  {
    id: "news",
    label: "News & Aktivität",
    description: "Alo-Updates und echte Postfach-Ereignisse, klickbar ins Postfach",
    defaultSize: "md",
  },
  {
    id: "games",
    label: "Spiele",
    description: "Echte Alo-Spiele aus dem Marketplace direkt öffnen",
    defaultSize: "md",
  },
  {
    id: "nexus",
    label: "Nexus",
    description: "Ungelesene Nachrichten aus deinen Favoriten-Räumen",
    defaultSize: "md",
  },
  {
    id: "battleStats",
    label: "Battles",
    description: "Echte Duell-Bilanz, aktive Battles und eigene Reps",
    defaultSize: "md",
  },
  {
    id: "dayStats",
    label: "Dein Tag",
    description: "Echte Kennzahlen: Reps heute, Serie, Woche",
    defaultSize: "md",
  },
  {
    id: "timetable",
    label: "Stundenplan",
    description: "Termine eintragen und ansehen (lokal gespeichert)",
    defaultSize: "md",
  },
  {
    id: "suggestions",
    label: "Vorschläge",
    description: "Regelbasiert aus deinen echten Kennzahlen",
    defaultSize: "md",
  },
  {
    id: "tasks",
    label: "Aufgaben",
    description: "Eigene To-dos anlegen und abhaken (lokal gespeichert)",
    defaultSize: "md",
  },
  {
    id: "week",
    label: "Wochenblick",
    description: "Kommende Termine und offene Aufgaben auf einen Blick",
    defaultSize: "md",
  },
  {
    id: "pet",
    label: "Alo Pet",
    description: "Dein Begleiter mit seiner Laune aus deinen Trainingstagen",
    defaultSize: "md",
  },
  {
    id: "weeklyReview",
    label: "Wochen-Review",
    description: "Rückblick",
    defaultSize: "md",
  },
  { id: "aiCoach", label: "KI-Coach", description: "Tipps", defaultSize: "md" },
  {
    id: "challenges",
    label: "Challenges",
    description: "Wettbewerbe",
    defaultSize: "md",
  },
  {
    id: "friends",
    label: "Freunde",
    description: "Aktivität",
    defaultSize: "md",
  },
  {
    id: "history",
    label: "Verlauf",
    description: "Letzte Workouts",
    defaultSize: "md",
  },
  {
    id: "exercises",
    label: "Weitere Übungen",
    description: "Bibliothek",
    defaultSize: "lg",
  },
];

// Alo 1.265: Das Dashboard ist die Start-Übersicht — der Standard enthält
// Trainings-Fortschritt, Tagesüberblick und die echten Zentrale-Widgets.
// Alo 1.270: Erweitert um Kennzahlen (dayStats), Stundenplan und Vorschläge —
// die Startseite soll direkt viele echte Infos zeigen.
// Alo 1.273: Erweitert um Aufgaben (tasks) — eigene To-dos direkt auf der
// Startseite, lokal gespeichert.
// Alo 1.274: Erweitert um den Wochenblick (week) — kommende Stundenplan-Termine
// und der echte Aufgaben-Stand, kombiniert aus den lokalen Widgets.
export const DEFAULT_LAYOUT: LayoutItem[] = [
  { id: "trainingProgress", size: "lg" },
  { id: "briefing", size: "md" },
  { id: "news", size: "md" },
  { id: "games", size: "md" },
  { id: "nexus", size: "md" },
  { id: "weeklyVolume", size: "md" },
  { id: "dayStats", size: "md" },
  { id: "timetable", size: "md" },
  { id: "suggestions", size: "md" },
  { id: "tasks", size: "md" },
  { id: "week", size: "md" },
];

// v2 was browser-wide. Its owner cannot be verified, so never assign it to an account.
const STORAGE_KEY_PREFIX = "np-dashboard-layout-v3:";
export const DASHBOARD_ACCOUNT_LOCAL_CHANGE = "alo-dashboard-account-local-change";
export const DASHBOARD_ACCOUNT_RESTORED = "alo-dashboard-account-restored";

export function dashboardLayoutStorageKey(scopeId?: string): string {
  const scope = scopeId?.trim();
  return `${STORAGE_KEY_PREFIX}${scope ? encodeURIComponent(scope) : "anonymous"}`;
}

function isWidgetId(v: unknown): v is WidgetId {
  return typeof v === "string" && WIDGET_CATALOG.some((w) => w.id === v);
}

function isSize(v: unknown): v is WidgetSize {
  return v === "sm" || v === "md" || v === "lg";
}

export type LayoutLoadResult = {
  layout: LayoutItem[];
  storageReadFailed: boolean;
};

const LAYOUT_FILE_TYPE = "alo-startseite";

export function layoutBackup(layout: readonly LayoutItem[]) {
  return { type: LAYOUT_FILE_TYPE, version: 1, layout };
}

/** Everything in the file must be known; a file that is only partly right changes nothing. */
export function parseLayoutBackup(text: string): LayoutItem[] {
  let file: { type?: unknown; version?: unknown; layout?: unknown } | null = null;
  try {
    file = JSON.parse(text);
  } catch {
    /* reported below */
  }
  const layout = file?.type === LAYOUT_FILE_TYPE && file.version === 1 ? file.layout : null;
  if (
    !Array.isArray(layout) ||
    !layout.every((item) => item && isWidgetId(item.id) && isSize(item.size)) ||
    new Set(layout.map((item) => item.id)).size !== layout.length
  )
    throw new Error("Das ist keine gültige Alo-Layout-Datei. Deine Übersicht bleibt, wie sie ist.");
  return layout.map(({ id, size }) => ({ id, size }));
}

export function loadLayoutResult(
  scopeId?: string,
  defaultLayout: readonly LayoutItem[] = DEFAULT_LAYOUT,
): LayoutLoadResult {
  const defaults = () => defaultLayout.map((x) => ({ ...x }));
  if (typeof window === "undefined") return { layout: defaults(), storageReadFailed: false };

  let raw: string | null;
  try {
    raw = window.localStorage.getItem(dashboardLayoutStorageKey(scopeId));
  } catch {
    return { layout: defaults(), storageReadFailed: true };
  }

  if (raw === null) return { layout: defaults(), storageReadFailed: false };

  try {
    const parsed = JSON.parse(raw) as LayoutItem[];
    if (!Array.isArray(parsed)) return { layout: defaults(), storageReadFailed: true };
    // An explicitly empty overview is a personal choice, not a missing default.
    if (parsed.length === 0) return { layout: [], storageReadFailed: false };
    const cleaned = parsed
      .filter((i) => i && isWidgetId(i.id) && isSize(i.size))
      .map((i) => ({ id: i.id, size: i.size }));
    const hasInvalidItems = cleaned.length !== parsed.length;
    // dedupe
    const seen = new Set<string>();
    const unique = cleaned.filter((i) => {
      if (seen.has(i.id)) return false;
      seen.add(i.id);
      return true;
    });
    const hasDuplicateItems = unique.length !== cleaned.length;
    return {
      layout: unique.length ? unique : defaults(),
      storageReadFailed: hasInvalidItems || hasDuplicateItems,
    };
  } catch {
    return { layout: defaults(), storageReadFailed: true };
  }
}

export function loadLayout(
  scopeId?: string,
  defaultLayout: readonly LayoutItem[] = DEFAULT_LAYOUT,
): LayoutItem[] {
  return loadLayoutResult(scopeId, defaultLayout).layout;
}

export function saveLayout(layout: LayoutItem[], scopeId?: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(dashboardLayoutStorageKey(scopeId), JSON.stringify(layout));
    try {
      if (scopeId?.startsWith("home:"))
        window.dispatchEvent(
          new CustomEvent(DASHBOARD_ACCOUNT_LOCAL_CHANGE, {
            detail: { scope: scopeId },
          }),
        );
    } catch {
      /* the local write still succeeded */
    }
    return true;
  } catch {
    return false;
  }
}

export type LayoutPersistResult = "saved" | "read-failed" | "write-failed";

export type ResolvedDashboardWidget<T> = {
  item: LayoutItem;
  body: T | null | undefined;
};

/** Renderers must report whether their React element is expected to produce visible widget content. */
export type DashboardWidgetRender<T> = {
  body: T | null | undefined;
  hasRenderableContent: boolean;
};

function hasRenderableContent(value: unknown): boolean {
  if (value === null || value === undefined || typeof value === "boolean" || value === "") {
    return false;
  }
  return !Array.isArray(value) || value.some(hasRenderableContent);
}

export function resolveDashboardWidgets<T>(
  layout: readonly LayoutItem[],
  supportedIds: readonly WidgetId[] | undefined,
  renderWidget: (id: WidgetId, size: WidgetSize) => DashboardWidgetRender<T>,
): {
  widgets: ResolvedDashboardWidget<T>[];
  hasRenderableWidgets: boolean;
  visibleIds: Set<WidgetId>;
} {
  const supported = supportedIds ? new Set(supportedIds) : null;
  const widgets: ResolvedDashboardWidget<T>[] = [];
  const visibleIds = new Set<WidgetId>();
  for (const item of layout) {
    if (supported && !supported.has(item.id)) continue;
    const rendered = renderWidget(item.id, item.size);
    widgets.push({ item, body: rendered.body });
    if (rendered.hasRenderableContent && hasRenderableContent(rendered.body)) {
      visibleIds.add(item.id);
    }
  }
  return { widgets, hasRenderableWidgets: visibleIds.size > 0, visibleIds };
}

/** Move a widget relative to the nearest supported neighbor without dropping hidden layout items. */
export function moveDashboardWidget(
  layout: readonly LayoutItem[],
  id: WidgetId,
  direction: -1 | 1,
  supportedIds?: readonly WidgetId[],
): LayoutItem[] | null {
  const from = layout.findIndex((item) => item.id === id);
  const supported = supportedIds ? new Set(supportedIds) : null;
  if (from < 0 || (supported && !supported.has(id))) return null;

  let to = from + direction;
  while (to >= 0 && to < layout.length && supported && !supported.has(layout[to]!.id)) {
    to += direction;
  }
  if (to < 0 || to >= layout.length) return null;

  const next = [...layout];
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}

export function persistLayoutIfReadable(
  layout: LayoutItem[],
  storageReadFailed: boolean,
  scopeId?: string,
): LayoutPersistResult {
  if (storageReadFailed) return "read-failed";
  return saveLayout(layout, scopeId) ? "saved" : "write-failed";
}

export function resetLayout(defaultLayout: readonly LayoutItem[] = DEFAULT_LAYOUT): LayoutItem[] {
  return defaultLayout.map((x) => ({ ...x }));
}

export function widgetMeta(id: WidgetId): WidgetMeta {
  return (
    WIDGET_CATALOG.find((w) => w.id === id) ?? {
      id,
      label: id,
      description: "",
      defaultSize: "md",
    }
  );
}

export function nextSize(s: WidgetSize): WidgetSize {
  if (s === "sm") return "md";
  if (s === "md") return "lg";
  return "sm";
}

export function sizeClass(s: WidgetSize): string {
  if (s === "sm") return "col-span-1";
  if (s === "lg") return "col-span-1 md:col-span-3 xl:col-span-4 min-h-[12rem]";
  return "col-span-1 md:col-span-2";
}

export function sizeLabel(s: WidgetSize): string {
  if (s === "sm") return "Klein";
  if (s === "md") return "Mittel";
  return "Groß";
}
