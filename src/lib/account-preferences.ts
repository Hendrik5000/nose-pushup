import { validCodeRepository } from "./alo-code-repository-preference";
import { validWeightUnit } from "./weight-units";
import { validThemeFavorites, type ThemeFavorites } from "./theme-account-favorites";
import { validGameFavoritePreference, type GameFavoritePreference } from "./game-account-favorites";
import {
  GAME_CONTROL_KEYS,
  isGameControlKey,
  validGameAccountControls,
  type GameAccountControls,
} from "./game-account-controls";
import {
  validDockAccountSnapshot,
  sameDockAccountSnapshot,
  type DockAccountSnapshot,
} from "./dock-account-snapshot";
import { normalizeMiraReplyPreferences, type MiraReplyPreferences } from "./mira-reply-preferences";
import { SKILL_IDS } from "./life-rpg";
import { isSpaceSchedulePreference, type SpaceSchedulePreference } from "./space-schedule";
import {
  validDashboardAccountSnapshot,
  sameDashboardAccountSnapshot,
  type DashboardAccountSnapshot,
} from "./dashboard-account-snapshot";

export const ACCOUNT_PREFERENCE_KEYS = [
  "profile-look",
  "mira-model",
  "mira-gemini-mode",
  "mira-reply",
  "mira-mascot",
  "mira-tempo",
  "marketplace-interests",
  "life-look",
  "space-schedule",
  "dashboard-layout",
  "dock-layout",
  "game-favorites",
  "theme-favorites",
  "weight-unit",
  "alo-code-repository",
  ...GAME_CONTROL_KEYS,
] as const;
export type PreferenceKey = (typeof ACCOUNT_PREFERENCE_KEYS)[number];
export type MiraModel = "auto" | "gemini-4-hydrogen" | "gemini-3.1-flash-lite" | "openrouter/free";
export type ProfileLook = {
  banner: number | "own";
  frame: boolean;
  place: number;
  picture: string;
};
export type LifeLook = { frame: string; badge: string };
export type MarketplaceInterestPreference = "fitness" | "games" | "organize" | "connect";
export type PreferenceValue =
  | ProfileLook
  | MiraModel
  | MiraReplyPreferences
  | LifeLook
  | SpaceSchedulePreference
  | DashboardAccountSnapshot
  | DockAccountSnapshot
  | GameAccountControls
  | string
  | MarketplaceInterestPreference[]
  | GameFavoritePreference
  | ThemeFavorites;
export const DEFAULT_PROFILE_LOOK: ProfileLook = {
  banner: 0,
  frame: false,
  place: 50,
  picture: "",
};
const models = ["auto", "gemini-4-hydrogen", "gemini-3.1-flash-lite", "openrouter/free"] as const;
const mascots = [
  "pixel",
  "orbit",
  "nova",
  "mochi",
  "koa",
  "pip",
  "flux",
  "axel",
  "terra",
  "luna",
  "drako",
];
const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const only = (value: Record<string, unknown>, keys: string[]) =>
  Object.keys(value).every((key) => keys.includes(key));

export function isPreferenceKey(value: unknown): value is PreferenceKey {
  return ACCOUNT_PREFERENCE_KEYS.some((key) => value === key);
}
export function normalizeMiraModel(value: unknown): MiraModel {
  return models.find((model) => model === value) ?? "auto";
}
export function isBannerPicture(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 600_000 &&
    (value === "" || /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value))
  );
}
export function normalizeProfileLook(value: unknown): ProfileLook {
  const x = isObject(value) ? value : {};
  const picture = isBannerPicture(x.picture) ? x.picture : "";
  const banner =
    x.banner === "own" && picture
      ? "own"
      : typeof x.banner === "number" && Number.isInteger(x.banner) && x.banner >= 0 && x.banner < 6
        ? x.banner
        : 0;
  return {
    banner,
    frame: x.frame === true,
    place:
      typeof x.place === "number" && Number.isFinite(x.place) && x.place >= 0 && x.place <= 100
        ? x.place
        : 50,
    picture,
  };
}

const lifeFrames = ["", "frame-all", ...SKILL_IDS.map((id) => "frame-" + id)];
const lifeBadges = [
  "",
  ...SKILL_IDS.flatMap((id) => [1, 2, 3].map((tier) => "badge-" + id + "-" + tier)),
];
const validFrame = (value: unknown): value is string =>
  typeof value === "string" && lifeFrames.includes(value);
const validBadge = (value: unknown): value is string =>
  typeof value === "string" && lifeBadges.includes(value);

/** Only the equipped cosmetic IDs; never sync skill points, activity facts or competitive rewards. */
export function normalizeLifeLook(value: unknown): LifeLook {
  const x = isObject(value) ? value : {};
  return {
    frame: validFrame(x.frame) ? x.frame : "",
    badge: validBadge(x.badge) ? x.badge : "",
  };
}

