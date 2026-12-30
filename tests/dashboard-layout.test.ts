import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  DEFAULT_LAYOUT,
  dashboardLayoutStorageKey,
  loadLayout,
  loadLayoutResult,
  moveDashboardWidget,
  persistLayoutIfReadable,
  resolveDashboardWidgets,
  resetLayout,
  saveLayout,
  WIDGET_CATALOG,
} from "../src/lib/dashboard-layout";

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
const STORAGE_KEY = dashboardLayoutStorageKey();
const LEGACY_STORAGE_KEY = "np-dashboard-layout-v2";
// Alo 1.265: Dashboard-Standard mit Zentrale-Widgets (News, Spiele, Nexus,
// Wochen-Volumen) statt nur einem Widget.
// Alo 1.270: Standard um Kennzahlen (dayStats), Stundenplan und Vorschläge erweitert
// Alo 1.273: Standard um Aufgaben (tasks) erweitert
const DEFAULT = [
  { id: "trainingProgress", size: "lg" },
  { id: "briefing", size: "md" },
  { id: "news", size: "md" },
  { id: "games", size: "md" },
  { id: "nexus", size: "md" },
  { id: "weeklyVolume", size: "md" },
  { id: "dayStats", size: "md" },
  { id: "timetable", size: "md" },
  { id: "suggestions", size: "md" },
  { id: "tasks", size: "md" },
  { id: "week", size: "md" },
] as const;
const HOME_DEFAULT = [
  { id: "dayStats", size: "md" },
  { id: "pet", size: "md" },
  { id: "weeklyVolume", size: "lg" },
  { id: "news", size: "md" },
] as const;
const PREVIOUS_CATALOG_IDS = [
  "readiness",
  "briefing",
  "quickActions",
  "mood",
  "pet",
  "water",
  "notes",
  "microChallenge",
  "streakFreeze",
  "recoveryCal",
  "statsRing",
  "reminder",
  "miniBlock",
  "tiles",
  "pushupHero",
  "weekPlan",
  "weeklyReview",
  "weeklyVolume",
  "news",
  "games",
  "nexus",
  "battleStats",
  "dayStats",
  "timetable",
  "suggestions",
  "tasks",
  "week",
  "aiCoach",
  "challenges",
  "friends",
  "history",
  "exercises",
];

function mockGlobals(
  options: { stored?: string | null; blockedRead?: boolean; blockedWrite?: boolean } = {},
) {
  const storage = new Map<string, string>();
  const writes: Array<[string, string]> = [];
  if (options.stored !== undefined && options.stored !== null)
    storage.set(STORAGE_KEY, options.stored);
  const localStorage = {
    getItem(key: string) {
      if (options.blockedRead) throw new Error("blocked storage read");
      return storage.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (options.blockedWrite) throw new Error("blocked storage write");
      writes.push([key, value]);
      storage.set(key, value);
    },
  };
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage },
  });
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: localStorage });
  return { storage, writes };
}

function restoreGlobal(
  name: "window" | "localStorage",
  descriptor: PropertyDescriptor | undefined,
) {
  if (descriptor) Object.defineProperty(globalThis, name, descriptor);
  else Reflect.deleteProperty(globalThis, name);
}

afterEach(() => {
  restoreGlobal("window", originalWindow);
  restoreGlobal("localStorage", originalLocalStorage);
});

test("catalog keeps every previous widget and defaults exactly to training progress at lg", () => {
  assert.deepEqual(DEFAULT_LAYOUT, DEFAULT);
  assert.deepEqual(
    WIDGET_CATALOG.map(({ id }) => id)
      .filter((id) => id !== "trainingProgress")
      .sort(),
    [...PREVIOUS_CATALOG_IDS].sort(),
  );
  assert.equal(WIDGET_CATALOG.find(({ id }) => id === "trainingProgress")?.defaultSize, "lg");
  assert.equal(WIDGET_CATALOG.find(({ id }) => id === "statsRing")?.label, "Bestwerte & Level");
  assert.match(
    WIDGET_CATALOG.find(({ id }) => id === "statsRing")?.description ?? "",
    /ohne Tagesziel oder Serie/,
  );
});

