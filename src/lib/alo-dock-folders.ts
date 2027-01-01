import { ALO_DOCK_DEFAULTS, ALO_DOCK_KEY, sanitizeAloDock } from "./alo-dock";

export const ALO_DOCK_FOLDERS_KEY = "alo-shell-dock-v2";
export const ALO_FOLDER_LIMIT = 12;
export const ALO_FOLDER_NAME_LIMIT = 28;
const validId = /^folder:[a-z0-9-]{1,60}$/;

export type AloDockFolder = { id: string; label: string; apps: string[] };
export type AloDockLayout = { pins: string[]; folders: AloDockFolder[] };

/** Legacy dashboard shortcuts follow the new Mira home without changing stored layouts. */
function resolveRetiredDashboard(value: unknown, apps: ReadonlySet<string>): unknown {
  if (!Array.isArray(value) || !apps.has("mira") || apps.has("dashboard")) return value;
  const hasMira = value.includes("mira");
  return value.flatMap((id: unknown) => (id === "dashboard" ? (hasMira ? [] : ["mira"]) : [id]));
}

export function sanitizeAloDockLayout(input: unknown, apps: ReadonlySet<string>): AloDockLayout {
  const value = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const folders: AloDockFolder[] = [];
  if (Array.isArray(value.folders)) {
    for (const candidate of value.folders) {
      if (folders.length === ALO_FOLDER_LIMIT) break;
      if (!candidate || typeof candidate !== "object") continue;
      const { id, label, apps: selected } = candidate as Record<string, unknown>;
      if (typeof id !== "string" || !validId.test(id) || apps.has(id)) continue;
      if (folders.some((folder) => folder.id === id)) continue;
      const name = typeof label === "string" ? label.trim().slice(0, ALO_FOLDER_NAME_LIMIT) : "";
      const resolved = resolveRetiredDashboard(selected, apps);
      const members: string[] = Array.isArray(resolved)
        ? [
            ...new Set(
              resolved.filter((app): app is string => typeof app === "string" && apps.has(app)),
            ),
          ]
        : [];
      if (name && members.length > 0) folders.push({ id, label: name, apps: members });
    }
  }
  return {
    folders,
    pins: sanitizeAloDock(
      resolveRetiredDashboard(value.pins, apps),
      new Set([...apps, ...folders.map((folder) => folder.id)]),
    ),
  };
}

export function readAloDockLayout(
  storage: Pick<Storage, "getItem"> | null,
  apps: ReadonlySet<string>,
): AloDockLayout {
  try {
    const saved: unknown = JSON.parse(storage?.getItem(ALO_DOCK_FOLDERS_KEY) ?? "null");
    if (saved && typeof saved === "object" && Array.isArray((saved as AloDockLayout).pins))
      return sanitizeAloDockLayout(saved, apps);
  } catch {
    // Fall back to the previous layout rather than discarding established pins.
  }
  try {
    const legacy: unknown = JSON.parse(storage?.getItem(ALO_DOCK_KEY) ?? "null");
    if (Array.isArray(legacy))
      return { pins: sanitizeAloDock(resolveRetiredDashboard(legacy, apps), apps), folders: [] };
  } catch {
    // Dock stays usable if storage is blocked or unreadable.
  }
  return { pins: sanitizeAloDock(ALO_DOCK_DEFAULTS, apps), folders: [] };
}

/** Two apps become a folder where the second one was; an app dropped on a folder goes inside. */
export function meltDockPins(
  layout: AloDockLayout,
  from: string,
  onto: string,
  label: (id: string) => string,
): AloDockLayout | null {
  const { pins, folders } = layout;
  const held = folders.find((folder) => folder.id === from);
  const waiting = folders.find((folder) => folder.id === onto);
  if (from === onto || (held && waiting) || !pins.includes(from) || !pins.includes(onto))
    return null;
  const without = pins.filter((id) => id !== from);
  const old = held ?? waiting;
  if (old) {
    const grown = { ...old, apps: [...new Set([...old.apps, held ? onto : from])] };
    return {
      folders: folders.map((folder) => (folder === old ? grown : folder)),
      pins: without.map((id) => (id === onto ? old.id : id)),
    };
  }
  if (folders.length >= ALO_FOLDER_LIMIT) return null;
  let n = 1;
  while (folders.some((folder) => folder.id === `folder:${n}`)) n++;
  const both = `${label(onto)} & ${label(from)}`;
  const folder = {
    id: `folder:${n}`,
    // A name cut in the middle of a word would be worse than a plain one.
    label: both.length <= ALO_FOLDER_NAME_LIMIT ? both : "Neuer Ordner",
    apps: [onto, from],
  };
  return {
    folders: [...folders, folder],
    pins: without.map((id) => (id === onto ? folder.id : id)),
  };
}

/** One-time rollout reset. Store the marker atomically with the new layout. */
export const ALO_DOCK_DEFAULT_VERSION = 1;

type DockStorage = Pick<Storage, "getItem" | "setItem">;

export function serializeAloDockLayout(layout: AloDockLayout): string {
  return JSON.stringify({ ...layout, defaultVersion: ALO_DOCK_DEFAULT_VERSION });
}

export function readAloDockReleaseState(
  storage: Pick<Storage, "getItem"> | null,
  apps: ReadonlySet<string>,
): { layout: AloDockLayout; resetPending: boolean } {
  const standard = { pins: sanitizeAloDock(ALO_DOCK_DEFAULTS, apps), folders: [] };
  let raw: string | null;
  try {
    raw = storage?.getItem(ALO_DOCK_FOLDERS_KEY) ?? null;
  } catch {
    return { layout: standard, resetPending: false };
  }
  let saved: unknown;
  try {
    saved = JSON.parse(raw ?? "null");
  } catch {
    // Don't automatically replace an unreadable stored arrangement with defaults.
    return { layout: standard, resetPending: false };
  }
  if (
    raw !== null &&
    (!saved ||
      typeof saved !== "object" ||
      !Array.isArray((saved as AloDockLayout).pins) ||
      !Array.isArray((saved as AloDockLayout).folders))
  )
    return { layout: standard, resetPending: false };
  if (
    saved &&
    typeof saved === "object" &&
    Array.isArray((saved as AloDockLayout).pins) &&
    (saved as { defaultVersion?: unknown }).defaultVersion === ALO_DOCK_DEFAULT_VERSION
  ) {
    return { layout: sanitizeAloDockLayout(saved, apps), resetPending: false };
  }
  const old = saved && typeof saved === "object" ? sanitizeAloDockLayout(saved, apps) : standard;
  return { layout: { ...old, pins: standard.pins }, resetPending: storage !== null };
}

export function migrateAloDockDefaults(
  storage: DockStorage | null,
  apps: ReadonlySet<string>,
): AloDockLayout | null {
  const state = readAloDockReleaseState(storage, apps);
  if (!storage || !state.resetPending) return null;
  try {
    storage.setItem(ALO_DOCK_FOLDERS_KEY, serializeAloDockLayout(state.layout));
  } catch {
    // The session still has the standard layout; never claim it was persisted.
  }
  return state.layout;
}
