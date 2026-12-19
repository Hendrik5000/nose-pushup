import { GTA6_VEHICLE_CLASSES, type Gta6VehicleClass } from "./gta6-catalog";

/**
 * Lokaler Spielstand für den GTA VI Hub. Bewusst ohne Datenbank: alles bleibt
 * im localStorage des Geräts (Key unten) und kann jederzeit exportiert oder
 * zurückgesetzt werden.
 */

export const GTA6_PROGRESS_STORAGE_KEY = "gta6-hub-progress-v1";
export const GTA6_BACKUP_STORAGE_KEY = "gta6-hub-progress-backup-v1";

/** Opt-out-Marker: wenn dieser Key auf "off" steht, bleibt Home der Startbildschirm. */
export const GTA6_DEFAULT_HOME_STORAGE_KEY = "gta6-hub-default-home";

const accountStores = new WeakSet<Gta6Storage>();
export function isGta6AccountStorage(storage: Gta6Storage | null): storage is Gta6Storage {
  return storage !== null && accountStores.has(storage);
}

export function scopeGta6Storage(storage: Gta6Storage | null, userId: string): Gta6Storage | null {
  if (!storage || !userId) return null;
  const keyFor = (key: string) => `${key}:${encodeURIComponent(userId)}`;
  const listeners = new Set<() => void>();
  let readBlocked = false;
  let writeBlocked = false;
  const notify = () => listeners.forEach((listener) => listener());
  const scoped: Gta6Storage = {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    blocked: () => readBlocked || writeBlocked,
    getItem: (key) => {
      try {
        return storage.getItem(keyFor(key));
      } catch {
        // Never autosave a fallback over an unreadable account.
        readBlocked = true;
        notify();
        return null;
      }
    },
    setItem(key, value) {
      if (readBlocked) throw new Error("Speicher nicht lesbar");
      try {
        storage.setItem(keyFor(key), value);
        if (key === GTA6_PROGRESS_STORAGE_KEY) writeBlocked = false;
      } catch (error) {
        writeBlocked = true;
        throw error;
      } finally {
        notify();
      }
    },
  };
  accountStores.add(scoped);
  return scoped;
}

export function browserGta6Storage(userId: string): Gta6Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return scopeGta6Storage(window.localStorage, userId);
  } catch {
    return null;
  }
}

export type Gta6VehicleHistoryKind =
  "Gekauft" | "Getunt" | "Repariert" | "Verkauft" | "Verloren" | "Notiz";

export const GTA6_VEHICLE_HISTORY_KINDS: readonly Gta6VehicleHistoryKind[] = Object.freeze([
  "Gekauft",
  "Getunt",
  "Repariert",
  "Verkauft",
  "Verloren",
  "Notiz",
]);

export type Gta6VehicleHistoryEntry = {
  date: string;
  kind: Gta6VehicleHistoryKind;
  note: string;
};

export const GTA6_TUNING_AREAS: readonly string[] = Object.freeze([
  "Motor",
  "Getriebe",
  "Reifen",
  "Turbo",
  "Lackierung",
  "Sonstiges",
]);

export type Gta6OwnedVehicle = {
  id: string;
  name: string;
  className: Gta6VehicleClass;
  purchasePrice: number;
  purchaseDate: string;
  tuningDone: string[];
  history: Gta6VehicleHistoryEntry[];
};

export type Gta6Mission = {
  id: string;
  title: string;
  chapter: string;
  done: boolean;
};

export const GTA6_COLLECTIBLE_CATEGORIES: readonly string[] = Object.freeze([
  "Paket",
  "Rarität",
  "Fahrzeug",
  "Fundstück",
  "Eigener",
]);

export type Gta6Collectible = {
  id: string;
  name: string;
  category: string;
  found: boolean;
};

export const GTA6_MARKER_CATEGORIES: readonly string[] = Object.freeze([
  "Auftrag",
  "Shop",
  "Garage",
  "Treffpunkt",
  "Eigener",
]);

export type Gta6MapMarker = {
  id: string;
  label: string;
  category: string;
  note: string;
};

export type Gta6MoneyEntry = {
  date: string;
  amount: number;
  reason: string;
};

