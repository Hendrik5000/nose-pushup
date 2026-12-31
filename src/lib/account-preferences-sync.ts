import { preferenceBaseAfterOwnWrite, preferenceEditBase } from "./preference-edit-base";
import {
  readCodeRepository,
  validCodeRepository,
  writeCodeRepository,
} from "./alo-code-repository-preference";
import {
  readWeightUnitPreference,
  validWeightUnit,
  writeWeightUnitPreference,
} from "./weight-units";
import {
  readThemeFavoritePreference,
  writeThemeFavoritePreference,
  validThemeFavorites,
} from "./theme-account-favorites";
import {
  applyGameFavoritePreference,
  readGameFavoritePreference,
  validGameFavoritePreference,
} from "./game-account-favorites";
import {
  applyGameAccountControls,
  gameForControlKey,
  isGameControlKey,
  isDefaultGameControls,
  readGameAccountControls,
  validGameAccountControls,
  type GameControlPreferenceKey,
} from "./game-account-controls";
import {
  captureDockAccountSnapshot,
  dockLocalStorageKey,
  dockSnapshotToStorage,
  isFreshDockSnapshot,
  validDockAccountSnapshot,
  DOCK_ACCOUNT_LOCAL_CHANGE,
  DOCK_ACCOUNT_RESTORED,
} from "./dock-account-snapshot";
import { ALO_PUBLIC_BACKEND } from "../integrations/supabase/publicBackendConfig";
import { scopedStorageKey } from "../integrations/supabase/backendScope";
import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { spaceScheduleFromState, spaceScheduleToState } from "./space-schedule";
import { DASHBOARD_ACCOUNT_LOCAL_CHANGE, DASHBOARD_ACCOUNT_RESTORED } from "./dashboard-layout";
import {
  applyDashboardSnapshotWrites,
  captureDashboardAccountSnapshot,
  dashboardFirstDeviceConflict,
  planDashboardSnapshotWrites,
  validDashboardAccountSnapshot,
} from "./dashboard-account-snapshot";
import {
  ACCOUNT_PREFERENCE_KEYS,
  choosePreferenceSync,
  parseCloudPreferenceRows,
  normalizeProfileLook,
  normalizeReplyForSync,
  samePreference,
  validAccountPreference,
  validRevision,
  type PendingPreference,
  type PreferenceKey,
  type PreferenceValue,
} from "./account-preferences";

type Result<T> = { data: T | null; error: unknown };
type PreferenceClient = {
  from(table: "alo_account_preferences"): {
    select(columns: "key,value,revision"): {
      eq(column: "user_id", owner: string): PromiseLike<Result<unknown>>;
    };
  };
  rpc(
    name: "alo_save_account_preference",
    args: {
      p_expected_user: string;
      p_key: PreferenceKey;
      p_value: PreferenceValue;
      p_expected_revision: number;
    },
  ): PromiseLike<Result<unknown>>;
};
async function api() {
  const { supabase } = await import("../integrations/supabase/client");
  return supabase as unknown as PreferenceClient;
}
const dirtyEvent = "alo-account-preference-dirty";
const changedEvent = "alo-account-preference-changed";
const changedStatusEvent = "alo-account-preference-status";
const readStatusEvent = "alo-account-preference-read-status";
const manualSyncEvent = "alo-account-preference-manual-sync";
type CloudReadPhase = "idle" | "checking" | "checked" | "unavailable";
const cloudReads = new Map<string, { epoch: number; phase: CloudReadPhase }>();

/** This status concerns reading the account, not successful writes of every preference. */
export function getAccountPreferenceReadPhase(owner: string): CloudReadPhase {
  const state = cloudReads.get(owner);
  return cloudEnabled(owner) && state?.epoch === getAloOwnerEpoch() ? state.phase : "idle";
}

export function subscribeAccountPreferenceReadPhase(owner: string, callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const listener = (event: Event) => {
    if ((event as CustomEvent<string>).detail === owner && getAloOwner() === owner) callback();
  };
  window.addEventListener(readStatusEvent, listener);
  return () => window.removeEventListener(readStatusEvent, listener);
}

/** Retry through the existing guarded sync loop. Never change a conflict decision or queue a value. */
export function requestAccountPreferenceSync(
  owner: string,
): "requested" | "offline" | "unavailable" {
  if (!cloudEnabled(owner) || cloudReads.get(owner)?.epoch !== getAloOwnerEpoch())
    return "unavailable";
  if (!navigator.onLine || document.visibilityState === "hidden") return "offline";
  window.dispatchEvent(new CustomEvent(manualSyncEvent, { detail: owner }));
  return "requested";
}
type SyncStatus = "local" | "pending" | "synced" | "conflict";
const status = new Map<string, SyncStatus>();
const identity = (owner: string, key: PreferenceKey) =>
  scopedStorageKey("alo-account-preference", owner) + ":" + key;
const meta = (owner: string, key: PreferenceKey) => identity(owner, key) + ":revision";
const dirty = (owner: string, key: PreferenceKey) => identity(owner, key) + ":pending";
const profileKey = (owner: string) => scopedStorageKey("alo-identity", owner);
const replyKey = (owner: string) => scopedStorageKey("alo-mira-reply-preferences", owner);
const modelKey = (owner: string) => scopedStorageKey("alo-mira-model", owner);
const geminiKey = (owner: string) => scopedStorageKey("alo-mira-gemini-mode", owner);
const mascotKey = (owner: string) => scopedStorageKey("alo-mira-mascot", owner);
const voiceKey = (owner: string) => scopedStorageKey("alo-mira-voice", owner);
const interestsKey = (owner: string) => scopedStorageKey("alo-marketplace-interests-v1", owner);
const lifeLookKey = (owner: string) => scopedStorageKey("alo-life-look-v1", owner);
const spaceScheduleKey = (owner: string) => scopedStorageKey("alo-spaces-v1", owner);
const dashboardKey = (owner: string) => scopedStorageKey("alo-home-widget-pages", owner);
const dashboardBackupKey = (owner: string) =>
  scopedStorageKey("alo-dashboard-account-backup", owner);
