/**
 * Alo 1.212-1.231: Lokaler, gerätebezogener Speicher für Alo-Features.
 *
 * Alle Werte bleiben bewusst auf dem Gerät (localStorage) und werden nicht in
 * die Cloud synchronisiert - ehrlich dokumentiert in jedem Feature.
 * Jeder Key trägt das Prefix "alo-local:", damit der Datenexport (Alo 1.224)
 * und der Import (Alo 1.225) ausschließlich Alo-Eigenheiten erfassen.
 */

import { getAloOwner } from "./alo-store";
import { normalizeBrowserExtras } from "./browser-extras";
import { isFoodLog } from "./food-shape";
import { isTrackedApp, normalizeUsageStore } from "./alo-preferences";
import { isValidFocusState, normalizeFocusState } from "./focus-mode";
import { scopedStorageKey } from "../integrations/supabase/backendScope";

import {
  engagementKey,
  engagementKinds,
  PRIVATE_ENGAGEMENT_PREFIX,
  validEngagement,
  normalizeEngagement,
  type EngagementKind,
} from "./private-engagement";

function engagementKind(key: string): EngagementKind | undefined {
  return engagementKinds.find((kind) => key.endsWith(":" + kind));
}
const PREFIX = "alo-local:";
const PRIVATE_HEALTH_PREFIX = PREFIX + "private-health";
const PRIVATE_BROWSER_PREFIX = PREFIX + "private-browser";
const BROWSER_KEY = "browser-extras";
const USAGE_KEY = "usage";
const FOCUS_KEY = "focus";
const PRIVATE_FOCUS_PREFIX = PREFIX + "private-focus";
const PRIVATE_USAGE_PREFIX = PREFIX + "private-usage";
const HEALTH_KEYS = ["sleep-log", "habits", "weight-goal", "rep-tests", "food-log"];

function ownerHealthKeys(owner: string): string[] {
  return HEALTH_KEYS.map((key) => scopedStorageKey(PRIVATE_HEALTH_PREFIX, owner) + ":" + key);
}

