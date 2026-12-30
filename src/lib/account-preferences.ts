import { normalizeMiraReplyPreferences, type MiraReplyPreferences } from "./mira-reply-preferences";

export const ACCOUNT_PREFERENCE_KEYS = [
  "profile-look",
  "mira-model",
  "mira-gemini-mode",
  "mira-reply",
  "mira-mascot",
  "mira-tempo",
  "marketplace-interests",
] as const;
export type PreferenceKey = (typeof ACCOUNT_PREFERENCE_KEYS)[number];
export type MiraModel = "auto" | "gemini-4-hydrogen" | "gemini-3.1-flash-lite" | "openrouter/free";
export type ProfileLook = {
  banner: number | "own";
  frame: boolean;
  place: number;
  picture: string;
};
export type MarketplaceInterestPreference = "fitness" | "games" | "organize" | "connect";
export type PreferenceValue =
  | ProfileLook
  | MiraModel
  | MiraReplyPreferences
  | string
  | MarketplaceInterestPreference[];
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
  if (!isObject(value)) return false;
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
export type PendingPreference = { value: PreferenceValue; baseRevision: number | null };
export type CloudPreference = { key: PreferenceKey; value: PreferenceValue; revision: number };
export function validRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
export function samePreference(a: PreferenceValue, b: PreferenceValue): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item) => b.includes(item))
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