const dashboardDrag = new Set<string>();
const dockEditing = new Set<string>();
const dockBackupKey = (owner: string) => scopedStorageKey("alo-dock-account-backup", owner);
const readDock = (owner: string) => captureDockAccountSnapshot(owner, window.localStorage);
/** While arranging the dock, don't replace the underlying folder or pin draft. */
export function setDockEditingActive(owner: string, active: boolean) {
  if (typeof window === "undefined" || !owner) return;
  if (active && getAloOwner() === owner) dockEditing.add(owner);
  if (!active && dockEditing.delete(owner)) {
    try {
      window.dispatchEvent(new Event(dirtyEvent));
    } catch {
      /* poll retries */
    }
  }
}

export function isAccountDashboardScope(owner: string | null, scope: string) {
  return (
    !!owner &&
    (scope === "home:" + owner ||
      scope.startsWith("home:" + owner + ":page:") ||
      scope.startsWith("home:" + owner + ":viewport:"))
  );
}
export function setDashboardDragActive(owner: string, scope: string, active: boolean) {
  if (typeof window === "undefined" || !isAccountDashboardScope(owner, scope)) return;
  if (active && getAloOwner() === owner) dashboardDrag.add(scope);
  if (!active && dashboardDrag.delete(scope)) {
    try {
      window.dispatchEvent(new Event(dirtyEvent));
    } catch {
      /* poll retries */
    }
  }
}
const readDashboard = (owner: string) =>
  captureDashboardAccountSnapshot(owner, dashboardKey(owner), window.localStorage);
// Only the reviewed Lovable-to-Supabase transition keeps the same regular account UUIDs.
// Read no old backend unless current authenticated owner is the known target.
const previous = (prefix: string, owner: string) =>
  cloudEnabled(owner) && ALO_PUBLIC_BACKEND.projectId === "brbysefwzeokuelybkro"
    ? window.localStorage.getItem(scopedStorageKey(prefix, owner, "supabase:dbnlybjlswuvxrccgqah"))
    : null;
const previousBanner = (owner: string) =>
  cloudEnabled(owner) && ALO_PUBLIC_BACKEND.projectId === "brbysefwzeokuelybkro"
    ? window.localStorage.getItem(
        scopedStorageKey("alo-identity", owner, "supabase:dbnlybjlswuvxrccgqah") + ":banner",
      )
    : null;
