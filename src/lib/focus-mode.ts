/** Device-local focus timer and explicitly chosen in-Alo distraction preferences.
 * No system-wide app blocking or notification permission changes.
 */
export const FOCUS_MINUTES = 25;
export const FOCUS_DURATIONS = [15, 25, 45, 60, 90] as const;
export type FocusDuration = (typeof FOCUS_DURATIONS)[number];
export const FOCUS_APPS = [
  { id: "mira", label: "Mira", to: "/ai" },
  { id: "training", label: "Training", to: "/training" },
  { id: "health", label: "Health", to: "/health" },
  { id: "browser", label: "Browser", to: "/browser" },
  { id: "nexus", label: "Nexus", to: "/chat" },
] as const;
export type FocusAppId = (typeof FOCUS_APPS)[number]["id"];
export type FocusOptions = {
  duration: FocusDuration;
  allowedApps: FocusAppId[];
  filterDistractions: boolean;
};
const DEFAULT_FOCUS_OPTIONS: FocusOptions = {
  duration: FOCUS_MINUTES,
  allowedApps: ["mira", "training"],
  filterDistractions: false,
};
export type FocusState = { endsAt: number | null; options?: FocusOptions };

function validFocusOptions(raw: unknown): raw is FocusOptions {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const input = raw as Partial<FocusOptions>;
  return (
    FOCUS_DURATIONS.some((value) => value === input.duration) &&
    Array.isArray(input.allowedApps) &&
    input.allowedApps.length <= FOCUS_APPS.length &&
    input.allowedApps.every((id) => FOCUS_APPS.some((app) => app.id === id)) &&
    new Set(input.allowedApps).size === input.allowedApps.length &&
    typeof input.filterDistractions === "boolean"
  );
}
export function focusOptions(state: FocusState): FocusOptions {
  const input = validFocusOptions(state.options) ? state.options : DEFAULT_FOCUS_OPTIONS;
  return {
    duration: input.duration,
    allowedApps: [...input.allowedApps],
    filterDistractions: input.filterDistractions,
  };
}
export function isValidFocusState(raw: unknown, now = Date.now()): raw is FocusState {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const candidate = raw as Partial<FocusState>;
  if (candidate.options !== undefined && !validFocusOptions(candidate.options)) return false;
  const duration = candidate.options?.duration ?? FOCUS_MINUTES;
  const endsAt = candidate.endsAt;
  return (
    endsAt === null ||
    (typeof endsAt === "number" &&
      Number.isSafeInteger(endsAt) &&
      endsAt > 0 &&
      endsAt <= now + duration * 60_000)
  );
}
export function normalizeFocusState(raw: unknown, now = Date.now()): FocusState {
  return isValidFocusState(raw, now)
    ? { endsAt: raw.endsAt, ...(raw.options ? { options: focusOptions(raw) } : {}) }
    : stopFocus();
}
export function startFocus(now: number = Date.now(), options?: FocusOptions): FocusState {
  const state =
    options && validFocusOptions(options)
      ? { options: focusOptions({ endsAt: null, options }) }
      : {};
  return { endsAt: now + (state.options?.duration ?? FOCUS_MINUTES) * 60000, ...state };
}
export function stopFocus(previous?: FocusState): FocusState {
  return { endsAt: null, ...(previous?.options ? { options: focusOptions(previous) } : {}) };
}
export function configureFocus(options: FocusOptions): FocusState {
  return validFocusOptions(options)
    ? { endsAt: null, options: focusOptions({ endsAt: null, options }) }
    : stopFocus();
}
export function focusRemainingMs(state: FocusState, now: number = Date.now()): number {
  if (state.endsAt === null) return 0;
  return Math.min(focusOptions(state).duration * 60_000, Math.max(0, state.endsAt - now));
}
export function focusExpired(state: FocusState, now: number = Date.now()): boolean {
  return state.endsAt !== null && now >= state.endsAt;
}
export function shouldFilterFocusDistractions(state: FocusState, now = Date.now()): boolean {
  return (
    state.endsAt !== null && !focusExpired(state, now) && focusOptions(state).filterDistractions
  );
}
export function formatFocusRemaining(ms: number): string {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
