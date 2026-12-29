/**
 * Alo 1.226 + 1.227: Barrierefreiheits-Einstellungen (gerätelokal)
 * und Alo 1.228: lokale Nutzungsstatistik (App-Öffnungen).
 */

import type { EffectsPreference } from "./alo-effects";

export type TextScale = "standard" | "gross" | "xxl";
export type MotionPreference = "system" | "reduced" | "subtle" | "dynamic";
export type ContrastPreference = "standard" | "hoch";

export type A11yPrefs = {
  textScale: TextScale;
  motion: MotionPreference;
  contrast: ContrastPreference;
  effects: EffectsPreference;
};

export const DEFAULT_A11Y_PREFS: A11yPrefs = {
  textScale: "standard",
  motion: "system",
  contrast: "standard",
  effects: "auto",
};

export const TEXT_SCALE_LABELS: Record<TextScale, string> = {
  standard: "Standard",
  gross: "Groß",
  xxl: "Sehr groß",
};

export const MOTION_LABELS: Record<MotionPreference, string> = {
  system: "Automatisch",
  subtle: "Dezent",
  dynamic: "Dynamisch",
  reduced: "Aus",
};

export const CONTRAST_LABELS: Record<ContrastPreference, string> = {
  standard: "Standard",
  hoch: "Hoher Kontrast",
};

export const EFFECTS_LABELS: Record<EffectsPreference, string> = {
  auto: "Automatisch",
  full: "Volle Effekte",
  reduced: "Weniger Effekte",
};

export function normalizeA11yPrefs(raw: unknown): A11yPrefs {
  if (typeof raw !== "object" || raw === null) return { ...DEFAULT_A11Y_PREFS };
  const candidate = raw as Partial<A11yPrefs>;
  const textScale =
    candidate.textScale === "gross" || candidate.textScale === "xxl"
      ? candidate.textScale
      : "standard";
  const motion =
    candidate.motion === "reduced" ||
    candidate.motion === "subtle" ||
    candidate.motion === "dynamic"
      ? candidate.motion
      : "system";
  const contrast = candidate.contrast === "hoch" ? "hoch" : "standard";
  const effects =
    candidate.effects === "full" || candidate.effects === "reduced" ? candidate.effects : "auto";
  return { textScale, motion, contrast, effects };
}

/** data-Attribute für <html>: von CSS ausgewertet, kein Inline-Stil. */
export function a11yDataAttributes(prefs: A11yPrefs): Record<string, string> {
  const attrs: Record<string, string> = {};
  if (prefs.textScale !== "standard") attrs["data-alo-text-scale"] = prefs.textScale;
  if (prefs.motion !== "system") attrs["data-alo-motion"] = prefs.motion;
  if (prefs.contrast === "hoch") attrs["data-alo-contrast"] = "hoch";
  return attrs;
}

/** Local hints only. Unsupported browsers keep their normal effects. */
export function shouldSimplifyEffects(device: {
  hardwareConcurrency?: number;
  deviceMemory?: number;
  connection?: { saveData?: boolean };
}): boolean {
  return (
    device.connection?.saveData === true ||
    (device.hardwareConcurrency ?? Infinity) <= 4 ||
    (device.deviceMemory ?? Infinity) <= 4
  );
}

/** Wendet die data-Attribute auf <html> an (Boot in __root + Live-Änderung im Panel). */
export function applyA11yPrefsToDocument(prefs: A11yPrefs, doc: Document): void {
  const attrs = a11yDataAttributes(prefs);
  const auto =
    prefs.motion === "system" &&
    !!doc.defaultView &&
    shouldSimplifyEffects(doc.defaultView.navigator);
  if (auto) attrs["data-alo-motion"] = "subtle";
  // Alo's own choice for a modest device, not the person's wish for calm (`alo-alive.ts`).
  if (auto) doc.documentElement.setAttribute("data-alo-motion-auto", "");
  else doc.documentElement.removeAttribute("data-alo-motion-auto");
  for (const name of ["data-alo-text-scale", "data-alo-motion", "data-alo-contrast"]) {
    if (attrs[name]) doc.documentElement.setAttribute(name, attrs[name]);
    else doc.documentElement.removeAttribute(name);
  }
}