function cloudEnabled(owner: string) {
  return (
    typeof window !== "undefined" &&
    !!owner &&
    getAloOwner() === owner &&
    ALO_PUBLIC_BACKEND.backend === "supabase"
  );
}
const parse = (raw: string | null): unknown => {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};
function readStored(owner: string, key: PreferenceKey): PreferenceValue | null {
  try {
    let v: unknown;
    if (key === "profile-look") {
      const localRaw = window.localStorage.getItem(profileKey(owner));
      const localPicture = window.localStorage.getItem(profileKey(owner) + ":banner");
      const raw = localRaw ?? (localPicture === null ? previous("alo-identity", owner) : null);
      const picture =
        localRaw === null && localPicture === null ? previousBanner(owner) : localPicture;
      if (raw === null && picture === null) return null;
      v = normalizeProfileLook({
        ...((parse(raw) as object) ?? {}),
        picture: picture ?? "",
      });
    } else if (key === "mira-model") {
      // The former key was already scoped to this exact account ID.
      v =
        window.localStorage.getItem(modelKey(owner)) ??
        window.localStorage.getItem("alo-mira-model:" + owner);
    } else if (key === "mira-gemini-mode") {
      v = window.localStorage.getItem(geminiKey(owner));
    } else if (key === "mira-reply") {
      const raw =
        window.localStorage.getItem(replyKey(owner)) ??
        previous("alo-mira-reply-preferences", owner);
      if (raw === null) return null;
      v = normalizeReplyForSync(parse(raw));
    } else if (key === "mira-tempo") {
      const raw = window.localStorage.getItem(voiceKey(owner)) ?? previous("alo-mira-voice", owner);
      v = (parse(raw) as { tempo?: unknown } | null)?.tempo;
    } else if (key === "marketplace-interests") {
      const raw =
        window.localStorage.getItem(interestsKey(owner)) ??
        previous("alo-marketplace-interests-v1", owner);
      v = parse(raw);
    } else if (key === "life-look") {
      // Introduced after the backend switch. Only read this verified account namespace.
      v = parse(window.localStorage.getItem(lifeLookKey(owner)));
    } else if (key === "space-schedule") {
      // Only a valid explicit existing selection for the current account; no legacy scope.
      v = spaceScheduleFromState(parse(window.localStorage.getItem(spaceScheduleKey(owner))));
    } else if (key === "dashboard-layout") {
      v = readDashboard(owner);
    } else if (key === "dock-layout") {
      v = readDock(owner);
    } else if (key === "game-favorites") {
      v = readGameFavoritePreference(owner, window.localStorage);
    } else if (key === "theme-favorites") {
      v = readThemeFavoritePreference(owner, window.localStorage);
    } else if (key === "weight-unit") {
      v = readWeightUnitPreference(owner, window.localStorage);
    } else if (key === "alo-code-repository") {
      v = readCodeRepository(owner, window.localStorage);
    } else if (isGameControlKey(key)) {
      v = readGameAccountControls(owner, gameForControlKey(key)!, window.localStorage);
    } else v = window.localStorage.getItem(mascotKey(owner)) ?? previous("alo-mira-mascot", owner);
    return validAccountPreference(key, v) ? v : null;
  } catch {
    return null;
  }
}
export function readAccountPreference(owner: string, key: PreferenceKey): PreferenceValue | null {
  if (typeof window === "undefined" || getAloOwner() !== owner) return null;
  return readStored(owner, key);
}
function writeStored(owner: string, key: PreferenceKey, value: PreferenceValue) {
  if (key === "profile-look") {
    const { picture, ...look } = normalizeProfileLook(value);
    if (picture) window.localStorage.setItem(profileKey(owner) + ":banner", picture);
    else window.localStorage.removeItem(profileKey(owner) + ":banner");
    window.localStorage.setItem(profileKey(owner), JSON.stringify(look));
  } else if (key === "mira-model") window.localStorage.setItem(modelKey(owner), String(value));
  else if (key === "mira-gemini-mode") window.localStorage.setItem(geminiKey(owner), String(value));
  else if (key === "mira-reply")
    window.localStorage.setItem(replyKey(owner), JSON.stringify(value));
  else if (key === "mira-tempo") {
    // Voice URI is a device-specific identifier; neither upload nor migrate it across backends.
    const local = parse(window.localStorage.getItem(voiceKey(owner))) as {
      voice?: unknown;
    } | null;
    window.localStorage.setItem(
      voiceKey(owner),
      JSON.stringify({
        voice: typeof local?.voice === "string" ? local.voice : "",
        tempo: value,
      }),
    );
  } else if (key === "marketplace-interests") {
    window.localStorage.setItem(interestsKey(owner), JSON.stringify(value));
  } else if (key === "life-look") {
    window.localStorage.setItem(lifeLookKey(owner), JSON.stringify(value));
  } else if (key === "space-schedule") {
    const state = spaceScheduleToState(value);
    if (!state) throw Error("Ungültige Space-Einstellung.");
    window.localStorage.setItem(spaceScheduleKey(owner), JSON.stringify(state));
  } else if (key === "dashboard-layout") {
    if (!validDashboardAccountSnapshot(value)) throw Error("Ungültige Konto-Anordnung.");
    const epoch = getAloOwnerEpoch();
    const current = () => getAloOwner() === owner && getAloOwnerEpoch() === epoch;
    if (
      applyDashboardSnapshotWrites(
        window.localStorage,
        planDashboardSnapshotWrites(owner, dashboardKey(owner), value),
        current,
      ) !== "saved"
    )
      throw Error("Dashboard-Anordnung konnte nicht sicher gespeichert werden.");
  } else if (key === "dock-layout") {
    if (getAloOwner() !== owner || !validDockAccountSnapshot(value))
      throw Error("Dock-Anordnung ungültig.");
    // One account-scoped blob, one local write, with the existing default marker preserved.
    window.localStorage.setItem(dockLocalStorageKey(owner), dockSnapshotToStorage(value));
  } else if (key === "game-favorites") {
    if (getAloOwner() !== owner || !validGameFavoritePreference(value))
      throw Error("Ungültige Spielfavoriten.");
    applyGameFavoritePreference(owner, value, window.localStorage);
  } else if (key === "theme-favorites") {
    if (getAloOwner() !== owner) throw Error("Konto hat gewechselt.");
    writeThemeFavoritePreference(owner, value, window.localStorage);
  } else if (key === "weight-unit") {
    if (getAloOwner() !== owner) throw Error("Konto hat gewechselt.");
    writeWeightUnitPreference(owner, value, window.localStorage);
  } else if (key === "alo-code-repository") {
    if (getAloOwner() !== owner) throw Error("Konto hat gewechselt.");
    writeCodeRepository(owner, value, window.localStorage);
  } else if (isGameControlKey(key)) {
    if (getAloOwner() !== owner || !validGameAccountControls(value))
      throw Error("Ungültige Spieleinstellung.");
    applyGameAccountControls(owner, gameForControlKey(key)!, value, window.localStorage);
  } else window.localStorage.setItem(mascotKey(owner), String(value));
}
function notify(owner: string, key: PreferenceKey) {
  try {
    window.dispatchEvent(new CustomEvent(changedEvent, { detail: identity(owner, key) }));
    if (key === "mira-tempo") window.dispatchEvent(new Event("alo-mira-voice-changed"));
    if (key === "space-schedule") window.dispatchEvent(new Event("alo-spaces"));
    if (key === "dashboard-layout") {
      window.dispatchEvent(new Event("alo-home-widget-pages-change"));
      window.dispatchEvent(new Event(DASHBOARD_ACCOUNT_RESTORED));
    }
    if (key === "dock-layout") window.dispatchEvent(new Event(DOCK_ACCOUNT_RESTORED));
  } catch {
    /* optional UI notification */
  }
}
function setStatus(owner: string, key: PreferenceKey, next: SyncStatus) {
  if (status.get(identity(owner, key)) === next) return;
  status.set(identity(owner, key), next);
  try {
    window.dispatchEvent(new CustomEvent(changedStatusEvent, { detail: identity(owner, key) }));
  } catch {
    /* optional UI notification */
  }
}
export function getAccountPreferenceStatus(owner: string, key: PreferenceKey): SyncStatus {
  if (!cloudEnabled(owner)) return "local";
  return status.get(identity(owner, key)) ?? "local";
}
export function subscribeAccountPreference(
  owner: string,
  key: PreferenceKey,
  callback: () => void,
  includeStatus = false,
) {
  if (typeof window === "undefined") return () => {};
  const listener = (ev: Event) => {
    if ((ev as CustomEvent<string>).detail === identity(owner, key) && getAloOwner() === owner)
      callback();
  };
  window.addEventListener(changedEvent, listener);
  if (includeStatus) window.addEventListener(changedStatusEvent, listener);
  return () => {
    window.removeEventListener(changedEvent, listener);
    if (includeStatus) window.removeEventListener(changedStatusEvent, listener);
  };
}
function readPending(owner: string, key: PreferenceKey): PendingPreference | null {
  const x = parse(
    window.localStorage.getItem(dirty(owner, key)),
  ) as Partial<PendingPreference> | null;
  return x &&
    validAccountPreference(key, x.value) &&
    (x.baseRevision === null || validRevision(x.baseRevision))
    ? { value: x.value, baseRevision: x.baseRevision }
    : null;
}
function readRevision(owner: string, key: PreferenceKey): number | null {
  const x = parse(window.localStorage.getItem(meta(owner, key)));
  return validRevision(x) ? x : null;
}
function queuePreference(
  owner: string,
  key: PreferenceKey,
  value: PreferenceValue,
  explicitResolution = false,
) {
  const baseRevision = preferenceEditBase(
    readPending(owner, key),
    readRevision(owner, key),
    explicitResolution,
  );
  window.localStorage.setItem(dirty(owner, key), JSON.stringify({ value, baseRevision }));
  setStatus(owner, key, "pending");
  try {
    window.dispatchEvent(new Event(dirtyEvent));
  } catch {
    /* polling still retries */
  }
}