export type Gta6Progress = {
  money: number;
  moneyLog: Gta6MoneyEntry[];
  storyPercent: number;
  missions: Gta6Mission[];
  garage: Gta6OwnedVehicle[];
  collectibles: Gta6Collectible[];
  markers: Gta6MapMarker[];
  updatedAt: string;
};

export type Gta6Storage = {
  subscribe?(listener: () => void): () => void;
  blocked?(): boolean;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export const GTA6_MISSION_STARTERS: readonly { title: string; chapter: string }[] = Object.freeze([
  { title: "Prolog abschließen", chapter: "Prolog" },
  { title: "Erstes Fahrzeug dauerhaft sichern (Spielstand anlegen)", chapter: "Prolog" },
  { title: "Erste Story-Mission in Vice City abgeschlossen", chapter: "Vice City" },
  { title: "Eigene Garage oder Wohnschaft gekauft", chapter: "Vice City" },
  { title: "Erster Tuning-Lauf gemacht", chapter: "Vice City" },
]);

export function makeGta6Id(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createGta6Progress(now = new Date().toISOString()): Gta6Progress {
  return {
    money: 0,
    moneyLog: [],
    storyPercent: 0,
    missions: GTA6_MISSION_STARTERS.map((mission, index) => ({
      id: `starter-${index + 1}`,
      title: mission.title,
      chapter: mission.chapter,
      done: false,
    })),
    garage: [],
    collectibles: [],
    markers: [],
    updatedAt: now,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function normalizeHistoryKind(value: unknown): Gta6VehicleHistoryKind {
  const match = GTA6_VEHICLE_HISTORY_KINDS.find((kind) => kind === value);
  return match ?? "Notiz";
}

function normalizeVehicleClass(value: unknown): Gta6VehicleClass {
  const match = GTA6_VEHICLE_CLASSES.find((className) => className === value);
  return match ?? "Sonstiges";
}

/** Versteht auch kaputte oder ältere Speicherstände ohne zu crashen. */
export function normalizeGta6Progress(raw: unknown, now = new Date().toISOString()): Gta6Progress {
  const base = createGta6Progress(now);
  if (!isRecord(raw)) return base;

  const missions = asArray(raw.missions)
    .map((entry, index): Gta6Mission | null => {
      if (!isRecord(entry)) return null;
      const title = asString(entry.title).trim();
      if (!title) return null;
      return {
        id: asString(entry.id) || `mission-${index + 1}`,
        title,
        chapter: asString(entry.chapter, "Allgemein").trim() || "Allgemein",
        done: entry.done === true,
      };
    })
    .filter((mission): mission is Gta6Mission => mission !== null);

  const garage = asArray(raw.garage)
    .map((entry, index): Gta6OwnedVehicle | null => {
      if (!isRecord(entry)) return null;
      const name = asString(entry.name).trim();
      if (!name) return null;
      return {
        id: asString(entry.id) || `vehicle-${index + 1}`,
        name,
        className: normalizeVehicleClass(entry.className),
        purchasePrice: Math.max(0, asNumber(entry.purchasePrice)),
        purchaseDate: asString(entry.purchaseDate, now),
        tuningDone: asArray(entry.tuningDone)
          .map((area) => asString(area).trim())
          .filter(Boolean),
        history: asArray(entry.history)
          .map((item, historyIndex): Gta6VehicleHistoryEntry | null => {
            if (!isRecord(item)) return null;
            const note = asString(item.note).trim();
            if (!note) return null;
            return {
              date: asString(item.date, now),
              kind: normalizeHistoryKind(item.kind),
              note,
            };
          })
          .filter((item): item is Gta6VehicleHistoryEntry => item !== null),
      };
    })
    .filter((vehicle): vehicle is Gta6OwnedVehicle => vehicle !== null);

  const collectibles = asArray(raw.collectibles)
    .map((entry, index): Gta6Collectible | null => {
      if (!isRecord(entry)) return null;
      const name = asString(entry.name).trim();
      if (!name) return null;
      return {
        id: asString(entry.id) || `collectible-${index + 1}`,
        name,
        category: asString(entry.category, "Eigener").trim() || "Eigener",
        found: entry.found === true,
      };
    })
    .filter((item): item is Gta6Collectible => item !== null);

  const markers = asArray(raw.markers)
    .map((entry, index): Gta6MapMarker | null => {
      if (!isRecord(entry)) return null;
      const label = asString(entry.label).trim();
      if (!label) return null;
      return {
        id: asString(entry.id) || `marker-${index + 1}`,
        label,
        category: asString(entry.category, "Eigener").trim() || "Eigener",
        note: asString(entry.note).trim(),
      };
    })
    .filter((item): item is Gta6MapMarker => item !== null);

  const moneyLog = asArray(raw.moneyLog)
    .map((entry, index): Gta6MoneyEntry | null => {
      if (!isRecord(entry)) return null;
      const amount = asNumber(entry.amount);
      if (amount === 0) return null;
      return {
        date: asString(entry.date, now),
        amount,
        reason: asString(entry.reason, amount > 0 ? "Einnahme" : "Ausgabe").trim() || "Notiz",
      };
    })
    .filter((item): item is Gta6MoneyEntry => item !== null);

  return {
    money: asNumber(raw.money),
    moneyLog,
    storyPercent: Math.min(100, Math.max(0, Math.round(asNumber(raw.storyPercent)))),
    missions:
      missions.length > 0 || (Array.isArray(raw.missions) && raw.missions.length === 0)
        ? missions
        : base.missions,
    garage,
    collectibles,
    markers,
    updatedAt: asString(raw.updatedAt, now),
  };
}

export function loadGta6Progress(
  storage: Gta6Storage | null,
  now = new Date().toISOString(),
): Gta6Progress {
  if (!storage) return createGta6Progress(now);
  try {
    const raw = storage.getItem(GTA6_PROGRESS_STORAGE_KEY);
    if (!raw) return createGta6Progress(now);
    return normalizeGta6Progress(JSON.parse(raw), now);
  } catch {
    return createGta6Progress(now);
  }
}

export function saveGta6Progress(storage: Gta6Storage | null, progress: Gta6Progress): boolean {
  if (!storage) return false;
  try {
    storage.setItem(GTA6_PROGRESS_STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch {
    // Speicher voll oder blockiert: Spielstand bleibt im Zustand der App erhalten.
    return false;
  }
}

function touch(progress: Gta6Progress, now = new Date().toISOString()): Gta6Progress {
  progress.updatedAt = now;
  return progress;
}

export function addGta6Money(
  progress: Gta6Progress,
  amount: number,
  reason: string,
  now = new Date().toISOString(),
): Gta6Progress {
  if (!Number.isFinite(amount) || amount === 0) return progress;
  progress.money += amount;
  progress.moneyLog.unshift({
    date: now,
    amount,
    reason: reason.trim() || (amount > 0 ? "Einnahme" : "Ausgabe"),
  });
  if (progress.moneyLog.length > 100) progress.moneyLog.length = 100;
  return touch(progress, now);
}

export function recordGta6VehiclePurchase(
  progress: Gta6Progress,
  input: { name: string; className: Gta6VehicleClass; price: number },
  now = new Date().toISOString(),
): Gta6Progress {
  const name = input.name.trim() || "Unbenanntes Fahrzeug";
  const price = Number.isFinite(input.price) ? Math.max(0, input.price) : 0;
  progress.garage.unshift({
    id: makeGta6Id(),
    name,
    className: input.className,
    purchasePrice: price,
    purchaseDate: now,
    tuningDone: [],
    history: [{ date: now, kind: "Gekauft", note: `Kaufpreis: ${price} $` }],
  });
  return touch(progress, now);
}

export function removeGta6Vehicle(
  progress: Gta6Progress,
  vehicleId: string,
  now = new Date().toISOString(),
): Gta6Progress {
  progress.garage = progress.garage.filter((vehicle) => vehicle.id !== vehicleId);
  return touch(progress, now);
}

export function toggleGta6Tuning(
  progress: Gta6Progress,
  vehicleId: string,
  area: string,
  now = new Date().toISOString(),
): Gta6Progress {
  const vehicle = progress.garage.find((entry) => entry.id === vehicleId);
  if (!vehicle) return progress;
  const index = vehicle.tuningDone.indexOf(area);
  if (index >= 0) {
    vehicle.tuningDone.splice(index, 1);
    vehicle.history.unshift({ date: now, kind: "Getunt", note: `${area} zurückgesetzt` });
  } else {
    vehicle.tuningDone.push(area);
    vehicle.history.unshift({ date: now, kind: "Getunt", note: `${area} erledigt` });
  }
  if (vehicle.history.length > 100) vehicle.history.length = 100;
  return touch(progress, now);
}

export function addGta6VehicleHistory(
  progress: Gta6Progress,
  vehicleId: string,
  kind: Gta6VehicleHistoryKind,
  note: string,
  now = new Date().toISOString(),
): Gta6Progress {
  const vehicle = progress.garage.find((entry) => entry.id === vehicleId);
  const cleanNote = note.trim();
  if (!vehicle || !cleanNote) return progress;
  vehicle.history.unshift({ date: now, kind, note: cleanNote });
  if (vehicle.history.length > 100) vehicle.history.length = 100;
  return touch(progress, now);
}

export function setGta6StoryPercent(
  progress: Gta6Progress,
  percent: number,
  now = new Date().toISOString(),
): Gta6Progress {
  if (!Number.isFinite(percent)) return progress;
  progress.storyPercent = Math.min(100, Math.max(0, Math.round(percent)));
  return touch(progress, now);
}

export function addGta6Mission(
  progress: Gta6Progress,
  title: string,
  chapter: string,
  now = new Date().toISOString(),
): Gta6Progress {
  const cleanTitle = title.trim();
  if (!cleanTitle) return progress;
  progress.missions.push({
    id: makeGta6Id(),
    title: cleanTitle,
    chapter: chapter.trim() || "Allgemein",
    done: false,
  });
  return touch(progress, now);
}

export function toggleGta6Mission(
  progress: Gta6Progress,
  missionId: string,
  now = new Date().toISOString(),
): Gta6Progress {
  const mission = progress.missions.find((entry) => entry.id === missionId);
  if (!mission) return progress;
  mission.done = !mission.done;
  return touch(progress, now);
}

export function removeGta6Mission(
  progress: Gta6Progress,
  missionId: string,
  now = new Date().toISOString(),
): Gta6Progress {
  progress.missions = progress.missions.filter((mission) => mission.id !== missionId);
  return touch(progress, now);
}

export function addGta6Collectible(
  progress: Gta6Progress,
  name: string,
  category: string,
  now = new Date().toISOString(),
): Gta6Progress {
  const cleanName = name.trim();
  if (!cleanName) return progress;
  progress.collectibles.push({
    id: makeGta6Id(),
    name: cleanName,
    category: category.trim() || "Eigener",
    found: false,
  });
  return touch(progress, now);
}

export function toggleGta6Collectible(
  progress: Gta6Progress,
  collectibleId: string,
  now = new Date().toISOString(),
): Gta6Progress {
  const collectible = progress.collectibles.find((entry) => entry.id === collectibleId);
  if (!collectible) return progress;
  collectible.found = !collectible.found;
  return touch(progress, now);
}

export function removeGta6Collectible(
  progress: Gta6Progress,
  collectibleId: string,
  now = new Date().toISOString(),
): Gta6Progress {
  progress.collectibles = progress.collectibles.filter((entry) => entry.id !== collectibleId);
  return touch(progress, now);
}

export function addGta6Marker(
  progress: Gta6Progress,
  label: string,
  category: string,
  note: string,
  now = new Date().toISOString(),
): Gta6Progress {
  const cleanLabel = label.trim();
  if (!cleanLabel) return progress;
  progress.markers.push({
    id: makeGta6Id(),
    label: cleanLabel,
    category: category.trim() || "Eigener",
    note: note.trim(),
  });
  return touch(progress, now);
}

export function removeGta6Marker(
  progress: Gta6Progress,
  markerId: string,
  now = new Date().toISOString(),
): Gta6Progress {
  progress.markers = progress.markers.filter((entry) => entry.id !== markerId);
  return touch(progress, now);
}
