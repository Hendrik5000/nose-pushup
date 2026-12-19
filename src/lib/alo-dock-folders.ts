import { ALO_DOCK_KEY, sanitizeAloDock } from "./alo-dock";

export const ALO_DOCK_FOLDERS_KEY = "alo-shell-dock-v2";
export const ALO_FOLDER_LIMIT = 12;
export const ALO_FOLDER_NAME_LIMIT = 28;
const defaultPins = ["mira", "games"];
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
  return { pins: sanitizeAloDock(defaultPins, apps), folders: [] };
}