const CENTRAL_CONFLICT_KEYS = [
  "profile-look",
  "mira-model",
  "mira-gemini-mode",
  "mira-reply",
  "mira-mascot",
  "mira-tempo",
  "marketplace-interests",
  "life-look",
  "space-schedule",
  "game-favorites",
  "theme-favorites",
  "weight-unit",
  "alo-code-repository",
] as const;
export type CentralConflictKey = (typeof CENTRAL_CONFLICT_KEYS)[number];
export const CENTRAL_PREFERENCE_CONFLICT_KEYS = CENTRAL_CONFLICT_KEYS;
type CentralConflict = { epoch: number; revision: number; remote: PreferenceValue };
const centralConflicts = new Map<string, CentralConflict>();
const centralBackup = (owner: string, key: CentralConflictKey) =>
  identity(owner, key) + ":conflict-backup";
function isCentralConflictKey(key: PreferenceKey): key is CentralConflictKey {
  return CENTRAL_CONFLICT_KEYS.some((candidate) => candidate === key);
}

export type CentralConflictPreview = {
  key: CentralConflictKey;
  epoch: number;
  revision: number;
  local: PreferenceValue;
  remote: PreferenceValue;
};
export function getCentralPreferenceConflict(
  owner: string,
  key: CentralConflictKey,
): CentralConflictPreview | null {
  if (!cloudEnabled(owner) || !isCentralConflictKey(key)) return null;
  try {
    const record = centralConflicts.get(identity(owner, key));
    const pending = readPending(owner, key);
    if (
      !record ||
      record.epoch !== getAloOwnerEpoch() ||
      !pending ||
      getAccountPreferenceStatus(owner, key) !== "conflict" ||
      readRevision(owner, key) !== record.revision
    )
      return null;
    return {
      key,
      epoch: record.epoch,
      revision: record.revision,
      local: pending.value,
      remote: record.remote,
    };
  } catch {
    return null;
  }
}

/** Only an explicit decision about the displayed versions may rebase an edit. */
export function resolveCentralPreferenceConflict(
  owner: string,
  preview: CentralConflictPreview,
  useLocal: boolean,
): boolean {
  const current = getCentralPreferenceConflict(owner, preview.key);
  if (
    !current ||
    current.epoch !== preview.epoch ||
    current.revision !== preview.revision ||
    !samePreference(current.local, preview.local) ||
    !samePreference(current.remote, preview.remote)
  )
    return false;
  try {
    if (useLocal) queuePreference(owner, current.key, current.local, true);
    else {
      // Retain a typed private copy before using the already observed account value.
      window.localStorage.setItem(centralBackup(owner, current.key), JSON.stringify(current.local));
      writeStored(owner, current.key, current.remote);
      window.localStorage.removeItem(dirty(owner, current.key));
      setStatus(owner, current.key, "pending");
      notify(owner, current.key);
      window.dispatchEvent(new Event(dirtyEvent));
    }
    centralConflicts.delete(identity(owner, current.key));
    return true;
  } catch {
    return false;
  }
}

export function hasCentralPreferenceBackup(owner: string, key: CentralConflictKey): boolean {
  if (!cloudEnabled(owner) || !isCentralConflictKey(key)) return false;
  try {
    return validAccountPreference(
      key,
      parse(window.localStorage.getItem(centralBackup(owner, key))),
    );
  } catch {
    return false;
  }
}
export function restoreCentralPreferenceBackup(owner: string, key: CentralConflictKey): boolean {
  if (!cloudEnabled(owner) || !isCentralConflictKey(key)) return false;
  try {
    const value = parse(window.localStorage.getItem(centralBackup(owner, key)));
    return validAccountPreference(key, value) && saveAccountPreference(owner, key, value);
  } catch {
    return false;
  }
}

/** Resolve an explicit layout conflict without changing other preferences. The local
 * copy is retained privately before requesting the account version. */