// ——— Nutzungsstatistik (Alo 1.228) ———

export type UsageStore = {
  opens: Record<string, number>; // App-Key -> Anzahl
  firstOpenedAt: Record<string, string>; // App-Key -> ISO
};

export const TRACKED_APPS = [
  "health",
  "workout",
  "coach",
  "nexus",
  "mira",
  "marketplace",
  "games",
  "browser",
  "sports",
  "football",
  "settings",
  "postfach",
  "exercises",
  "programs",
  "clubs",
] as const;

export type TrackedApp = (typeof TRACKED_APPS)[number];

export function isTrackedApp(key: string): key is TrackedApp {
  return (TRACKED_APPS as readonly string[]).includes(key);
}

export function emptyUsageStore(): UsageStore {
  return { opens: {}, firstOpenedAt: {} };
}

export function normalizeUsageStore(raw: unknown): UsageStore {
  const store = emptyUsageStore();
  if (typeof raw !== "object" || raw === null) return store;
  const candidate = raw as Partial<UsageStore>;
  if (typeof candidate.opens === "object" && candidate.opens !== null) {
    for (const [key, n] of Object.entries(candidate.opens)) {
      if (isTrackedApp(key) && typeof n === "number" && Number.isInteger(n) && n >= 0) {
        store.opens[key] = Math.min(1_000_000, n);
      }
    }
  }
  if (typeof candidate.firstOpenedAt === "object" && candidate.firstOpenedAt !== null) {
    for (const [key, iso] of Object.entries(candidate.firstOpenedAt)) {
      if (
        isTrackedApp(key) &&
        typeof iso === "string" &&
        iso.length <= 30 &&
        Number.isFinite(Date.parse(iso))
      ) {
        store.firstOpenedAt[key] = iso;
      }
    }
  }
  return store;
}

export function trackAppOpen(
  store: UsageStore,
  key: TrackedApp,
  now: Date = new Date(),
): UsageStore {
  return {
    opens: { ...store.opens, [key]: Math.min(1_000_000, (store.opens[key] ?? 0) + 1) },
    firstOpenedAt: store.firstOpenedAt[key]
      ? store.firstOpenedAt
      : { ...store.firstOpenedAt, [key]: now.toISOString() },
  };
}

export const APP_LABELS: Record<TrackedApp, string> = {
  health: "Health",
  workout: "Training",
  coach: "Coach",
  nexus: "Nexus Chat",
  mira: "Mira",
  marketplace: "Marketplace",
  games: "Spiele",
  browser: "Browser",
  sports: "Sports",
  football: "Football",
  settings: "Einstellungen",
  postfach: "Postfach",
  exercises: "Übungen",
  programs: "Programme",
  clubs: "Clubs",
};

/** Route-Zuordnung für die ehrliche Öffnungs-Zählung (Alo 1.228). */
const PATH_PREFIXES: readonly (readonly [TrackedApp, string])[] = [
  ["health", "/health"],
  ["workout", "/workout"],
  ["workout", "/training"],
  ["coach", "/coach"],
  ["nexus", "/chat"],
  ["mira", "/ai"],
  ["marketplace", "/marketplace"],
  ["games", "/games"],
  ["browser", "/browser"],
  ["sports", "/sports"],
  ["football", "/football"],
  ["settings", "/settings"],
  ["postfach", "/postfach"],
  ["exercises", "/exercises"],
  ["programs", "/programs"],
  ["clubs", "/clubs"],
];

export function trackedAppForPath(pathname: string): TrackedApp | null {
  for (const [app, prefix] of PATH_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(prefix + "/")) return app;
  }
  return null;
}

/** Top-n Apps nach Öffnungen; nur echte Zählungen, keine Erfundene. */
export function topApps(store: UsageStore, limit = 5): { key: TrackedApp; opens: number }[] {
  return Object.entries(store.opens)
    .filter(([key, opens]) => isTrackedApp(key) && opens > 0)
    .map(([key, opens]) => ({ key: key as TrackedApp, opens }))
    .sort((a, b) => b.opens - a.opens)
    .slice(0, limit);
}