test("SSR defaults are fresh copies and a missing stored value defaults without writing", () => {
  restoreGlobal("window", undefined);
  restoreGlobal("localStorage", undefined);
  const first = loadLayout();
  const second = loadLayout();
  assert.deepEqual(first, DEFAULT);
  assert.notStrictEqual(first, DEFAULT_LAYOUT);
  assert.notStrictEqual(first[0], DEFAULT_LAYOUT[0]);
  assert.notStrictEqual(first, second);
  first[0].size = "sm";
  assert.deepEqual(DEFAULT_LAYOUT, DEFAULT);

  const { writes } = mockGlobals();
  assert.deepEqual(loadLayout(), DEFAULT);
  assert.deepEqual(writes, []);
});

test("Home-specific defaults preserve saved layouts and leave training defaults untouched", () => {
  const { writes } = mockGlobals();
  const homeScope = "home:user-1";
  const trainingScope = "training:user-1";

  assert.deepEqual(loadLayout(homeScope, HOME_DEFAULT), HOME_DEFAULT);
  assert.deepEqual(loadLayout(trainingScope), DEFAULT);
  assert.deepEqual(writes, [], "missing preferences should not be saved implicitly");

  const personal = [{ id: "tasks", size: "sm" }] as const;
  assert.equal(saveLayout([...personal], homeScope), true);
  assert.deepEqual(loadLayout(homeScope, HOME_DEFAULT), personal);

  const reset = resetLayout(HOME_DEFAULT);
  assert.deepEqual(reset, HOME_DEFAULT);
  assert.notStrictEqual(reset, HOME_DEFAULT);
  assert.notStrictEqual(reset[0], HOME_DEFAULT[0]);
  assert.equal(saveLayout(reset, homeScope), true);
  assert.deepEqual(loadLayout(homeScope, HOME_DEFAULT), HOME_DEFAULT);
  assert.deepEqual(loadLayout(trainingScope), DEFAULT);
});

test("personal saved arrays preserve order, sizes, and omitted default widgets without writing", () => {
  const personal = [
    { id: "mood", size: "lg" },
    { id: "readiness", size: "sm" },
    { id: "notes", size: "md" },
  ];
  const { writes } = mockGlobals({ stored: JSON.stringify(personal) });
  assert.deepEqual(loadLayout(), personal);
  assert.deepEqual(writes, []);

  const oldDefault = [
    { id: "readiness", size: "md" },
    { id: "quickActions", size: "md" },
    { id: "mood", size: "sm" },
  ];
  mockGlobals({ stored: JSON.stringify(oldDefault) });
  assert.deepEqual(loadLayout(), oldDefault);
});

test("dashboard layouts are account-scoped and the browser-wide legacy layout is not migrated", () => {
  const { storage, writes } = mockGlobals();
  const legacy = JSON.stringify([{ id: "mood", size: "sm" }]);
  storage.set(LEGACY_STORAGE_KEY, legacy);
  const homeUserOne = "home:user-1";
  const homeUserTwo = "home:user-2";
  const trainingUserOne = "training:user-1";
  const userOneLayout = [{ id: "tasks", size: "lg" }] as const;
  const userTwoLayout = [{ id: "news", size: "sm" }] as const;

  assert.notEqual(dashboardLayoutStorageKey(homeUserOne), dashboardLayoutStorageKey(homeUserTwo));
  assert.notEqual(
    dashboardLayoutStorageKey(homeUserOne),
    dashboardLayoutStorageKey(trainingUserOne),
  );
  assert.deepEqual(loadLayout(homeUserOne), DEFAULT);
  assert.equal(storage.get(LEGACY_STORAGE_KEY), legacy);
  assert.deepEqual(writes, []);

  assert.equal(saveLayout([...userOneLayout], homeUserOne), true);
  assert.equal(saveLayout([...userTwoLayout], homeUserTwo), true);
  assert.deepEqual(loadLayout(homeUserOne), userOneLayout);
  assert.deepEqual(loadLayout(homeUserTwo), userTwoLayout);
  assert.deepEqual(loadLayout(trainingUserOne), DEFAULT);
  assert.equal(storage.get(LEGACY_STORAGE_KEY), legacy);
});

test("an explicitly empty layout remains empty", () => {
  const { writes } = mockGlobals({ stored: "[]" });
  assert.deepEqual(loadLayout(), []);
  assert.deepEqual(writes, []);
});

test("an empty saved string is malformed and is protected from normal edits", () => {
  const { storage, writes } = mockGlobals({ stored: "" });
  const result = loadLayoutResult();

  assert.deepEqual(result, { layout: DEFAULT, storageReadFailed: true });
  assert.equal(
    persistLayoutIfReadable([{ id: "week", size: "md" }], result.storageReadFailed),
    "read-failed",
  );
  assert.deepEqual(writes, []);
  assert.equal(storage.get(STORAGE_KEY), "");
});