export function resolveDashboardAccountConflict(owner: string, useLocal: boolean): boolean {
  if (!cloudEnabled(owner) || getAccountPreferenceStatus(owner, "dashboard-layout") !== "conflict")
    return false;
  try {
    const local = readDashboard(owner);
    if (!local || readRevision(owner, "dashboard-layout") === null) return false;
    if (useLocal) queuePreference(owner, "dashboard-layout", local, true);
    else {
      window.localStorage.setItem(dashboardBackupKey(owner), JSON.stringify(local));
      window.localStorage.removeItem(dirty(owner, "dashboard-layout"));
      setStatus(owner, "dashboard-layout", "pending");
      window.dispatchEvent(new Event(dirtyEvent));
    }
    return true;
  } catch {
    return false;
  }
}

export function hasDashboardLocalBackup(owner: string): boolean {
  if (typeof window === "undefined" || getAloOwner() !== owner) return false;
  try {
    return validDashboardAccountSnapshot(
      parse(window.localStorage.getItem(dashboardBackupKey(owner))),
    );
  } catch {
    return false;
  }
}

export function restoreDashboardLocalBackup(owner: string): boolean {
  if (typeof window === "undefined" || getAloOwner() !== owner) return false;
  try {
    const backup = parse(window.localStorage.getItem(dashboardBackupKey(owner)));
    if (!validDashboardAccountSnapshot(backup)) return false;
    return saveAccountPreference(owner, "dashboard-layout", backup);
  } catch {
    return false;
  }
}

/** Explicitly choose between differing cloud and device Dock configurations. */
export function resolveDockAccountConflict(owner: string, useLocal: boolean): boolean {
  if (!cloudEnabled(owner) || getAccountPreferenceStatus(owner, "dock-layout") !== "conflict")
    return false;
  try {
    const local = readDock(owner);
    if (!local || readRevision(owner, "dock-layout") === null) return false;
    if (useLocal) queuePreference(owner, "dock-layout", local, true);
    else {
      window.localStorage.setItem(dockBackupKey(owner), JSON.stringify(local));
      window.localStorage.removeItem(dirty(owner, "dock-layout"));
      setStatus(owner, "dock-layout", "pending");
      window.dispatchEvent(new Event(dirtyEvent));
    }
    return true;
  } catch {
    return false;
  }
}
export function hasDockLocalBackup(owner: string): boolean {
  if (typeof window === "undefined" || getAloOwner() !== owner) return false;
  try {
    return validDockAccountSnapshot(parse(window.localStorage.getItem(dockBackupKey(owner))));
  } catch {
    return false;
  }
}
export function restoreDockLocalBackup(owner: string): boolean {
  if (typeof window === "undefined" || getAloOwner() !== owner) return false;
  try {
    const backup = parse(window.localStorage.getItem(dockBackupKey(owner)));
    return validDockAccountSnapshot(backup) && saveAccountPreference(owner, "dock-layout", backup);
  } catch {
    return false;
  }
}

const gameControlBackupKey = (owner: string, key: GameControlPreferenceKey) =>
  scopedStorageKey("alo-game-controls-backup", owner) + ":" + key;
export function resolveGameControlConflict(
  owner: string,
  key: GameControlPreferenceKey,
  useLocal: boolean,
): boolean {
  if (
    !cloudEnabled(owner) ||
    !isGameControlKey(key) ||
    getAccountPreferenceStatus(owner, key) !== "conflict"
  )
    return false;
  try {
    const local = readGameAccountControls(owner, gameForControlKey(key)!, window.localStorage);
    if (!local || readRevision(owner, key) === null) return false;
    if (useLocal) queuePreference(owner, key, local, true);
    else {
      window.localStorage.setItem(gameControlBackupKey(owner, key), JSON.stringify(local));
      window.localStorage.removeItem(dirty(owner, key));
      setStatus(owner, key, "pending");
      window.dispatchEvent(new Event(dirtyEvent));
    }
    return true;
  } catch {
    return false;
  }
}
export function hasGameControlBackup(owner: string, key: GameControlPreferenceKey): boolean {
  if (typeof window === "undefined" || getAloOwner() !== owner || !isGameControlKey(key))
    return false;
  try {
    return validGameAccountControls(
      parse(window.localStorage.getItem(gameControlBackupKey(owner, key))),
    );
  } catch {
    return false;
  }
}
export function restoreGameControlBackup(owner: string, key: GameControlPreferenceKey): boolean {
  if (typeof window === "undefined" || getAloOwner() !== owner || !isGameControlKey(key))
    return false;
  try {
    const backup = parse(window.localStorage.getItem(gameControlBackupKey(owner, key)));
    return validGameAccountControls(backup) && saveAccountPreference(owner, key, backup);
  } catch {
    return false;
  }
}

const gameFavoritesBackupKey = (owner: string) =>
  scopedStorageKey("alo-game-favorites-backup", owner);
export function resolveGameFavoritesConflict(owner: string, useLocal: boolean): boolean {
  const key = "game-favorites";
  if (!cloudEnabled(owner) || getAccountPreferenceStatus(owner, key) !== "conflict") return false;
  try {
    const local = readGameFavoritePreference(owner, window.localStorage);
    if (!local || readRevision(owner, key) === null) return false;
    if (useLocal) queuePreference(owner, key, local, true);
    else {
      window.localStorage.setItem(gameFavoritesBackupKey(owner), JSON.stringify(local));
      window.localStorage.removeItem(dirty(owner, key));
      setStatus(owner, key, "pending");
      window.dispatchEvent(new Event(dirtyEvent));
    }
    return true;
  } catch {
    return false;
  }
}
export function hasGameFavoritesBackup(owner: string): boolean {
  if (typeof window === "undefined" || getAloOwner() !== owner) return false;
  try {
    return validGameFavoritePreference(
      parse(window.localStorage.getItem(gameFavoritesBackupKey(owner))),
    );
  } catch {
    return false;
  }
}
export function restoreGameFavoritesBackup(owner: string): boolean {
  if (typeof window === "undefined" || getAloOwner() !== owner) return false;
  try {
    const backup = parse(window.localStorage.getItem(gameFavoritesBackupKey(owner)));
    return (
      validGameFavoritePreference(backup) && saveAccountPreference(owner, "game-favorites", backup)
    );
  } catch {
    return false;
  }
}

