import {
  ALO_DOCK_FOLDERS_KEY,
  serializeAloDockLayout,
  sanitizeAloDockLayout,
  type AloDockLayout,
} from "./alo-dock-folders";
export type DockViewport = "phone" | "wide";
export type DockProfiles = {
  separate: boolean;
  phone: string[] | null;
  wide: string[] | null;
  named: { id: string; name: string; pins: string[] }[];
};
const fresh = (): DockProfiles => ({ separate: false, phone: null, wide: null, named: [] });
function cleanPins(value: unknown, base: AloDockLayout, allowed: ReadonlySet<string>) {
  return sanitizeAloDockLayout({ folders: base.folders, pins: value }, allowed).pins;
}
export function normalizeDockProfiles(
  value: unknown,
  base: AloDockLayout,
  allowed: ReadonlySet<string>,
): DockProfiles {
  if (!value || typeof value !== "object") return fresh();
  const raw = value as Partial<DockProfiles>;
  const named: DockProfiles["named"] = [];
  if (Array.isArray(raw.named))
    for (const item of raw.named) {
      if (named.length === 6) break;
      if (
        !item ||
        typeof item.id !== "string" ||
        !/^p:[a-z0-9-]+$/.test(item.id) ||
        typeof item.name !== "string" ||
        !item.name.trim() ||
        item.name.length > 28 ||
        !Array.isArray(item.pins) ||
        named.some((p) => p.id === item.id)
      )
        continue;
      named.push({
        id: item.id,
        name: item.name.trim(),
        pins: cleanPins(item.pins, base, allowed),
      });
    }
  return {
    separate: raw.separate === true,
    phone: Array.isArray(raw.phone) ? cleanPins(raw.phone, base, allowed) : null,
    wide: Array.isArray(raw.wide) ? cleanPins(raw.wide, base, allowed) : null,
    named,
  };
}
export function readDockProfiles(
  storage: Pick<Storage, "getItem"> | null,
  base: AloDockLayout,
  allowed: ReadonlySet<string>,
) {
  try {
    const raw = JSON.parse(storage?.getItem(ALO_DOCK_FOLDERS_KEY) ?? "null");
    return normalizeDockProfiles(raw?.profiles, base, allowed);
  } catch {
    return fresh();
  }
}
export function resolveDockLayout(
  base: AloDockLayout,
  profiles: DockProfiles,
  viewport: DockViewport,
  allowed: ReadonlySet<string>,
): AloDockLayout {
  return sanitizeAloDockLayout(
    { ...base, pins: profiles.separate ? (profiles[viewport] ?? base.pins) : base.pins },
    allowed,
  );
}
export function updateDockLayout(
  base: AloDockLayout,
  profiles: DockProfiles,
  viewport: DockViewport,
  next: AloDockLayout,
  allowed: ReadonlySet<string>,
) {
  const clean = sanitizeAloDockLayout(next, allowed);
  const updatedBase = profiles.separate
    ? sanitizeAloDockLayout({ folders: clean.folders, pins: base.pins }, allowed)
    : clean;
  const updatedProfiles = normalizeDockProfiles(
    profiles.separate ? { ...profiles, [viewport]: clean.pins } : profiles,
    updatedBase,
    allowed,
  );
  return { base: updatedBase, profiles: updatedProfiles };
}
export function setDockSeparation(
  profiles: DockProfiles,
  base: AloDockLayout,
  separate: boolean,
): DockProfiles {
  return {
    ...profiles,
    separate,
    phone: profiles.phone ?? base.pins.slice(),
    wide: profiles.wide ?? base.pins.slice(),
  };
}
export function addDockProfile(
  profiles: DockProfiles,
  name: string,
  pins: readonly string[],
  id: string,
): DockProfiles | null {
  const clean = name.trim();
  if (
    !clean ||
    clean.length > 28 ||
    profiles.named.length >= 6 ||
    !/^p:[a-z0-9-]+$/.test(id) ||
    profiles.named.some(
      (p) => p.id === id || p.name.toLocaleLowerCase("de") === clean.toLocaleLowerCase("de"),
    )
  )
    return null;
  return { ...profiles, named: [...profiles.named, { id, name: clean, pins: [...pins] }] };
}
export function serializeDockWithProfiles(base: AloDockLayout, profiles: DockProfiles) {
  return JSON.stringify({ ...JSON.parse(serializeAloDockLayout(base)), profiles });
}
