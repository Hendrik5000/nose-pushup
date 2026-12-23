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
import { scopedStorageKey } from "../integrations/supabase/backendScope";

const PREFIX = "alo-local:";
const PRIVATE_HEALTH_PREFIX = PREFIX + "private-health";
const PRIVATE_BROWSER_PREFIX = PREFIX + "private-browser";
const BROWSER_KEY = "browser-extras";
const HEALTH_KEYS = ["sleep-log", "habits", "weight-goal", "rep-tests"];

function ownerHealthKeys(owner: string): string[] {
  return HEALTH_KEYS.map((key) => scopedStorageKey(PRIVATE_HEALTH_PREFIX, owner) + ":" + key);
}

function localKey(key: string): string {
  const owner = getAloOwner();
  if (owner && key === BROWSER_KEY) return scopedStorageKey(PRIVATE_BROWSER_PREFIX, owner);
  return owner && HEALTH_KEYS.includes(key)
    ? scopedStorageKey(PRIVATE_HEALTH_PREFIX, owner) + ":" + key
    : PREFIX + key;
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
  if (fullKey.startsWith(PRIVATE_BROWSER_PREFIX + ":"))
    return !!owner && fullKey === scopedStorageKey(PRIVATE_BROWSER_PREFIX, owner);
  if (owner && fullKey === PREFIX + BROWSER_KEY) return false;
  if (fullKey.startsWith(PRIVATE_HEALTH_PREFIX + ":"))
    return !!owner && ownerHealthKeys(owner).includes(fullKey);
  // A known historical health log has no established owner.
  if (owner && HEALTH_KEYS.includes(fullKey.slice(PREFIX.length))) return false;
  return true;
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
    const raw = storage.getItem(localKey(key));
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
    storage.setItem(localKey(key), JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeLocal(key: string, storage: StorageLike | null = safeStorage()): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(localKey(key));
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
      entries[fullKey] = JSON.parse(storage?.getItem(fullKey) ?? "null");
    } catch {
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
    try {
      storage.setItem(
        fullKey,
        JSON.stringify(
          fullKey.startsWith(PRIVATE_BROWSER_PREFIX + ":") ? normalizeBrowserExtras(value) : value,
        ),
      );
      imported += 1;
    } catch {
      skipped += 1;
    }
  }
  return { imported, skipped, error: null };
}