test("rendered empty slots count as empty and unsupported widgets are not resolved", () => {
  const calls: string[] = [];
  const result = resolveDashboardWidgets(
    [
      { id: "news", size: "md" },
      { id: "games", size: "md" },
    ],
    ["news"],
    (id) => {
      calls.push(id);
      return { body: null, hasRenderableContent: false };
    },
  );

  assert.deepEqual(calls, ["news"]);
  assert.deepEqual(result.widgets, [{ item: { id: "news", size: "md" }, body: null }]);
  assert.equal(result.hasRenderableWidgets, false);
  assert.equal(
    resolveDashboardWidgets([{ id: "news", size: "md" }], ["news"], () => ({
      body: "visible",
      hasRenderableContent: true,
    })).hasRenderableWidgets,
    true,
  );
  assert.equal(
    resolveDashboardWidgets([{ id: "news", size: "md" }], ["news"], () => ({
      body: false,
      hasRenderableContent: true,
    })).hasRenderableWidgets,
    false,
  );
  assert.equal(
    resolveDashboardWidgets([{ id: "news", size: "md" }], ["news"], () => ({
      body: "",
      hasRenderableContent: true,
    })).hasRenderableWidgets,
    false,
  );
  assert.equal(
    resolveDashboardWidgets([{ id: "news", size: "md" }], ["news"], () => ({
      body: [null, false, ""],
      hasRenderableContent: true,
    })).hasRenderableWidgets,
    false,
  );
  assert.equal(
    resolveDashboardWidgets([{ id: "news", size: "md" }], ["news"], () => ({
      body: 0,
      hasRenderableContent: true,
    })).hasRenderableWidgets,
    true,
  );
});

test("Home widget moves skip hidden items and preserve their saved data", () => {
  const layout = [
    { id: "dayStats", size: "md" },
    { id: "readiness", size: "sm" },
    { id: "news", size: "lg" },
  ] as const;
  const supportedIds = [
    "dayStats",
    "news",
    "games",
    "nexus",
    "weeklyVolume",
    "battleStats",
    "timetable",
    "suggestions",
    "tasks",
    "week",
  ] as const;

  const next = moveDashboardWidget(layout, "news", -1, supportedIds);

  assert.deepEqual(next, [
    { id: "news", size: "lg" },
    { id: "readiness", size: "sm" },
    { id: "dayStats", size: "md" },
  ]);
  assert.deepEqual(
    next?.filter(({ id }) => id !== "readiness").map(({ id }) => id),
    ["news", "dayStats"],
  );
  assert.deepEqual(next?.[1], layout[1]);
  assert.deepEqual(layout, [
    { id: "dayStats", size: "md" },
    { id: "readiness", size: "sm" },
    { id: "news", size: "lg" },
  ]);
});

test("Unfiltered moves keep adjacent behavior and no-op at an edge", () => {
  const layout = [
    { id: "dayStats", size: "md" },
    { id: "news", size: "lg" },
  ] as const;

  assert.deepEqual(moveDashboardWidget(layout, "dayStats", 1), [
    { id: "news", size: "lg" },
    { id: "dayStats", size: "md" },
  ]);
  assert.equal(moveDashboardWidget(layout, "dayStats", -1), null);
});

test("renderers explicitly mark empty fragments and null-returning components as not renderable", () => {
  const emptyFragment = { type: Symbol.for("react.fragment"), props: { children: null } };
  const NullWidget = () => null;
  const nullReturningComponent = { type: NullWidget, props: {} };

  for (const body of [emptyFragment, nullReturningComponent]) {
    assert.equal(
      resolveDashboardWidgets([{ id: "news", size: "md" }], ["news"], () => ({
        body,
        hasRenderableContent: false,
      })).hasRenderableWidgets,
      false,
    );
  }
});

test("invalid JSON, wrong top-level types, invalid items, and duplicates recover safely", () => {
  for (const stored of ["{", "null", "42", '"layout"', "{}", "true"]) {
    mockGlobals({ stored });
    assert.deepEqual(loadLayout(), DEFAULT, `unexpected result for ${stored}`);
    assert.equal(loadLayoutResult().storageReadFailed, true, `must protect ${stored}`);
  }

  mockGlobals({ stored: JSON.stringify([null, 3, "mood", {}, { id: "unknown", size: "sm" }]) });
  assert.deepEqual(loadLayout(), DEFAULT);
  assert.equal(loadLayoutResult().storageReadFailed, true);

  mockGlobals({
    stored: JSON.stringify([
      { id: "readiness", size: "bad" },
      { id: "mood", size: "sm" },
      { id: "readiness", size: "lg" },
      { id: "mood", size: "lg" },
      { id: "notes", size: "md" },
    ]),
  });
  assert.equal(loadLayoutResult().storageReadFailed, true);
  assert.deepEqual(loadLayout(), [
    { id: "mood", size: "sm" },
    { id: "readiness", size: "lg" },
    { id: "notes", size: "md" },
  ]);
});

