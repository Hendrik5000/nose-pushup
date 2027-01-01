import { ALO_DOCK_DEFAULTS, ALO_DOCK_LIMIT } from "./alo-dock";
import {
  ALO_DOCK_DEFAULT_VERSION,
  ALO_DOCK_FOLDERS_KEY,
  ALO_FOLDER_LIMIT,
  ALO_FOLDER_NAME_LIMIT,
  type AloDockLayout,
} from "./alo-dock-folders";
import type { DockProfiles } from "./alo-dock-profiles";

/** Reviewed built-in identities, not arbitrary URLs, app manifests or access rights.
 * A new catalog entry must be explicitly permitted by both the client and database.
 */
export const DOCK_ACCOUNT_APP_IDS = [
  "mira",
  "nexus",
  "neonhain-city-drive",
  "training",
  "exercises",
  "gta6",
  "sport",
  "dashboard",
  "marketplace",
  "games",
  "darts",
  "tools",
  "coach",
  "browser",
  "mira-devices",
  "mira-agent",
  "alo-code",
  "postfach",
  "settings",
  "health",
  "programs",
  "calisthenics",
  "run",
  "season",
  "battle",
  "battle-league",
  "leaderboard",
  "clubs",
  "alarm",
] as const;
const APP_IDS = new Set<string>(DOCK_ACCOUNT_APP_IDS);
/** Not yet accepted by the versioned server validator. Never sync these IDs through dock-layout. */
export const LOCAL_ONLY_DOCK_APP_IDS = ["news"] as const;
const LOCAL_APP_IDS = new Set<string>([...DOCK_ACCOUNT_APP_IDS, ...LOCAL_ONLY_DOCK_APP_IDS]);

