import { dashboardLayoutStorageKey, WIDGET_CATALOG, type LayoutItem } from "./dashboard-layout";

export type DashboardPage = Readonly<{
  id: string;
  name: string;
  archived: boolean;
}>;
export type DashboardViewport = "shared" | "phone" | "wide";
export type DashboardArrangement = Readonly<{
  page: string;
  viewport: DashboardViewport;
  items: LayoutItem[];
}>;
export type DashboardAccountSnapshot = Readonly<{
  selected: string;
  deviceLayouts: boolean;
  pages: DashboardPage[];
  arrangements: DashboardArrangement[];
}>;

const spaces = ["p:space-school", "p:space-gym", "p:space-gaming", "p:space-night"] as const;
const viewports = ["shared", "phone", "wide"] as const;
const ids = new Set(WIDGET_CATALOG.map((w) => w.id));
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const exact = (v: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(v).length === keys.length && keys.every((key) => Object.hasOwn(v, key));
const pageId = (v: unknown): v is string => typeof v === "string" && /^p:[a-z0-9-]{1,78}$/.test(v);

function validPage(v: unknown): v is DashboardPage {
  return (
    object(v) &&
    exact(v, ["id", "name", "archived"]) &&
    pageId(v.id) &&
    typeof v.name === "string" &&
    v.name.trim().length > 0 &&
    v.name.length <= 28 &&
    typeof v.archived === "boolean"
  );
}

function validItems(v: unknown): v is LayoutItem[] {
  return (
    Array.isArray(v) &&
    v.length <= ids.size &&
    v.every(
      (item) =>
        object(item) &&
        exact(item, ["id", "size"]) &&
        ids.has(item.id as LayoutItem["id"]) &&
        (item.size === "sm" || item.size === "md" || item.size === "lg"),
    ) &&
    new Set(v.map((item) => item.id)).size === v.length
  );
}

function allowedPages(pages: readonly DashboardPage[]) {
  return new Set(["default", ...spaces, ...pages.map((p) => p.id)]);
}

export function validDashboardAccountSnapshot(v: unknown): v is DashboardAccountSnapshot {
  if (
    !object(v) ||
    !exact(v, ["selected", "deviceLayouts", "pages", "arrangements"]) ||
    typeof v.deviceLayouts !== "boolean" ||
    !Array.isArray(v.pages) ||
    v.pages.length > 10 ||
    !v.pages.every(validPage) ||
    new Set(v.pages.map((page) => page.id)).size !== v.pages.length ||
    v.pages.filter((page) => !page.archived).length > 4 ||
    (v.selected !== "default" &&
      !v.pages.some((page) => page.id === v.selected && !page.archived)) ||
    !Array.isArray(v.arrangements) ||
    v.arrangements.length > 45
  )
    return false;
  const allowed = allowedPages(v.pages);
  const seen = new Set<string>();
  for (const a of v.arrangements) {
    if (
      !object(a) ||
      !exact(a, ["page", "viewport", "items"]) ||
      typeof a.page !== "string" ||
      !allowed.has(a.page) ||
      !viewports.includes(a.viewport as DashboardViewport) ||
      !validItems(a.items)
    )
      return false;
    const key = a.page + "@" + a.viewport;
    if (seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}

/** All possible scopes are derived from the exact account and a reviewed, finite registry. */
export function dashboardSnapshotScope(owner: string, page: string, viewport: DashboardViewport) {
  if (!owner || (page !== "default" && !pageId(page)) || !viewports.includes(viewport))
    throw Error("Ungültiger Dashboard-Bereich.");
  const base = page === "default" ? "home:" + owner : "home:" + owner + ":page:" + page;
  return viewport === "shared" ? base : base + ":viewport:" + viewport;
}

/** Project only named widget layout data; never scan localStorage or fetch widget contents.
 * An absent record is distinct from a deliberately empty arrangement. Corrupt records
 * abort the entire capture, rather than silently replacing saved choices with defaults.
 */
export function captureDashboardAccountSnapshot(
  owner: string,
  registryKey: string,
  storage: Pick<Storage, "getItem">,
): DashboardAccountSnapshot | null {
  const rawRegistry = storage.getItem(registryKey);
  const registry: unknown =
    rawRegistry === null ? { selected: "default", pages: [] } : JSON.parse(rawRegistry);
  if (
    !object(registry) ||
    !Object.keys(registry).every((key) => ["selected", "pages", "deviceLayouts"].includes(key)) ||
    (registry.deviceLayouts !== undefined && typeof registry.deviceLayouts !== "boolean")
  )
    throw Error("Widget-Seiten nicht lesbar.");
  const result = {
    selected: registry.selected,
    deviceLayouts: registry.deviceLayouts === true,
    pages: registry.pages,
    arrangements: [] as DashboardArrangement[],
  };
  if (!validDashboardAccountSnapshot(result)) throw Error("Widget-Seiten nicht lesbar.");
  for (const page of allowedPages(result.pages)) {
    for (const viewport of viewports) {
      const key = dashboardLayoutStorageKey(dashboardSnapshotScope(owner, page, viewport));
      const raw = storage.getItem(key);
      if (raw === null) continue;
      const items: unknown = JSON.parse(raw);
      if (!validItems(items)) throw Error("Widget-Anordnung nicht lesbar.");
      result.arrangements.push({ page, viewport, items });
    }
  }
  if (rawRegistry === null && result.arrangements.length === 0) return null;
  if (!validDashboardAccountSnapshot(result)) throw Error("Widget-Anordnungen nicht lesbar.");
  return result;
}

/** Order of pages and widgets is part of the choice; arrangement list order isn't. */
export function sameDashboardAccountSnapshot(
  a: DashboardAccountSnapshot,
  b: DashboardAccountSnapshot,
) {
  const normalize = (s: DashboardAccountSnapshot) => ({
    selected: s.selected,
    deviceLayouts: s.deviceLayouts,
    pages: s.pages.map(({ id, name, archived }) => [id, name, archived]),
    arrangements: [...s.arrangements]
      .sort((a, b) => (a.page + "@" + a.viewport).localeCompare(b.page + "@" + b.viewport))
      .map(({ page, viewport, items }) => [
        page,
        viewport,
        items.map(({ id, size }) => [id, size]),
      ]),
  });
  return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
}

export type DashboardSnapshotStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type DashboardSnapshotWrite = Readonly<{
  key: string;
  value: string | null;
}>;

/** Replace only currently referenced account scopes, never delete an archived/unlisted
 * page's orphaned layout. A missing remote arrangement for a referenced page means its
 * default; explicit empty arrays remain explicit. Callers must resolve first-device
 * conflicts and preserve a local backup before calling this.
 */
export function planDashboardSnapshotWrites(
  owner: string,
  registryKey: string,
  snapshot: DashboardAccountSnapshot,
): DashboardSnapshotWrite[] {
  if (!validDashboardAccountSnapshot(snapshot)) throw Error("Ungültige Konto-Anordnung.");
  const writes: DashboardSnapshotWrite[] = [];
  for (const page of allowedPages(snapshot.pages)) {
    for (const viewport of viewports) {
      const key = dashboardLayoutStorageKey(dashboardSnapshotScope(owner, page, viewport));
      const arrangement = snapshot.arrangements.find(
        (a) => a.page === page && a.viewport === viewport,
      );
      writes.push({
        key,
        value: arrangement ? JSON.stringify(arrangement.items) : null,
      });
    }
  }
  // Registry last: no new page may become visible before its layouts have been written.
  writes.push({
    key: registryKey,
    value: JSON.stringify({
      selected: snapshot.selected,
      pages: snapshot.pages,
      deviceLayouts: snapshot.deviceLayouts,
    }),
  });
  return writes;
}

export type DashboardSnapshotApply = "saved" | "failed" | "rollback-failed";

/** Synchronous, owner-guarded application of a finite plan. Before the first write,
 * read all previous values so failures do not partially discard data or claim success.
 */
export function applyDashboardSnapshotWrites(
  storage: DashboardSnapshotStorage,
  writes: readonly DashboardSnapshotWrite[],
  current: () => boolean,
): DashboardSnapshotApply {
  if (!current() || new Set(writes.map((write) => write.key)).size !== writes.length)
    return "failed";
  let before: DashboardSnapshotWrite[];
  try {
    before = writes.map(({ key }) => ({ key, value: storage.getItem(key) }));
  } catch {
    return "failed";
  }
  let attempted = 0;
  const write = ({ key, value }: DashboardSnapshotWrite) =>
    value === null ? storage.removeItem(key) : storage.setItem(key, value);
  try {
    for (let i = 0; i < writes.length; i++) {
      if (!current()) throw Error("Konto gewechselt.");
      if (before[i]!.value === writes[i]!.value) {
        attempted++;
        continue;
      }
      attempted++;
      write(writes[i]!);
    }
    if (!current()) throw Error("Konto gewechselt.");
    return "saved";
  } catch {
    let rollbackFailed = false;
    for (let i = attempted - 1; i >= 0; i--) {
      // Only this plan's exact keys, never recreate the other account's storage.
      try {
        if (storage.getItem(before[i]!.key) !== before[i]!.value) write(before[i]!);
      } catch {
        rollbackFailed = true;
      }
    }
    return rollbackFailed ? "rollback-failed" : "failed";
  }
}

/** A pre-existing local layout on a newly connected device must not be silently
 * overwritten by the account's existing layout. Matching layouts need no choice.
 * A known revision delegates subsequent changes to compare-and-set conflict logic.
 */
export function dashboardFirstDeviceConflict(
  local: DashboardAccountSnapshot | null,
  remote: DashboardAccountSnapshot | null,
  lastRevision: number | null,
) {
  return (
    lastRevision === null &&
    local !== null &&
    remote !== null &&
    !sameDashboardAccountSnapshot(local, remote)
  );
}