/** Whitelist exact JSON shapes. Never copy arbitrary localStorage or provider objects. */
export function validAccountPreference(
  key: PreferenceKey,
  value: unknown,
): value is PreferenceValue {
  if (key === "mira-model") return models.some((model) => model === value);
  if (key === "mira-gemini-mode") return models.slice(0, 3).some((model) => model === value);
  if (key === "mira-mascot") return mascots.some((mascot) => mascot === value);
  if (key === "mira-tempo") return ["calm", "normal", "brisk"].some((tempo) => tempo === value);
  if (key === "marketplace-interests") {
    return (
      Array.isArray(value) &&
      value.length <= 4 &&
      new Set(value).size === value.length &&
      value.every((item) => ["fitness", "games", "organize", "connect"].includes(item))
    );
  }
  if (key === "space-schedule") return isSpaceSchedulePreference(value);
  if (key === "dashboard-layout") return validDashboardAccountSnapshot(value);
  if (key === "dock-layout") return validDockAccountSnapshot(value);
  if (key === "game-favorites") return validGameFavoritePreference(value);
  if (key === "theme-favorites") return validThemeFavorites(value);
  if (key === "weight-unit") return validWeightUnit(value);
  if (key === "alo-code-repository") return validCodeRepository(value);
  if (isGameControlKey(key)) return validGameAccountControls(value);
  if (!isObject(value)) return false;
  if (key === "life-look")
    return only(value, ["frame", "badge"]) && validFrame(value.frame) && validBadge(value.badge);
  if (key === "profile-look") {
    return (
      only(value, ["banner", "frame", "place", "picture"]) &&
      typeof value.frame === "boolean" &&
      typeof value.place === "number" &&
      Number.isFinite(value.place) &&
      value.place >= 0 &&
      value.place <= 100 &&
      isBannerPicture(value.picture) &&
      ((value.banner === "own" && !!value.picture) ||
        (typeof value.banner === "number" &&
          Number.isInteger(value.banner) &&
          value.banner >= 0 &&
          value.banner < 6))
    );
  }
  if (key === "mira-reply") {
    return (
      only(value, ["length", "language", "address", "tone"]) &&
      ["standard", "short", "detailed"].some((x) => value.length === x) &&
      ["de", "en"].some((x) => value.language === x) &&
      (value.address === undefined ||
        ["informal", "formal", "neutral"].some((x) => value.address === x)) &&
      (value.tone === undefined ||
        ["friendly", "focused", "professional"].some((x) => value.tone === x))
    );
  }
  return false;
}
export function normalizeReplyForSync(value: unknown): MiraReplyPreferences {
  return normalizeMiraReplyPreferences(value);
}
export type PendingPreference = {
  value: PreferenceValue;
  baseRevision: number | null;
};
export type CloudPreference = {
  key: PreferenceKey;
  value: PreferenceValue;
  revision: number;
};
export function validRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
/** Clients with a smaller known key set can still restore known preferences. */
export function parseCloudPreferenceRows(value: unknown): CloudPreference[] | null {
  if (!Array.isArray(value)) return null;
  const rows: CloudPreference[] = [];
  for (const raw of value) {
    if (!isObject(raw) || typeof raw.key !== "string") return null;
    if (!isPreferenceKey(raw.key)) continue;
    if (
      !validAccountPreference(raw.key, raw.value) ||
      !validRevision(raw.revision) ||
      raw.revision === 0 ||
      rows.some((row) => row.key === raw.key)
    )
      return null;
    rows.push({ key: raw.key, value: raw.value, revision: raw.revision });
  }
  return rows;
}
export function samePreference(a: PreferenceValue, b: PreferenceValue): boolean {
  if (validDockAccountSnapshot(a) || validDockAccountSnapshot(b))
    return (
      validDockAccountSnapshot(a) && validDockAccountSnapshot(b) && sameDockAccountSnapshot(a, b)
    );
  if (validDashboardAccountSnapshot(a) || validDashboardAccountSnapshot(b))
    return (
      validDashboardAccountSnapshot(a) &&
      validDashboardAccountSnapshot(b) &&
      sameDashboardAccountSnapshot(a, b)
    );
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item) => b.some((other) => other === item))
    );
  }
  if (!isObject(a) || !isObject(b)) return a === b;
  return (
    Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every(
      (key) => (a as Record<string, unknown>)[key] === (b as Record<string, unknown>)[key],
    )
  );
}
export type SyncDecision = "upload" | "download" | "unchanged" | "conflict" | "bootstrap";
/** A new device with stale local data never overwrites an existing account value.
 * A change made offline only updates the exact previously fetched revision. */
export function choosePreferenceSync(
  remote: CloudPreference | null,
  pending: PendingPreference | null,
  localExists: boolean,
): SyncDecision {
  if (!pending) return remote ? "download" : localExists ? "bootstrap" : "unchanged";
  if (!remote)
    return pending.baseRevision === null || pending.baseRevision === 0 ? "upload" : "conflict";
  if (samePreference(pending.value, remote.value)) return "download";
  return pending.baseRevision === remote.revision ? "upload" : "conflict";
}