test("corrupt saved JSON blocks edits from overwriting it until an explicit reset", () => {
  const corrupt = "{";
  const { storage, writes } = mockGlobals({ stored: corrupt });
  const result = loadLayoutResult();

  assert.deepEqual(result, { layout: DEFAULT, storageReadFailed: true });
  assert.equal(
    persistLayoutIfReadable([{ id: "week", size: "md" }], result.storageReadFailed),
    "read-failed",
  );
  assert.deepEqual(writes, []);
  assert.equal(storage.get(STORAGE_KEY), corrupt);

  assert.equal(persistLayoutIfReadable(resetLayout(), false), "saved");
  assert.equal(storage.get(STORAGE_KEY), JSON.stringify(DEFAULT));
  assert.deepEqual(writes, [[STORAGE_KEY, JSON.stringify(DEFAULT)]]);
});

test("lossy stored arrays cannot be overwritten by ordinary layout edits", () => {
  const stored = JSON.stringify([{ id: "mood", size: "sm" }, null, { id: "mood", size: "lg" }]);
  const { storage, writes } = mockGlobals({ stored });
  const result = loadLayoutResult();

  assert.deepEqual(result, {
    layout: [{ id: "mood", size: "sm" }],
    storageReadFailed: true,
  });
  assert.equal(persistLayoutIfReadable(result.layout, result.storageReadFailed), "read-failed");
  assert.deepEqual(writes, []);
  assert.equal(storage.get(STORAGE_KEY), stored);
});

test("save reports persistence and callers can persist the exact reset layout", () => {
  const { storage, writes } = mockGlobals();
  const personal = [
    { id: "weekPlan", size: "sm" },
    { id: "trainingProgress", size: "md" },
  ];
  assert.equal(saveLayout(personal), true);
  assert.deepEqual(writes, [[STORAGE_KEY, JSON.stringify(personal)]]);
  assert.deepEqual(loadLayout(), personal);

  const reset = resetLayout();
  assert.deepEqual(reset, DEFAULT);
  assert.deepEqual(loadLayout(), personal);
  assert.equal(saveLayout(reset), true);
  assert.deepEqual(loadLayout(), DEFAULT);
  assert.equal(storage.get(STORAGE_KEY), JSON.stringify(DEFAULT));
  assert.deepEqual(writes, [
    [STORAGE_KEY, JSON.stringify(personal)],
    [STORAGE_KEY, JSON.stringify(DEFAULT)],
  ]);
});

test("blocked storage reads and writes do not crash", () => {
  mockGlobals({ blockedRead: true });
  assert.deepEqual(loadLayoutResult(), { layout: DEFAULT, storageReadFailed: true });
  assert.doesNotThrow(() => assert.deepEqual(loadLayout(), DEFAULT));

  const { storage, writes } = mockGlobals({ blockedWrite: true });
  assert.equal(saveLayout([{ id: "mood", size: "sm" }]), false);
  assert.deepEqual(writes, []);
  assert.equal(storage.has(STORAGE_KEY), false);
  assert.doesNotThrow(() => resetLayout());
});

test("layout edits are not persisted after a storage read failure", () => {
  const original = JSON.stringify([{ id: "mood", size: "sm" }]);
  const { storage, writes } = mockGlobals({ stored: original, blockedRead: true });
  const result = loadLayoutResult();

  assert.equal(result.storageReadFailed, true);
  assert.equal(
    persistLayoutIfReadable([{ id: "week", size: "md" }], result.storageReadFailed),
    "read-failed",
  );
  assert.deepEqual(writes, []);
  assert.equal(storage.get(STORAGE_KEY), original);
});

test("stack navigation excludes placeholders even when a component element exists", () => {
  const resolved = resolveDashboardWidgets(
    [
      { id: "news", size: "md" },
      { id: "games", size: "md" },
    ],
    undefined,
    (id) => ({ body: "element", hasRenderableContent: id === "games" }),
  );
  assert.deepEqual([...resolved.visibleIds], ["games"]);
});
