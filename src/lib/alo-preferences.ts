/**
 * Alo 1.226 + 1.227: Barrierefreiheits-Einstellungen (gerätelokal)
 * und Alo 1.228: lokale Nutzungsstatistik (App-Öffnungen).
 */

export type TextScale = "standard" | "gross" | "xxl";
export type MotionPreference = "system" | "reduced";

export type A11yPrefs = {
  textScale: TextScale;
  motion: MotionPreference;
};

export const DEFAULT_A11Y_PREFS: A11yPrefs = { textScale: "standard", motion: "system" };

export const TEXT_SCALE_LABELS: Record<TextScale, string> = {
  standard: "Standard",
  gross: "Groß",
  xxl: "Sehr groß",
};

export const MOTION_LABELS: Record<MotionPreference, string> = {
  system: "Systemeinstellung",
  reduced: "Weniger Bewegung",
};

export function normalizeA11yPrefs(raw: unknown): A11yPrefs {
  if (typeof raw !== "object" || raw === null) return { ...DEFAULT_A11Y_PREFS };
  const candidate = raw as Partial<A11yPrefs>;
  const textScale =
    candidate.textScale === "gross" || candidate.textScale === "xxl" ? candidate.textScale : "standard";
  const motion = candidate.motion === "reduced" ? "reduced" : "system";
  return { textScale, motion };
}

/** data-Attribute für <html>: von CSS ausgewertet, kein Inline-Stil. */
export function a11yDataAttributes(prefs: A11yPrefs): Record<string, string> {
  const attrs: Record<string, string> = {};
  if (prefs.textScale !== "standard") attrs["data-alo-text-scale"] = prefs.textScale;
  if (prefs.motion === "reduced") attrs["data-alo-motion"] = "reduced";
  return attrs;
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
      if (isTrackedApp(key) && typeof iso === "string" && iso.length > 0) {
        store.firstOpenedAt[key] = iso;
      }
    }
  }
  return store;
}

export function trackAppOpen(store: UsageStore, key: TrackedApp, now: Date = new Date()): UsageStore {
  return {
    opens: { ...store.opens, [key]: (store.opens[key] ?? 0) + 1 },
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

/** Top-n Apps nach Öffnungen; nur echte Zählungen, keine Erfundene. */
export function topApps(store: UsageStore, limit = 5): { key: TrackedApp; opens: number }[] {
  return Object.entries(store.opens)
    .filter(([key, opens]) => isTrackedApp(key) && opens > 0)
    .map(([key, opens]) => ({ key: key as TrackedApp, opens }))
    .sort((a, b) => b.opens - a.opens)
    .slice(0, limit);
}
