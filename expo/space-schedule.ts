/** Four further versions of the own overview, each for a part of the day. */
export const SPACE_IDS = ["school", "gym", "gaming", "night"] as const;
export type SpaceId = (typeof SPACE_IDS)[number];
export const isSpace = (value: unknown): value is SpaceId =>
  (SPACE_IDS as readonly unknown[]).includes(value);

export type SpaceState = {
  /** The one chosen by hand; none is the own overview. */
  chosen: SpaceId | null;
  auto: boolean;
  /** When each begins, in minutes of the day. It lasts until the next one begins. */
  starts: Record<SpaceId, number>;
};
export const DEFAULT_SPACES: SpaceState = {
  chosen: null,
  auto: false,
  starts: { school: 7 * 60, gym: 15 * 60, gaming: 18 * 60, night: 21 * 60 },
};
export function parseSpaces(raw: string | null): SpaceState {
  try {
    const saved = JSON.parse(raw ?? "null") as Partial<SpaceState> | null;
    const minute = (id: SpaceId) => {
      const value = saved?.starts?.[id];
      return Number.isInteger(value) && value! >= 0 && value! < 1440
        ? value!
        : DEFAULT_SPACES.starts[id];
    };
    return {
      chosen: isSpace(saved?.chosen) ? saved.chosen : null,
      auto: saved?.auto === true,
      starts: Object.fromEntries(SPACE_IDS.map((id) => [id, minute(id)])) as SpaceState["starts"],
    };
  } catch {
    return { ...DEFAULT_SPACES, starts: { ...DEFAULT_SPACES.starts } };
  }
}

/** Which one is on now. There is no school on weekends, so the own overview stands there. */
export function spaceAt(state: SpaceState, now: Date): SpaceId | null {
  if (!state.auto) return state.chosen;
  const minute = now.getHours() * 60 + now.getMinutes();
  const order = [...SPACE_IDS].sort((a, b) => state.starts[a] - state.starts[b]);
  const begun = order.filter((id) => state.starts[id] <= minute);
  // Before the first one of a day the last one of yesterday goes on.
  const id = begun.at(-1) ?? order.at(-1)!;
  return id === "school" && [0, 6].includes(now.getDay()) ? null : id;
}

/** Compact account payload: just the manual selection and local-clock preferences.
 * The current time, device ID, time zone and widget arrangements are deliberately excluded. */
export type SpaceSchedulePreference = {
  chosen: SpaceId | null;
  auto: boolean;
} & Record<SpaceId, number>;

export type SpaceStatePatch = Partial<Pick<SpaceState, "chosen" | "auto">> & {
  starts?: Partial<SpaceState["starts"]>;
};

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
const isMinute = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 1440;
const exact = (value: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));

export function isSpaceSchedulePreference(value: unknown): value is SpaceSchedulePreference {
  return (
    object(value) &&
    exact(value, ["chosen", "auto", ...SPACE_IDS]) &&
    (value.chosen === null || isSpace(value.chosen)) &&
    typeof value.auto === "boolean" &&
    SPACE_IDS.every((id) => isMinute(value[id]))
  );
}

/** Read the verified owner's existing local format. Do not bootstrap invented defaults
 * or accidentally upload extra stored fields from an invalid record. */
export function spaceScheduleFromState(value: unknown): SpaceSchedulePreference | null {
  if (
    !object(value) ||
    !exact(value, ["chosen", "auto", "starts"]) ||
    !object(value.starts) ||
    !exact(value.starts, SPACE_IDS)
  )
    return null;
  const flat = { chosen: value.chosen, auto: value.auto, ...value.starts };
  return isSpaceSchedulePreference(flat) ? flat : null;
}

export function spaceScheduleToState(value: unknown): SpaceState | null {
  if (!isSpaceSchedulePreference(value)) return null;
  return {
    chosen: value.chosen,
    auto: value.auto,
    starts: { school: value.school, gym: value.gym, gaming: value.gaming, night: value.night },
  };
}

/** A time wheel changes just one start, preserving other recent choices. */
export function applySpaceStatePatch(current: SpaceState, patch: SpaceStatePatch) {
  const next = {
    ...current,
    ...patch,
    starts: { ...current.starts, ...patch.starts },
  };
  return spaceScheduleFromState(next);
}