const themeFavoritesBackupKey = (owner: string) =>
  scopedStorageKey("alo-theme-favorites-backup", owner);
export function resolveThemeFavoritesConflict(owner: string, useLocal: boolean): boolean {
  const key = "theme-favorites";
  if (!cloudEnabled(owner) || getAccountPreferenceStatus(owner, key) !== "conflict") return false;
  try {
    const local = readThemeFavoritePreference(owner, window.localStorage);
    if (!local || readRevision(owner, key) === null) return false;
    if (useLocal) queuePreference(owner, key, local, true);
    else {
      window.localStorage.setItem(themeFavoritesBackupKey(owner), JSON.stringify(local));
      window.localStorage.removeItem(dirty(owner, key));
      setStatus(owner, key, "pending");
      window.dispatchEvent(new Event(dirtyEvent));
    }
    return true;
  } catch {
    return false;
  }
}
export function hasThemeFavoritesBackup(owner: string): boolean {
  if (typeof window === "undefined" || getAloOwner() !== owner) return false;
  try {
    return validThemeFavorites(parse(window.localStorage.getItem(themeFavoritesBackupKey(owner))));
  } catch {
    return false;
  }
}
export function restoreThemeFavoritesBackup(owner: string): boolean {
  if (typeof window === "undefined" || getAloOwner() !== owner) return false;
  try {
    const backup = parse(window.localStorage.getItem(themeFavoritesBackupKey(owner)));
    return validThemeFavorites(backup) && saveAccountPreference(owner, "theme-favorites", backup);
  } catch {
    return false;
  }
}

/** A unit is not a measurement; on conflict, preserve an explicit choice until the account decides. */
export function resolveWeightUnitConflict(owner: string, useLocal: boolean): boolean {
  const key = "weight-unit";
  if (!cloudEnabled(owner) || getAccountPreferenceStatus(owner, key) !== "conflict") return false;
  try {
    const local = readWeightUnitPreference(owner, window.localStorage);
    if (!local || readRevision(owner, key) === null) return false;
    if (useLocal) queuePreference(owner, key, local, true);
    else {
      window.localStorage.removeItem(dirty(owner, key));
      setStatus(owner, key, "pending");
      window.dispatchEvent(new Event(dirtyEvent));
    }
    return true;
  } catch {
    return false;
  }
}

/** Resolve an explicit first-device or concurrent repository preference conflict. */
export function resolveCodeRepositoryConflict(owner: string, useLocal: boolean): boolean {
  const key = "alo-code-repository";
  if (!cloudEnabled(owner) || getAccountPreferenceStatus(owner, key) !== "conflict") return false;
  try {
    const local = readCodeRepository(owner, window.localStorage);
    if (!validCodeRepository(local) || readRevision(owner, key) === null) return false;
    if (useLocal) queuePreference(owner, key, local, true);
    else {
      window.localStorage.removeItem(dirty(owner, key));
      setStatus(owner, key, "pending");
      window.dispatchEvent(new Event(dirtyEvent));
    }
    return true;
  } catch {
    return false;
  }
}

