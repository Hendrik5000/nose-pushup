// Platform-independent sections from the site's alo-library-search, alo-day,
// alo-dock-folders and alo-dock-profiles. Native storage lives in Library.js.
import { sanitizeAloDock } from "./dock.ts";
export const ALO_LIBRARY_QUERY_LIMIT = 100;
function normalizeWords(text: string): string {
  return text
    .toLocaleLowerCase("de-DE")
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .replace(/ß/g, "ss")
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ")
    .trim();
}

function germanSpellings(text: string): string[] {
  return [...new Set([text, text.replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u")])];
}

function withinOneEdit(word: string, candidate: string): boolean {
  if (word.length < 4 || candidate.length < 4 || Math.abs(word.length - candidate.length) > 1)
    return false;
  const [short, long] = word.length <= candidate.length ? [word, candidate] : [candidate, word];
  let i = 0;
  while (i < short.length && short[i] === long[i]) i++;
  if (short.length !== long.length) return short.slice(i) === long.slice(i + 1);
  if (i === short.length || short.slice(i + 1) === long.slice(i + 1)) return true;
  return (
    i + 1 < short.length &&
    short[i] === long[i + 1] &&
    short[i + 1] === long[i] &&
    short.slice(i + 2) === long.slice(i + 2)
  );
}

/** Match labels and descriptive words without sending searches outside the app. */
export function matchesLibraryQuery(rawQuery: string, label: string, description = ""): boolean {
  const query = normalizeWords(rawQuery.slice(0, ALO_LIBRARY_QUERY_LIMIT));
  if (!query) return true;
  const values = germanSpellings(normalizeWords(label + " " + description));
  return germanSpellings(query).some((spelling) =>
    values.some((text) => {
      if (text.includes(spelling)) return true;
      const candidates = text.split(" ");
      return spelling
        .split(" ")
        .every((word) =>
          candidates.some(
            (candidate) => candidate.startsWith(word) || withinOneEdit(word, candidate),
          ),
        );
    }),
  );
}

/** Exact app names win over a category shared by many apps (e.g. Gesundheit).
 * Category and fuzzy discovery still work when no exact label matches. */
export function filterLibraryAppsByQuery<T extends { label: string; description?: string | null }>(
  apps: readonly T[],
  rawQuery: string,
  categoryLabel: (app: T) => string,
): T[] {
  const query = normalizeWords(rawQuery.slice(0, ALO_LIBRARY_QUERY_LIMIT));
  if (!query) return [...apps];
  const spellings = germanSpellings(query);
  const exact = (app: T) =>
    germanSpellings(normalizeWords(app.label)).some((label) => spellings.includes(label));
  const direct = apps.filter(exact);
  if (direct.length) return direct;
  return apps.filter((app) =>
    matchesLibraryQuery(
      rawQuery,
      app.label,
      [app.description, categoryLabel(app)].filter(Boolean).join(" "),
    ),
  );
}
export const dayModes = {
  auto: { label: "Automatisch", ids: [] },
  morning: { label: "Morgen", ids: ["alarm", "dashboard", "health", "tools"] },
  evening: { label: "Abend", ids: ["dashboard", "health", "alarm", "postfach"] },
  training: {
    label: "Training",
    ids: ["training", "exercises", "programs", "run", "calisthenics"],
  },
  off: { label: "Aus", ids: [] },
} as const;
export type DayMode = keyof typeof dayModes;
export function dayView(mode: DayMode, hour: number) {
  const period = hour < 5 || hour >= 18 ? "evening" : hour < 12 ? "morning" : null;
  const selected = mode === "auto" ? period : mode;
  return {
    greeting:
      mode === "off"
        ? ""
        : period === "morning"
          ? "Guten Morgen"
          : period === "evening"
            ? "Guten Abend"
            : "Guten Tag",
    ids: selected ? dayModes[selected].ids : [],
  };
}
export function recentApps(raw: string | null, id?: string) {
  let data: unknown;
  try {
    data = JSON.parse(raw ?? "[]");
  } catch {
    return id ? [id] : [];
  }
  return [
    ...new Set(
      [id, ...(Array.isArray(data) ? data : [])].filter(
        (x): x is string => typeof x === "string" && x.length > 0 && x.length < 80,
      ),
    ),
  ].slice(0, 5);
}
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

// A drop on the fixed library icon, or outside the strip, never changes pins.
export function dockDropIndex(
  tabs: string[],
  pins: string[],
  id: string,
  dx: number,
  dy: number,
  stride: number,
) {
  const origin = tabs.indexOf(id);
  if (origin < 0 || !pins.includes(id) || Math.abs(dy) > 44 || stride <= 0) return -1;
  const slot = Math.round(origin + dx / stride);
  return pins.indexOf(tabs[slot]);
}