function localKey(key: string): string | null {
  const owner = getAloOwner();
  if (engagementKinds.some((kind) => kind === key))
    return owner ? engagementKey(key as EngagementKind, owner) : null;
  if (key === USAGE_KEY) return owner ? scopedStorageKey(PRIVATE_USAGE_PREFIX, owner) : null;
  if (key === FOCUS_KEY) return owner ? scopedStorageKey(PRIVATE_FOCUS_PREFIX, owner) : null;
  if (key === BROWSER_KEY) return owner ? scopedStorageKey(PRIVATE_BROWSER_PREFIX, owner) : null;
  if (HEALTH_KEYS.includes(key))
    return owner ? scopedStorageKey(PRIVATE_HEALTH_PREFIX, owner) + ":" + key : null;
  return PREFIX + key;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validPrivateHealthValue(fullKey: string, value: unknown): boolean {
  const name = fullKey.slice(fullKey.lastIndexOf(":") + 1);
  if (name === "rep-tests") {
    return (
      Array.isArray(value) &&
      value.every(
        (row) =>
          record(row) &&
          typeof row.id === "string" &&
          typeof row.date === "string" &&
          typeof row.note === "string" &&
          typeof row.maxReps === "number" &&
          Number.isFinite(row.maxReps),
      )
    );
  }
  if (name === "weight-goal") {
    return (
      value === null ||
      (record(value) &&
        typeof value.targetKg === "number" &&
        Number.isFinite(value.targetKg) &&
        (value.startKg === null ||
          (typeof value.startKg === "number" && Number.isFinite(value.startKg))) &&
        (value.direction === "down" || value.direction === "up") &&
        typeof value.setAt === "string")
    );
  }
  if (name === "food-log") return isFoodLog(value);
  if (name === "habits") {
    return record(value) && Array.isArray(value.habits) && record(value.checks);
  }
  if (name === "sleep-log") {
    return (
      record(value) &&
      Object.values(value).every(
        (row) =>
          record(row) &&
          typeof row.date === "string" &&
          (row.hours === null || (typeof row.hours === "number" && Number.isFinite(row.hours))) &&
          (row.quality === null ||
            (typeof row.quality === "number" &&
              Number.isInteger(row.quality) &&
              row.quality >= 1 &&
              row.quality <= 5)),
      )
    );
  }
  return false;
}

function allowedBackupKey(fullKey: string): boolean {
  if (!fullKey.startsWith(PREFIX)) return false;
  const owner = getAloOwner();
  if (engagementKinds.some((kind) => fullKey === PREFIX + kind)) return false;
  if (fullKey.startsWith(PRIVATE_ENGAGEMENT_PREFIX + ":")) {
    const kind = engagementKind(fullKey);
    return !!owner && !!kind && fullKey === engagementKey(kind, owner);
  }
  if (fullKey === PREFIX + USAGE_KEY || fullKey === PREFIX + FOCUS_KEY) return false;
  if (fullKey.startsWith(PRIVATE_FOCUS_PREFIX + ":"))
    return !!owner && fullKey === scopedStorageKey(PRIVATE_FOCUS_PREFIX, owner);
  if (fullKey.startsWith(PRIVATE_USAGE_PREFIX + ":"))
    return !!owner && fullKey === scopedStorageKey(PRIVATE_USAGE_PREFIX, owner);
  if (fullKey.startsWith(PRIVATE_BROWSER_PREFIX + ":"))
    return !!owner && fullKey === scopedStorageKey(PRIVATE_BROWSER_PREFIX, owner);
  if (fullKey === PREFIX + BROWSER_KEY) return false;
  if (fullKey.startsWith(PRIVATE_HEALTH_PREFIX + ":"))
    return !!owner && ownerHealthKeys(owner).includes(fullKey);
  // A known historical health log has no established owner.
  if (HEALTH_KEYS.includes(fullKey.slice(PREFIX.length))) return false;
  return true;
}

export function hasLegacyFocus(storage: StorageLike | null = safeStorage()): boolean {
  if (!getAloOwner() || !storage) return false;
  try {
    return storage.getItem(PREFIX + FOCUS_KEY) !== null;
  } catch {
    return false;
  }
}

export function hasLegacyUsage(storage: StorageLike | null = safeStorage()): boolean {
  if (!getAloOwner() || !storage) return false;
  try {
    return storage.getItem(PREFIX + USAGE_KEY) !== null;
  } catch {
    return false;
  }
}

function validPrivateUsage(value: unknown): boolean {
  if (!record(value) || !record(value.opens) || !record(value.firstOpenedAt)) return false;
  return (
    Object.entries(value.opens).every(
      ([key, n]) =>
        isTrackedApp(key) &&
        typeof n === "number" &&
        Number.isInteger(n) &&
        n >= 0 &&
        n <= 1_000_000,
    ) &&
    Object.entries(value.firstOpenedAt).every(
      ([key, iso]) =>
        isTrackedApp(key) &&
        typeof iso === "string" &&
        iso.length <= 30 &&
        Number.isFinite(Date.parse(iso)),
    )
  );
}

export function hasLegacyPrivateHealthData(storage: StorageLike | null = safeStorage()): boolean {
  if (!getAloOwner() || !storage) return false;
  try {
    return HEALTH_KEYS.some((key) => storage.getItem(PREFIX + key) !== null);
  } catch {
    return false;
  }
}

/** Old browser data has no established owner and is not automatically adopted. */
export function hasLegacyBrowserExtras(storage: StorageLike | null = safeStorage()): boolean {
  if (!getAloOwner() || !storage) return false;
  try {
    return storage.getItem(PREFIX + BROWSER_KEY) !== null;
  } catch {
    return false;
  }
}

function validPrivateBrowserBackup(value: unknown): boolean {
  if (!record(value) || !Array.isArray(value.bookmarks) || !Array.isArray(value.readingList))
    return false;
  const normalized = normalizeBrowserExtras(value);
  return (
    normalized.bookmarks.length === value.bookmarks.length &&
    normalized.readingList.length === value.readingList.length &&
    normalized.startUrl === value.startUrl
  );
}

/** Minimaler Storage-Vertrag (DOM Storage oder Test-Double). */
export type StorageLike = {
  readonly length: number;
  key: (index: number) => string | null;
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

export function listLocalKeys(storage: StorageLike | null = safeStorage()): string[] {
  if (!storage) return [];
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key && allowedBackupKey(key)) keys.push(key);
  }
  return keys.sort();
}