export function saveAccountPreference(owner: string, key: PreferenceKey, value: unknown): boolean {
  if (
    typeof window === "undefined" ||
    getAloOwner() !== owner ||
    !validAccountPreference(key, value)
  )
    return false;
  try {
    // Only the explicit typed preference, never an arbitrary storage dump or provider config.
    writeStored(owner, key, value);
    if (cloudEnabled(owner)) {
      queuePreference(owner, key, value);
    }
    notify(owner, key);
    return true;
  } catch {
    // The local change may be visible, but do not claim a cloud save.
    setStatus(owner, key, "local");
    return false;
  }
}
/** Called once by the authenticated layout. No network activity for guests, other backends or a departed owner. */
export function startAccountPreferenceSync(
  owner: string,
  getClient: () => Promise<PreferenceClient> = api,
): () => void {
  if (!cloudEnabled(owner)) return () => {};
  const epoch = getAloOwnerEpoch();
  const readState: { epoch: number; phase: CloudReadPhase } = { epoch, phase: "idle" };
  cloudReads.set(owner, readState);
  let stopped = false,
    running = false,
    repeat = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let dashboardCaptureQueued = false;
  const current = () => !stopped && cloudEnabled(owner) && getAloOwnerEpoch() === epoch;
  const setReadPhase = (phase: CloudReadPhase) => {
    if (!current() || cloudReads.get(owner) !== readState || readState.phase === phase) return;
    readState.phase = phase;
    window.dispatchEvent(new CustomEvent(readStatusEvent, { detail: owner }));
  };
  const sync = async () => {
    if (!current() || !navigator.onLine || document.visibilityState === "hidden") return;
    if (running) {
      repeat = true;
      return;
    }
    running = true;
    let readConfirmed = false;
    try {
      setReadPhase("checking");
      const client = await getClient();
      if (!current()) return;
      const response = await client
        .from("alo_account_preferences")
        .select("key,value,revision")
        .eq("user_id", owner);
      if (!current()) return;
      const rows = response.error ? null : parseCloudPreferenceRows(response.data);
      if (!rows) {
        setReadPhase("unavailable");
        return;
      }
      readConfirmed = true;
      setReadPhase("checked");
      for (const key of ACCOUNT_PREFERENCE_KEYS) {
        if (!current()) return;
        const remote = rows.find((row) => row.key === key) ?? null;
        let pending = readPending(owner, key);
        let local: PreferenceValue | null;
        if (key === "dashboard-layout") {
          if ([...dashboardDrag].some((scope) => isAccountDashboardScope(owner, scope))) continue;
          if (dashboardCaptureQueued) {
            repeat = true;
            continue;
          }
          try {
            local = readDashboard(owner);
          } catch {
            // Corrupt local layout is never interpreted as an absent device.
            setStatus(owner, key, "conflict");
            continue;
          }
          if (
            !pending &&
            validDashboardAccountSnapshot(local) &&
            validDashboardAccountSnapshot(remote?.value) &&
            dashboardFirstDeviceConflict(local, remote.value, readRevision(owner, key))
          ) {
            pending = { value: local, baseRevision: null };
            window.localStorage.setItem(dirty(owner, key), JSON.stringify(pending));
          }
        } else if (key === "dock-layout") {
          if (dockEditing.has(owner)) continue;
          try {
            local = readDock(owner);
          } catch {
            // A malformed local dock is never an empty/default account.
            setStatus(owner, key, "conflict");
            continue;
          }
          const previousRevision = readRevision(owner, key);
          // The approved release reset writes the default automatically. It is not
          // an explicit user choice and must not overwrite an existing account.
          if (
            !pending &&
            validDockAccountSnapshot(local) &&
            isFreshDockSnapshot(local) &&
            (previousRevision === null || previousRevision === 0)
          )
            local = null;
          if (
            !pending &&
            validDockAccountSnapshot(local) &&
            validDockAccountSnapshot(remote?.value) &&
            previousRevision === null &&
            !samePreference(local, remote.value)
          ) {
            pending = { value: local, baseRevision: null };
            window.localStorage.setItem(dirty(owner, key), JSON.stringify(pending));
          }
        } else if (key === "game-favorites") {
          try {
            local = readGameFavoritePreference(owner, window.localStorage);
          } catch {
            // A damaged game store must never be treated as a fresh empty account.
            setStatus(owner, key, "conflict");
            continue;
          }
          if (
            !pending &&
            validGameFavoritePreference(local) &&
            validGameFavoritePreference(remote?.value) &&
            readRevision(owner, key) === null &&
            !samePreference(local, remote.value)
          ) {
            pending = { value: local, baseRevision: null };
            window.localStorage.setItem(dirty(owner, key), JSON.stringify(pending));
          }
        } else if (key === "theme-favorites") {
          try {
            local = readThemeFavoritePreference(owner, window.localStorage);
          } catch {
            // A damaged theme store must never be treated as a fresh empty account.
            setStatus(owner, key, "conflict");
            continue;
          }
          if (
            !pending &&
            validThemeFavorites(local) &&
            validThemeFavorites(remote?.value) &&
            readRevision(owner, key) === null &&
            !samePreference(local, remote.value)
          ) {
            pending = { value: local, baseRevision: null };
            window.localStorage.setItem(dirty(owner, key), JSON.stringify(pending));
          }
        } else if (key === "weight-unit") {
          try {
            local = readWeightUnitPreference(owner, window.localStorage);
          } catch {
            setStatus(owner, key, "conflict");
            continue;
          }
          if (
            !pending &&
            validWeightUnit(local) &&
            validWeightUnit(remote?.value) &&
            readRevision(owner, key) === null &&
            local !== remote.value
          ) {
            pending = { value: local, baseRevision: null };
            window.localStorage.setItem(dirty(owner, key), JSON.stringify(pending));
          }
        } else if (key === "alo-code-repository") {
          try {
            local = readCodeRepository(owner, window.localStorage);
          } catch {
            setStatus(owner, key, "conflict");
            continue;
          }
          if (
            !pending &&
            validCodeRepository(local) &&
            validCodeRepository(remote?.value) &&
            readRevision(owner, key) === null &&
            local !== remote.value
          ) {
            pending = { value: local, baseRevision: null };
            window.localStorage.setItem(dirty(owner, key), JSON.stringify(pending));
          }
        } else if (isGameControlKey(key)) {
          try {
            local = readGameAccountControls(owner, gameForControlKey(key)!, window.localStorage);
          } catch {
            setStatus(owner, key, "conflict");
            continue;
          }
          const previousRevision = readRevision(owner, key);
          // A graphics-only local save creates default hints, not an explicit
          // choice to overwrite the account's existing game controls.
          if (
            !pending &&
            validGameAccountControls(local) &&
            isDefaultGameControls(local) &&
            (previousRevision === null || previousRevision === 0)
          )
            local = null;
          if (
            !pending &&
            validGameAccountControls(local) &&
            validGameAccountControls(remote?.value) &&
            previousRevision === null &&
            !samePreference(local, remote.value)
          ) {
            pending = { value: local, baseRevision: null };
            window.localStorage.setItem(dirty(owner, key), JSON.stringify(pending));
          }
        } else local = readStored(owner, key);
        const action = choosePreferenceSync(remote, pending, local !== null);
        // Record the latest observed version, but only explicit conflict resolution may rebase a pending edit.
        window.localStorage.setItem(meta(owner, key), JSON.stringify(remote?.revision ?? 0));
        if (action === "conflict") {
          if (isCentralConflictKey(key) && remote && pending) {
            const previousConflict = centralConflicts.get(identity(owner, key));
            centralConflicts.set(identity(owner, key), {
              epoch,
              revision: remote.revision,
              remote: remote.value,
            });
            if (previousConflict?.revision !== remote.revision) {
              window.dispatchEvent(
                new CustomEvent(changedStatusEvent, { detail: identity(owner, key) }),
              );
            }
          } else centralConflicts.delete(identity(owner, key));
          setStatus(owner, key, "conflict");
          continue;
        }
        centralConflicts.delete(identity(owner, key));
        if (action === "unchanged") continue;
        if (action === "download" && remote) {
          if (!local || !samePreference(local, remote.value)) {
            writeStored(owner, key, remote.value);
            notify(owner, key);
          }
          window.localStorage.removeItem(dirty(owner, key));
          setStatus(owner, key, "synced");
          continue;
        }
        const value = pending?.value ?? local;
        if (value === null || !validAccountPreference(key, value)) continue;
        const sent = JSON.stringify(pending);
        const result = await client.rpc("alo_save_account_preference", {
          p_expected_user: owner,
          p_key: key,
          p_value: value,
          p_expected_revision: remote?.revision ?? 0,
        });
        if (!current()) return;
        if (result.error || !validRevision(result.data) || result.data === 0) {
          setStatus(owner, key, "pending");
          continue;
        }
        window.localStorage.setItem(meta(owner, key), JSON.stringify(result.data));
        // A newer edit while saving must remain queued, against this confirmed revision.
        const latest = readPending(owner, key);
        if (JSON.stringify(latest) === sent) {
          // Bootstrap copies historical preferences into the current account cache only after success.
          if (!pending) {
            writeStored(owner, key, value);
            notify(owner, key);
          }
          window.localStorage.removeItem(dirty(owner, key));
          setStatus(owner, key, "synced");
        } else if (latest) {
          window.localStorage.setItem(
            dirty(owner, key),
            JSON.stringify({
              ...latest,
              baseRevision: preferenceBaseAfterOwnWrite(
                latest.baseRevision,
                pending,
                remote?.revision ?? 0,
                result.data,
              ),
            }),
          );
          repeat = true;
        }
      }
    } catch {
      if (!readConfirmed) setReadPhase("unavailable");
      /* Local choices and pending edits survive unavailable storage/network. */
    } finally {
      running = false;
      if (repeat && current()) {
        repeat = false;
        schedule();
      }
    }
  };
  function schedule() {
    if (!current()) return;
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void sync();
    }, 350);
  }
  // Commit events can be emitted several times by one synchronous page operation.
  // Capture in a microtask only after the final registry update/rollback. A cloud
  // sync continuation must not overwrite those local edits while capture is queued.
  function dashboardChanged(event: Event) {
    if (!current()) return;
    const detail = (event as CustomEvent<{ owner?: string; scope?: string }>).detail;
    if (!detail || (detail.owner !== owner && !isAccountDashboardScope(owner, detail.scope ?? "")))
      return;
    if (dashboardCaptureQueued) return;
    dashboardCaptureQueued = true;
    queueMicrotask(() => {
      dashboardCaptureQueued = false;
      if (!current()) return;
      try {
        const snapshot = readDashboard(owner);
        if (snapshot) queuePreference(owner, "dashboard-layout", snapshot);
      } catch {
        setStatus(owner, "dashboard-layout", "conflict");
      }
    });
  }
  function dockChanged(event: Event) {
    if (!current() || (event as CustomEvent<{ owner?: string }>).detail?.owner !== owner) return;
    try {
      const snapshot = readDock(owner);
      if (snapshot) queuePreference(owner, "dock-layout", snapshot);
    } catch {
      setStatus(owner, "dock-layout", "conflict");
    }
  }
  function manualSync(event: Event) {
    if ((event as CustomEvent<string>).detail === owner && cloudReads.get(owner) === readState)
      schedule();
  }
  window.addEventListener(manualSyncEvent, manualSync);
  window.addEventListener(DOCK_ACCOUNT_LOCAL_CHANGE, dockChanged);
  window.addEventListener(DASHBOARD_ACCOUNT_LOCAL_CHANGE, dashboardChanged);
  window.addEventListener(dirtyEvent, schedule);
  window.addEventListener("online", schedule);
  window.addEventListener("focus", schedule);
  window.addEventListener("storage", schedule);
  document.addEventListener("visibilitychange", schedule);
  const poll = setInterval(schedule, 60_000);
  schedule();
  return () => {
    stopped = true;
    if (cloudReads.get(owner) === readState) cloudReads.delete(owner);
    window.removeEventListener(manualSyncEvent, manualSync);
    if (timer !== null) clearTimeout(timer);
    clearInterval(poll);
    window.removeEventListener(DOCK_ACCOUNT_LOCAL_CHANGE, dockChanged);
    dockEditing.delete(owner);
    window.removeEventListener(DASHBOARD_ACCOUNT_LOCAL_CHANGE, dashboardChanged);
    window.removeEventListener(dirtyEvent, schedule);
    window.removeEventListener("online", schedule);
    window.removeEventListener("focus", schedule);
    window.removeEventListener("storage", schedule);
    document.removeEventListener("visibilitychange", schedule);
    for (const key of ACCOUNT_PREFERENCE_KEYS) {
      status.delete(identity(owner, key));
      centralConflicts.delete(identity(owner, key));
    }
    for (const scope of dashboardDrag)
      if (isAccountDashboardScope(owner, scope)) dashboardDrag.delete(scope);
  };
}
