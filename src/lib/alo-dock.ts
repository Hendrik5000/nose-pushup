export const ALO_DOCK_KEY = "alo-shell-dock-v1";
export const ALO_DOCK_LIMIT = 4;
export const ALO_DOCK_DEFAULTS = ["mira", "nexus", "neonhain-city-drive", "settings"] as const;

/** The library is fixed. Keep custom arrangements in their original order. */
export function aloDockLibraryAfterIndex(pins: readonly string[]): number {
  const isDefault =
    pins.length === ALO_DOCK_DEFAULTS.length &&
    pins.every((id, index) => id === ALO_DOCK_DEFAULTS[index]);
  return isDefault ? 2 : 0;
}

export function sanitizeAloDock(value: unknown, allowed: ReadonlySet<string>): string[] {
  return Array.isArray(value)
    ? [...new Set(value.filter((x): x is string => typeof x === "string" && allowed.has(x)))].slice(
        0,
        ALO_DOCK_LIMIT,
      )
    : [];
}

export function readAloDock(
  storage: Pick<Storage, "getItem"> | null,
  allowed: ReadonlySet<string>,
): string[] {
  try {
    const raw = storage?.getItem(ALO_DOCK_KEY);
    if (raw != null) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) return sanitizeAloDock(parsed, allowed);
    }
  } catch {
    // Invalid or blocked storage must not stop navigation.
  }
  return sanitizeAloDock(ALO_DOCK_DEFAULTS, allowed);
}

export function placeInAloDock(
  ids: readonly string[],
  id: string,
  index: number,
  allowed: ReadonlySet<string>,
): string[] {
  const clean = sanitizeAloDock(ids, allowed);
  if (!allowed.has(id) || !Number.isInteger(index)) return clean;
  if (!clean.includes(id) && clean.length >= ALO_DOCK_LIMIT) return clean;
  const next = clean.filter((item) => item !== id);
  next.splice(Math.max(0, Math.min(index, next.length)), 0, id);
  return next;
}

/** Explicit replacement of one occupied optional slot. The fixed library is not a pin.
 * A stale choice or invalid state must never change a different slot.
 */
export function replaceAloDockPin(
  pins: readonly string[],
  expectedPins: readonly string[],
  incoming: string,
  outgoing: string,
  allowed: ReadonlySet<string>,
): string[] | null {
  if (
    pins.length !== ALO_DOCK_LIMIT ||
    expectedPins.length !== pins.length ||
    !pins.every((id, index) => id === expectedPins[index] && allowed.has(id)) ||
    new Set(pins).size !== pins.length ||
    !allowed.has(incoming) ||
    pins.includes(incoming) ||
    !pins.includes(outgoing)
  )
    return null;
  return pins.map((id) => (id === outgoing ? incoming : id));
}
