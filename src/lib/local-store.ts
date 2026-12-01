/**
 * Alo 1.212-1.231: Lokaler, gerätebezogener Speicher für Alo-Features.
 *
 * Alle Werte bleiben bewusst auf dem Gerät (localStorage) und werden nicht in
 * die Cloud synchronisiert - ehrlich dokumentiert in jedem Feature.
 * Jeder Key trägt das Prefix "alo-local:", damit der Datenexport (Alo 1.224)
 * und der Import (Alo 1.225) ausschließlich Alo-Eigenheiten erfassen.
 */

const PREFIX = "alo-local:";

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
    if (key && key.startsWith(PREFIX)) keys.push(key);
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
    const raw = storage.getItem(PREFIX + key);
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
    storage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeLocal(key: string, storage: StorageLike | null = safeStorage()): void {
  const storage2 = storage ?? safeStorage();
  try {
    storage2?.removeItem(PREFIX + key);
  } catch {
    // bewusst still: Löschen ist best-effort
  }
}

/** Alle Alo-local-Daten als Export-Objekt (Alo 1.224). */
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
 * Import (Alo 1.225): validiert die Struktur und schreibt nur Objekte mit
 * dem alo-local:-Prefix. Gibt die Anzahl übernommener Keys zurück.
 */
export function importLocalData(
  payload: unknown,
  storage: StorageLike | null = safeStorage(),
): { imported: number; error: string | null } {
  if (!storage) return { imported: 0, error: "Lokaler Speicher nicht verfügbar." };
  if (typeof payload !== "object" || payload === null) {
    return { imported: 0, error: "Datei enthält kein gültiges Export-Objekt." };
  }
  const candidate = payload as { entries?: unknown };
  if (typeof candidate.entries !== "object" || candidate.entries === null) {
    return { imported: 0, error: "Datei enthält keinen gültigen entries-Bereich." };
  }
  let imported = 0;
  for (const [fullKey, value] of Object.entries(candidate.entries)) {
    if (!fullKey.startsWith(PREFIX)) continue;
    try {
      storage.setItem(fullKey, JSON.stringify(value));
      imported += 1;
    } catch {
      // best-effort: einzelne Keys können übersprungen werden
    }
  }
  return { imported, error: null };
}