export function safeStorage(): StorageLike | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readLocal<T>(
  key: string,
  fallback: T,
  storage: StorageLike | null = safeStorage(),
): T {
  if (!storage) return fallback;
  try {
    const fullKey = localKey(key);
    if (!fullKey) return fallback;
    const raw = storage.getItem(fullKey);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeLocal<T>(
  key: string,
  value: T,
  storage: StorageLike | null = safeStorage(),
): boolean {
  if (!storage) return false;
  try {
    const fullKey = localKey(key);
    if (!fullKey) return false;
    storage.setItem(fullKey, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeLocal(key: string, storage: StorageLike | null = safeStorage()): boolean {
  if (!storage) return false;
  try {
    const fullKey = localKey(key);
    if (!fullKey) return false;
    storage.removeItem(fullKey);
    return true;
  } catch {
    return false;
  }
}

/** Export device settings and only the active account’s private health and browser keys. */
export function exportLocalData(storage: StorageLike | null = safeStorage()): {
  exportedAt: string;
  entries: Record<string, unknown>;
} {
  const entries: Record<string, unknown> = {};
  for (const fullKey of listLocalKeys(storage)) {
    try {
      const value = JSON.parse(storage?.getItem(fullKey) ?? "null");
      if (fullKey.startsWith(PRIVATE_ENGAGEMENT_PREFIX + ":")) {
        const kind = engagementKind(fullKey);
        if (kind && validEngagement(kind, value))
          entries[fullKey] = normalizeEngagement(kind, value);
      } else if (fullKey.startsWith(PRIVATE_HEALTH_PREFIX + ":")) {
        if (validPrivateHealthValue(fullKey, value)) entries[fullKey] = value;
      } else if (fullKey.startsWith(PRIVATE_BROWSER_PREFIX + ":")) {
        if (validPrivateBrowserBackup(value)) entries[fullKey] = normalizeBrowserExtras(value);
      } else if (fullKey.startsWith(PRIVATE_FOCUS_PREFIX + ":")) {
        if (isValidFocusState(value)) entries[fullKey] = normalizeFocusState(value);
      } else if (fullKey.startsWith(PRIVATE_USAGE_PREFIX + ":")) {
        if (validPrivateUsage(value)) entries[fullKey] = normalizeUsageStore(value);
      } else {
        entries[fullKey] = value;
      }
    } catch {
      if (
        !fullKey.startsWith(PRIVATE_HEALTH_PREFIX + ":") &&
        !fullKey.startsWith(PRIVATE_BROWSER_PREFIX + ":") &&
        !fullKey.startsWith(PRIVATE_ENGAGEMENT_PREFIX + ":") &&
        !fullKey.startsWith(PRIVATE_USAGE_PREFIX + ":") &&
        !fullKey.startsWith(PRIVATE_FOCUS_PREFIX + ":")
      )
        entries[fullKey] = storage?.getItem(fullKey) ?? null;
    }
  }
  return { exportedAt: new Date().toISOString(), entries };
}

/**
 * Import (Alo 1.225): retains existing device settings behavior, but private
 * records only restore into their original account and backend. Old unassigned
 * health and browser records are never implicitly adopted.
 */
export function importLocalData(
  payload: unknown,
  storage: StorageLike | null = safeStorage(),
): { imported: number; skipped: number; error: string | null } {
  if (!storage) return { imported: 0, skipped: 0, error: "Lokaler Speicher nicht verfügbar." };
  if (typeof payload !== "object" || payload === null) {
    return { imported: 0, skipped: 0, error: "Datei enthält kein gültiges Export-Objekt." };
  }
  const candidate = payload as { entries?: unknown };
  if (
    typeof candidate.entries !== "object" ||
    candidate.entries === null ||
    Array.isArray(candidate.entries)
  ) {
    return { imported: 0, skipped: 0, error: "Datei enthält keinen gültigen entries-Bereich." };
  }
  let imported = 0;
  let skipped = 0;
  for (const [fullKey, value] of Object.entries(candidate.entries)) {
    if (!allowedBackupKey(fullKey)) {
      skipped += 1;
      continue;
    }
    if (
      fullKey.startsWith(PRIVATE_HEALTH_PREFIX + ":") &&
      !validPrivateHealthValue(fullKey, value)
    ) {
      skipped += 1;
      continue;
    }
    if (fullKey.startsWith(PRIVATE_BROWSER_PREFIX + ":") && !validPrivateBrowserBackup(value)) {
      skipped += 1;
      continue;
    }
    if (fullKey.startsWith(PRIVATE_FOCUS_PREFIX + ":") && !isValidFocusState(value)) {
      skipped += 1;
      continue;
    }
    if (fullKey.startsWith(PRIVATE_USAGE_PREFIX + ":") && !validPrivateUsage(value)) {
      skipped += 1;
      continue;
    }
    const kind = fullKey.startsWith(PRIVATE_ENGAGEMENT_PREFIX + ":")
      ? engagementKind(fullKey)
      : undefined;
    if (kind && !validEngagement(kind, value)) {
      skipped += 1;
      continue;
    }
    try {
      storage.setItem(
        fullKey,
        JSON.stringify(
          kind
            ? normalizeEngagement(kind, value)
            : fullKey.startsWith(PRIVATE_BROWSER_PREFIX + ":")
              ? normalizeBrowserExtras(value)
              : fullKey.startsWith(PRIVATE_USAGE_PREFIX + ":")
                ? normalizeUsageStore(value)
                : fullKey.startsWith(PRIVATE_FOCUS_PREFIX + ":")
                  ? normalizeFocusState(value)
                  : value,
        ),
      );
      imported += 1;
    } catch {
      skipped += 1;
    }
  }
  return { imported, skipped, error: null };
}