export type DockAccountSnapshot = AloDockLayout & { profiles: DockProfiles };
export const DOCK_ACCOUNT_LOCAL_CHANGE = "alo-dock-account-local-change";
export const DOCK_ACCOUNT_RESTORED = "alo-dock-account-restored";
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const exact = (value: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
const text = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.length <= ALO_FOLDER_NAME_LIMIT;
const folderId = (value: unknown): value is string =>
  typeof value === "string" && /^folder:[a-z0-9-]{1,60}$/.test(value);
const profileId = (value: unknown): value is string =>
  typeof value === "string" && /^p:[a-z0-9-]{1,78}$/.test(value);
const validPins = (value: unknown, allowed: ReadonlySet<string>): value is string[] =>
  Array.isArray(value) &&
  value.length <= ALO_DOCK_LIMIT &&
  new Set(value).size === value.length &&
  value.every((id) => typeof id === "string" && allowed.has(id));
const freshProfiles = (): DockProfiles => ({ separate: false, phone: null, wide: null, named: [] });

function validDockSnapshot(
  value: unknown,
  appIds: ReadonlySet<string>,
): value is DockAccountSnapshot {
  if (
    !object(value) ||
    !exact(value, ["pins", "folders", "profiles"]) ||
    !Array.isArray(value.folders) ||
    value.folders.length > ALO_FOLDER_LIMIT ||
    !object(value.profiles) ||
    !exact(value.profiles, ["separate", "phone", "wide", "named"]) ||
    typeof value.profiles.separate !== "boolean" ||
    !Array.isArray(value.profiles.named) ||
    value.profiles.named.length > 6
  )
    return false;
  const allowed = new Set(appIds),
    seen = new Set<string>();
  for (const f of value.folders) {
    if (
      !object(f) ||
      !exact(f, ["id", "label", "apps"]) ||
      !folderId(f.id) ||
      seen.has(f.id) ||
      !text(f.label) ||
      !Array.isArray(f.apps) ||
      f.apps.length < 1 ||
      f.apps.length > appIds.size ||
      new Set(f.apps).size !== f.apps.length ||
      !f.apps.every((id) => typeof id === "string" && appIds.has(id))
    )
      return false;
    seen.add(f.id);
    allowed.add(f.id);
  }
  if (
    !validPins(value.pins, allowed) ||
    (value.profiles.phone !== null && !validPins(value.profiles.phone, allowed)) ||
    (value.profiles.wide !== null && !validPins(value.profiles.wide, allowed))
  )
    return false;
  const profiles = new Set<string>();
  for (const p of value.profiles.named) {
    if (
      !object(p) ||
      !exact(p, ["id", "name", "pins"]) ||
      !profileId(p.id) ||
      profiles.has(p.id) ||
      !text(p.name) ||
      !validPins(p.pins, allowed)
    )
      return false;
    profiles.add(p.id);
  }
  return true;
}

export function validDockAccountSnapshot(value: unknown): value is DockAccountSnapshot {
  return validDockSnapshot(value, APP_IDS);
}

export function validLocalNewsDockSnapshot(value: unknown): value is DockAccountSnapshot {
  return validDockSnapshot(value, LOCAL_APP_IDS);
}

/** Existing account-scoped Dock storage used by AloMobileShell. Never read unscoped
 * keys, another account or other GTA VI Hub records.
 */
export function dockLocalStorageKey(owner: string) {
  if (!owner) throw Error("Ein Konto ist erforderlich.");
  return ALO_DOCK_FOLDERS_KEY + ":" + encodeURIComponent(owner);
}

/** Reject corrupt/unknown storage rather than silently deleting user pins. The
 * approved version-one reset marker is a local release mechanism, not a preference.
 */
export function captureDockAccountSnapshot(
  owner: string,
  storage: Pick<Storage, "getItem">,
): DockAccountSnapshot | null {
  const raw = storage.getItem(dockLocalStorageKey(owner));
  if (raw === null) return null;
  const parsed: unknown = JSON.parse(raw);
  if (
    !object(parsed) ||
    !(
      exact(parsed, ["pins", "folders", "defaultVersion"]) ||
      exact(parsed, ["pins", "folders", "defaultVersion", "profiles"])
    ) ||
    parsed.defaultVersion !== ALO_DOCK_DEFAULT_VERSION
  )
    throw Error("Dock-Anordnung nicht lesbar.");
  const value = {
    pins: parsed.pins,
    folders: parsed.folders,
    profiles: Object.hasOwn(parsed, "profiles") ? parsed.profiles : freshProfiles(),
  };
  if (!validDockAccountSnapshot(value)) throw Error("Dock-Anordnung nicht lesbar.");
  return value;
}

/** First device automatic defaults are not evidence of a customization. Explicit
 * user changes, including deliberately returning to defaults, are captured as pending.
 */
export function isFreshDockSnapshot(value: DockAccountSnapshot) {
  return (
    value.pins.length === ALO_DOCK_DEFAULTS.length &&
    value.pins.every((id, i) => id === ALO_DOCK_DEFAULTS[i]) &&
    value.folders.length === 0 &&
    !value.profiles.separate &&
    value.profiles.phone === null &&
    value.profiles.wide === null &&
    value.profiles.named.length === 0
  );
}

export function sameDockAccountSnapshot(a: DockAccountSnapshot, b: DockAccountSnapshot) {
  const canonical = (s: DockAccountSnapshot) => [
    s.pins,
    s.folders.map(({ id, label, apps }) => [id, label, apps]),
    s.profiles.separate,
    s.profiles.phone,
    s.profiles.wide,
    s.profiles.named.map(({ id, name, pins }) => [id, name, pins]),
  ];
  return JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
}

export function dockSnapshotToStorage(value: DockAccountSnapshot) {
  if (!validDockAccountSnapshot(value)) throw Error("Dock-Anordnung ungültig.");
  return JSON.stringify({
    pins: value.pins,
    folders: value.folders,
    defaultVersion: ALO_DOCK_DEFAULT_VERSION,
    profiles: value.profiles,
  });
}
